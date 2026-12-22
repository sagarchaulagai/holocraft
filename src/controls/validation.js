// Client-only validation adapted from the upstream block_validation particle
// and handleBlockValidation.
(() => {
  "use strict";
  const equivalent = [
    ["powered_repeater", "unpowered_repeater"],
    ["powered_comparator", "unpowered_comparator"],
    ["redstone_torch", "unlit_redstone_torch"],
    ["redstone_lamp", "lit_redstone_lamp"],
    ["furnace", "lit_furnace"],
    ["blast_furnace", "lit_blast_furnace"],
    ["smoker", "lit_smoker"],
    ["water", "flowing_water"],
    ["lava", "flowing_lava"],
    ["redstone_ore", "lit_redstone_ore"],
  ];
  const variants = new Map(equivalent.flatMap((row) => row.map((id) => [id, row])));
  // Some rendering aliases refer to texture names, not world block IDs.
  const aliases = new Map([
    ["grass", "grass_block"],
    ["grass_block", "grass_block"],
    ["bubble_column", "bubble_column"],
    ["soul_wall_torch", "soul_torch"],
  ]);
  function targets(type, bedrock) {
    const original = type.name.replace(/^minecraft:/, "");
    if (/^(air|void_air|cave_air|structure_void)$/.test(original)) return [];
    if (original.includes(":")) return [original];
    if (original === "piston_head")
      return ["minecraft:piston_arm_collision", "minecraft:sticky_piston_arm_collision"];
    const name = aliases.get(original) ?? (bedrock ? original : HC.print.translate(type).name);
    return (variants.get(name) ?? [name]).map((n) => "minecraft:" + n);
  }
  function session(prefix) {
    const v = "v." + prefix,
      t = "t." + prefix + "matches";
    const enabled = "(" + v + "check??0)&&!(" + v + "hidden??0)";
    const active = enabled + "&&!(" + v + "restart??0)";
    // A new pass retires the previous emitters for one frame. Recheck
    // periodically so removing an already matched block is detected too.
    const update =
      "(" +
      enabled +
      "&&math.abs(q.time_stamp-(" +
      v +
      "started??-101))>=100)?{" +
      v +
      "restart=1;};" +
      "(" +
      v +
      "restart||!" +
      v +
      "check||" +
      v +
      "hidden)?{" +
      v +
      "needed=0;" +
      v +
      "matched=0;" +
      t +
      "=0;" +
      v +
      "started=q.time_stamp;};" +
      "(" +
      active +
      ")?{" +
      v +
      "matched=(" +
      t +
      "??" +
      v +
      "matched);" +
      t +
      "=" +
      v +
      "matched;};";
    const done = "(" + v + "needed??0)>0&&(" + v + "matched??0)==(" + v + "needed??0)";
    return {
      update,
      active,
      counter: t,
      needed: v + "needed",
      status: [
        { hc_checking: enabled + "&&((" + done + ")?0:1)" },
        { hc_complete: active + "&&" + done },
      ],
    };
  }
  function particle(identifier, texture, blocks, counter) {
    return {
      format_version: "1.10.0",
      particle_effect: {
        description: {
          identifier,
          basic_render_parameters: { material: "particles_alpha", texture },
        },
        components: {
          "minecraft:emitter_initialization": { creation_expression: "v.retired=0;" },
          "minecraft:emitter_rate_instant": { num_particles: 1 },
          "minecraft:emitter_lifetime_events": { expiration_event: "retire" },
          "minecraft:emitter_shape_point": { offset: [0, 0, 0] },
          "minecraft:particle_expire_if_in_blocks": blocks,
          "minecraft:particle_lifetime_expression": { expiration_expression: "v.retired" },
          "minecraft:particle_lifetime_events": { expiration_event: "matched" },
          // Probe at the center, but float the visible part above the cell.
          "minecraft:particle_appearance_billboard": {
            size: [0.21, 1.25],
            facing_camera_mode: "lookat_y",
            uv: { texture_width: 12, texture_height: 64, uv: [0, 0], uv_size: [12, 64] },
          },
        },
        events: {
          retire: { expression: "v.retired=1;" },
          matched: { expression: "(!v.retired)?{" + counter + "=(" + counter + "??0)+1;};" },
        },
      },
    };
  }
  function marker(x, y) {
    const mark = (x, y) => x >= 4 && x <= 7 && ((y >= 3 && y <= 11) || (y >= 14 && y <= 17));
    if (mark(x, y)) return [255, 59, 46, 255];
    const edge = mark(x + 1, y) || mark(x - 1, y) || mark(x, y + 1) || mark(x, y - 1);
    return edge ? [61, 8, 14, 255] : [0, 0, 0, 0];
  }
  async function install({ key, index, g, knot, desc, extras, state, gate, root, reference }) {
    const ref = "guide" + index,
      session = state.validation;
    const texture = "textures/hc/" + key + "_mismatch";
    extras[texture + ".png"] ??= await HC.png(12, 64, marker);
    const effects = (desc.particle_effects ??= {});
    const controllers = {},
      byLayer = new Map(),
      types = new Map();
    const [w, , d] = g.scene.size,
      [ox, oy, oz] = g.offset;
    const bedrock = g.scene.format?.startsWith("Bedrock");
    const source = new Map(reference?.blocks.map((b) => [[b.x, b.y, b.z].join(), b.type]));
    root.locators = {};
    for (const [b, layer] of HC.buildLayers(g.scene)) {
      const { x, y, z } = b;
      const expected = source.get([x, y, z].join());
      const blocks = b.targets ?? targets(expected ?? b.type, !!expected || bedrock);
      if (!blocks.length) continue;
      const id = blocks.join(",");
      if (!types.has(id)) {
        const effect = ref + "_probe" + types.size;
        const identifier = key + ":" + effect;
        types.set(id, effect);
        effects[effect] = identifier;
        extras["particles/" + key + "_" + effect + ".json"] = particle(
          identifier,
          texture,
          blocks,
          session.counter
        );
      }
      const [u, v] = [
        [x, z],
        [d - 1 - z, x],
        [w - 1 - x, d - 1 - z],
        [z, w - 1 - x],
      ][g.turn];
      const locator = g.link ? b.locator : ref + "_b" + x + "_" + y + "_" + z;
      // The root is the same animated bone used for movement and turns.
      // Mesh and native cube guides use opposite signs for model X.
      root.locators[locator] = [
        (g.style === "print" ? -16 : 16) * (u + ox),
        16 * (y + oy) + (knot ? 0 : 8),
        16 * (v + oz),
      ];
      if (!byLayer.has(layer)) byLayer.set(layer, []);
      byLayer.get(layer).push({ effect: types.get(id), locator });
    }
    // One independent state machine per construction layer supports all,
    // single and cumulative views without duplicating thousands of probes.
    for (const [y, probes] of byLayer) {
      const alias = ref + "_check" + y;
      const name = "controller.animation." + key + "." + alias;
      const selected = state.checkLayer ? "&&(" + state.checkLayer(y) + ")" : "";
      const active = "(" + session.active + ")&&(" + state.filter(y) + ")" + selected;
      desc.animations[alias] = name;
      desc.scripts.animate.push({ [alias]: gate });
      controllers[name] = {
        initial_state: "idle",
        states: {
          idle: { transitions: [{ scan: active }] },
          scan: {
            on_entry: [session.needed + "=" + session.needed + "+" + probes.length + ";"],
            particle_effects: probes,
            transitions: [{ idle: "(" + active + ")?0:1" }],
          },
        },
      };
    }
    extras["animation_controllers/" + key + "_" + ref + ".validation.json"] = {
      format_version: "1.10.0",
      animation_controllers: controllers,
    };
  }
  HC.validation = { targets, session, install };
})();
