// Independent face choices for installed client resources. No asset image reads.
// Only explicit aliases can become a resource path, never a raw NBT name.
(() => {
  "use strict";
  const sides = ["north", "east", "south", "west"];
  const faces = [...sides, "up", "down"];
  const simple = new Map(
    Object.entries({
      stone: "stone",
      cobblestone: "cobblestone",
      cobblestone_wall: "cobblestone",
      dirt: "dirt",
      gravel: "gravel",
      stone_bricks: "stonebrick",
      bricks: "brick",
      soul_sand: "soul_sand",
      obsidian: "obsidian",
      glass: "glass",
      packed_ice: "ice_packed",
      honey_block: "honey_side",
      redstone_block: "redstone_block",
      slime_block: "slime",
      note_block: "noteblock",
      ladder: "ladder",
      spruce_trapdoor: "spruce_trapdoor",
      rail: "rail_normal",
      deepslate_bricks: "deepslate/deepslate_bricks",
      deepslate_brick_slab: "deepslate/deepslate_bricks",
      deepslate_brick_stairs: "deepslate/deepslate_bricks",
      deepslate_tile_stairs: "deepslate/deepslate_tiles",
      deepslate_tiles: "deepslate/deepslate_tiles",
      stone_slab: "stone",
      stone_stairs: "stone",
    })
  );
  for (const dye of HC.dyes)
    simple.set(dye + "_concrete", "concrete_" + (dye === "light_gray" ? "silver" : dye));
  for (const [wood, key] of Object.entries({
    oak: "oak",
    spruce: "spruce",
    birch: "birch",
    jungle: "jungle",
    acacia: "acacia",
    dark_oak: "big_oak",
  })) {
    for (const suffix of ["_planks", "_stairs", "_slab", "_fence", "_fence_gate"])
      simple.set(wood + suffix, "planks_" + key);
  }
  function resource(b, side) {
    const { name, states } = b.type;
    const up = side === "up",
      down = side === "down",
      end = up || down;
    const facing = states.facing,
      front = side === facing;
    const power = states.powered === "true" ? "on" : "off";
    switch (name) {
      case "grass_block":
        return down ? "dirt" : null; // grass_top is a grayscale tint mask
      case "smooth_stone":
      case "smooth_stone_slab":
        return "stone_slab_top";
      case "hopper":
        return !b.part && up ? "hopper_top" : "hopper_outside";
      case "chest":
      case "trapped_chest":
        return end ? "chest_top" : front ? "chest_front" : "chest_side";
      case "barrel":
        return front ? "barrel_top" : "barrel_side";
      case "oak_log":
      case "spruce_log":
      case "birch_log": {
        const axis = end ? "y" : side === "east" || side === "west" ? "x" : "z";
        return "log_" + name.split("_")[0] + (axis === (states.axis || "y") ? "_top" : "");
      }
      case "piston":
      case "piston_head":
      case "sticky_piston":
        return front
          ? name === "sticky_piston" || states.type === "sticky"
            ? "piston_top_sticky"
            : "piston_top_normal"
          : "piston_side";
      case "dropper":
      case "dispenser":
        return front ? name + "_front_" + (end ? "vertical" : "horizontal") : "cobblestone";
      case "observer":
        return front ? "observer_front" : "observer_side";
      case "repeater":
      case "comparator":
        return !b.part && up ? name + "_" + power : null;
      case "powered_rail":
        return power === "on" ? "rail_golden_powered" : "rail_golden";
      case "scaffolding":
        return up ? "scaffolding_top" : "scaffolding_side";
      case "tnt":
        return up ? "tnt_top" : down ? "tnt_bottom" : "tnt_side";
      default:
        return simple.get(name) || null;
    }
  }

  // Limit the number of additional draws. Pick the most used resources across
  // the visible geometry of this guide. Preserve each face exactly once.
  function assign(boxes, turn, limit) {
    const counts = new Map();
    const mapped = boxes.map((b) =>
      faces.map((side, i) => {
        const local = i < 4 ? sides[(i + 4 - turn) % 4] : side;
        const path = resource(b, local);
        if (path) counts.set(path, (counts.get(path) || 0) + 1);
        return path;
      })
    );
    const ranked = [...counts].sort((a, b) => b[1] - a[1]);
    const chosen = new Set(ranked.slice(0, limit).map(([name]) => name));
    const groups = new Map();
    for (const [i, b] of boxes.entries()) {
      const pieces = new Map();
      for (const [j, side] of faces.entries()) {
        const path = mapped[i][j],
          key = chosen.has(path) ? path : "";
        if (!pieces.has(key)) pieces.set(key, []);
        pieces.get(key).push(side);
      }
      for (const [key, sides] of pieces) {
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push({ b, sides });
      }
    }
    return groups;
  }

  // Original small guide motifs. The returned tile keys never contain user data.
  function tile(b, side) {
    const name = b.type.name,
      c = b.swatch;
    if (name === "grass_block" || name === "grass")
      return side === "up" ? c + "leaf" : side === "down" ? "946348grain" : c + "bank";
    if (/water|bubble_column/.test(name)) return c + "waves";
    if (name.includes("leaves")) return c + "leaf";
    if (name.includes("glass")) return c + "window";
    if (name.includes("wire")) return c + "trace";
    if (/planks|wood|chest|barrel|log/.test(name)) return c + "board";
    if (/brick|tile/.test(name)) return c + "bricks";
    if (/observer|piston|hopper|repeater|comparator|dropper|dispenser/.test(name))
      return c + "panel";
    return c + "grain";
  }

  function pixel(color, kind, x, y) {
    // Clamp the eight-pixel gutters to edge colors for mipmaps.
    x = Math.max(0, Math.min(15, x));
    y = Math.max(0, Math.min(15, y));
    const rim = x === 0 || y === 0 || x === 15 || y === 15;
    const noise = (((x * 37 + y * 73 + x * y * 13) ^ (y << 3)) % 17) - 8;
    let k = noise;
    switch (kind) {
      case "bank":
        if (y > 2 + (((x * 7) ^ (x >> 1)) % 3)) {
          color = (x + 3 * y) % 23 === 0 ? [132, 121, 112] : [143, 100, 70];
          k = noise * 3;
        } else k = noise * 2;
        break;
      case "leaf":
        k = noise * 3 + ((x + y * 3) % 7 === 2 ? 23 : 0);
        break;
      case "waves":
        if ((x + 3 * y) % 13 < 3) k += 30;
        if (!rim && (x + y) % 3 === 0) return [0, 0, 0, 0];
        break;
      case "window":
        if (!rim && (x + y) % 11 !== 0) return [0, 0, 0, 0];
        k += 24;
        break;
      case "trace":
        if (!rim && Math.abs(x - 7.5) > 1 && Math.abs(y - 7.5) > 1) return [0, 0, 0, 0];
        break;
      case "board":
        k += y % 5 === 0 ? -32 : ((x * y) % 5) * 2;
        break;
      case "bricks":
        if (y % 5 === 0 || (x + Math.floor(y / 5) * 4) % 9 === 0) k -= 35;
        break;
      case "panel":
        if ((x === 3 || x === 12) && (y === 3 || y === 12)) k += 58;
        break;
    }
    if (rim) k -= 19;
    const channel = (v) => Math.min(255, Math.max(0, v + k));
    return [channel(color[0]), channel(color[1]), channel(color[2]), 255];
  }
  HC.surfaces = { assign, tile, pixel, resource };
})();
