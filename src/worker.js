// An API call from another origin runs in a blob worker. Resolve its scripts
// against this site's worker URL, just as a directly opened worker would.
importScripts(
  ...[
    "core/structures.js",
    "core/scene.js",
    "render/surfaces.js",
    "render/detail.js",
    "core/archive.js",
    "core/art.js",
    "render/renderer.js",
    "render/data/shapes.js",
    "render/data/geometry.js",
    "render/data/states.js",
    "render/data/blocks.js",
    "render/data/terrain.js",
    "render/hologram.js",
    "render/print.js",
    "render/opacity.js",
    "controls/settings.js",
    "controls/player.js",
    "controls/validation.js",
    "core/materials.js",
    "smart/planner.js",
    "smart/access.js",
    "smart/guide.js",
    "smart/controls.js",
    "smart/pack.js",
    "controls/interface.js",
    "controls/icons.js",
    "controls/hud.js",
    "controls/items.js",
    "pack/library.js",
    "pack/selector.js",
    "pack/pack.js",
  ].map((path) => new URL(path, self.holoCraftWorkerURL || self.location.href).href)
);

// A dedicated preview worker lives for one scene, orientation and texture set.
let preview;
// Transfer the generated buffers without copying large archives back to the editor.
self.onmessage = async ({ data: { op, args } }) => {
  try {
    if (op === "preview") {
      const [mode, layer, guide, art] = args;
      if (!preview) {
        importScripts("editor/tiles.js", "editor/mesh.js");
        preview = HC.layerRenderer(guide, art);
      }
      const value = await preview(mode, layer);
      const transfer = [value.vertices.buffer, value.tiles.data.buffer];
      if (value.image) transfer.push(value.image);
      self.postMessage({ value }, transfer);
      return;
    }
    const value = await HC[op](...args);
    const transfer = [];
    if (op === "convertFile") {
      transfer.push(value.bytes.buffer);
    } else if (op === "switchablePacks") {
      for (const file of value) transfer.push(file.bytes.buffer);
    } else if (value instanceof Uint8Array) {
      transfer.push(value.buffer);
    }
    self.postMessage({ value }, transfer);
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
