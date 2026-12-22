(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const guideFor = (scene, index) => ({
    ...HC.configure(scene, index),
    style: document.body.dataset.startStyle || "print",
  });
  const project = {
    title: "Pinewood cabin",
    host: "cushion",
    hud: document.body.dataset.hud === "true",
    items: document.body.dataset.items === "true",
    menu: document.body.dataset.fixed === "false" && document.body.dataset.items !== "true",
    guides: [guideFor(HC.example(), 1)],
  };
  let current = project.guides[0],
    busy = false,
    custom = false,
    source = null;
  // Keep the open project when the current navigation item is clicked.
  for (const link of document.querySelectorAll('.topbar a[href="index.html"]'))
    link.onclick = (e) => e.preventDefault();
  const smartPanel = HC.smartPanel(project, () => current, refresh, action, run);
  const viewer = HC.viewer($("view"), (layer) => {
    if (project.smart) return smartPanel.select(layer);
    current.layer = layer;
    current.mode = "slice";
    refresh();
  });
  function message(text = "", error = false) {
    $("status").className = error ? "error" : "";
    $("status").textContent = text;
  }
  const example = () => current.scene.format === "Example";
  const pretty = (d) => d[0].toUpperCase() + d.slice(1).replaceAll("_", " ");
  const count = (n) => n.toLocaleString("en-US");
  // Imported scenes are immutable. Scrubbing only changes the guide's settings.
  const layerCounts = new WeakMap();
  function countsFor(scene) {
    if (!layerCounts.has(scene)) {
      const counts = Array(scene.size[1]).fill(0);
      for (const y of HC.buildLayers(scene).values()) counts[y]++;
      layerCounts.set(scene, counts);
    }
    return layerCounts.get(scene);
  }
  const picker = HC.packPicker(download, project, () => {
    $("multiple").value = "switch";
    refresh();
  });
  const separate = () =>
    project.guides.length > 1 && HC.canSwitch(project) && $("multiple").value === "switch";
  const assignment = (g) =>
    project.host === "cushion" && (project.guides.length === 1 || separate())
      ? pretty(g.dye) + " cushion (no name needed)"
      : project.host === "cushion"
        ? pretty(g.dye) + " cushion · " + g.label
        : "Knot at " + g.site.join(", ");
  const renderControls = HC.controlPanel(project, refresh);

  function refresh() {
    message();
    const g = current,
      { scene } = g;
    renderAppearance();
    const preview = smartPanel.render();
    const { size } = viewer.display(preview, project.host, project.images);
    $("size").textContent = size.join(" × ");
    const counts = countsFor(scene);
    $("count").textContent = count(counts.reduce((n, c, y) => n + (HC.visible(y, g) ? c : 0), 0));
    if (project.smart && g.plan) {
      const ids = g.plan.steps[g.cursor].ids;
      $("count").textContent = count(
        g.previewItem ? ids.filter((i) => g.plan.focus[i] === g.previewItem).length : ids.length
      );
    }
    $("source").textContent = scene.name;
    $("source").title = scene.name;
    $("kind").textContent = scene.format;
    const split = separate();
    $("multiLabel").hidden = project.guides.length < 2 || !HC.canSwitch(project);
    $("titleLabel").hidden = split;
    $("exportLabel").textContent = split
      ? "Export " + project.guides.length + " separate packs"
      : "Export pack";
    $("hint").hidden = example();
    $("hint").textContent = example()
      ? "Drop .litematic or .mcstructure files to replace the example."
      : project.guides.length +
        " of 4 structures · " +
        count(project.guides.reduce((n, x) => n + x.scene.blocks.length, 0)) +
        " of " +
        count(HC.MAX_BLOCKS) +
        " blocks" +
        (HC.largeBuild(scene) && !project.smart
          ? project.items || project.menu
            ? ". Large build mode includes all layers in the pack."
            : ". Large build. Fixed placement exports only the visible layers."
          : "") +
        (split
          ? ". Activate " +
            project.guides[0].scene.name +
            " above the others. Switch with F10 or Tools."
          : project.guides.length > 1 && project.host === "cushion"
            ? ". Each guide needs a named cushion."
            : "");
    $("assignment").textContent = assignment(g);
    $("seat").hidden = project.host !== "cushion";
    $("knot").hidden = !$("seat").hidden;
    $("label").closest("label").hidden = project.guides.length === 1 || split;
    const first = counts.findIndex(Boolean),
      last = counts.findLastIndex(Boolean);
    $("layer").min = first + 1;
    $("layer").max = last + 1;
    $("layer").disabled = first === last;
    $("layer").value = g.layer + 1;
    $("level").textContent =
      g.mode === "all" ? "Y " + (first + 1) + "–" + (last + 1) : g.layer + 1 + " / " + (last + 1);
    $("layer").parentElement.hidden = g.mode === "all";
    $("prevLayer").disabled = g.layer <= first;
    $("nextLayer").disabled = g.layer >= last;
    $("seat").style.setProperty("--dye", "#" + HC.paint(g.dye + "_wool"));
    renderControls(split || picker.count > 0);
    if (project.smart)
      $("controlInfo").textContent = "Leather browses steps. Paper confirms. Coal switches modes.";
    $("title").value = project.title;
    for (const id of ["dye", "label", "turn"]) $(id).value = g[id];
    $("rotation").textContent = $("turn").selectedOptions[0].textContent;
    for (const id of ["site", "offset"])
      Array.from($(id).querySelectorAll("input"), (el, i) => {
        if (document.activeElement !== el) el.value = g[id][i];
      });
    for (const id of ["mode", "host"])
      for (const button of $(id).children)
        button.setAttribute(
          "aria-pressed",
          button.dataset.val === (id === "host" ? project.host : g.mode)
        );
    $("guides").replaceChildren();
    if (!example())
      for (const item of project.guides) {
        const row = document.createElement("div"),
          button = document.createElement("button"),
          remove = document.createElement("button");
        button.textContent = item.scene.name;
        button.title = assignment(item);
        button.setAttribute("aria-pressed", item === current);
        button.onclick = () => {
          current = item;
          viewer.reset();
          refresh();
        };
        remove.textContent = "×";
        remove.setAttribute("aria-label", "Remove " + item.scene.name);
        remove.onclick = () => {
          project.guides = project.guides.filter((x) => x !== item);
          if (!project.guides.length) {
            current = guideFor(HC.example(), 1);
            project.guides = [current];
            project.title = current.scene.name;
          } else if (item === current) current = project.guides[0];
          action("Updating preview…", guidesChanged);
        };
        row.append(button, remove);
        $("guides").append(row);
      }
  }
  for (const dye of HC.dyes) $("dye").add(new Option(pretty(dye), dye));
  for (const id of ["site", "offset"])
    for (const [i, axis] of ["X", "Y", "Z"].entries()) {
      const label = document.createElement("label"),
        span = document.createElement("span"),
        input = document.createElement("input");
      span.textContent = axis;
      input.type = "number";
      input.setAttribute("aria-label", id + " " + axis);
      if (id === "offset") {
        input.min = -64;
        input.max = 64;
      }
      input.oninput = () => {
        current[id][i] = input.valueAsNumber;
        message();
        if (Number.isFinite(current[id][i])) refresh();
      };
      input.onblur = () => {
        if (!Number.isFinite(current[id][i])) {
          current[id][i] = 0;
          input.value = 0;
          refresh();
        }
      };
      label.append(span, input);
      $(id).append(label);
    }
  for (const id of ["mode", "host"])
    for (const button of $(id).children)
      button.onclick = () => {
        (id === "host" ? project : current)[id] = button.dataset.val;
        refresh();
      };
  $("label").oninput = (e) => {
    current.label = e.target.value;
    $("assignment").textContent = assignment(current);
    message();
  };
  $("title").oninput = (e) => {
    project.title = e.target.value;
    message();
  };
  for (const id of ["dye", "turn"])
    $(id).onchange = (e) => {
      current[id] = id === "turn" ? +e.target.value : e.target.value;
      refresh();
    };
  $("layer").oninput = (e) => {
    if (current.mode === "all") current.mode = "slice";
    let layer = +e.target.value - 1;
    if (HC.largeBuild(current.scene)) {
      const counts = countsFor(current.scene);
      const direction = layer < current.layer ? -1 : 1;
      while (!counts[layer] && layer >= 0 && layer < counts.length) layer += direction;
      if (!counts[layer]) layer = current.layer;
    }
    current.layer = layer;
    refresh();
  };
  $("reset").onclick = viewer.reset;
  $("grid").onclick = () => $("grid").setAttribute("aria-pressed", viewer.toggle?.("grid") ?? true);
  $("anchor").onchange = () => viewer.toggle?.("anchor");
  document.addEventListener("hc-theme", () => viewer.request?.());
  function expand() {
    const active = document.body.classList.toggle("expanded");
    HC.icon($("expand"), active ? "shrink" : "expand");
    $("expand").title = active ? "Exit expanded preview" : "Expand preview";
    $("expand").setAttribute("aria-label", $("expand").title);
  }
  $("expand").onclick = expand;
  document.addEventListener("keydown", (e) => {
    if (
      e.key === "Escape" &&
      document.body.classList.contains("expanded") &&
      !document.querySelector("dialog[open]")
    )
      expand();
  });
  for (const [id, n] of [
    ["prevLayer", -1],
    ["nextLayer", 1],
  ])
    $(id).onclick = () => {
      $("layer").stepUp(n);
      $("layer").dispatchEvent(new Event("input"));
    };
  for (const panel of document.querySelectorAll("aside details"))
    panel.ontoggle = () => {
      if (panel.open) panel.scrollIntoView({ block: "nearest" });
    };
  $("zoomIn").onclick = () => viewer.magnify(1.2);
  $("zoomOut").onclick = () => viewer.magnify(1 / 1.2);
  $("materials").onclick = () => {
    $("list").hidden = false;
    const raw = new Map();
    for (const [
      {
        type: { name },
      },
      y,
    ] of HC.buildLayers(current.scene))
      if (HC.visible(y, current)) raw.set(name, (raw.get(name) || 0) + 1);
    const modes = project.smart
      ? ["Full build", "Step", "Upcoming", "Remaining", "Supports"]
      : ["Full build", "Visible layers", "Block IDs"];
    function show(mode) {
      $("heading").textContent = !project.smart && mode === 2 ? "Visible blocks" : "Materials";
      const tabs = document.createElement("section");
      tabs.className = "choices";
      modes.forEach((name, i) => {
        const button = document.createElement("button");
        button.textContent = name;
        button.setAttribute("aria-pressed", String(mode === i));
        button.onclick = () => show(i);
        tabs.append(button);
      });
      const note = document.createElement("p");
      note.textContent = [
        "All guides combined. Fluids are measured in cells.",
        "Selected guide and visible layers only.",
        "Source cells by block identifier before material grouping.",
      ][mode];
      if (project.smart)
        note.textContent = [
          "All guides. Temporary supports excluded.",
          "Current step only.",
          "Later unconfirmed steps.",
          "All steps you have not confirmed here.",
          "Temporary locations for this guide. Reuse may reduce the quantity.",
        ][mode];
      const rows =
        project.smart && mode
          ? smartPanel.materials(mode)
          : mode === 2
            ? [...raw]
                .map(([id, count]) => ({ id, count, label: pretty(id) }))
                .sort((a, b) => b.count - a.count)
            : HC.materials(mode ? [current] : project.guides, mode === 1);
      $("list").replaceChildren(tabs, note);
      for (const { id, count: n, label, fluid, stacks } of rows) {
        const row = document.createElement("div"),
          tile = document.createElement("i"),
          num = document.createElement("strong");
        tile.style.background = "#" + HC.paint(id);
        num.textContent = count(n) + (fluid ? " cells" : "");
        row.append(tile, label + (stacks ? " (" + stacks + ")" : ""), num);
        $("list").append(row);
      }
    }
    show(0);
    $("dialog").showModal();
  };

  // Direct opening via file:// cannot reliably start a same-origin worker.
  async function run(op, ...args) {
    if (location.protocol === "file:" || typeof Worker === "undefined") return HC[op](...args);
    const worker = new Worker("worker.js");
    try {
      return await new Promise((resolve, reject) => {
        worker.onmessage = ({ data }) =>
          data.error ? reject(new Error(data.error)) : resolve(data.value);
        worker.onerror = () =>
          reject(
            new Error(
              "Could not load the local converter. Reopen index.html or check the site files."
            )
          );
        worker.postMessage({ op, args });
      });
    } finally {
      worker.terminate();
    }
  }
  async function action(status, fn) {
    if (busy) return;
    busy = true;
    message(status);
    document.querySelector(".scroll").inert = true;
    $("export").disabled = true;
    try {
      await fn();
    } catch (e) {
      message(e.message || "Could not convert the file.", true);
    } finally {
      busy = false;
      document.querySelector(".scroll").inert = false;
      updateExport();
    }
  }
  // Both choices use the same geometry. Only the active pack's matched
  // artwork goes into the project shared by the preview and export worker.
  function updateExport() {
    $("export").disabled = busy || (custom && !project.images);
  }
  function renderAppearance() {
    $("printMode").setAttribute("aria-pressed", !custom);
    $("packMode").setAttribute("aria-pressed", custom);
    $("currentStyle").textContent = custom ? "Texture pack" : "In-game";
    $("artActions").hidden = !custom;
    $("clearArt").hidden = !source;
    $("addArt").querySelector("span").textContent = source
      ? "Replace texture pack"
      : "Load texture pack";
    const images = custom && source?.images;
    if (images?.size) project.images = images;
    else delete project.images;
    const info = $("artInfo");
    info.classList.toggle("error", !!(custom && source?.issue));
    if (!custom)
      info.textContent =
        "Minecraft uses your installed textures. The preview uses sample textures.";
    else if (!source)
      info.textContent =
        "Choose a Bedrock .mcpack or .zip to preview its textures and use them in your export.";
    else if (!images && !source.issue) info.textContent = "Matching textures…";
    else if (source.issue) info.textContent = source.name + " · " + source.issue;
    else {
      const n = [...images.keys()].filter((k) => !k.startsWith("#")).length;
      info.textContent =
        source.name +
        " · " +
        (images.has("#hologram")
          ? "Matching model and textures"
          : count(n) + (n === 1 ? " matching texture" : " matching textures"));
    }
    if (project.smart) info.textContent += " Smart Build shows these textures on the current step.";
    updateExport();
  }
  async function matchArt(pack) {
    const images = await HC.print.loadArt(pack.load, project.guides);
    HC.need(images.size, "No matching textures. Choose another pack or structure.");
    // Reject a mismatched model before sending it to the WebGL viewer.
    if (images.has("#hologram")) HC.fromHologram(current.scene, images.get("#hologram"));
    return images;
  }
  async function guidesChanged() {
    try {
      await smartPanel.prepare();
    } catch (e) {
      smartPanel.classic();
      throw e;
    }
    if (source) {
      delete source.images;
      delete source.issue;
      if (custom) {
        try {
          source.images = await matchArt(source);
        } catch (e) {
          source.issue = e.message;
        }
      }
    }
    refresh();
    if (custom && source?.issue) message("Check the texture pack in Appearance.", true);
  }
  $("printMode").onclick = () => {
    custom = false;
    refresh();
  };
  $("packMode").onclick = () => {
    custom = true;
    if (source && !source.images) action("Matching textures…", guidesChanged);
    else refresh();
    $("textureControls").scrollIntoView({ block: "nearest" });
  };
  $("addArt").onclick = () => $("art").click();
  $("art").onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file)
      action("Matching textures…", async () => {
        HC.need(file.size <= 128 * 1024 * 1024, "Texture pack must be at most 128 MiB.");
        const pack = {
          name: file.name,
          load: HC.openArt(new Uint8Array(await file.arrayBuffer())),
        };
        pack.images = await matchArt(pack);
        source = pack;
        custom = true;
        refresh();
      });
  };
  $("clearArt").onclick = () => {
    source = null;
    custom = false;
    refresh();
  };
  function loadFiles(files) {
    if (!files.length) return;
    action("Reading structures…", async () => {
      const replace = example(),
        next = replace ? [] : [...project.guides];
      HC.need(
        next.length + files.length <= 4,
        "Remove a guide first. Each pack can contain four structures."
      );
      for (const f of files) {
        HC.need(f.size <= 16777216, "Choose a structure up to 16 MiB.");
        const scene = await run("parse", f.name, new Uint8Array(await f.arrayBuffer()));
        scene.name = f.name.replace(/\.(mcstructure|litematic)$/i, "") || "Structure";
        let i = 1;
        while (next.some((g) => g.label.toUpperCase() === "HC" + i)) i++;
        const guide = guideFor(scene, i);
        while (next.some((g) => g.site.join() === guide.site.join())) guide.site[0]++;
        next.push(guide);
      }
      HC.checkBlockCount(next.reduce((n, g) => n + g.scene.blocks.length, 0));
      if (replace && project.title === current.scene.name)
        project.title = next[0].scene.name.slice(0, 48);
      current = next[replace ? 0 : project.guides.length];
      project.guides = next;
      viewer.reset();
      await guidesChanged();
      if (next.some((g) => g.scene.overlays))
        message("Secondary blocks omitted. Check the block list.");
    });
  }

  function download(bytes, name) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
  $("multiple").onchange = refresh;
  $("import").onclick = () => $("files").click();
  $("files").onchange = (e) => {
    loadFiles(Array.from(e.target.files));
    e.target.value = "";
  };
  window.ondragover = (e) => {
    e.preventDefault();
    $("drop").hidden = false;
  };
  window.ondragleave = (e) => {
    if (!e.relatedTarget) $("drop").hidden = true;
  };
  window.ondrop = (e) => {
    e.preventDefault();
    $("drop").hidden = true;
    loadFiles(Array.from(e.dataTransfer.files));
  };
  $("export").onclick = () =>
    action("Compiling guide…", async () => {
      HC.need(!custom || project.images, "Load a matching texture pack in Appearance.");
      if (picker.count || separate()) {
        HC.need(
          project.guides.length === 1 || separate(),
          "Choose separate packs or clear the existing links."
        );
        const outputs = picker.count
          ? await HC.switchablePacks(project, await picker.read())
          : await run("switchablePacks", project);
        if (outputs.length === 1) download(outputs[0].bytes, outputs[0].name);
        else picker.show(outputs);
        message(
          "Keep " + outputs[0].title + " above the others. Use F10 or Tools to switch packs."
        );
        return;
      }
      const bytes = await run("build", project);
      download(bytes, HC.packName(project.title));
      const controls = project.hud
        ? "HUD and item controls"
        : project.items
          ? "Item controls only"
          : project.menu
            ? "Pack settings"
            : "Fixed placement without live controls";
      const anchors =
        project.host === "cushion" && project.guides.length > 1
          ? "Name cushions " + project.guides.map((g) => g.label).join(", ") + "."
          : "Open the download in Bedrock.";
      message(controls + ". " + anchors);
    });
  refresh();
})();
