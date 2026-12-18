// Equipment preview transport adapted from the upstream UI controls and
// entityScripts.molang.js. Only a UI preview may publish a button press.
// The world anchor remains a cushion or knot.
(() => {
  "use strict";
  // Consecutive IDs are paired for the desktop up/down actions.
  const pairs = [
    ["Visibility", "Show / hide", "Show / hide", 1, 1, "stone", "grass_block"],
    ["Opacity", "Brighter", "Dimmer", 7, -7, "dirt", "cobblestone"],
    ["View", "All layers", "Reset", 8, -8, "oak_planks", "oak_sapling"],
    ["Layer", "Next", "Previous", 2, -2, "bedrock", "flowing_water"],
    ["Layers", "Single / stack", "Single / stack", 4, 4, "water", "flowing_lava"],
    ["Validation", "Check", "Check", 3, 3, "lava", "sand"],
    ["Move X", "X +", "X -", 10, -10, "gravel", "gold_ore"],
    ["Move Y", "Y +", "Y -", 11, -11, "iron_ore", "coal_ore"],
    ["Move Z", "Z +", "Z -", 12, -12, "oak_log", "oak_leaves"],
    ["Rotation", "Turn right", "Turn left", 6, -6, "sponge", "glass"],
    ["Guide", "Next guide", "Prev guide", 13, -13, "lapis_ore", "lapis_block"],
  ];
  // Put pack selection on the first F10 pages. Swap the corresponding
  // preview slots in both directions so the touch grid keeps its actions.
  function buttonId(id, names) {
    if (!names) return id;
    const count = 2 * Math.ceil(names.length / 2);
    return id <= count ? id + 20 : id > 20 ? id - 20 : id;
  }
  function actions(multi, names, smart = false) {
    const controls = pairs.slice();
    if (smart) {
      for (const [i, labels] of [
        [0, ["Guide", "Hide/show", "Confirm", 1, 20]],
        [2, ["Build", "Switch mode", "Reset", 21, -8]],
        [3, ["Step", "Next", "Previous", 2, -2]],
        [4, ["View", "Cycle", "Confirmed", 4, 24]],
        [5, ["Markers", "Supports", "Route", 22, 23]],
      ])
        controls[i] = [...labels, ...pairs[i].slice(5)];
    }
    if (!names) return controls.slice(0, multi ? 11 : 10);
    const rows = controls.slice(0, 10);
    const items = ["lapis_ore", "lapis_block", "dispenser", "sandstone"];
    for (let i = 0; i < names.length; i += 2) {
      const j = Math.min(i + 1, names.length - 1);
      rows.push(["Pack", names[i], names[j], 14 + i, 14 + j, items[i], items[i + 1]]);
    }
    return rows.map((row, i) => {
      const from = rows[(buttonId(2 * i + 1, names) - 1) / 2];
      return [...from.slice(0, 5), ...row.slice(5)];
    });
  }
  const when = (condition, body) => "(" + condition + ")?{" + body + "};";
  function preview(key, multi, names, smart) {
    const v = "v." + key + "_",
      t = "t." + key + "_";
    const ids = actions(multi, names, smart).flatMap((row) =>
      [0, 1].map((j) => ({ name: row[5 + j], cmd: row[3 + j] }))
    );
    const command = ids.reduceRight(
      (next, { name, cmd }) =>
        "q.is_item_name_any('slot.weapon.offhand','minecraft:" +
        name +
        "')?" +
        cmd +
        ":(" +
        next +
        ")",
      "0"
    );
    const publish = when(
      "q.is_in_ui",
      v +
        "input=" +
        command +
        ";" +
        when(
          v + "input!=0",
          v +
            "pulse=(" +
            t +
            "pulse??(" +
            v +
            "pulse??0))+1;" +
            t +
            "pulse=" +
            v +
            "pulse;" +
            t +
            "input=" +
            v +
            "input;"
        )
    );
    // Refer to the installed pose animations and render controller. No
    // resource from the user's texture pack can supply scripts or UI logic.
    const animations = {};
    for (const pose of "default no solemn athena brandish honor entertain salute riposte zombie cancan_a cancan_b hero".split(
      " "
    ))
      animations[pose + "_pose"] = "animation.armor_stand." + pose + "_pose";
    for (const id of ["wiggle", "holding_heavy_core"])
      animations[id] = "animation.armor_stand." + id;
    const animate = [];
    for (const id of ["pose", "wiggling", "holding_heavy_core"]) {
      const alias = "controller." + id;
      animations[alias] = "controller.animation.armor_stand." + (id === "wiggling" ? "wiggle" : id);
      animate.push(alias);
    }
    return {
      format_version: "1.10.0",
      "minecraft:client_entity": {
        description: {
          identifier: "minecraft:armor_stand",
          min_engine_version: "1.8.0",
          enable_attachables: true,
          materials: { default: "armor_stand" },
          geometry: { default: "geometry.armor_stand" },
          textures: { default: "textures/entity/armor_stand" },
          render_controllers: ["controller.render.armor_stand"],
          animations,
          scripts: {
            initialize: ["v.armor_stand.pose_index=0;", "v.armor_stand.hurt_time=0;"],
            animate,
            should_update_bones_and_effects_offscreen: true,
            pre_animation: [publish],
          },
        },
      },
    };
  }
  function receive(v, t, index, count) {
    // A held button renders repeatedly. Only dispatch on a new press or a
    // changed button. The item serial is independent and never overwritten.
    const pulse = t + "pulse",
      cmd = t + "input";
    const fresh =
      "!q.is_in_ui&&(" +
      pulse +
      "??0)>0&&((" +
      v +
      "pulse??0)!=" +
      pulse +
      "||(" +
      v +
      "prior??0)!=(" +
      cmd +
      "??0))&&(" +
      cmd +
      "??0)!=0";
    const edge =
      "(" + v + "prior??0)!=" + cmd + "||math.abs(q.time_stamp-(" + v + "last_ui??-10))>=3";
    let select = "";
    if (count > 1)
      select = when(
        "math.abs(" + cmd + ")==13",
        v +
          "target=math.mod((" +
          v +
          "target??0)+" +
          count +
          "+(" +
          cmd +
          ">0?1:-1)," +
          count +
          ");"
      );
    const target = count > 1 ? "(" + v + "target??0)==" + index : "1";
    return when(
      fresh,
      v +
        "pulse=" +
        pulse +
        ";" +
        when(edge, select + when(target, v + "action=" + cmd + ";" + v + "dispatch=1;")) +
        v +
        "prior=" +
        cmd +
        ";" +
        v +
        "last_ui=q.time_stamp;"
    );
  }
  function shifts(v, op, dir) {
    return ["x", "y", "z"]
      .map((axis, i) =>
        when(op + "==" + (10 + i), v + axis + "=math.clamp(" + v + axis + "+" + dir + ",-8,8);")
      )
      .join("");
  }
  const instructions = [
    "Touch: tap List for materials. Tap again to close it, then tap Tools for controls.",
    "Press Tab to open materials, scroll with the wheel and press Tab again or Esc to close. F10 toggles Tools.",
    "With Tools open, use Left/Right to choose a control and Up/Down to apply the displayed action.",
    "The list covers the whole build. Item swings remain available.",
  ].join("\n");
  HC.uiInput = { actions, buttonId, preview, receive, shifts, instructions };
})();
