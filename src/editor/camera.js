(() => {
  "use strict";
  const fallback = HC.viewer;
  const clamp = (x, l, h) => Math.max(l, Math.min(h, x));
  function layerPreview(g, art) {
    const guide = { scene: g.scene, turn: g.turn };
    let worker, local, active, pending;
    if (typeof Worker !== "undefined" && location.protocol !== "file:") {
      worker = new Worker("worker.js");
    } else local = HC.layerRenderer(guide, art);

    // During a drag, replace queued jobs with the most recent layer.
    let first = true;
    async function pump() {
      if (active || !pending) return;
      active = pending;
      pending = null;
      const { mode, layer, resolve, reject } = active;
      try {
        if (local) resolve(await local(mode, layer));
        else {
          const args = first ? [mode, layer, guide, art] : [mode, layer];
          first = false;
          resolve(
            await new Promise((done, fail) => {
              worker.onmessage = ({ data }) =>
                data.error ? fail(new Error(data.error)) : done(data.value);
              worker.onerror = () => fail(new Error("Could not load the preview worker."));
              worker.postMessage({ op: "preview", args });
            })
          );
        }
      } catch (error) {
        reject(error);
      } finally {
        active = null;
        pump();
      }
    }
    return {
      get(mode, layer) {
        return new Promise((resolve, reject) => {
          pending?.resolve(null);
          pending = { mode, layer, resolve, reject };
          pump();
        });
      },
      close() {
        worker?.terminate();
        active?.resolve(null);
        pending?.resolve(null);
        pending = null;
      },
    };
  }
  HC.viewer = (canvas, select) => {
    if (!canvas.ownerDocument) return fallback(canvas, select);
    const stage = canvas.parentElement;
    const view = { a: 0.55, b: 0.45, zoom: 1, pan: [0, 0], grid: true, anchor: false };
    let gl,
      draw,
      mesh,
      source,
      turn,
      images,
      preview,
      viewKey,
      plan,
      cues,
      guide,
      host,
      frame = 0,
      version = 0,
      flat;
    const cache = new Map();
    function clearPreview() {
      preview?.close();
      preview = null;
      for (const m of cache.values()) m.image?.close();
      cache.clear();
    }
    function basic(error) {
      clearPreview();
      if (error) console.warn("Mesh preview unavailable", error);
      const copy = canvas.cloneNode();
      canvas.replaceWith(copy);
      stage.dataset.renderer = "basic";
      flat = fallback(copy, select);
      if (guide) flat.display(guide, host, images);
      return flat;
    }
    try {
      gl = canvas.getContext("webgl2", {
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: false,
      });
      if (!gl) return basic();
      draw = HC.viewport(gl);
    } catch (e) {
      return basic(e);
    }
    function paint() {
      frame = 0;
      if (!mesh || stage.dataset.renderer === "loading" || flat || !canvas.clientWidth) return;
      view.ratio = Math.min(devicePixelRatio, 2);
      const w = Math.round(canvas.clientWidth * view.ratio),
        h = Math.round(canvas.clientHeight * view.ratio);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      view.compact = canvas.clientHeight < 530;
      view.dark = document.documentElement.dataset.theme === "dark";
      draw(mesh, guide, view);
      const compass = document.getElementById("compass");
      if (compass) {
        const sa = Math.sin(view.a),
          ca = Math.cos(view.a),
          sb = Math.sin(view.b);
        const axes = [
          [ca, sa * sb],
          [0, -Math.cos(view.b)],
          [-sa, ca * sb],
        ];
        axes.forEach(([x, y], i) => {
          const g = compass.children[i];
          g.firstElementChild.setAttribute("x2", x * 24);
          g.firstElementChild.setAttribute("y2", y * 24);
          g.lastElementChild.setAttribute("transform", "translate(" + x * 28 + "," + y * 28 + ")");
        });
      }
    }
    function request() {
      if (!frame) frame = requestAnimationFrame(paint);
    }
    function magnify(factor) {
      if (flat) return flat.magnify(factor);
      view.zoom = clamp(view.zoom * factor, 0.18, 16);
      request();
    }
    function reset() {
      if (flat) return flat.reset();
      Object.assign(view, { a: 0.55, b: 0.45, zoom: 1, pan: [0, 0] });
      request();
    }
    const points = new Map();
    function gesture() {
      const [p, q] = points.values();
      return q
        ? [(p.x + q.x) / 2, (p.y + q.y) / 2, Math.max(1, Math.hypot(p.x - q.x, p.y - q.y))]
        : [p.x, p.y, 0];
    }
    canvas.onpointerdown = (e) => {
      if (e.button > 1) return;
      canvas.setPointerCapture(e.pointerId);
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };
    canvas.onpointermove = (e) => {
      if (!points.has(e.pointerId)) return;
      const [x, y, d] = gesture();
      points.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [u, v, s] = gesture();
      if (d || e.shiftKey || e.buttons === 4) {
        view.pan[0] += u - x;
        view.pan[1] += v - y;
        if (d) magnify(s / d);
      } else {
        view.a -= (u - x) * 0.008;
        view.b = clamp(view.b + (v - y) * 0.008, -1.53, 1.55);
      }
      request();
    };
    canvas.onlostpointercapture = (e) => points.delete(e.pointerId);
    canvas.onwheel = (e) => {
      e.preventDefault();
      magnify(Math.exp(-e.deltaY * 0.0014));
    };
    canvas.oncontextmenu = (e) => {
      e.preventDefault();
      if (!mesh || stage.dataset.renderer === "loading") return;
      const { left, top } = canvas.getBoundingClientRect();
      const layer = draw(mesh, guide, view, [e.clientX - left, e.clientY - top]);
      if (layer >= 0) select(layer);
      paint();
    };
    canvas.onwebglcontextlost = (e) => {
      e.preventDefault();
    };
    canvas.onwebglcontextrestored = () => {
      draw = HC.viewport(gl);
      request();
    };
    new ResizeObserver(request).observe(canvas);
    return {
      magnify,
      reset,
      request,
      toggle(key) {
        view[key] = !view[key];
        request();
        return view[key];
      },
      display(g, type, art) {
        if (flat) return flat.display(g, type, art);
        guide = g;
        host = type;
        view.knot = type === "leash_knot";
        const nextPlan = g.smart ? g.plan : null;
        const layered = !g.smart && HC.largeBuild(g.scene);
        const key = layered ? g.mode + g.layer : null;
        const changed =
          source !== g.scene ||
          turn !== g.turn ||
          images !== art ||
          plan !== nextPlan ||
          cues !== g.smart?.cues;
        if (changed || key !== viewKey) {
          if (changed) {
            clearPreview();
            if (layered) preview = layerPreview(g, art);
          }
          plan = nextPlan;
          cues = g.smart?.cues;
          source = g.scene;
          turn = g.turn;
          images = art;
          stage.dataset.renderer = "loading";
          const token = ++version;
          const cached = cache.get(key);
          const job = cached
            ? Promise.resolve(cached)
            : preview
              ? preview.get(g.mode, g.layer)
              : HC.previewMesh({ ...g }, art);
          viewKey = key;
          job
            .then((next) => {
              if (!next) return;
              if (token !== version) {
                if (!cached) next.image?.close();
                return;
              }
              if (mesh && ![...cache.values()].includes(mesh)) mesh.image?.close();
              // Keep two previous small slices for backtracking. Whole and
              // cumulative views may be large and are never cached.
              if (layered && g.mode === "slice" && next.vertices.byteLength <= 8 * 1024 ** 2) {
                cache.delete(key);
                cache.set(key, next);
                if (cache.size > 3) {
                  const oldest = cache.keys().next().value;
                  cache.get(oldest).image?.close();
                  cache.delete(oldest);
                }
              }
              mesh = next;
              stage.dataset.renderer = "mesh";
              request();
            })
            .catch((error) => {
              if (token === version) basic(error);
            });
        }
        request();
        const [w, h, d] = source.size;
        return { size: turn % 2 ? [d, h, w] : [w, h, d] };
      },
    };
  };
})();
