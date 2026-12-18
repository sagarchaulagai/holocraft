// Keep the position buffer resident while scrubbing the timeline.
(() => {
  "use strict";
  HC.stepMesh = (g) => {
    const { groups, size } = HC.smartGuide.groups(g);
    const ranges = [],
      stride = 10,
      count = groups.reduce((n, r) => n + r.boxes.length, 0);
    const vertices = new Float32Array((count + 1) * 36 * stride);
    let offset = 0;
    function box({ x, y, z, w, h, d }, step) {
      const start = [x, y, z],
        length = [w, h, d];
      const padding = step < 0 ? 0 : 0.023;
      for (let axis = 0; axis < 3; axis++)
        for (const sign of [-1, 1]) {
          const n = [0, 0, 0];
          n[axis] = sign;
          for (const j of [0, 1, 3, 0, 3, 2]) {
            const p = [0, 0, 0];
            p[axis] = sign > 0 ? 1 : 0;
            p[(axis + 1) % 3] = j & 1;
            p[(axis + 2) % 3] = j >> 1;
            for (let k = 0; k < 3; k++)
              p[k] = start[k] + length[k] * (padding + p[k] * (1 - 2 * padding));
            vertices.set([...p, j & 1, j >> 1, ...n, step, 1], offset);
            offset += stride;
          }
        }
    }
    for (const { kind, step, end, boxes } of groups) {
      const start = offset / stride;
      for (const b of boxes) box(b, step);
      ranges.push({ kind, step, end, start, count: offset / stride - start, layer: step });
    }
    const anchor = offset / stride;
    box({ x: 0, y: 0, z: 0, w: 1, h: 1, d: 1 }, -1);
    return {
      vertices,
      anchor,
      ranges,
      stride,
      size,
      smart: true,
      tiles: { size: 1, data: new Uint8Array([255, 255, 255, 255]) },
    };
  };
})();
