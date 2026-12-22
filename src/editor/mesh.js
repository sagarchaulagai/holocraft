// Convert the pack renderer's indexed poly_mesh quads to a GPU vertex buffer.
// Bedrock uses -X east, a block-centred origin on X/Z and bottom-up UVs.
(() => {
  "use strict";
  const point = ([x, y, z]) => [0.5 - x / 16, y / 16, 0.5 + z / 16];
  // Close the 5% inset between full blocks without flattening thin faces
  // (dust, lichen, torches) into the surface supporting them.
  const nearCell = (n) =>
    Math.abs(Math.abs(n - Math.round(n)) - 0.025) < 0.00001 ? Math.round(n) : n;
  async function previewMesh(guide, art, prepared) {
    const overlay = guide.smart ? HC.stepMesh(guide) : null;
    const { turn, scene } = guide;
    const { passes, mapped } = await HC.print.compile(
      { ...guide, offset: [0, 0, 0] },
      false,
      !!guide.smart || !HC.largeBuild(scene),
      art ?? new Map(),
      prepared
    );
    const paths = [...passes.keys()].filter(Boolean);
    if (!paths.length) paths.push("anchor");
    const tiles = HC.previewTiles(paths);
    const image = passes.has("")
      ? await createImageBitmap(new Blob([await mapped.png()], { type: "image/png" }))
      : null;
    const stride = 10;
    let count = 6;
    for (const parts of passes.values()) for (const part of parts) count += part.faces;
    const vertices = new Float32Array((count * 6 + (overlay?.anchor ?? 0)) * stride);
    const [w, h, d] = scene.size;
    const size = turn % 2 ? [d, h, w] : [w, h, d];
    const occupied = new Set();
    const hash = (x, y, z) => x + 256 * (y + 256 * z);
    for (const { x, y, z, type } of scene.blocks) {
      if (
        /glass|water|flower|torch|rail|wire|repeater|comparator|brewing_stand|lever|lichen|lantern|fence|door|button|vine|ladder/.test(
          type.name
        )
      )
        continue;
      const [u, v] = [
        [x, z],
        [d - 1 - z, x],
        [w - 1 - x, d - 1 - z],
        [z, w - 1 - x],
      ][turn];
      occupied.add(hash(u, y, v));
    }
    // Sample the three neighbouring voxels outside a corner for contact shading.
    function occlusion(pos, n) {
      const plane = n.findIndex((v) => Math.abs(v) > 0.99);
      if (plane < 0 || !pos.every(Number.isInteger)) return 1;
      const u = (plane + 1) % 3,
        v = (plane + 2) % 3;
      const cell = pos.slice();
      if (n[plane] < 0) cell[plane]--;
      let count = 0;
      for (let a = 0; a <= 1; a++)
        for (let b = 0; b <= 1; b++) {
          cell[u] = pos[u] - a;
          cell[v] = pos[v] - b;
          if (occupied.has(hash(...cell))) count++;
        }
      return 1 - Math.min(count, 3) * 0.105;
    }
    let offset = 0;
    function quad(points, uvs, n, layer, tile, glow) {
      const shades = points.map((p) => occlusion(p, n));
      const region = tiles.regions[tile];
      for (const j of [0, 1, 2, 0, 2, 3]) {
        const p = points[j],
          uv = uvs[j];
        const u = region ? region[0] + region[2] * Math.min(0.999, Math.max(0.001, uv[0])) : uv[0];
        const v = region
          ? region[1] + region[3] * Math.min(0.999, Math.max(0.001, 1 - uv[1]))
          : 1 - uv[1];
        vertices.set(
          [p[0], p[1], p[2], u, v, n[0], n[1], n[2], layer, glow ? 1.5 : shades[j]],
          offset
        );
        offset += stride;
      }
    }
    const ranges = [];
    for (const [path, parts] of passes) {
      const tile = paths.indexOf(path);
      const glow = /lantern|glowstone|shroomlight|\/torch_on$|soul_torch/.test(path);
      // Installed animated tiles use just the first frame of a vertical strip.
      const frames = /water_(flow|still)$|lava_still$|fire_0$/.test(path)
        ? 32
        : /lava_flow$/.test(path)
          ? 16
          : 1;
      for (const { y, step, focus, poly_mesh: mesh } of parts) {
        const start = offset / stride;
        const uvs = frames === 1 ? mesh.uvs : mesh.uvs.map(([u, v]) => [u, 1 - (1 - v) * frames]);
        const positions = mesh.positions.map((p) => point(p).map(nearCell));
        for (const face of mesh.polys) {
          const [nx, ny, nz] = mesh.normals[face[0][1]];
          quad(
            face.map((r) => positions[r[0]]),
            face.map((r) => uvs[r[2]]),
            [-nx, ny, nz],
            step ?? y,
            tile,
            glow
          );
        }
        ranges.push({
          start,
          count: offset / stride - start,
          kind: "texture",
          layer: step ?? y,
          step,
          focus,
          atlas: !path,
          glass: path.includes("glass"),
        });
      }
    }
    if (overlay) {
      for (const r of overlay.ranges) ranges.push({ ...r, start: r.start + offset / stride });
      vertices.set(overlay.vertices.subarray(0, overlay.anchor * stride), offset);
      offset += overlay.anchor * stride;
    }
    const anchor = offset / stride;
    for (let i = 0; i < 3; i++)
      for (const sign of [-1, 1]) {
        const n = [0, 0, 0];
        n[i] = sign;
        const points = [
          [0, 0],
          [0, 1],
          [1, 1],
          [1, 0],
        ].map(([a, b]) => {
          const p = [0, 0, 0];
          p[i] = sign > 0 ? 1 : 0;
          p[(i + 1) % 3] = a;
          p[(i + 2) % 3] = b;
          return p;
        });
        quad(
          points,
          [
            [0, 0],
            [0, 1],
            [1, 1],
            [1, 0],
          ],
          n,
          -1,
          0,
          false
        );
      }
    return { smart: !!overlay, size, vertices, ranges, tiles, image, anchor, stride };
  }
  // Keep the palette and neighbor-dependent shapes in the preview worker.
  // Subsequent requests need only a view mode and layer number.
  function layerRenderer(guide, art = new Map()) {
    const prepared = HC.print.prepare(guide, art);
    return async (mode, layer) => previewMesh({ ...guide, mode, layer }, art, await prepared);
  }
  Object.assign(HC, { previewMesh, layerRenderer });
})();
