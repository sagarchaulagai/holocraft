// HoloCraft adapter for the pinned renderer. See src/render/renderer.js.
(() => {
  "use strict";
  const { BlockGeoMaker, TextureAtlas, PolyMeshMaker, getGeoSpaceBlockPos, data } = HC.renderer;
  const directions = ["down", "up", "north", "south", "west", "east"];
  const pistonDirections = ["down", "up", "south", "north", "east", "west"];
  const vectors = [
    [0, -1, 0],
    [0, 1, 0],
    [0, 0, -1],
    [0, 0, 1],
    [-1, 0, 0],
    [1, 0, 0],
  ];
  const bit = (v) => Number(v === true || v === "true" || v === 1);
  const cardinal = ["north", "east", "south", "west"];
  const opposite = (f) => directions[directions.indexOf(f) ^ 1];
  const aliases = new Map(
    Object.entries({
      bricks: "brick_block",
      note_block: "noteblock",
      slime_block: "slime",
      powered_rail: "golden_rail",
      oak_sign: "standing_sign",
      oak_wall_sign: "wall_sign",
      tripwire: "trip_wire",
      oak_fence_gate: "fence_gate",
      oak_trapdoor: "trapdoor",
      wall_torch: "torch",
      redstone_wall_torch: "redstone_torch",
      grass_block: "grass",
      bubble_column: "water",
      shulker_box: "undyed_shulker_box",
    })
  );
  const piston = (n) => n === "sticky_piston" || n === "piston";
  const chest = (n) => n === "chest" || n === "trapped_chest";
  // The renderer rotates its templates from Bedrock states. A Java state is not
  // interchangeable with the number of the same direction in Bedrock.
  function translate({ name, states: s, joined }, bedrock = false) {
    const f = s.facing ?? s["minecraft:cardinal_direction"] ?? "north";
    if (piston(name)) {
      const dir = s.facing_direction ?? pistonDirections.indexOf(f);
      const State = s.hc_piston_state ?? (bit(s.extended) ? 2 : 0);
      return { name, states: { facing_direction: dir }, blockEntityData: { State } };
    }
    if (chest(name))
      return {
        name: joined ? "hc_double_" + name : name,
        states: {
          "minecraft:cardinal_direction":
            s.facing ??
            s["minecraft:cardinal_direction"] ??
            directions[s.facing_direction] ??
            "north",
        },
      };
    if (name === "bed" || name.endsWith("_bed")) {
      const color = HC.dyes.indexOf(name.slice(0, -4));
      return {
        name: "bed",
        states: {
          direction: s.direction ?? ["south", "west", "north", "east"].indexOf(f),
          head_piece_bit: s.head_piece_bit ?? Number(s.part === "head"),
        },
        blockEntityData: { color: color < 0 ? 14 : 15 - color },
      };
    }
    if (!bedrock && name.endsWith("_door"))
      return {
        name: name === "oak_door" ? "wooden_door" : name,
        states: {
          "minecraft:cardinal_direction": f,
          open_bit: bit(s.open),
          door_hinge_bit: Number(s.hinge === "right"),
          upper_block_bit: Number(s.half === "upper"),
        },
      };
    if (bedrock && name !== "redstone_wire") return { name, states: { ...s } };
    const states = {};
    if (name === "redstone_wire") {
      for (const side of cardinal) states["redstone_" + side] = s[side] ?? "none";
      states.redstone_signal = Math.min(
        15,
        Math.max(0, Math.trunc(Number(s.power ?? s.redstone_signal) || 0))
      );
    } else if (name === "oak_sign") {
      states.ground_sign_direction = Number(s.rotation) || 0;
    } else if (name === "oak_wall_sign") {
      states.facing_direction = directions.indexOf(f);
    } else if (name === "tripwire" || name === "tripwire_hook") {
      states.attached_bit = bit(s.attached);
      states.powered_bit = bit(s.powered);
      if (name === "tripwire_hook") states.direction = (cardinal.indexOf(f) + 2) % 4;
      else for (const side of cardinal) states["minecraft:connection_" + side] = bit(s[side]);
    } else if (name === "lava_cauldron") {
      states.cauldron_liquid = "lava";
      states.fill_level = 6;
    } else if (name === "composter") {
      states.composter_fill_level = Number(s.level) || 0;
    } else if (name === "comparator" || name === "repeater") {
      states["minecraft:cardinal_direction"] = opposite(f);
      if (name === "repeater")
        states.repeater_delay = Math.max(0, Math.min(3, (Number(s.delay) || 1) - 1));
      else states.output_subtract_bit = Number(s.mode === "subtract");
      name = (bit(s.powered) ? "powered_" : "unpowered_") + name;
    } else if (name === "observer") {
      states["minecraft:facing_direction"] = f;
      states.powered_bit = bit(s.powered);
    } else if (["dropper", "dispenser", "barrel", "hopper", "ladder"].includes(name)) {
      states.facing_direction = directions.indexOf(
        s.facing ?? (name === "hopper" ? "down" : "north")
      );
      if (name === "barrel") states.open_bit = bit(s.open);
    } else if (name.endsWith("torch")) {
      states.torch_facing_direction = name.includes("wall") ? opposite(f) : "top";
      if (name.startsWith("redstone") && s.lit === "false") name = "unlit_redstone_torch";
    } else if (name.endsWith("rail")) {
      states.rail_direction = Math.max(
        0,
        [
          "north_south",
          "east_west",
          "ascending_east",
          "ascending_west",
          "ascending_north",
          "ascending_south",
          "south_east",
          "south_west",
          "north_west",
          "north_east",
        ].indexOf(s.shape)
      );
      if (name !== "rail") states.rail_data_bit = bit(s.powered);
    } else if (name === "brewing_stand") {
      for (const [i, key] of ["a", "b", "c"].entries())
        states["brewing_stand_slot_" + key + "_bit"] = bit(s["has_bottle_" + i]);
    } else if (name === "lever") {
      const axis = f === "north" || f === "south" ? "north_south" : "east_west";
      states.lever_direction =
        s.face === "wall" ? f : (s.face === "ceiling" ? "down_" : "up_") + axis;
      states.open_bit = bit(s.powered);
    } else if (name.endsWith("_button")) {
      states.facing_direction = directions.indexOf(
        s.face === "floor" ? "up" : s.face === "ceiling" ? "down" : f
      );
      states.button_pressed_bit = bit(s.powered);
    } else if (name.endsWith("_wall")) {
      states.wall_post_bit = bit(s.up);
      for (const side of cardinal)
        states["wall_connection_type_" + side] = s[side] === "low" ? "short" : (s[side] ?? "none");
    } else if (name.endsWith("_stairs") || name.endsWith("_trapdoor")) {
      states.upside_down_bit = Number(s.half === "top");
      if (name.endsWith("_stairs"))
        states.weirdo_direction = ["east", "west", "south", "north"].indexOf(f);
      else {
        states.direction = ["east", "west", "south", "north"].indexOf(f);
        states.open_bit = bit(s.open);
      }
    } else if (name.endsWith("_slab")) {
      if (s.type === "double") name = name.replace(/_slab$/, "_double_slab");
      else states["minecraft:vertical_half"] = s.type ?? "bottom";
    } else if (name.endsWith("_fence") || name === "iron_bars") {
      for (const side of cardinal) states["minecraft:connection_" + side] = bit(s[side]);
    } else if (name.endsWith("_fence_gate")) {
      states.in_wall_bit = bit(s.in_wall);
      states.open_bit = bit(s.open);
      states.direction = (2 + cardinal.indexOf(f)) % 4;
    } else if (name === "glow_lichen") {
      states.multi_face_direction_bits = ["down", "up", "south", "west", "north", "east"].reduce(
        (m, k, i) => m | (bit(s[k]) << i),
        0
      );
    } else if (name === "lantern" || name === "soul_lantern") states.hanging = bit(s.hanging);
    else if (name === "scaffolding") states.stability = Number(s.distance) || 0;
    else if (["water", "lava", "bubble_column"].includes(name))
      states.liquid_depth = Number(s.level) || 0;
    else if (s.axis) states.pillar_axis = s.axis;
    return { name: aliases.get(name) ?? name, states };
  }

  // Extend the 14-pixel single-chest templates around the same pivot.
  const shapes = structuredClone(data.blockShapes);
  const geos = { ...data.blockShapeGeos };
  for (const name of ["chest", "trapped_chest"]) {
    const sheet = name === "chest" ? "double_normal" : "trapped_double";
    shapes.individualBlocks["hc_double_" + name] = "hc_double<textures/entity/chest/" + sheet + ">";
  }
  geos.hc_double = structuredClone(geos.chest);
  for (const [i, row] of geos.hc_double.entries()) {
    row.textureSize = [128, 64];
    if (i < 2) {
      row.pos[0] = -7;
      row.size[0] = 30;
      row.uv.down[0] = 44;
      row.uv.south = [58, row.uv.north[1]];
    }
  }
  function layout(scene) {
    const layers = HC.buildLayers(scene);
    const pairs = HC.detail.pairedChests(scene.blocks),
      wires = HC.detail.wireStates(scene.blocks);
    const bedrock = scene.format?.startsWith("Bedrock");
    const index = new Map(scene.blocks.map((b) => [[b.x, b.y, b.z].join(), b]));
    const heads = new Set();
    for (const { x, y, z, type: t } of scene.blocks)
      if (piston(t.name)) {
        const p = translate(t, bedrock);
        if (![1, 2].includes(p.blockEntityData.State)) continue;
        const dir = pistonDirections[p.states.facing_direction];
        const [dx, dy, dz] = vectors[directions.indexOf(dir)] ?? [0, 0, 0];
        const mate = index.get([x + dx, y + dy, z + dz].join());
        if (
          mate &&
          [
            "piston_head",
            "pistonArmCollision",
            "stickyPistonArmCollision",
            "piston_arm_collision",
            "sticky_piston_arm_collision",
          ].includes(mate.type.name) &&
          (!mate.type.states.facing || mate.type.states.facing === dir)
        )
          heads.add(mate);
      }
    const palette = [],
      ids = new Map(),
      cells = [];
    for (const [sourceIndex, original] of scene.blocks.entries()) {
      if (heads.has(original)) continue;
      const b = pairs.has(original) ? pairs.get(original) : (wires.get(original) ?? original);
      if (!b) continue;
      const t = translate(b.type, bedrock);
      let { x, y, z } = b;
      // The renderer draws the whole door at its base and the bed at its head.
      // Keep both original cells in the planner and in validation.
      if (t.name.endsWith("_door") && t.states.upper_block_bit) {
        const base = index.get([x, y - 1, z].join());
        if (base?.type.name === b.type.name) continue;
        t.states.upper_block_bit = 0;
      }
      if (t.name === "bed" && !t.states.head_piece_bit) {
        const [dx, , dz] = vectors[[3, 4, 2, 5][t.states.direction]] ?? [0, 0, 0];
        const head = index.get([x + dx, y, z + dz].join());
        if (head?.type.name === b.type.name && translate(head.type, bedrock).states.head_piece_bit)
          continue;
        t.states.head_piece_bit = 1;
      }
      if (b.type.joined) {
        if (["north", "south"].includes(t.states["minecraft:cardinal_direction"])) x += 0.5;
        else z += 0.5;
      }
      const k = JSON.stringify(t);
      if (!ids.has(k)) {
        ids.set(k, palette.length);
        palette.push(t);
      }
      cells.push({ x, y, z, sourceIndex, layer: layers.get(original), id: ids.get(k) });
    }
    return { palette, cells };
  }
  async function templates(scene) {
    const { palette, cells } = layout(scene);
    const entities = {
      entityModelToCubes() {
        throw Error("For external entity models, load a matching hologram pack.");
      },
    };
    const maker = new BlockGeoMaker(
      { SCALE: 0.95, IGNORED_BLOCKS: [] },
      entities,
      shapes,
      geos,
      data.blockStateDefinitions,
      { grass: 0, stone_slab: 0, ...data.blockEigenvariants }
    );
    const atlas = new TextureAtlas(
      {},
      null,
      data.blocks,
      data.terrain,
      [],
      data.textureAtlasMappings
    );
    const { templates: raw, centersOfMass } = await maker.makePolyMeshTemplates(palette);
    const refs = Array.from(maker.textureRefs);
    const fragments = await atlas.makeAtlas(refs);
    return { cells, palette, refs, fragments, atlas, raw, maker, centersOfMass };
  }
  const prefix = "textures/blocks/";
  const blockPath = (path) => (path?.startsWith(prefix) ? path.slice(prefix.length) : null);
  async function loadArt(load, guides) {
    if (load.hologram) {
      HC.need(
        guides.length === 1 && guides[0].style === "print",
        "Use one guide and the default renderer for a matching hologram pack."
      );
      return load();
    }
    const paths = HC.detail.paths(guides);
    for (const g of guides)
      if (g.style === "print") {
        const { fragments } = await templates(g.scene);
        for (const f of fragments) {
          const id = blockPath(f.texturePath);
          if (id) paths.add(id);
          if (Object.hasOwn(installed, id)) paths.add(installed[id]);
        }
      }
    return load(
      paths,
      guides.every((g) => g.style === "print")
    );
  }
  // Use the installed color variants when no editable texture was provided.
  const installed = {
    grass_top: "grass_carried",
    water_still_grey: "water_still",
    water_flow_grey: "water_flow",
  };
  const frames = {
    water_still: 32,
    water_flow: 32,
    lava_still: 32,
    lava_flow: 16,
    soul_fire_0: 32,
    fire_0: 32,
  };
  function sheet(fragments, atlas, images) {
    const tiles = new Map();
    const refs = fragments.map((f) => {
      const source = blockPath(f.texturePath);
      const id = !images.has(source) && images.has(installed[source]) ? installed[source] : source;
      const tint = id === source ? f.tint : undefined;
      const dust = id === "redstone_dust_line" || id === "redstone_dust_cross";
      // grass_side uses its alpha as a biome tint mask in terrain rendering.
      // A plain entity shader interprets that mask as holes in the dirt.
      const bank = id === "grass_side";
      if (!dust && !bank && !images.has(id)) {
        const path = Object.hasOwn(installed, id)
          ? "textures/blocks/" + installed[id]
          : f.texturePath;
        HC.need(/^textures\/[a-zA-Z0-9_/-]+$/.test(path), "Unknown texture reference.");
        return { path, frames: frames[blockPath(path)] ?? 1 };
      }
      const key = JSON.stringify([id, tint, f.opacity, f.tintLikePng]);
      if (!tiles.has(key)) {
        const line = id === "redstone_dust_line";
        const pixels =
          images.get(id) ??
          (bank
            ? new Uint8Array(16 * 16 * 4)
            : HC.detail.dustPixels({ rgb: [255, 255, 255], mask: line ? 10 : 15, line }));
        const w = Math.sqrt(pixels.length / 4);
        let image = { width: w, height: w, data: pixels };
        if (tint && (!bank || images.has(id)))
          image = atlas.tintImageData(image, tint, images.has("#tga/" + id) && !f.tintLikePng);
        if (bank) {
          const grass = tint?.map((n) => Math.round(255 * n)) ?? [121, 192, 90];
          const data = new Uint8ClampedArray(image.data);
          for (let y = 0; y < w; y++)
            for (let x = 0; x < w; x++) {
              const i = (y * w + x) * 4;
              if (!data[i + 3])
                data.set(
                  HC.surfaces.pixel(
                    grass,
                    "bank",
                    Math.floor((16 * x) / w),
                    Math.floor((16 * y) / w)
                  ),
                  i
                );
              data[i + 3] = 255;
            }
          image = { width: w, height: w, data };
        }
        if (f.opacity !== 1) {
          image = { ...image, width: w, height: w, data: new Uint8ClampedArray(image.data) };
          for (let i = 3; i < image.data.length; i += 4) image.data[i] *= f.opacity;
        }
        tiles.set(key, { index: tiles.size, image });
      }
      return { path: "", ...tiles.get(key) };
    });
    const rows = Array.from(tiles.values());
    const pitch = 2 ** Math.ceil(Math.log2(Math.max(16, ...rows.map((t) => t.image.width)) + 8));
    const width = pitch * 8,
      height = pitch * 2 ** Math.ceil(Math.log2(Math.max(1, rows.length / 8)));
    HC.need(height <= 8192, "Too many tint variants in this texture pack.");
    const uvs = refs.map(({ image, index, frames = 1 }, i) => {
      const { uv, uvSize, opacity } = fragments[i];
      const size = image?.width ?? 1;
      const offset = image ? [pitch * (index % 8) + 4, pitch * Math.floor(index / 8) + 4] : [0, 0];
      const lo = uv.map((n) => Math.max(0, n)),
        hi = uv.map((n, j) => Math.min(1, n + uvSize[j]));
      if (image && [...lo, ...hi].every((n) => Number.isInteger(n * size))) {
        const bounds = atlas.bounds(
          image,
          lo[0] * size,
          lo[1] * size,
          (hi[0] - lo[0]) * size,
          (hi[1] - lo[1]) * size
        );
        if (bounds.minX <= bounds.maxX && bounds.minY <= bounds.maxY) {
          lo[0] = bounds.minX / size;
          lo[1] = bounds.minY / size;
          hi[0] = (bounds.maxX + 1) / size;
          hi[1] = (bounds.maxY + 1) / size;
        }
      }
      const result = {
        uv: lo.map((n, j) => (offset[j] + n * size) / (image ? (j ? height : width) : 1)),
        uvSize: hi.map((n, j) => ((n - lo[j]) * size) / (image ? (j ? height : width) : 1)),
        transparency: 1 - opacity,
      };
      if (lo.some((n, j) => n !== uv[j] || hi[j] !== uv[j] + uvSize[j])) {
        result.crop = {
          x: (lo[0] - uv[0]) / uvSize[0],
          y: (lo[1] - uv[1]) / uvSize[1],
          w: (hi[0] - lo[0]) / uvSize[0],
          h: (hi[1] - lo[1]) / uvSize[1],
        };
      }
      result.uv[1] /= frames;
      result.uvSize[1] /= frames;
      return result;
    });
    const png = (percent = 100) =>
      HC.png(width, height, (x, y) => {
        const row = rows[Math.floor(y / pitch) * 8 + Math.floor(x / pitch)];
        if (!row) return [0, 0, 0, 0];
        const { width: w, data } = row.image;
        const sample = (n) => Math.min(w - 1, Math.max(0, (n % pitch) - 4));
        const p = 4 * (sample(y) * w + sample(x));
        return [data[p], data[p + 1], data[p + 2], Math.round((data[p + 3] * percent) / 100)];
      });
    return { refs, uvs, textureWidth: 1, textureHeight: 1, png, width, height };
  }
  // Upstream model space has negative X toward east. Rotate both normals and
  // positions in that space, then move the rotated selection into its bounds.
  function rotate([x, y, z], turn, center) {
    for (let i = 0; i < turn; i++) [x, z] = [z, 2 * center - x];
    return [x, y, z];
  }
  async function fromTemplates(scene, images) {
    const { cells, raw, maker, centersOfMass, fragments, atlas, palette } = await templates(scene);
    const mapped = sheet(fragments, atlas, images);
    const geometry = maker.scalePolyMeshTemplates(
      raw.map((faces) => BlockGeoMaker.resolveTemplateFaceUvs(faces, mapped)),
      centersOfMass
    );
    const layers = geometry.map((faces, i) => {
      HC.need(
        faces.length,
        "No block model for " + palette[i].name + ". Load a matching hologram pack."
      );
      const byPath = new Map();
      for (const [j, face] of faces.entries()) {
        const { path } = mapped.refs[raw[i][j].textureRefI];
        if (!byPath.has(path)) byPath.set(path, []);
        byPath.get(path).push(face);
      }
      return byPath;
    });
    return { cells, mapped, layers };
  }
  // Resolve neighboring blocks and rotate the palette once for a whole guide.
  // A preview can then build different layers without losing connected shapes.
  async function prepare(g, images) {
    const source = images.get("#hologram");
    const { cells, mapped, layers } = source
      ? HC.fromHologram(g.scene, source)
      : await fromTemplates(g.scene, images);
    for (const paths of layers)
      for (const faces of paths.values())
        for (const face of faces) {
          face.normal = rotate(face.normal, g.turn, 0);
          for (const v of face.vertices) v.pos = rotate(v.pos, g.turn, 8);
        }
    return { cells, mapped, layers, hologram: !!source };
  }
  function makeMesh(batch) {
    const mesh = new PolyMeshMaker(batch.palette);
    for (const [id, pos] of batch.positions) mesh.add(id, pos);
    return mesh.export();
  }
  async function compile(g, knot, live, images, prepared) {
    const { cells, mapped, layers, hologram } = prepared ?? (await prepare(g, images));
    const groups = new Map();
    const [w, , d] = g.scene.size,
      [ox, oy, oz] = g.offset;
    // The same mesh serves Classic layers and Smart steps. Bind ownership
    // before transforming vertices, including paired and overhanging models.
    const plan = g.smart ? g.plan : null;
    for (const { x, y, z, id, layer, sourceIndex } of cells) {
      const step = plan?.owner[sourceIndex],
        focus = plan?.focus[sourceIndex];
      const partition = plan ? [layer, step, focus].join() : layer;
      if (!live && !HC.visible(layer, g)) continue;
      const [u, v] = [
        [x, z],
        [d - 1 - z, x],
        [w - 1 - x, d - 1 - z],
        [z, w - 1 - x],
      ][g.turn];
      const pos = getGeoSpaceBlockPos([u + ox, y + oy - (knot ? 0.5 : 0), v + oz]);
      for (const [path, faces] of layers[id]) {
        if (!groups.has(path)) groups.set(path, new Map());
        const group = groups.get(path);
        if (!group.has(partition)) group.set(partition, []);
        const batches = group.get(partition);
        let batch = batches.at(-1);
        if (!batch || batch.count + faces.length > 12000) {
          batch = { layer, step, focus, palette: [], ids: new Map(), positions: [], count: 0 };
          batches.push(batch);
        }
        if (!batch.ids.has(id)) {
          batch.ids.set(id, batch.palette.length);
          batch.palette.push(faces);
        }
        batch.count += faces.length;
        batch.positions.push([batch.ids.get(id), pos]);
      }
    }
    const passes = new Map();
    const defer = HC.largeBuild(g.scene);
    for (const [path, group] of groups) {
      const parts = [];
      for (const batches of group.values())
        for (const [index, batch] of batches.entries()) {
          const part = {
            y: batch.layer,
            index,
            faces: batch.count,
            ...(plan ? { step: batch.step, focus: batch.focus } : {}),
          };
          // Large meshes live only while this batch is drawn or serialized.
          // Counting faces must never force the vertex arrays into memory.
          if (defer)
            Object.defineProperty(part, "poly_mesh", {
              enumerable: true,
              get: () => makeMesh(batch),
            });
          else part.poly_mesh = makeMesh(batch);
          parts.push(part);
        }
      passes.set(path, parts);
    }
    return { passes, mapped, hologram };
  }
  HC.print = { translate, layout, templates, loadArt, prepare, compile };
})();
