// Shape decisions and transforms are shared by the browser and Bedrock writers.
(() => {
  "use strict";
  const dyes =
    "black red green brown blue purple cyan light_gray gray pink lime yellow light_blue magenta orange white".split(
      " "
    );
  const wool =
    "33384a e5575e 669846 96674a 526bdc 9f60e5 31baba bbc5cc 59627a f99bbc 99cf53 f4cb53 58c8f4 e269d2 ff9950 f1eee3".split(
      " "
    );
  const colorRules = [
    [/^redstone_.*torch$/, "ff494e"],
    [/^repeater$/, "ead4ba"],
    [/^comparator$/, "eeaaa7"],
    [/^hopper$/, "5c7186"],
    [/^observer$/, "9ba2b4"],
    [/^dropper$/, "798790"],
    [/^dispenser$/, "748cc7"],
    [/^sticky_piston$/, "82c861"],
    [/^piston/, "d8ab66"],
    [/^brewing_stand$/, "f8ad39"],
    [/^lever$/, "ec8d48"],
    [/^note_block$/, "a85d47"],
    [/^scaffolding$|^ladder$/, "e9bd6a"],
    [/^powered_rail$/, "f7c743"],
    [/^rail$/, "afb5cb"],
    [/^bubble_column$/, "54cfea"],
    [/^soul_fire$/, "64f4ff"],
    [/^shulker_box$/, "b578ba"],
    [/^glow_lichen$/, "8ac3a8"],
    [/^deepslate/, "555775"],
    [/lantern|glowstone|torch|light|gold|honey/, "ffbd49"],
    [/glass|ice|prismarine|diamond/, "73dbe9"],
    [/water|lapis/, "398ed7"],
    [/lava|magma/, "ff6d34"],
    [/flowering|cherry_leaves|pink_petals/, "ee97b7"],
    [/spruce_leaves|dark_oak_leaves/, "358069"],
    [/leaves|moss|vine|cactus/, "70ad50"],
    [/grass|bamboo|azalea|fern/, "91c95f"],
    [/dirt|mud|podzol|soul_sand/, "946348"],
    [/spruce_log|dark_oak|mud_brick/, "694437"],
    [/spruce|oak_log|barrel|chest/, "986244"],
    [/birch|sand|end_stone/, "ead498"],
    [/mangrove|crimson|nether_brick/, "943e4e"],
    [/cherry/, "f6c3b9"],
    [/oak|wood|planks|log|fence|crafting_table/, "d69a55"],
    [/oxidized|weathered|warped/, "33958c"],
    [/copper|terracotta|brick|granite/, "cb7050"],
    [/redstone|tnt|netherrack|poppy/, "ef555a"],
    [/quartz|snow|calcite|iron|diorite/, "e1e4e8"],
    [/blackstone|obsidian|coal/, "393851"],
    [/deepslate|basalt|anvil/, "555775"],
    [/cobblestone|gravel|tuff/, "7d899f"],
    [/stone|bedrock|andesite/, "9faabc"],
    [/amethyst|purpur/, "ac84e6"],
    [/emerald|slime/, "55d492"],
  ];

  function paint(name) {
    const i = dyes.findIndex((color) => name.startsWith(color + "_"));
    if (i >= 0) return wool[i];
    return colorRules.find(([test]) => test.test(name))?.[1] ?? "df82ff";
  }

  // Attach a small marker to the center of a face, in block units.
  function face(side, depth, width, height, color) {
    const a = (1 - width) / 2,
      b = (1 - height) / 2;
    if (side === "down" || side === "up")
      return [a, side === "up" ? 1 - depth : 0, b, width, depth, height, color];
    if (side === "east" || side === "west")
      return [side === "east" ? 1 - depth : 0, b, a, depth, height, width, color];
    return [a, b, side === "south" ? 1 - depth : 0, width, height, depth, color];
  }
  const opposite = {
    east: "west",
    west: "east",
    north: "south",
    south: "north",
    up: "down",
    down: "up",
  };

  // Local boxes [x, y, z, width, height, depth, optional accent].
  function shape({ name, states: s }) {
    const top =
      s.half === "top" ||
      s.type === "top" ||
      s["minecraft:vertical_half"] === "top" ||
      s.top_slot_bit === 1 ||
      s.upside_down_bit === 1;
    if (/slab/.test(name) && !name.includes("double") && s.type !== "double")
      return [[0, top ? 0.5 : 0, 0, 1, 0.5, 1]];
    if (name.endsWith("_stairs")) {
      const side = s.facing ?? ["east", "west", "south", "north"][s.weirdo_direction];
      const y = top ? 0 : 0.5;
      const step = {
        east: [0.5, y, 0, 0.5, 0.5, 1],
        west: [0, y, 0, 0.5, 0.5, 1],
        south: [0, y, 0.5, 1, 0.5, 0.5],
        north: [0, y, 0, 1, 0.5, 0.5],
      };
      if (Object.hasOwn(step, side)) return [[0, top ? 0.5 : 0, 0, 1, 0.5, 1], step[side]];
    }
    const side = s.facing ?? s["minecraft:cardinal_direction"];
    if (name.endsWith("_door")) return [face(opposite[side] ?? "north", 0.1875, 1, 1)];
    if (/(^|_)bed$/.test(name)) return [[0, 0, 0, 1, 0.5625, 1]];
    if (name === "hopper") {
      const outlet = face(side || "down", side && side !== "down" ? 0.35 : 0.25, 0.25, 0.25);
      outlet[1] = 0;
      return [[0, 0.625, 0, 1, 0.375, 1], [0.25, 0.25, 0.25, 0.5, 0.375, 0.5], outlet];
    }
    if (name === "comparator" || name === "repeater") {
      const marker = face(side, 0.25, 0.375, 0.25, "eb454c");
      marker[1] = 0.125;
      const parts = [[0, 0, 0, 1, 0.125, 1], marker];
      if (name === "comparator") parts.push([0.375, 0.125, 0.375, 0.25, 0.25, 0.25, "a73640"]);
      return parts;
    }
    if (name === "brewing_stand")
      return [
        [0.125, 0, 0.125, 0.75, 0.125, 0.75],
        [0.375, 0.125, 0.375, 0.25, 0.75, 0.25],
      ];
    if (name === "chest" || name === "trapped_chest")
      return [[0.0625, 0, 0.0625, 0.875, 0.875, 0.875]];
    if (name === "ladder") return [face(opposite[side], 0.125, 1, 1)];
    if (name.endsWith("_button") || name === "lever") {
      const mount = s.face === "floor" ? "down" : s.face === "ceiling" ? "up" : opposite[side];
      return [face(mount, name === "lever" ? 0.5 : 0.16, 0.375, 0.25)];
    }
    if (name.endsWith("_trapdoor")) {
      return [face(s.open === "true" ? opposite[side] : top ? "up" : "down", 0.1875, 1, 1)];
    }
    if (name.endsWith("wall_torch")) return [face(opposite[side], 0.375, 0.25, 0.5)];
    if (name === "glow_lichen") return [face("down", 0.05, 0.75, 0.75)];
    if (name === "piston_head")
      return [face(side, 0.25, 1, 1), face(opposite[side], 0.75, 0.25, 0.25)];
    if (side && /^(sticky_piston|piston|observer|dropper|dispenser)$/.test(name)) {
      const base = face(opposite[side], 0.875, 1, 1);
      const piston = name.endsWith("piston"),
        width = piston ? 1 : 0.5;
      return [base, face(side, 0.125, width, width, piston ? "e5ba79" : "3b465e")];
    }
    if (/carpet|pressure_plate|redstone_wire|rail$/.test(name)) return [[0, 0, 0, 1, 0.09, 1]];
    if (/torch|_fence$|_wall$/.test(name))
      return [[0.36, 0, 0.36, 0.28, name.includes("torch") ? 0.67 : 1, 0.28]];
    if (name.endsWith("lantern")) return [[0.25, 0.15, 0.25, 0.5, 0.7, 0.5]];
    return [[0, 0, 0, 1, 1, 1]];
  }

  function floorPart({ name, states: s = {} }) {
    if (name === "lever") return s.face === "floor" || /^up_/.test(s.lever_direction);
    if (name.endsWith("_button")) return s.face === "floor" || s.facing_direction === 1;
    if (/^(?:redstone_|unlit_redstone_|soul_)?torch$/.test(name))
      return !s.torch_facing_direction || s.torch_facing_direction === "top";
    return (
      /^(?:redstone_wire|(?:unpowered_|powered_)?(?:repeater|comparator)|rail|carpet|tripwire|trip_wire|pressure_plate)$/.test(
        name
      ) || /_(?:pressure_plate|rail|carpet)$/.test(name)
    );
  }

  // A display layer groups construction steps. Geometry and UVs always use
  // the original block coordinates, including wire rising up a neighbor.
  function buildLayers(scene) {
    const occupied = new Set(scene.blocks.map((b) => [b.x, b.y, b.z].join()));
    const layers = new Map();
    for (const b of scene.blocks) {
      const supported = floorPart(b.type) && occupied.has([b.x, b.y - 1, b.z].join());
      layers.set(b, b.displayLayer ?? (supported ? b.y - 1 : b.y));
    }
    return layers;
  }
  function levels(scene) {
    return [...new Set(buildLayers(scene).values())].sort((a, b) => a - b);
  }

  function plan(scene, turn, detailed = false) {
    const layers = buildLayers(scene);
    const boxes = [],
      types = new Map();
    const [w, h, d] = scene.size;
    const pairs = detailed ? HC.detail.pairedChests(scene.blocks) : new Map();
    const wires = detailed ? HC.detail.wireStates(scene.blocks) : new Map();
    for (const block of scene.blocks) {
      const placed = pairs.has(block) ? pairs.get(block) : (wires.get(block) ?? block);
      if (!placed) continue;
      const { x, y, z, type } = placed;
      if (!types.has(type))
        types.set(type, {
          swatch: paint(type.name),
          parts: (detailed ? HC.detail.components(type) : null) ?? shape(type),
        });
      const { swatch, parts } = types.get(type);
      let center;
      for (const [part, [a, b, c, l, m, n, accent]] of parts.entries()) {
        const X = x + a,
          Z = z + c;
        const [u, v, L, N] = [
          [X, Z, l, n],
          [d - Z - n, X, n, l],
          [w - X - l, d - Z - n, l, n],
          [Z, w - X - l, n, l],
        ][turn];
        if (type.joined && !part) center = [u + L / 2, y + 0.5, v + N / 2];
        boxes.push({
          x: u,
          y: y + b,
          z: v,
          w: L,
          h: m,
          d: N,
          layer: layers.get(block),
          sourceY: y,
          swatch: accent ?? swatch,
          type,
          part,
          center,
        });
      }
    }
    return { boxes, size: turn % 2 ? [d, h, w] : [w, h, d] };
  }

  function visible(layer, settings) {
    return (
      settings.mode === "all" ||
      (settings.mode === "slice" ? layer === settings.layer : layer <= settings.layer)
    );
  }

  // Keep source coordinates even when the selection includes blank margins.
  function layerRange(scene) {
    const ys = levels(scene);
    return { first: ys[0], last: ys.at(-1) };
  }

  const largeBuild = (scene) => scene.blocks.length > 8192;
  function configure(scene, index) {
    return {
      scene,
      label: "HC" + index,
      dye: "red",
      turn: 0,
      offset: [2, 0, 0],
      layer: layerRange(scene).first,
      mode: largeBuild(scene) ? "slice" : "all",
      site: [0, 64, 0],
      style: "outline",
    };
  }

  // An original, small example with deliberately asymmetric roof and garden.
  function example() {
    const grid = new Map(),
      palette = new Map();
    function place(x, y, z, name, states = {}) {
      const key = [x, y, z].join(",");
      if (!name) return grid.delete(key);
      const id = name + JSON.stringify(states);
      if (!palette.has(id)) palette.set(id, { name, states });
      grid.set(key, { x, y, z, type: palette.get(id) });
    }
    for (let x = 0; x < 17; x++)
      for (let z = 0; z < 14; z++) {
        const edge = Math.min(x, 16 - x) + Math.min(z, 13 - z);
        if (edge < 2) continue;
        place(x, 0, z, edge < 4 ? "cobblestone" : "dirt");
        place(
          x,
          1,
          z,
          z >= 10 && x < 6 && x < z - 7
            ? "water"
            : x >= 8 && x < 10 && z > 8
              ? "coarse_dirt"
              : "grass_block"
        );
      }
    for (let x = 5; x <= 13; x++)
      for (let z = 3; z <= 9; z++) {
        place(x, 2, z, "stone_bricks");
        if (x !== 5 && x !== 13 && z !== 3 && z !== 9) continue;
        for (let y = 3; y <= 6; y++) {
          const post =
            ((x === 5 || x === 13 || x === 9) && (z === 3 || z === 9)) ||
            ((x === 5 || x === 13) && z === 6);
          const window =
            y >= 4 &&
            y <= 5 &&
            ((z === 9 && [6, 7, 11, 12].includes(x)) || (x === 13 && (z === 4 || z === 8)));
          place(x, y, z, post || y === 6 ? "spruce_log" : window ? "glass" : "oak_planks");
        }
      }
    for (const y of [3, 4]) place(9, y, 9, null);
    for (const x of [6, 7, 11, 12]) {
      for (const y of [4, 5]) place(x, y, 8, "shroomlight");
      place(x, 3, 10, "spruce_slab", { type: "top" });
    }
    for (const x of [8, 10]) place(x, 8, 9, "glass");
    for (let x = 4; x <= 14; x++) {
      const rise = 5 - Math.abs(x - 9);
      for (let z = 2; z <= 10; z++) {
        if (x >= 5 && x <= 13 && (z === 3 || z === 9))
          for (let y = 7; y < 6 + rise; y++) place(x, y, z, x === 9 ? "spruce_log" : "oak_planks");
        const end = z === 2 || z === 10;
        place(
          x,
          6 + rise,
          z,
          x === 9 ? "dark_oak_planks" : end ? "spruce_stairs" : "warped_stairs",
          { facing: x < 9 ? "east" : "west" }
        );
        if (end && rise)
          place(x, 5 + rise, z, "dark_oak_stairs", {
            facing: x < 9 ? "west" : "east",
            half: "top",
          });
      }
    }
    for (let x = 8; x <= 10; x++) {
      place(x, 2, 10, "oak_planks");
      place(x, 2, 11, "oak_stairs", { facing: "north" });
    }
    for (const x of [7, 11]) {
      place(x, 2, 11, "spruce_log");
      for (let y = 3; y < 6; y++) place(x, y, 11, "spruce_fence");
      place(x, 5, 10, "lantern", { hanging: "true" });
    }
    for (let x = 7; x <= 11; x++) {
      place(x, 6, 10, "spruce_planks");
      place(x, 6, 11, "spruce_stairs", { facing: "north" });
    }
    place(9, 7, 10, "lantern");
    place(14, 2, 7, "barrel", { facing: "south" });
    place(14, 3, 7, "lantern");
    for (let y = 8; y <= 11; y++) place(11, y, 5, "bricks");
    place(11, 12, 5, "stone_slab");
    function pine(x, z, h) {
      for (let i = 0; i < h; i++) place(x, 2 + i, z, "spruce_log");
      for (let i = 0; i < 7; i++) {
        const r = [2, 1, 2, 1, 1, 0, 0][i];
        for (let a = -r; a <= r; a++)
          for (let b = -r; b <= r; b++)
            if (
              Math.abs(a) + Math.abs(b) <= r + (i % 2 === 0 && r === 2 ? 1 : 0) &&
              !grid.has([x + a, h + i, z + b].join())
            )
              place(x + a, h + i, z + b, "spruce_leaves");
      }
    }
    pine(2, 4, 7);
    pine(2, 8, 4);
    pine(14, 2, 5);
    for (const [x, z] of [
      [13, 10],
      [14, 9],
      [12, 11],
      [5, 10],
      [6, 11],
      [14, 6],
      [4, 9],
      [15, 6],
      [14, 10],
      [6, 10],
      [4, 10],
      [15, 5],
      [14, 4],
      [14, 5],
    ])
      place(x, 2, z, "oak_leaves");
    for (const [x, z] of [
      [13, 10],
      [6, 11],
      [15, 6],
    ])
      place(x, 3, z, "cherry_leaves");
    for (const [x, z] of [
      [6, 12],
      [7, 12],
      [11, 12],
      [12, 12],
      [15, 8],
      [15, 9],
      [3, 9],
      [4, 9],
      [5, 11],
      [13, 11],
    ])
      place(x, 2, z, (x + z) % 2 ? "poppy" : "dandelion");
    return {
      name: "Pinewood cabin",
      size: [17, 14, 14],
      blocks: [...grid.values()],
      overlays: 0,
      format: "Example",
    };
  }

  Object.assign(HC, {
    dyes,
    paint,
    plan,
    visible,
    buildLayers,
    levels,
    layerRange,
    largeBuild,
    configure,
    example,
  });
})();
