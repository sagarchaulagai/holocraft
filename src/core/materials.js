// A bill of materials describes placements. Inventories and crafting
// ingredients cannot be inferred from the block palette.
(() => {
  "use strict";
  const replacements = new Map(
    Object.entries({
      grass: "grass_block",
      redstone_wire: "redstone_dust",
      unlit_redstone_torch: "redstone_torch",
      powered_repeater: "repeater",
      unpowered_repeater: "repeater",
      powered_comparator: "comparator",
      unpowered_comparator: "comparator",
      trip_wire: "string",
      tripwire: "string",
      golden_rail: "powered_rail",
      undyed_shulker_box: "shulker_box",
      lit_furnace: "furnace",
      lit_redstone_lamp: "redstone_lamp",
      flowing_water: "water",
      flowing_lava: "lava",
      bamboo_sapling: "bamboo",
      farmland: "dirt",
      wall_torch: "torch",
      wheat: "wheat_seeds",
      carrots: "carrot",
      potatoes: "potato",
      beetroots: "beetroot_seeds",
      brick_block: "bricks",
    })
  );
  const skipped =
    /^(?:air|void_air|cave_air|structure_void|moving_piston|piston_head|(?:sticky_)?piston_arm_collision|pistonArmCollision|stickyPistonArmCollision)$/;
  const liquids = /^(?:water|lava|bubble_column)$/;
  const label = (id) => id.replaceAll("_", " ").replace(/\b[a-z]/g, (c) => c.toUpperCase());
  function placement(type) {
    const { name, states: s = {} } = type;
    if (skipped.test(name)) return null;
    if (
      (name.endsWith("_door") ||
        /^(sunflower|rose_bush|peony|lilac|tall_grass|large_fern|double_plant)$/.test(name)) &&
      (s.half === "upper" || s.upper_block_bit === 1)
    )
      return null;
    if (/(?:^|_)bed$/.test(name) && (s.part === "head" || s.head_piece_bit === 1)) return null;
    let id = replacements.get(name) ?? name.replace(/_wall_(torch|sign|banner|skull|head)$/, "_$1");
    let count = 1;
    if (name.endsWith("slab") && (s.type === "double" || /(^|_)double_/.test(name))) {
      id = id.replace(/(^|_)double_/, "$1");
      count = 2;
    } else if (name.endsWith("candle") || name === "sea_pickle" || name === "turtle_egg") {
      const n = Number(s.candles ?? s.pickles ?? s.eggs);
      if (Number.isInteger(n) && n >= 1 && n <= 4) count = n;
    } else if (name === "glow_lichen" || name === "sculk_vein") {
      count = Math.max(
        1,
        ["up", "down", "north", "south", "west", "east"].filter(
          (k) => s[k] === "true" || s[k] === 1
        ).length
      );
    }
    return { id, count };
  }
  function materials(guides, visibleOnly = false) {
    const totals = new Map();
    function add(name, count) {
      totals.set(name, (totals.get(name) || 0) + count);
    }
    for (const g of guides)
      for (const [block, y] of HC.buildLayers(g.scene)) {
        if (visibleOnly && !HC.visible(y, g)) continue;
        const item = placement(block.type);
        if (item) add(item.id, item.count);
      }
    return Array.from(totals, ([id, count]) => {
      const fluid = liquids.test(id);
      const size =
        id.endsWith("shulker_box") || /(^|_)bed$/.test(id)
          ? 1
          : /_(sign|banner)$/.test(id)
            ? 16
            : 64;
      const stacks =
        !fluid && size > 1 && count >= size
          ? Math.floor(count / size) + " x " + size + (count % size ? " + " + (count % size) : "")
          : "";
      return { id, label: label(id), count, fluid, stacks };
    }).sort((a, b) => a.fluid - b.fluid || b.count - a.count || a.label.localeCompare(b.label));
  }
  function materialText(rows) {
    return (
      [
        "HoloCraft materials | Full build",
        "Item counts include all guides. Fluids are measured in cells.",
        "",
        ...rows.map(
          (r) =>
            String(r.count).padStart(5) +
            "  " +
            r.label +
            (r.fluid ? " (cells)" : r.stacks ? " (" + r.stacks + ")" : "")
        ),
      ].join("\r\n") + "\r\n"
    );
  }
  Object.assign(HC, { materials, materialText, placement });
})();
