// All coordinates refer to blueprint cells. Y=0 is an assumed walkable plane.
(() => {
  "use strict";
  const { pos, dirs, sides, add, distance, fragile, facing } = HC.smartMath;
  const horizontal = sides.map((n) => dirs[n]);
  const diagonals = [
    [1, 0, 1],
    [-1, 0, 1],
    [1, 0, -1],
    [-1, 0, -1],
  ];
  function smartAccess({ blocks, at, warn, missing }, steps, owner, material, itemAt, blocked) {
    const placed = new Set(),
      temp = new Map(),
      supports = [];
    const solid = (p) =>
      p[1] < 0 || temp.has(p.join()) || (placed.has(at(p)) && !fragile(blocks[at(p)].type.name));
    const empty = (p) =>
      p[1] >= 0 && !placed.has(at(p)) && (material === "scaffolding" || !temp.has(p.join()));
    const walk = (p) => empty(p) && empty(add(p, dirs.up)) && solid(add(p, dirs.down));
    // Check a whole column before adding anything. Never fill a permanent cell.
    function column(p) {
      const cells = [];
      for (let q = p; q[1] >= 0; q = add(q, dirs.down)) {
        if (temp.has(q.join())) return { cells, base: temp.get(q.join()) };
        if (solid(q)) break;
        if (at(q) !== undefined) return null;
        cells.push(q);
      }
      return { cells };
    }
    function use({ cells, base }, step) {
      for (let link = base; link; link = supports[link.below]) {
        if (link.last >= step) break;
        link.last = step;
      }
      for (const p of cells.slice().reverse()) {
        const block = { p, first: step, last: step, below: base?.id, id: supports.length };
        supports.push(block);
        temp.set(p.join(), block);
        base = block;
      }
    }
    function route(from, to) {
      if (!from) return [to];
      if (!walk(from)) return [];
      const nodes = [{ p: from, parent: -1 }],
        seen = new Set([from.join()]);
      for (let i = 0; i < nodes.length && i < 128; i++) {
        const { p } = nodes[i];
        if (p.join() === to.join()) {
          const path = [];
          for (let j = i; j >= 0; j = nodes[j].parent) path.push(nodes[j].p);
          return path.reverse();
        }
        for (const dir of horizontal)
          for (const dy of [0, 1, -1]) {
            const q = add(add(p, dir), dirs.up, dy),
              k = q.join();
            if (
              seen.has(k) ||
              !walk(q) ||
              (dy > 0 && !empty(add(p, dirs.up, 2))) ||
              (dy < 0 && !empty(add(q, dirs.up, 2)))
            )
              continue;
            nodes.push({ p: q, parent: i });
            seen.add(k);
            break;
          }
      }
      return [];
    }
    function stand(p, type, prev, number) {
      let best,
        low = Infinity;
      const front = dirs[facing(type)];
      for (const d of [...horizontal, ...diagonals])
        for (const r of [1, 2])
          for (const dy of [0, -1, -2, 1]) {
            const q = add(add(p, d, r), dirs.up, dy),
              head = add(q, dirs.up);
            if (
              q[1] < 0 ||
              owner[at(q)] === number ||
              owner[at(head)] === number ||
              !empty(q) ||
              !empty(head)
            )
              continue;
            if (r === 2 && (diagonals.includes(d) || !empty(add(p, d)))) continue;
            if (
              diagonals.includes(d) &&
              !empty(add(p, [d[0], 0, 0])) &&
              !empty(add(p, [0, 0, d[2]]))
            )
              continue;
            const base = column(add(q, dirs.down));
            if (!base) continue;
            const nearby = diagonals.reduce(
              (count, delta) => count + (at(add(q, delta)) !== undefined),
              0
            );
            const score =
              base.cells.length * 5 +
              Math.abs(dy) * 0.6 +
              r +
              (prev ? distance(prev, q) * 0.4 : 0) -
              nearby * 0.34 -
              (front === d && /piston|observer|dispenser|dropper|furnace/.test(type.name)
                ? 1.5
                : 0);
            if (score < low) {
              low = score;
              best = { q, base };
            }
          }
      return best;
    }
    let prev = null;
    for (const [number, s] of steps.entries()) {
      s.stands = [];
      s.route = [];
      s.add = [];
      s.remove = [];
      s.keep = [];
      let local;
      for (const i of s.ids) {
        const block = blocks[i],
          p = pos(block);
        // A paired upper half or extended head arrives with its base. Keep
        // its occupied cell, without demanding another stand or click face.
        if (!HC.placement(block.type)) {
          placed.add(i);
          continue;
        }
        const adjacent = Object.values(dirs).map((d) => add(p, d));
        const contact =
          adjacent.find((q) => solid(q) && !temp.has(q.join())) ?? adjacent.find((q) => solid(q));
        // Avoid isolating a material that needs a different, as yet
        // unconfirmed attachment face within this step.
        if (
          contact &&
          owner[at(contact)] === number &&
          itemAt[at(contact)] !== itemAt[i] &&
          !adjacent.some(
            (q) => solid(q) && (owner[at(q)] !== number || itemAt[at(q)] === itemAt[i])
          )
        )
          blocked.add(number + "/" + itemAt[i]);
        if (contact && owner[at(contact)] < number && !s.dependencies.includes(owner[at(contact)]))
          s.dependencies.push(owner[at(contact)]);
        if (!contact && p[1] > 0 && !/water|lava/.test(block.type.name)) {
          const below = column(add(p, dirs.down));
          if (below) use(below, number);
          else warn(i, "No clear support column. Check access before placing.");
        } else if (contact && temp.has(contact.join()))
          use({ cells: [], base: temp.get(contact.join()) }, number);
        if (!local || distance(local, p) > 4.5) {
          const choice = stand(p, block.type, prev, number);
          if (choice) {
            const { q, base } = choice;
            use(base, number);
            const path = !s.stands.length ? route(prev, q) : null;
            if (!s.stands.length) {
              s.route = path;
              const delta = prev ? q.map((n, j) => n - prev[j]) : [0, 0, 0];
              s.move = delta;
            }
            if (prev && path && !path.length) s.checkRoute = true;
            s.stands.push(q);
            local = q;
            prev = q;
          } else if (!local || distance(local, p) > 6) {
            s.checkRoute = true;
            if (!s.noStand) {
              warn(i, "Check reach and leave a way out. No clear standing position found.");
              s.noStand = true;
            }
          }
        }
        if (local) {
          const floor = at(add(local, dirs.down));
          if (owner[floor] === number && itemAt[floor] !== itemAt[i])
            blocked.add(number + "/" + itemAt[i]);
        }
        placed.add(i);
      }
    }
    // Columns used by later routes must remain until the last crossing.
    for (const [i, s] of steps.entries())
      for (const q of [...s.route, ...s.stands]) {
        const base = temp.get(add(q, dirs.down).join());
        if (base && base.last < i) use({ cells: [], base }, i);
      }
    // Never suggest removing support under an attachment or gravity cell
    // whose permanent backing is missing from the import.
    for (const t of supports)
      if (missing.has(t.p.join()))
        for (let base = t; base; base = supports[base.below]) base.retain = true;
    for (const t of supports) {
      steps[t.first].add.push(t.id);
      if (t.retain) steps[t.first].keep.push(t.id);
      else steps[t.last].remove.unshift(t.id);
    }
    let active = 0;
    for (const step of steps) {
      active += step.add.length;
      step.inUse = active;
      active -= step.remove.length;
    }
    return supports;
  }
  HC.smartAccess = smartAccess;
})();
