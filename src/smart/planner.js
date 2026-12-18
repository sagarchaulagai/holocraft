// Source indices are stable across structured clones and never include temporary cells.
(() => {
  "use strict";
  const dirs = {
    down: [0, -1, 0],
    up: [0, 1, 0],
    north: [0, 0, -1],
    east: [1, 0, 0],
    south: [0, 0, 1],
    west: [-1, 0, 0],
  };
  const sides = ["north", "east", "south", "west"];
  const pos = (b) => [b.x, b.y, b.z],
    add = (p, d, n = 1) => p.map((x, i) => x + d[i] * n);
  const distance = (a, b) =>
    Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) * 1.6 + Math.abs(a[2] - b[2]);
  const sizes = { small: 8, medium: 18, large: 36 };
  const colors = {
    current: ["#27d674", 90],
    next: ["#408aff", 26],
    done: ["#8895a7", 20],
    support: ["#ffd132", 80],
    attention: ["#ff892e", 95],
    nav: ["#12dce9", 95],
  };
  function preferences(input = {}) {
    const opts = {
      size: "medium",
      material: "scaffolding",
      view: 1,
      completed: false,
      scaffold: true,
      nav: true,
      priority: "material",
      held: true,
      cues: false,
      ...input,
      colors: { ...colors, ...input.colors },
    };
    HC.need(
      Object.hasOwn(sizes, opts.size) && ["balanced", "material", "access"].includes(opts.priority),
      "Choose a step size and a planning preference."
    );
    HC.need(
      /^[a-z0-9_]{1,48}$/.test(opts.material),
      "Use a block ID such as dirt for temporary supports."
    );
    HC.need([0, 1, 2].includes(opts.view), "Select a Smart Build view.");
    for (const id of Object.keys(colors)) {
      const [hex, alpha] = opts.colors[id];
      HC.need(
        /^#[0-9a-f]{6}$/i.test(hex) && Number.isInteger(alpha) && alpha >= 5 && alpha <= 100,
        "Use a valid color and opacity."
      );
    }
    return opts;
  }
  function facing({ name, states: s }) {
    const n = s.facing_direction;
    const order = /piston/.test(name)
      ? ["down", "up", "south", "north", "east", "west"]
      : ["down", "up", "north", "south", "west", "east"];
    return (
      s.facing ??
      s["minecraft:cardinal_direction"] ??
      s["minecraft:facing_direction"] ??
      order[n] ??
      (name.endsWith("_stairs")
        ? ["east", "west", "south", "north"][s.weirdo_direction]
        : undefined)
    );
  }
  const trueBit = (v) => v === 1 || v === true || v === "true";
  const gravity =
    /^(sand|red_sand|gravel|suspicious_sand|suspicious_gravel|dragon_egg|.*anvil|.*concrete_powder)$/;
  const circuits =
    /redstone|repeater|comparator|observer|piston|hopper|dispenser|dropper|lever|button|rail/;
  const floor =
    /rail$|_carpet$|pressure_plate$|redstone_wire|repeater|comparator|flower_pot|sapling$|^carpet$|^brewing_stand$|^tripwire$|^lantern$|_door$|_bed$|^bed$|_sign$|^torch$|_torch$/;
  const fluid = /^(?:flowing_)?(?:water|lava|bubble_column)$/;
  const fragile = (n) =>
    fluid.test(n) ||
    /torch|rail|wire|button|lever|vine|ladder|flower|lichen|repeater|comparator|carpet|door|fence|wall$|lantern|sapling|sign$/.test(
      n
    );
  function graph(scene) {
    const blocks = scene.blocks,
      index = new Map(),
      warnings = [],
      attention = new Set(),
      links = [];
    const missing = new Set();
    const parent = blocks.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const join = (i, j) => {
      if (j !== undefined) parent[find(j)] = find(i);
    };
    const at = (p) => index.get(p.join());
    const warn = (i, text) => {
      warnings.push({ i, text });
      attention.add(i);
    };
    blocks.forEach((b, i) => {
      HC.need(at(pos(b)) === undefined, "Two blocks occupy the same position.");
      index.set(pos(b).join(), i);
    });
    const pairs = HC.detail.pairedChests(blocks);
    for (const [i, b] of blocks.entries()) {
      const p = pos(b),
        { name: n, states: s = {} } = b.type,
        f = facing(b.type),
        dir = dirs[f];
      const bed = /(^|_)bed$/.test(n),
        door =
          n.endsWith("_door") ||
          /^(sunflower|lilac|tall_grass|large_fern|rose_bush|peony|double_plant)$/.test(n);
      const upper = s.half === "upper" || trueBit(s.upper_block_bit);
      if (door || bed) {
        const head = s.part === "head" || trueBit(s.head_piece_bit);
        const d = bed ? (dir ?? dirs[["south", "west", "north", "east"][s.direction]]) : dirs.up;
        const j = d && at(add(p, d, (bed ? head : upper) ? -1 : 1));
        if (blocks[j]?.type.name === n) join(i, j);
        else warn(i, "Check the missing or unresolved second half.");
      }
      if (pairs.has(b) && pairs.get(b)) {
        const mate = pairs.get(b);
        const end = f === "north" || f === "south" ? dirs.east : dirs.south;
        join(i, at(pos(mate)));
        join(i, at(add(pos(mate), end)));
      }
      if (/^(sticky_)?piston$/.test(n) && dir) {
        const j = at(add(p, dir));
        if (/piston_head|arm_collision|ArmCollision/.test(blocks[j]?.type.name)) join(i, j);
      }
      if (
        gravity.test(n) ||
        circuits.test(n) ||
        door ||
        bed ||
        trueBit(s.waterlogged) ||
        /stairs|slab|trapdoor|ladder|_wall$|fence/.test(n) ||
        f
      )
        attention.add(i);
      let support;
      if (s.face === "ceiling" || trueBit(s.hanging) || /^down_/.test(s.lever_direction))
        support = dirs.up;
      else if (s.face === "floor" || /^up_/.test(s.lever_direction)) support = dirs.down;
      else if (s.torch_facing_direction && s.torch_facing_direction !== "top")
        support = dirs[s.torch_facing_direction];
      else if (/wall_torch|wall_sign|ladder|button|lever|wall_banner|tripwire_hook/.test(n))
        support = dir ? dir.map((v) => -v) : dirs[s.lever_direction];
      else if (gravity.test(n) || floor.test(n) || door) support = dirs.down;
      function requireAt(d, mandatory) {
        const q = add(p, d),
          j = at(q);
        if (j !== undefined) {
          links.push([j, i, mandatory]);
          if (mandatory && fragile(blocks[j].type.name) && !door)
            warn(i, "Check whether the attachment face can support this block.");
        } else if (mandatory && q[1] >= 0) {
          missing.add(q.join());
          warn(
            i,
            "Permanent backing missing at " + q.join(", ") + ". Check the world before placement."
          );
        }
      }
      if (support) requireAt(support, true);
      else if (n === "hopper" && dir) requireAt(dir, false);
      else if (n.endsWith("_trapdoor") && dir)
        requireAt(
          dir.map((v) => -v),
          false
        );
      if (fluid.test(n))
        for (const side of ["down", ...sides]) {
          const j = at(add(p, dirs[side]));
          if (j !== undefined && !fluid.test(blocks[j].type.name)) links.push([j, i, false]);
        }
      if (/^(redstone_block|redstone_torch|redstone_wall_torch|lever)$/.test(n))
        for (const d of Object.values(dirs)) {
          const j = at(add(p, d));
          if (j !== undefined && /piston$|observer|dispenser|dropper/.test(blocks[j].type.name))
            links.push([j, i, false]);
        }
    }
    const groups = new Map();
    blocks.forEach((b, i) => {
      const id = find(i);
      if (!groups.has(id))
        groups.set(id, { id, ids: [], deps: new Map(), out: [], point: pos(b), name: b.type.name });
      groups.get(id).ids.push(i);
    });
    for (const g of groups.values()) {
      const rank = (i) => {
        const { name, states: s } = blocks[i].type;
        return +(
          s.half === "upper" ||
          trueBit(s.upper_block_bit) ||
          s.part === "head" ||
          trueBit(s.head_piece_bit) ||
          /piston_head|arm_collision|ArmCollision/.test(name)
        );
      };
      g.ids.sort((a, b) => rank(a) - rank(b));
      const b = blocks[g.ids[0]];
      g.point = pos(b);
      g.name = b.type.name;
      g.item = HC.placement(b.type)?.id ?? g.name;
    }
    for (const [a, b, hard] of links) {
      const before = groups.get(find(a)),
        after = groups.get(find(b));
      if (before !== after) after.deps.set(before, hard || !!after.deps.get(before));
    }
    for (const g of groups.values()) {
      for (const dep of g.deps.keys()) dep.out.push(g);
      g.wait = g.deps.size;
    }
    return { blocks, index, groups, attention, warnings, warn, at, missing };
  }
  function schedule(graph, options, cost) {
    const { groups, blocks, at, warn } = graph,
      placed = new Set(),
      ready = new Set(),
      supported = new Set(),
      steps = [],
      owner = Array(blocks.length);
    const max = sizes[options.size],
      reach = options.size === "small" ? 4 : options.size === "medium" ? 6 : 8;
    const itemAt = Array(blocks.length),
      blocked = new Set();
    const readyCount = new Map();
    const change = (id, delta) => readyCount.set(id, (readyCount.get(id) ?? 0) + delta);
    const bins = new Map(),
      bin = (p) => p.map((x) => Math.floor(x / 5));
    const open = (g) => {
      ready.add(g);
      change(g.item, 1);
      if (!g.point[1] || g.access) supported.add(g);
      g.key = bin(g.point).join();
      if (!bins.has(g.key)) bins.set(g.key, new Set());
      bins.get(g.key).add(g);
    };
    const neighbors = blocks.map(() => []);
    for (const g of groups.values()) {
      if (!g.wait) open(g);
      g.access = 0;
      g.closed = 0;
      g.covers = 0;
      for (const d of Object.values(dirs)) {
        const j = at(add(g.point, d));
        if (j === undefined) continue;
        const below = d === dirs.down && !fluid.test(blocks[j].type.name);
        if (below) g.covers++;
        neighbors[j].push({ g, below, solid: !fragile(blocks[j].type.name) });
      }
      g.staticCost =
        g.point[1] * 0.34 + (fluid.test(g.name) ? 12 : 0) - Math.min(4, g.out.length) * 0.35;
    }
    let last = [0, 0, 0],
      material = "",
      step;
    function score(g) {
      const p = g.point;
      // A switch to a ready batch is preferable to switching twice for
      // a single isolated cell. Distance and support still bound this bias.
      const switching = material && material !== g.item;
      const batch =
        cost >= 8 && switching ? Math.min(2, Math.log2(readyCount.get(g.item)) * 0.45) : 0;
      return (
        distance(last, p) +
        (switching ? cost - batch : 0) +
        g.staticCost +
        (p[1] && !g.access ? (options.priority === "access" ? 28 : 12) : 0) +
        g.covers * 9 -
        g.closed * 0.19
      );
    }
    while (placed.size < blocks.length) {
      if (!ready.size) {
        // Release a soft edge in a cycle first. Preserve hard edges if possible.
        const pending = [...groups.values()].filter((g) => !g.done);
        const g =
          pending.find((g) => [...g.deps].every(([d, hard]) => d.done || !hard)) ?? pending[0];
        for (const [dep, hard] of g.deps)
          if (!dep.done) {
            warn(
              g.ids[0],
              hard
                ? "Conflicting supports. Resolve before building."
                : "Cyclic placement preference. Check facing or use a temporary block."
            );
            g.deps.delete(dep);
          }
        open(g);
      }
      let best,
        low = Infinity;
      function consider(pool) {
        for (const g of pool) {
          const value = score(g);
          if (value < low || (value === low && g.id < best.id)) {
            low = value;
            best = g;
          }
        }
      }
      if (ready.size > 128) {
        const [x, y, z] = bin(last);
        for (let i = x - 1; i <= x + 1; i++)
          for (let j = y - 1; j <= y + 1; j++)
            for (let k = z - 1; k <= z + 1; k++) {
              const pool = bins.get([i, j, k].join());
              if (pool) consider(pool);
            }
      }
      // A local bin at a tower top can contain the disconnected top of a
      // second tower. Prefer walking back to its base over building a pillar.
      if (supported.size && (!best || !supported.has(best))) {
        best = null;
        low = Infinity;
        consider(supported);
      }
      if (!best) consider(ready);
      const g = best;
      if (
        !step ||
        step.ids.length + g.ids.length > max ||
        distance(step.start, g.point) > reach + 1 ||
        (step.ids.length >= max * 0.6 && g.item !== material)
      ) {
        step = { ids: [], start: g.point, dependencies: new Set() };
        steps.push(step);
      }
      const number = steps.length - 1;
      for (const d of g.deps.keys()) {
        if (d.step !== number) step.dependencies.add(d.step);
        else if (d.item !== g.item) blocked.add(number + "/" + g.item);
      }
      g.step = number;
      g.done = true;
      for (const i of g.ids) {
        step.ids.push(i);
        owner[i] = number;
        itemAt[i] = g.item;
        placed.add(i);
        for (const { g: near, solid, below } of neighbors[i]) {
          near.closed++;
          if (solid) {
            near.access++;
            if (ready.has(near)) supported.add(near);
          }
          if (below) near.covers--;
        }
      }
      last = g.point;
      material = g.item;
      change(material, -1);
      ready.delete(g);
      supported.delete(g);
      bins.get(g.key).delete(g);
      for (const dep of g.out) if (!dep.done && --dep.wait === 0) open(dep);
    }
    for (const step of steps) step.dependencies = [...step.dependencies];
    return { steps, owner, itemAt, blocked };
  }
  function candidate(scene, options, cost) {
    const data = graph(scene);
    const { steps, owner, itemAt, blocked } = schedule(data, options, cost);
    const supports = HC.smartAccess(data, steps, owner, options.material, itemAt, blocked);
    const { attention, warnings } = data;
    // Missing backing and unresolved dependencies require the full context.
    for (const { i } of warnings) blocked.add(owner[i] + "/" + itemAt[i]);
    let travel = 0,
      switches = 0,
      prev,
      previousItem;
    const focus = Array(scene.blocks.length).fill(0);
    for (const [n, s] of steps.entries()) {
      const ids = s.ids;
      s.dependencies.sort((a, b) => a - b);
      s.materials = HC.materials([{ scene: { blocks: ids.map((i) => scene.blocks[i]) } }]);
      s.runs = [];
      for (const i of ids) {
        const p = pos(scene.blocks[i]),
          item = HC.placement(scene.blocks[i].type);
        if (prev) travel += distance(prev, p);
        prev = p;
        if (!item) continue;
        if (previousItem && previousItem !== item.id) switches++;
        previousItem = item.id;
        if (s.runs.at(-1)?.id !== item.id) s.runs.push({ id: item.id, count: 0 });
        s.runs.at(-1).count += item.count;
      }
      const order = new Map([...new Set(s.runs.map((r) => r.id))].map((id, k) => [id, k]));
      s.materials.sort((a, b) => order.get(a.id) - order.get(b.id));
      s.focus =
        s.materials.length > 1
          ? s.materials.filter((r) => !r.fluid && !blocked.has(n + "/" + r.id)).map((r) => r.id)
          : [];
      for (const i of ids) focus[i] = s.focus.indexOf(itemAt[i]) + 1;
    }
    const stanceTravel = Math.round(
      steps
        .flatMap((s) => s.stands)
        .reduce((n, q, i, points) => n + (i ? distance(points[i - 1], q) : 0), 0)
    );
    const effort =
      steps.length + attention.size * 0.25 + supports.length * 0.4 + warnings.length * 2;
    return {
      steps,
      owner,
      focus,
      switches,
      stanceTravel,
      travel: Math.round(travel),
      supports,
      warnings,
      attention: [...attention],
      size: options.size,
      priority: options.priority,
      material: options.material,
      complexity: effort > 160 ? "High" : effort > 40 ? "Moderate" : "Low",
    };
  }
  function construction(scene, input) {
    const options = preferences(input);
    if (options.priority !== "material")
      return candidate(scene, options, options.priority === "access" ? 1 : 2.8);
    // Compare full schedules, including the resulting access cost. Avoid
    // long detours and additional backing problems for marginal switch savings.
    const base = candidate(scene, options, 2.8);
    if (!base.switches) return base;
    const score = (p) =>
      p.switches * 10 +
      (p.travel + p.stanceTravel) * 0.5 +
      p.supports.length * 3 +
      p.steps.length * 1.5 +
      p.warnings.length * 6 +
      p.steps.filter((s) => s.checkRoute).length * 2;
    let best = base;
    for (const bias of scene.blocks.length > 2048 ? [10] : [6, 10, 13]) {
      const p = candidate(scene, options, bias);
      if (
        p.travel > base.travel * 1.16 + 4 ||
        p.stanceTravel > base.stanceTravel * 1.16 + 4 ||
        p.supports.length > base.supports.length * 1.25 + 2
      )
        continue;
      if (p.switches <= base.switches && score(p) < score(best)) best = p;
    }
    return best;
  }
  Object.assign(HC, {
    construction,
    smartOptions: preferences,
    smartMath: { pos, dirs, sides, add, distance, fragile, facing },
  });
})();
