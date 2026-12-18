(() => {
  "use strict";
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  HC.viewer = (canvas, select) => {
    const ctx = canvas.getContext("2d"),
      colors = new Map(),
      textures = new Map();
    let art;
    function texture(o, side, points, light) {
      if (
        !model.detailed ||
        !o.type ||
        o.layer < 0 ||
        (!art?.size && o.type.name !== "redstone_wire")
      )
        return false;
      const { path, region, spin, dust } = HC.detail.surface(o, side, model.turn);
      if (!dust && !art?.has(path)) return false;
      const key = dust?.key ?? path;
      if (!textures.has(key)) {
        const tile = document.createElement("canvas");
        const size = dust ? 16 : Math.sqrt(art.get(path).length / 4);
        tile.width = tile.height = size;
        const pixels = dust ? HC.detail.dustPixels(dust, art) : art.get(path);
        tile
          .getContext("2d")
          .putImageData(new ImageData(new Uint8ClampedArray(pixels), size, size), 0, 0);
        textures.set(key, tile);
      }
      const [x, y] = points[spin],
        [u, v] = points[(spin + 1) % 4],
        [s, t] = points[(spin + 3) % 4];
      ctx.save();
      ctx.transform(u - x, v - y, s - x, t - y, x, y);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        textures.get(key),
        ...region.map((n) => (n * textures.get(key).width) / 16),
        0,
        0,
        1,
        1
      );
      ctx.restore();
      if (!dust && light < 1) {
        ctx.fillStyle = "rgba(0,0,0," + (1 - light) + ")";
        ctx.fill();
      }
      return true;
    }
    let a = 0.58,
      b = 0.49,
      zoom = 1,
      drag,
      frame = 0,
      model,
      guide,
      knot,
      hits = [];
    function shade(hex, factor) {
      const key = hex + ":" + factor;
      if (!colors.has(key))
        colors.set(
          key,
          "rgb(" +
            hex
              .match(/../g)
              .map((x) => Math.round(parseInt(x, 16) * factor))
              .join(",") +
            ")"
        );
      return colors.get(key);
    }
    function request() {
      if (!frame) frame = requestAnimationFrame(draw);
    }
    function draw() {
      frame = 0;
      if (!guide) return;
      const width = canvas.clientWidth,
        height = canvas.clientHeight,
        ratio = Math.min(2, devicePixelRatio);
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.scale(ratio, ratio);
      const sa = Math.sin(a),
        ca = Math.cos(a),
        sb = Math.sin(b),
        cb = Math.cos(b);
      const [w, h, d] = model.size;
      const [ox, oy, oz] = guide.offset;
      const X = (x, z) => x * ca - z * sa,
        Y = (x, y, z) => (x * sa + z * ca) * sb - y * cb;
      const cx = w / 2,
        cy = h / 2,
        cz = d / 2;
      const scale =
        zoom *
        Math.min(
          (width - 42) / (w * Math.abs(ca) + d * Math.abs(sa) + 2),
          (height - 104) / ((w * Math.abs(sa) + d * Math.abs(ca)) * sb + h * cb + 2)
        );
      const project = ([x, y, z]) => [
        width / 2 + scale * X(x - cx, z - cz),
        height / 2 + scale * Y(x - cx, y - cy, z - cz),
      ];
      function line(from, to, color, wide = 1) {
        ctx.beginPath();
        ctx.moveTo(...project(from));
        ctx.lineTo(...project(to));
        ctx.lineWidth = wide;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
      for (let x = -32; x <= w + 32; x++)
        line([x, 0, -32], [x, 0, d + 32], x % 5 ? "#91cfed15" : "#91cfed26");
      for (let z = -32; z <= d + 32; z++)
        line([-32, 0, z], [w + 32, 0, z], z % 5 ? "#91cfed15" : "#91cfed26");
      ctx.setLineDash([4, 4]);
      for (const x of [0, w]) line([x, 0, 0], [x, 0, d], "#7ffbdd99", 1.3);
      for (const z of [0, d]) line([0, 0, z], [w, 0, z], "#7ffbdd99", 1.3);
      ctx.setLineDash([]);
      ctx.lineJoin = "round";
      const boxes = model.boxes.filter((box) => HC.visible(box.layer, guide));
      const anchor = {
        x: 0.1 - ox,
        y: (knot ? 0.3 : 0) - oy,
        z: 0.1 - oz,
        w: 0.8,
        h: knot ? 0.4 : 0.28,
        d: 0.8,
        swatch: knot ? "e3b478" : HC.paint(guide.dye + "_wool"),
        layer: -1,
      };
      boxes.push(anchor);
      const depth = (o) =>
        (sa * (o.x + o.w / 2) + ca * (o.z + o.d / 2)) * cb + (o.y + o.h / 2) * sb;
      boxes.sort((u, v) => depth(u) - depth(v));
      hits = [];
      for (const o of boxes) {
        const x = o.x + (sa > 0 ? o.w : 0),
          xx = o.x + (sa > 0 ? 0 : o.w),
          z = o.z + (ca > 0 ? o.d : 0),
          zz = o.z + (ca > 0 ? 0 : o.d);
        const y = o.y,
          t = y + o.h;
        const near = project([x, t, z]),
          left = project([xx, t, z]),
          right = project([x, t, zz]),
          far = project([xx, t, zz]);
        const low = project([x, y, z]),
          l = project([xx, y, z]),
          r = project([x, y, zz]);
        if (
          Math.max(near[0], left[0], right[0], far[0]) < 0 ||
          Math.min(near[0], left[0], right[0], far[0]) > width ||
          low[1] < 0 ||
          far[1] > height
        )
          continue;
        function polygon(points, light, side) {
          ctx.beginPath();
          ctx.moveTo(...points[0]);
          for (let i = 1; i < 4; i++) ctx.lineTo(...points[i]);
          ctx.closePath();
          ctx.globalAlpha = (o.opacity ?? 100) / 100;
          if (!o.type || !texture(o, side, points, light)) {
            ctx.fillStyle = shade(o.swatch, light);
            ctx.fill();
          }
          if (o.type?.name !== "redstone_wire") {
            ctx.strokeStyle = "#07122261";
            ctx.lineWidth = clamp(scale * 0.034, 0.45, 1.6);
            ctx.stroke();
          }
        }
        const same = sa > 0 === ca > 0;
        polygon(
          same ? [near, left, l, low] : [left, near, low, l],
          0.89,
          ca > 0 ? "south" : "north"
        );
        polygon(
          same ? [right, near, low, r] : [near, right, r, low],
          0.69,
          sa > 0 ? "east" : "west"
        );
        const top =
          sa > 0
            ? ca > 0
              ? [left, near, right, far]
              : [far, right, near, left]
            : ca > 0
              ? [near, left, far, right]
              : [right, far, left, near];
        polygon(top, 1.11, "up");
        ctx.globalAlpha = 1;
        hits.push({ points: [far, left, l, low, r, right], layer: o.layer });
      }
      // Camera-relative axes stay legible at any zoom level.
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.font = "bold 10px system-ui";
      for (const [label, x, y, c] of [
        ["X", ca, sa * sb, "#ff8b8b"],
        ["Z", -sa, ca * sb, "#74bcff"],
        ["Y", 0, -cb, "#73eac4"],
      ]) {
        ctx.beginPath();
        ctx.moveTo(48, height - 42);
        ctx.lineTo(48 + x * 24, height - 42 + y * 24);
        ctx.strokeStyle = c;
        ctx.stroke();
        ctx.fillStyle = c;
        ctx.fillText(label, 44 + x * 35, height - 39 + y * 35);
      }
    }
    canvas.onpointerdown = (e) => {
      if (e.button !== 0) return;
      drag = [e.clientX, e.clientY, a, b];
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove = (e) => {
      if (!drag) return;
      a = drag[2] - (e.clientX - drag[0]) * 0.009;
      b = clamp(drag[3] + (e.clientY - drag[1]) * 0.008, 0.08, 1.49);
      request();
    };
    canvas.onlostpointercapture = () => (drag = null);
    canvas.oncontextmenu = (e) => {
      e.preventDefault();
      const { left, top } = canvas.getBoundingClientRect();
      const x = e.clientX - left,
        y = e.clientY - top;
      for (let k = hits.length - 1; k >= 0; k--) {
        const { layer, points } = hits[k];
        let inside = false;
        for (let i = 0, j = 5; i < 6; j = i++) {
          const [u, v] = points[i],
            [p, q] = points[j];
          if (v > y !== q > y && x < ((p - u) * (y - v)) / (q - v) + u) inside = !inside;
        }
        if (inside) {
          if (layer >= 0) select(layer);
          break;
        }
      }
    };
    const magnify = (f) => {
      zoom = clamp(zoom * f, 0.18, 6);
      request();
    };
    canvas.onwheel = (e) => {
      e.preventDefault();
      magnify(Math.exp(-e.deltaY * 0.0015));
    };
    new ResizeObserver(request).observe(canvas);
    return {
      magnify,
      reset() {
        a = 0.58;
        b = 0.49;
        zoom = 1;
        request();
      },
      display(g, host, images) {
        if (art !== images) {
          art = images;
          textures.clear();
        }
        const detailed = g.style === "print" || g.style === "full" || g.style === "atlas";
        if (g.smart) {
          const { groups, size } = HC.smartGuide.groups(g);
          model = {
            size,
            detailed,
            turn: g.turn,
            boxes: groups.flatMap((group) => {
              const role = HC.smartGuide.role(group, g.cursor, g.confirmed, g.smart);
              if (!role || (g.previewItem && (group.kind === "edge" || group.kind === "warn")))
                return [];
              if (role === "texture")
                return group.boxes
                  .filter((b) => !g.previewItem || g.plan.focus[b.layer] === g.previewItem)
                  .map((b) => ({ ...b, layer: group.step }));
              const [swatch, opacity] = g.smart.colors[role];
              return group.boxes.map((b) => ({
                ...b,
                type: null,
                layer: group.step,
                swatch: swatch.slice(1),
                opacity,
              }));
            }),
          };
        } else if (
          !guide ||
          guide.smart ||
          guide.scene !== g.scene ||
          model.turn !== g.turn ||
          model.detailed !== detailed
        )
          model = { ...HC.plan(g.scene, g.turn, detailed), turn: g.turn, detailed };
        guide = g;
        knot = host === "leash_knot";
        request();
        return model;
      },
    };
  };
})();
