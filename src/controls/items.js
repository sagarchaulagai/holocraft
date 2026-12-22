// Local air-swing controls adapted from the upstream playerControls.js and
// entityScripts.molang.js.
// Temporary values across actors are best effort. Keep drawing independent.
(() => {
  "use strict";
  const bindings = [
    ["feather", "Hide or show", "Hide or show"],
    ["leather", "Next layer", "Previous layer"],
    ["flint", "Single or cumulative", "Single or cumulative"],
    ["stick", "Move along view", "Move opposite view"],
    ["copper_ingot", "Turn 90 degrees", "Turn back"],
    ["amethyst_shard", "Raise opacity", "Lower opacity"],
    ["iron_ingot", "Toggle validation", "Toggle validation"],
    ["paper", "All layers", "Reset guide"],
  ];
  const title = (id) =>
    id
      .split("_")
      .map((s) => s[0].toUpperCase() + s.slice(1))
      .join(" ");
  function instructions(multi = false, library = false, linked = false, large = false) {
    return [
      "Left-click once in empty air for each control. Keep clear of blocks, players and the cushion.",
      linked
        ? "Swing an arrow for next pack, sneak and swing for previous. Use F10 or Tools to choose by name."
        : library
          ? "Swing an arrow for the next build, sneak and swing for the previous. Tools > Guide switches builds too."
          : multi
            ? "Swing an arrow to cycle guides. Sneak and swing it to stop."
            : "Ready immediately. No selection step.",
      "Swing a feather twice to hide and restore the build. A received swing briefly flashes cyan above the anchor.",
      "Leather cycles through the occupied layers. Sneak to reverse. Floor components follow their supports.",
      ...(large
        ? [
            "Large builds wrap between the first and last layers. Use paper to show all layers. Placement checks cover only the selected layer.",
          ]
        : ["Stepping past the last layer shows all layers."]),
      "Amethyst shard adjusts opacity in 10% steps from 40% to 100%. Only embedded textures can fade.",
      "Swing an iron ingot to check placement. Red ! marks missing or incorrect blocks. Swing again to stop.",
      "Amber means checking. Green means all expected blocks matched. Air and block states are ignored.",
      "If nothing responds, try disabling Paper Doll and switching between first and third person.",
      "These local controls can conflict with player animation and render packs. Edits can reset on reload.",
      "",
      "Item | Normal | Sneaking",
      ...bindings.map(([id, a, b]) => [title(id), a, b].join(" | ")),
    ].join("\n");
  }
  const when = (condition, body) => "(" + condition + ")?{" + body + "};";
  const set = (prefix, values) =>
    Object.entries(values)
      .map(([k, v]) => prefix + k + "=" + v + ";")
      .join("");
  function defaults(g) {
    return {
      mode: ["all", "slice", "upto"].indexOf(g.mode),
      slice: g.mode === "upto" ? 2 : 1,
      level: g.layer + 1,
      turn: 0,
      x: 0,
      y: 0,
      z: 0,
      hidden: 0,
      dim: 0,
      check: 0,
    };
  }
  function publisher(key, guides, library) {
    const p = "v." + key + "_",
      t = "t." + key + "_",
      multi = guides.length > 1;
    const held = (id) => "q.is_item_name_any('slot.weapon.mainhand','minecraft:" + id + "')";
    const codes = {
      feather: 1,
      leather: 2,
      iron_ingot: 3,
      flint: 4,
      stick: 5,
      copper_ingot: 6,
      amethyst_shard: 7,
      paper: 8,
    };
    const available = guides.some((g) => g.smart)
      ? [...bindings, ["coal"], ["string"], ["bone"]]
      : bindings;
    Object.assign(codes, { coal: 21, string: 25, bone: 22 });
    const action = available.reduceRight(
      (next, [id]) => held(id) + "?" + codes[id] + ":(" + next + ")",
      "0"
    );
    let code = set(p, {
      swing: "(v.attack_time??0)",
      prev: "(" + p + "prev??0)",
      op: 0,
      serial: "(" + p + "serial??0)",
      slot: multi && !library ? "(" + p + "slot??0)" : 1,
    });
    // Animation and rendering can observe the same swing. Both use the same
    // previous progress and serial. A wrapped swing also counts as a new one.
    let onSwing = p + "op=" + action + ";";
    if (library) onSwing += when(held("arrow"), p + "op=9;");
    else if (multi)
      onSwing += when(
        held("arrow"),
        p +
          "slot=q.is_sneaking?0:math.mod(" +
          p +
          "slot+1," +
          (guides.length + 1) +
          ");" +
          p +
          "op=9;"
      );
    code += when(p + "swing>0&&(" + p + "prev==0||" + p + "swing<" + p + "prev)", onSwing);
    code += p + "prev=" + p + "swing;";
    code += when(
      p + "op>0",
      set(p, {
        serial: p + "serial+1",
        cmd: "q.is_sneaking?-" + p + "op:" + p + "op",
        stamp: "q.time_stamp",
      })
    );
    // Repeat a compact, numbered action for up to 40 ticks. An anchor can
    // miss a pass and consume the next copy without moving twice.
    code += set(t, {
      serial: p + "serial",
      slot: p + "slot",
      cmd: "math.abs(q.time_stamp-(" + p + "stamp??-100))<=40?(" + p + "cmd??0):0",
    });
    const items = guides.find((g) => g.smart)?.smart.handItems;
    if (items?.length) code += HC.smartControl.publish(p, t, items);
    return when(
      "q.is_local_player&&!q.is_in_ui&&!(v.map_face_icon??0)&&!(v.is_paperdoll??0)",
      code
    );
  }
  // Preserve the default player skin and armor visibility bindings. The
  // separate filename leaves unrelated controllers, including maps, alone.
  function player(key, guides, library) {
    const script = publisher(key, guides, library);
    const controller = (part_visibility) => ({
      geometry: "Geometry.default",
      materials: [{ "*": "Material.default" }],
      textures: [script + "return Texture.default;"],
      part_visibility,
    });
    const main = "q.get_equipped_item_name(0,1)",
      off = "q.get_equipped_item_name('off_hand')";
    const right = main + "==''||" + main + "=='filled_map'";
    const left =
      "(" +
      main +
      "=='filled_map'&&" +
      off +
      "!='shield')||(!q.item_is_charged&&(" +
      off +
      "=='filled_map'||(v.item_use_normalized>0&&v.item_use_normalized<1)))";
    const first = [{ "*": false }],
      third = [
        { "*": true },
        { helmet: "v.helmet_layer_visible" },
        { bodyArmor: "v.chest_layer_visible" },
        { belt: "v.chest_layer_visible&&v.leg_layer_visible" },
      ];
    for (const hand of ["left", "right"]) {
      for (const part of ["Arm", "Sleeve"])
        first.push({ [hand + part]: hand === "left" ? left : right });
      for (const [part, expr] of Object.entries({
        Legging: "v.leg_layer_visible",
        Boot: "v.boot_layer_visible",
        Sock: "v.boot_layer_visible&&v.leg_layer_visible",
        ArmArmor: "v.chest_layer_visible",
      }))
        third.push({ [hand + part]: expr });
    }
    return {
      format_version: "1.10.0",
      render_controllers: {
        "controller.render.player.first_person": controller(first),
        "controller.render.player.third_person": controller(third),
      },
    };
  }
  function receiver(key, g, index, hudCount = 0, library = false, byName = !!g.link) {
    const t = "t." + key + "_",
      v = "v." + key + "_" + index + "_",
      init = defaults(g);
    const smart = g.smart ? HC.smartControl.setup(g, v, key) : null;
    if (smart) Object.assign(init, smart.init);
    const classic = smart ? "!" + v + "smart&&" : "";
    const validation = HC.validation.session(key + "_" + index + "_");
    const ys = HC.levels(g.scene).map((y) => y + 1);
    const first = ys[0],
      last = ys.at(-1);
    const read = (k) => "(" + v + k + "??" + init[k] + ")";
    const capture =
      (smart?.capture ?? "") +
      when(
        "!q.is_in_ui&&(" +
          t +
          "slot??0)==" +
          (index + 1) +
          "&&(" +
          t +
          "serial??0)>0&&(" +
          t +
          "cmd??0)!=0",
        set(v, { pending: t + "serial", action: t + "cmd", received: "q.time_stamp" })
      );
    const op = v + "op",
      dir = v + "dir",
      level = v + "level",
      mode = v + "mode",
      reset = set(v, init);
    let apply = set(v, {
      op: "math.abs(" + v + "action)",
      dir: v + "action<0?-1:1",
      flash: "q.time_stamp",
    });
    apply += when(op + "==1", v + "hidden=1-" + v + "hidden;");
    // Avoid accidentally drawing the entire build when stepping across an end.
    // Remember the flint selection while the complete guide is visible.
    let step =
      level +
      "=" +
      mode +
      "==0?(" +
      dir +
      ">0?" +
      first +
      ":" +
      last +
      "):" +
      level +
      "+" +
      dir +
      ";";
    for (let i = 1; i < ys.length; i++)
      if (ys[i] - ys[i - 1] > 1)
        step += when(
          level + ">" + ys[i - 1] + "&&" + level + "<" + ys[i],
          level + "=" + dir + ">0?" + ys[i] + ":" + ys[i - 1] + ";"
        );
    const large = HC.largeBuild(g.scene);
    // Skip whole geometry passes outside the view before checking individual
    // bones. Keep the per-bone filter for gaps between occupied layers.
    function inRange(parts) {
      const layers = parts.map((p) => p.y + 1);
      const low = Math.min(...layers),
        high = Math.max(...layers);
      const m = read("mode"),
        y = read("level");
      return `(${m}==0||(${y}>=${low}&&(${m}==2||${y}<=${high})))`;
    }
    if (large) {
      step += when(level + "<" + first, level + "=" + last + ";");
      step += when(level + ">" + last, level + "=" + first + ";");
      step += mode + "=" + v + "slice;";
    } else {
      step += `${mode}=(${level}<${first}||${level}>${last})?0:${v}slice;`;
      step += `${level}=math.clamp(${level},${first},${last});`;
    }
    apply += when(classic + op + "==2", step);
    apply += when(classic + op + "==3", v + "check=1-" + v + "check;");
    apply += when(
      classic + op + "==4",
      v + "slice=" + mode + "==1?2:1;" + mode + "=" + v + "slice;"
    );
    apply += when(
      op + "==5",
      set(v, {
        pitch: "q.camera_rotation(0)",
        yaw: "q.camera_rotation(1)",
        vertical: "math.abs(" + v + "pitch)>=38",
        east: "-math.sin(" + v + "yaw)",
        south: "math.cos(" + v + "yaw)",
        dx:
          v +
          "vertical?0:(math.abs(" +
          v +
          "east)>math.abs(" +
          v +
          "south)?math.round(" +
          v +
          "east):0)",
        dy: v + "vertical?(" + v + "pitch>0?-1:1):0",
        dz: v + "vertical||" + v + "dx!=0?0:math.round(" + v + "south)",
      }) +
        ["x", "y", "z"]
          .map((k) => v + k + "=math.clamp(" + v + k + "+" + dir + "*" + v + "d" + k + ",-8,8);")
          .join("")
    );
    if (hudCount) apply += HC.uiInput.shifts(v, op, dir);
    apply += when(op + "==6", v + "turn=math.mod(" + v + "turn+4+" + dir + ",4);");
    apply += when(op + "==7", v + "dim=math.clamp(" + v + "dim-" + dir + ",0,6);");
    apply +=
      when(classic + op + "==8&&" + dir + ">0", mode + "=0;") +
      when(classic + op + "==8&&" + dir + "<0", smart ? set(v, defaults(g)) : reset);
    if (smart) apply += smart.controls;
    apply += when(op + "!=7&&" + op + "!=9", v + "restart=1;");
    // A library has a single receiver for both input sources. Read its
    // command once, before evaluating any of the per-build states.
    const shared = "v." + key + "_0_",
      selected = "(" + shared + "target??0)==" + index;
    const input =
      capture +
      v +
      "dispatch=0;" +
      when(
        "(" +
          v +
          "pending??0)>0&&(" +
          v +
          "seen??0)!=" +
          v +
          "pending&&math.abs(q.time_stamp-(" +
          v +
          "received??-100))<=40",
        v + "seen=" + v + "pending;" + v + "dispatch=1;"
      ) +
      (hudCount ? HC.uiInput.receive(v, t, index, library ? 1 : hudCount) : "") +
      v +
      "pending=0;";
    const change =
      "(math.abs((" + shared + "action??0))==9||math.abs((" + shared + "action??0))==13)";
    const choose = when(
      shared + "dispatch&&" + change,
      shared +
        "target=math.mod((" +
        shared +
        "target??0)+" +
        hudCount +
        "+(" +
        shared +
        "action>0?1:-1)," +
        hudCount +
        ");"
    );
    const direct =
      "((" + shared + "action??0)>=14&&(" + shared + "action??0)<" + (14 + hudCount) + ")";
    const select = byName
      ? when(shared + "dispatch&&" + direct, shared + "target=" + shared + "action-14;")
      : "";
    const execute = library
      ? (index === 0 ? input + choose + select : "") +
        when(
          shared + "dispatch",
          when(byName ? change + "||" + direct : change, v + "restart=1;") +
            when(selected, v + "action=" + shared + "action;" + apply)
        )
      : input + when(v + "dispatch", apply);
    const consume =
      (smart?.clear ?? "") +
      v +
      "restart=0;" +
      when("!(" + v + "ready??0)", reset + v + "ready=1;") +
      execute +
      validation.update;
    return {
      capture,
      consume,
      validation,
      checkLayer: large ? (y) => read("level") + "==" + (y + 1) : null,
      inRange: large && !smart ? inRange : null,
      smart,
      show: library ? selected : null,
      focus: "math.abs(q.time_stamp-(" + v + "flash??-100))<12",
      filter: (y) =>
        (library ? selected + "&&" : "") +
        "!" +
        read("hidden") +
        "&&(" +
        read("mode") +
        "==0||" +
        read("level") +
        "==" +
        (y + 1) +
        "||(" +
        read("mode") +
        "==2&&" +
        read("level") +
        ">=" +
        (y + 1) +
        "))",
      transform: {
        position: ["x", "y", "z"].map((k) => read(k) + " * 16"),
        rotation: [0, read("turn") + " * 90", 0],
      },
      alpha: "(1-" + read("dim") + "*0.1)",
    };
  }
  async function install({
    key,
    guides,
    desc,
    extras,
    controllers,
    models,
    knot,
    selector,
    hud,
    library,
  }) {
    extras["render_controllers/" + key + ".player.render_controllers.json"] = player(
      key,
      guides,
      library
    );
    extras["animation_controllers/" + key + ".player.animation_controllers.json"] =
      HC.playerAnimation(publisher(key, guides, library));
    const byName = guides.some((g) => g.link);
    extras["CONTROLS.txt"] = new TextEncoder().encode(
      (hud ? HC.uiInput.instructions + "\n\n" : "") +
        instructions(
          guides.length > 1,
          library,
          byName,
          guides.some((g) => HC.largeBuild(g.scene))
        )
    );
    if (guides.some((g) => g.smart))
      extras["CONTROLS.txt"] = new TextEncoder().encode(
        HC.smartControl.help +
          "\n\nClassic mode\n" +
          new TextDecoder().decode(extras["CONTROLS.txt"])
      );
    desc.scripts.pre_animation = [];
    desc.textures.hc_cursor = "textures/hc/" + key + "_cursor";
    extras[desc.textures.hc_cursor + ".png"] = await HC.png(64, 16, (x) =>
      x >= 48
        ? [49, 255, 119, 255]
        : x >= 32
          ? [255, 174, 34, 255]
          : [56, 255, 224, x < 24 ? 255 : 0]
    );
    const identifier = (desc.geometry.hc_cursor = "geometry." + key + "_cursor");
    const cubes = [
      [-1, 0, -1, 2, 2, 2],
      [-2, 2, -2, 4, 2, 4],
      [-3, 4, -3, 6, 2, 6],
    ].map(([x, y, z, w, h, d]) => ({
      origin: [x, y + (knot ? 12 : 20), z],
      size: [w, h, d],
      uv: [0, 0],
    }));
    // Keep the receiver pass active even when the flash and all guide bones
    // are hidden. The tiny listener samples the transparent end of the sheet.
    const status = (x, y, u) => ({
      origin: [x - 1, y + (knot ? 21 : 29), -1],
      size: [2, 2, 2],
      uv: [u, 0],
    });
    models.push({
      description: {
        identifier,
        texture_width: 64,
        texture_height: 16,
        visible_bounds_width: 4,
        visible_bounds_height: 5,
        visible_bounds_offset: [0, 1, 0],
      },
      bones: [
        {
          name: "hc_receiver",
          pivot: [0, 0, 0],
          cubes: [{ origin: [0, 0, 0], size: [1, 1, 1], uv: [26, 0] }],
        },
        { name: "hc_cursor", pivot: [0, 0, 0], cubes },
        { name: "hc_checking", pivot: [0, 0, 0], cubes: [status(0, 0, 32)] },
        {
          name: "hc_complete",
          pivot: [0, 0, 0],
          cubes: [
            [-3, 1],
            [-1, 0],
            [1, 2],
            [3, 4],
          ].map(([x, y]) => status(x, y, 48)),
        },
      ],
    });
    let sharedCapture;
    return guides.map((g, i) => {
      const rc = "controller.render." + key + "_cursor" + i;
      const state = receiver(key, g, i, hud ? guides.length : 0, library, byName);
      sharedCapture ??= state.capture;
      const match = selector(g, knot);
      desc.scripts.pre_animation.push(when(match, state.consume));
      for (const script of state.smart?.scripts ?? [])
        desc.scripts.pre_animation.push(when(match, script));
      desc.render_controllers.push({ [rc]: match + (library ? " && " + state.show : "") });
      controllers[rc] = {
        geometry: "Geometry.hc_cursor",
        materials: [{ "*": "Material.hc" }],
        textures: [(library ? sharedCapture : state.capture) + "return Texture.hc_cursor;"],
        part_visibility: [{ hc_cursor: state.focus }, ...state.validation.status],
      };
      return state;
    });
  }
  HC.items = { install, publisher, receiver, bindings, instructions, title };
})();
