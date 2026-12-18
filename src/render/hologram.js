// Adapt only user-supplied hologram mesh data. Rebuild the guide bones
// from the selected schematic so supported parts follow HoloCraft layers.
(() => {
  "use strict";
  const { need } = HC;
  const invalid = "Invalid hologram mesh. Choose a single structure with normalized UVs.";
  const mismatch =
    "This hologram mesh does not match the occupied cells. Choose the same build and orientation.";
  function vector(a, size, min, max) {
    need(
      Array.isArray(a) &&
        a.length === size &&
        a.every((n) => Number.isFinite(n) && n >= min && n <= max),
      invalid
    );
    return a;
  }
  function compareBlocks(scene, reference) {
    const canonical = (name) =>
      ({
        grass_block: "grass",
        flowing_water: "water",
        bubble_column: "water",
        flowing_lava: "lava",
      })[name] ?? name;
    const blocks = new Map(
      reference.blocks.map((b) => [[b.x, b.y, b.z].join(), canonical(b.type.name)])
    );
    need(blocks.size === scene.blocks.length, mismatch);
    for (const { x, y, z, type } of scene.blocks) {
      const name = HC.print.translate(type, scene.format?.startsWith("Bedrock")).name;
      need(
        canonical(name) === blocks.get([x, y, z].join()),
        "Hologram block mismatch at " + [x, y, z].join(", ") + ". Choose the same schematic."
      );
    }
  }
  function fromHologram(scene, { bones, width, height, data, steps, structure }) {
    if (structure) compareBlocks(scene, structure);
    const layers = [],
      cells = [],
      index = new Map();
    const levels = HC.buildLayers(scene);
    for (const [sourceIndex, block] of scene.blocks.entries()) {
      const { x, y, z } = block;
      const faces = [];
      index.set([x, y, z].join(), { faces, origin: HC.renderer.getGeoSpaceBlockPos([x, y, z]) });
      cells.push({ x, y, z, layer: levels.get(block), sourceIndex, id: layers.length });
      layers.push(new Map([["", faces]]));
    }
    need(Array.isArray(bones), invalid);
    for (const bone of bones) {
      const mesh = bone.poly_mesh;
      if (!mesh) continue;
      const { positions, uvs, normals, polys } = mesh;
      need(
        mesh.normalized_uvs === true && [positions, uvs, normals, polys].every(Array.isArray),
        invalid
      );
      for (const q of polys) {
        need(Array.isArray(q) && q.length === 4, invalid);
        const vertices = q.map((ref) => {
          need(Array.isArray(ref) && ref.length === 3 && ref.every(Number.isSafeInteger), invalid);
          const [p, n, t] = ref;
          need(n === q[0][1], invalid);
          return { pos: vector(positions[p], 3, -1e6, 1e6), uv: vector(uvs[t], 2, 0, 1) };
        });
        // The mesh centers each cell on (-16x, 16y + 8, 16z).
        const center = (i) => vertices.reduce((s, v) => s + v.pos[i], 0) / 64;
        const key = [Math.round(-center(0)), Math.floor(center(1)), Math.round(center(2))].join();
        const cell = index.get(key);
        need(cell, mismatch);
        for (const v of vertices) {
          v.pos = v.pos.map((n, i) => n - cell.origin[i]);
          need(
            v.pos.every((n) => n >= -32 && n <= 48),
            invalid
          );
        }
        cell.faces.push({ normal: vector(normals[q[0][1]], 3, -1, 1), vertices, transparency: 0 });
        need(cell.faces.length <= 12000, invalid);
      }
    }
    need(
      [...index.values()].every((cell) => cell.faces.length),
      mismatch
    );
    const png = (percent = 100) =>
      steps.get(percent) ??
      HC.png(width, height, (x, y) => {
        const p = (y * width + x) * 4;
        return [data[p], data[p + 1], data[p + 2], Math.round((data[p + 3] * percent) / 100)];
      });
    return { cells, layers, mapped: { width, height, png } };
  }
  HC.fromHologram = fromHologram;
})();
