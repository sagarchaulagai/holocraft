// A selector can live in the first build or a standalone overlay.
// Each linked pack keeps its own models and texture sheets.
(() => {
  "use strict";
  const { need } = HC,
    MB = 1024 ** 2;
  const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
  const decode = (bytes) => new TextDecoder().decode(bytes);
  function directory(files) {
    return {
      files,
      async read(path) {
        const file = files.get(path);
        need(file && file.size <= 32 * MB, "Missing or oversized pack entry.");
        return new Uint8Array(await file.arrayBuffer());
      },
    };
  }
  // The browser only grants access to files chosen by the user. Keep each
  // installation separate, ignore unrelated folders and read manifests first.
  async function scanInstalled(files) {
    const folders = new Map();
    for (const file of files) {
      const [, folder, ...rest] = file.webkitRelativePath.split("/");
      const path = rest.join("/").toLowerCase();
      if (!folder || !path) continue;
      if (!folders.has(folder)) folders.set(folder, new Map());
      folders.get(folder).set(path, file);
    }
    const found = [];
    for (const entries of folders.values()) {
      if (
        !entries.has("entity/cushion.entity.json") ||
        !entries.has("manifest.json") ||
        ![...entries.keys()].some((p) => /^models\/entity\/hc_[a-f0-9]{8}_hp\.geo\.json$/.test(p))
      )
        continue;
      const archive = directory(entries);
      try {
        const { header } = JSON.parse(decode(await archive.read("manifest.json")));
        if (!header.description.startsWith("HoloCraft") || !uuid.test(header.uuid)) continue;
        const key = "hc_" + header.uuid.slice(0, 8);
        if (
          !entries.has("animation_controllers/" + key + "_guide0.validation.json") ||
          (entries.has("animation_controllers/" + key + "_guide1.validation.json") &&
            !entries.has("primary.txt"))
        )
          continue;
        found.push({ name: header.name, archive });
      } catch {
        /* A broken installation must not prevent listing the others. */
      }
    }
    return found.sort((a, b) => a.name.localeCompare(b.name));
  }
  // A new build can host the picker itself. Existing packs can also use
  // the standalone overlay, without re-exporting any provider.
  async function selectorResources(inputs, primary = null, originals = []) {
    const count = inputs.length + (primary ? 1 : 0);
    need(count >= 2 && count <= 4, "Select two to four separate HoloCraft packs.");
    if (primary)
      need(
        primary.guides.length === 1 && canSwitch(primary),
        "Use one red cushion, the default renderer and HUD + item controls to link packs."
      );
    const guides = [],
      keys = new Set();
    if (primary)
      guides.push({
        ...primary.guides[0],
        label: "HC1",
        scene: { ...primary.guides[0].scene, name: primary.title.trim() },
      });
    for (const [i, input] of inputs.entries()) {
      try {
        const g = await HC.readGuide(input, guides.length + 1, true);
        const { key, uuid: id, version } = g.link;
        need(
          typeof id === "string" &&
            uuid.test(id) &&
            "hc_" + id.slice(0, 8) === key &&
            Array.isArray(version) &&
            version.length === 3 &&
            version.every((n) => Number.isSafeInteger(n) && n >= 0),
          "Pack ID or version does not match the exported guide."
        );
        need(!keys.has(key), "Select each installation only once.");
        keys.add(key);
        // When compiling new separate packs, preserve source orientation,
        // placement rules and materials for the shared Smart Build receiver.
        const original = originals[i];
        if (primary?.smart && original) g.smartSource = original;
        guides.push(g);
      } catch (e) {
        throw new Error("Pack " + (i + 1) + ". " + e.message);
      }
    }
    const files = await HC.resources({
      title: "HoloCraft Pack Selector",
      host: "cushion",
      hud: true,
      items: true,
      ...primary,
      guides,
      library: true,
    });
    const manifest = files["manifest.json"],
      providers = guides.filter((g) => g.link);
    manifest.dependencies = providers.map(({ link: { uuid, version } }) => ({ uuid, version }));
    if (primary)
      files["PRIMARY.txt"] = new TextEncoder().encode(HC.materialText(HC.materials([guides[0]])));
    // Older exports used unique filenames for overrides of the same two
    // vanilla player controllers. Shadow those definitions by exact path.
    for (const key of keys) {
      files["render_controllers/" + key + ".player.render_controllers.json"] = {
        format_version: "1.10.0",
        render_controllers: {},
      };
      files["animation_controllers/" + key + ".player.animation_controllers.json"] = {
        format_version: "1.10.0",
        animation_controllers: {},
      };
    }
    return files;
  }
  const canSwitch = (p) =>
    p.host === "cushion" &&
    p.hud &&
    p.items &&
    p.guides.every((g) => g.dye === "red" && g.style === "print");
  const packName = (name) =>
    (name
      .trim()
      .replace(/(?:\.holocraft)?\.mcpack$|\.holocraft$/i, "")
      .replace(/[^\p{L}\p{N}_-]+/gu, "-") || "HoloCraft") + ".holocraft.mcpack";

  // The first file holds one model and the shared controls. The rest are
  // ordinary standalone providers with their own IDs and artwork.
  async function switchablePacks(project, inputs = []) {
    const { guides } = project;
    need(canSwitch(project), "Select red cushions, the default renderer and HUD + item controls.");
    need(
      guides.length + inputs.length >= 2 && guides.length + inputs.length <= 4,
      "Choose two to four builds in total."
    );
    const outputs = [],
      used = new Set();
    for (const [i, g] of guides.entries()) {
      const base = (guides.length === 1 ? project.title : g.scene.name).trim().slice(0, 48);
      let title = base;
      for (let n = 2; used.has(packName(title).toLowerCase()); n++)
        title = base.slice(0, 43) + "-" + n;
      const name = packName(title);
      used.add(name.toLowerCase());
      outputs.push({ name, title });
      if (i) outputs[i].bytes = await HC.build({ ...project, title, guides: [g] });
    }
    const providers = [...outputs.slice(1).map((o) => o.bytes), ...inputs];
    outputs[0].bytes = await HC.zip(
      await selectorResources(
        providers,
        { ...project, title: outputs[0].title, guides: [guides[0]] },
        guides.slice(1)
      )
    );
    return outputs;
  }
  Object.assign(HC, {
    scanInstalled,
    selectorResources,
    canSwitch,
    packName,
    switchablePacks,
    makeSelector: async (inputs) => HC.zip(await selectorResources(inputs)),
  });
})();
