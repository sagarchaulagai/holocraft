importScripts(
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
  "pack/pack.js"
);

// Transfer the generated buffers without copying large archives back to the editor.
self.onmessage = async ({ data: { op, args } }) => {
  try {
    const value = await HC[op](...args);
    const transfer = [];
    if (op === "switchablePacks") {
      for (const file of value) transfer.push(file.bytes.buffer);
    } else if (value instanceof Uint8Array) {
      transfer.push(value.buffer);
    }
    self.postMessage({ value }, transfer);
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
