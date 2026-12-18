// Full-detail guides. Resolve each component before grouping faces for drawing.
(() => {
  "use strict";
  const horizontal = ["north", "east", "south", "west"];
  const faces = horizontal.concat("up", "down");
  const enabled = (v) => v === 1 || v === true || v === "true";
  const rot = (side, n) =>
    horizontal.includes(side) ? horizontal[(horizontal.indexOf(side) + 4 + n) % 4] : side;
  const turns = (side) => Math.max(0, horizontal.indexOf(side));
  const reverse = (side) => (side === "up" ? "down" : side === "down" ? "up" : rot(side, 2));
  function around(box, n, width = 16) {
    let [x, y, z, w, h, d] = box;
    let depth = 16;
    for (let i = 0; i < n; i++) [x, z, w, d, width, depth] = [depth - z - d, x, d, w, depth, width];
    return [x, y, z, w, h, d].map((v) => v / 16);
  }
  const chest = (name) => name === "chest" || name === "trapped_chest";
  const facing = (s) =>
    s.facing ??
    s["minecraft:cardinal_direction"] ??
    [, , "north", "south", "west", "east"][s.facing_direction];
  // Pair before rotating the selection. Never join unrelated touching singles.
  function pairedChests(blocks) {
    const candidates = new Map(),
      result = new Map();
    for (const b of blocks) {
      if (!chest(b.type.name)) continue;
      const s = b.type.states,
        dir = facing(s);
      if (!horizontal.includes(dir)) continue;
      const [dx, dz] = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ][turns(dir)];
      const sign = s.type === "left" ? 1 : s.type === "right" ? -1 : 0;
      const [x, z] = b.pair ?? [dx * sign, dz * sign];
      if (Math.abs(dx * x + dz * z) !== 1 || dx * z !== dz * x) continue;
      candidates.set([b.x, b.y, b.z].join(), { b, dir, target: [b.x + x, b.y, b.z + z].join() });
    }
    for (const [key, { b, dir, target }] of candidates) {
      const mate = candidates.get(target);
      if (
        mate?.target !== key ||
        dir !== mate.dir ||
        mate.b.type.name !== b.type.name ||
        result.has(b)
      )
        continue;
      result.set(b, {
        x: Math.min(b.x, mate.b.x),
        z: Math.min(b.z, mate.b.z),
        y: b.y,
        type: { ...b.type, joined: true },
      });
      result.set(mate.b, null);
    }
    return result;
  }
  const connects = (value) => value === "side" || value === "up";
  // Bedrock usually stores signal only. Derive neighboring traces within the
  // selection, while respecting any explicit Java connection states.
  function wireStates(blocks) {
    const result = new Map();
    const missing = blocks.filter(
      (b) =>
        b.type.name === "redstone_wire" &&
        !horizontal.some((side) => Object.hasOwn(b.type.states, side))
    );
    if (!missing.length) return result;
    const cells = new Map(blocks.map((b) => [[b.x, b.y, b.z].join(), b.type]));
    const at = (x, y, z) => cells.get([x, y, z].join());
    for (const b of missing) {
      const states = { ...b.type.states };
      for (const [i, [dx, dz]] of [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ].entries()) {
        const x = b.x + dx,
          z = b.z + dz,
          y = b.y,
          other = at(x, y, z),
          dir = horizontal[i];
        if (other && at(x, y + 1, z)?.name === "redstone_wire" && !at(b.x, y + 1, b.z))
          states[dir] = "up";
        else if (!other && at(x, y - 1, z)?.name === "redstone_wire") states[dir] = "side";
        else if (
          other &&
          /^(redstone_wire|redstone_torch|unlit_redstone_torch|redstone_block|lever|target|.*_button|.*_pressure_plate)$/.test(
            other.name
          )
        )
          states[dir] = "side";
        else if (
          other &&
          /^(powered_|unpowered_)?(repeater|comparator)$/.test(other.name) &&
          [dir, reverse(dir)].includes(facing(other.states))
        )
          states[dir] = "side";
      }
      const sides = horizontal.filter((side) => connects(states[side]));
      if (sides.length === 1) states[reverse(sides[0])] = "side";
      if (!sides.length) for (const side of horizontal) states[side] = "side";
      result.set(b, { ...b, type: { ...b.type, states } });
    }
    return result;
  }
  function dust(s, riser) {
    const level = Math.max(0, Math.min(15, Math.trunc(Number(s.power ?? s.redstone_signal) || 0)));
    const f = level / 15;
    const rgb = [
      level ? Math.round(102 + 153 * f) : 77,
      Math.max(0, Math.round(255 * (0.7 * f * f - 0.5))),
      0,
    ];
    // N,E,S,W in the low four bits. A vertical strip uses the N-S image.
    const mask = riser ? 5 : horizontal.reduce((m, k, i) => m | (connects(s[k]) ? 1 << i : 0), 0);
    const line = mask === 5 || mask === 10;
    return {
      rgb,
      mask,
      line,
      key: "dust/" + level + "/" + mask,
      path: "redstone_dust_" + (line ? "line" : "cross"),
    };
  }

  // Bake power into each distinct strip or junction. Entity alpha-test does
  // not reliably apply a render-controller color to grayscale block art.
  function dustPixels({ rgb, mask, line, path }, images) {
    const source = images?.get(path),
      pixels = new Uint8Array(16 * 16 * 4);
    const width = source ? Math.sqrt(source.length / 4) : 16;
    const sample = (n) => Math.floor(((n + 0.5) * width) / 16);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        if (
          (y < 5 && !(mask & 1)) ||
          (x > 10 && !(mask & 2)) ||
          (y > 10 && !(mask & 4)) ||
          (x < 5 && !(mask & 8))
        )
          continue;
        const i = 4 * (y * 16 + x);
        if (source) {
          const j =
            line && mask === 5
              ? 4 * (sample(x) * width + sample(15 - y))
              : 4 * (sample(y) * width + sample(x));
          for (let c = 0; c < 3; c++) pixels[i + c] = Math.round((rgb[c] * source[j + c]) / 255);
          pixels[i + 3] = source[j + 3];
        } else {
          // Original speckled trace for packs without a local texture source.
          const dx = Math.abs(x - 7.5),
            dy = Math.abs(y - 7.5);
          const noise = (x * 13 + y * 31 + x * y * 7) % 19;
          const width = noise < 6 ? 1 : 2;
          if (!((dx < width && mask & 5) || (dy < width && mask & 10) || (!line && dx + dy <= 3)))
            continue;
          for (let c = 0; c < 3; c++) pixels[i + c] = Math.round(rgb[c] * (0.73 + 0.015 * noise));
          pixels[i + 3] = 255;
        }
      }
    return pixels;
  }

  function components({ name, states: s, joined }) {
    const t = turns(s.facing);
    const local = (rows) => rows.map((row) => around(row, t));
    if (name === "redstone_wire") {
      const rows = [around([0, 0, 0, 16, 0.25, 16], 0)];
      for (const [i, side] of horizontal.entries()) {
        if (s[side] === "up") rows.push(around([0, 0.25, 0, 16, 15.75, 0.25], i));
      }
      return rows;
    }
    if (name === "repeater") {
      const delay = Math.max(1, Math.min(4, Number(s.delay) || 1));
      return local([
        [0, 0, 0, 16, 2, 16],
        [7, 2, 12, 2, 4, 2],
        [7, 2, 10 - delay * 2, 2, 4, 2],
      ]);
    }
    if (name === "comparator")
      return local([
        [0, 0, 0, 16, 2, 16],
        [4, 2, 3, 2, 4, 2],
        [10, 2, 3, 2, 4, 2],
        [7, 2, 12, 2, s.mode === "subtract" ? 4 : 2, 2],
      ]);
    if (name === "hopper") {
      const outlet = s.facing === "down" || !s.facing ? [6, 0, 6, 4, 4, 4] : [6, 4, 0, 4, 4, 4];
      return local([
        [0, 10, 0, 16, 6, 2],
        [0, 10, 14, 16, 6, 2],
        [0, 10, 2, 2, 6, 12],
        [14, 10, 2, 2, 6, 12],
        [2, 10, 2, 12, 1, 12],
        [4, 4, 4, 8, 6, 8],
        outlet,
      ]);
    }
    if (chest(name)) {
      const w = joined ? 30 : 14;
      return [
        [1, 0, 1, w, 10, 14],
        [1, 10, 1, w, 4, 14],
        [w / 2, 7, 0, 2, 4, 1, "c1c5c9"],
      ].map((row) => [...around(row, turns(facing(s)), w + 2), row[6]]);
    }
    if (name === "brewing_stand")
      return local([
        [1, 0, 1, 14, 2, 14],
        [7, 2, 7, 2, 12, 2],
        [2, 3, 7, 12, 2, 2],
        [2, 2, 3, 3, 6, 3],
        [11, 2, 3, 3, 6, 3],
        [6, 2, 11, 4, 6, 3],
      ]);
    if (name === "scaffolding")
      return local([
        [0, 14, 0, 16, 2, 16],
        [0, 0, 0, 2, 14, 2],
        [14, 0, 0, 2, 14, 2],
        [0, 0, 14, 2, 14, 2],
        [14, 0, 14, 2, 14, 2],
      ]);
    if (name === "lever" && s.face === "floor")
      return local([
        [5, 0, 4, 6, 3, 8],
        [7, 3, enabled(s.powered) ? 9 : 5, 2, 8, 2],
      ]);
    if (name === "ladder") return local([[1, 0, 14, 14, 16, 1]]);
    if (name.endsWith("_fence_gate") && enabled(s.open))
      return local([
        [0, 4, 7, 2, 12, 9],
        [14, 4, 7, 2, 12, 9],
      ]);
    if (name === "stonecutter")
      return local([
        [0, 0, 0, 16, 9, 16],
        [7, 9, 2, 2, 6, 12],
      ]);
    if (["observer", "dropper", "dispenser"].includes(name)) return [[0, 0, 0, 1, 1, 1]];
    return null;
  }

  // Hard-coded interoperable resource identifiers only. No filenames from NBT.
  function pathFor(b, side) {
    const {
      type: { name, states: s },
      part,
    } = b;
    const end = side === "up" || side === "down";
    const lit = enabled(s.powered);
    switch (name) {
      case "grass":
      case "grass_block":
        return side === "up" ? "grass_carried" : side === "down" ? "dirt" : "grass_side";
      case "water":
      case "bubble_column":
        return "water_still";
      case "lava":
        return "lava_still";
      case "shulker_box":
        return "shulker_top_undyed";
      case "glow_lichen":
        return "glow_lichen";
      case "soul_fire":
        return "soul_fire_0";
      case "stone_button":
        return "stone";
      case "dropper":
      case "dispenser":
        if (side === facing(s)) return name + "_front_" + (end ? "vertical" : "horizontal");
        return end ? "furnace_top" : "furnace_side";
      case "barrel":
        if (side === facing(s)) return enabled(s.open) ? "barrel_top_open" : "barrel_top";
        return side === reverse(facing(s)) ? "barrel_bottom" : "barrel_side";
      case "scaffolding":
        return !end ? "scaffolding_side" : side === "up" ? "scaffolding_top" : "scaffolding_bottom";
      case "lever":
        return s.face === "floor" && !part ? "cobblestone" : "lever";
      case "redstone_wire":
        return dust(s, part).path;
      case "redstone_torch":
      case "redstone_wall_torch":
        return s.lit === "false" || s.lit === 0 ? "redstone_torch_off" : "redstone_torch_on";
      case "repeater":
      case "comparator":
        if (part) return "redstone_torch_" + (lit ? "on" : "off");
        return side === "up" ? name + "_" + (lit ? "on" : "off") : "stone_slab_side";
      case "brewing_stand":
        return part ? "brewing_stand" : "brewing_stand_base";
      case "stonecutter":
        return part ? "stonecutter2_saw" : end ? "stonecutter2_top" : "stonecutter2_side";
      case "hopper":
        return part === 4 || side === "down"
          ? "hopper_inside"
          : part < 4 && side === "up"
            ? "hopper_top"
            : "hopper_outside";
      case "chest":
      case "trapped_chest":
        return (
          "entity/chest/" +
          (name === "chest"
            ? b.type.joined
              ? "double_normal"
              : "normal"
            : b.type.joined
              ? "trapped_double"
              : "trapped")
        );
      case "observer":
        if (s.facing === side) return "observer_front";
        if (reverse(s.facing) === side) return lit ? "observer_back_lit" : "observer_back";
        return end ? "observer_top" : "observer_side";
      case "piston":
      case "sticky_piston":
      case "piston_head":
        if (side === reverse(s.facing)) return "piston_bottom";
        if (side === s.facing && enabled(s.extended)) return "piston_inner";
        break;
      case "oak_leaves":
      case "birch_leaves":
      case "spruce_leaves":
      case "jungle_leaves":
        return "leaves_" + name.split("_")[0] + "_carried";
      case "rail":
        return /^(north|south)_(east|west)$/.test(s.shape) ? "rail_normal_turned" : "rail_normal";
      case "smooth_stone_slab":
        return end ? "stone_slab_top" : "stone_slab_side";
      case "honey_block":
        return side === "up" ? "honey_top" : side === "down" ? "honey_bottom" : "honey_side";
      case "torch":
      case "wall_torch":
        return "torch_on";
      case "warped_stairs":
      case "warped_planks":
        return "huge_fungus/warped_planks";
    }
    return HC.surfaces.resource(b, side);
  }

  // Unfold the three cuboids on the installed chest entity sheet, in pixels.
  function chestUV(b, side) {
    const latch = b.part === 2,
      w = latch ? 2 : b.type.joined ? 30 : 14,
      d = latch ? 1 : 14;
    const v = b.part === 0 ? 19 : 0,
      h = b.h * 16;
    if (side === "up" || side === "down") return [d + (side === "down" ? w : 0), v, w, d];
    const u = { west: 0, north: d, east: d + w, south: 2 * d + w }[side];
    return [u, v + d, side === "north" || side === "south" ? w : d, h];
  }
  // Project each component onto the block's 16-pixel face. Opposite side
  // faces read in opposite directions. The top stays in world orientation.
  function crop(b, side) {
    const x = (b.x % 1) * 16,
      z = (b.z % 1) * 16,
      w = b.w * 16,
      d = b.d * 16,
      h = b.h * 16;
    const v = 16 - (b.y - (b.sourceY ?? b.layer)) * 16 - h;
    switch (side) {
      case "north":
        return [x, v, w, h];
      case "south":
        return [16 - x - w, v, w, h];
      case "east":
        return [z, v, d, h];
      case "west":
        return [16 - z - d, v, d, h];
      case "up":
        return [x, z, w, d];
      case "down":
        return [x, 16 - z - d, w, d];
    }
  }
  function surface(b, side, turn) {
    const local = rot(side, -turn),
      path = pathFor(b, local);
    const { name, states: s } = b.type;
    let spin = 0;
    if (side === "up" || side === "down") {
      spin = turn;
      if (["repeater", "comparator", "observer", "stonecutter"].includes(name))
        spin += turns(s.facing);
      if (name.endsWith("rail"))
        spin +=
          { east_west: 1, north_east: 2, north_west: 1, south_west: 0, south_east: 3 }[s.shape] ||
          0;
      if (side === "down") spin = -spin;
    }
    let region = [0, 0, 16, 16];
    const flat = side === "up" || side === "down";
    // Crop thin geometry instead of stretching a whole block vertically.
    if (chest(name)) {
      const t = turns(facing(s));
      region = chestUV(b, rot(local, -t));
      if (flat) spin += side === "up" ? t : -t;
    } else if (
      name === "hopper" ||
      name === "scaffolding" ||
      name.endsWith("stairs") ||
      name.includes("slab") ||
      name.endsWith("_trapdoor") ||
      name.endsWith("_fence_gate") ||
      (!flat && !b.part && ["repeater", "comparator", "stonecutter"].includes(name))
    ) {
      region = crop(b, side);
      spin = 0;
    }
    if (path?.startsWith("redstone_torch")) region = flat ? [7, 6, 2, 2] : [6, 5, 4, 10];
    if (path === "lever") region = [7, 0, 2, 10];
    if (name === "redstone_wire")
      return { path, region, spin: (spin + 4) % 4, dust: dust(s, b.part) };
    return { path, spin: (spin + 8) % 4, region };
  }

  function batches(boxes, turn, images, atlasOnly = false) {
    const groups = new Map();
    for (const b of boxes) {
      const pieces = new Map();
      for (const side of faces) {
        const view = surface(b, side, turn);
        if (view.dust || ((atlasOnly || view.path === "grass_side") && !images?.has(view.path))) {
          view.path = null;
          view.region = [0, 0, 16, 16];
        }
        const path = view.path && !images?.has(view.path) ? view.path : "";
        if (!pieces.has(path)) pieces.set(path, { b, sides: [], views: {} });
        const piece = pieces.get(path);
        piece.sides.push(side);
        piece.views[side] = view;
      }
      for (const [path, piece] of pieces) {
        if (!groups.has(path)) groups.set(path, []);
        groups.get(path).push(piece);
      }
    }
    return groups;
  }
  function paths(guides) {
    const required = new Set();
    for (const g of guides)
      if (g.style === "full" || g.style === "atlas") {
        const visited = new Set();
        for (const b of HC.plan(g.scene, g.turn, true).boxes) {
          if (!b.part && visited.has(b.type)) continue;
          visited.add(b.type);
          for (const side of faces) {
            const path = pathFor(b, side);
            if (path && !chest(b.type.name)) required.add(path);
          }
        }
      }
    return required;
  }
  HC.detail = { components, surface, batches, faces, paths, pairedChests, wireStates, dustPixels };
})();
