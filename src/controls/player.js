// Glue for Bedrock's existing player animation aliases. No player entity,
// poses, skin, geometry or animation clips are supplied by this module.
(() => {
  "use strict";
  const has = (id) => "q.is_item_name_any('slot.weapon.mainhand','minecraft:" + id + "')";
  const off = (id) => "q.is_item_name_any('slot.weapon.offhand','minecraft:" + id + "')";
  function playerAnimation(script) {
    const map = "q.get_equipped_item_name(0,1)=='filled_map'",
      spear = "v.melee_spear_equipped";
    const using = "v.item_use_normalized>0&&v.item_use_normalized<1";
    const shield = off("shield"),
      attack = "v.attack_time>=0&&!" + spear;
    const base = ["humanoid_base_pose", "move.arms", "move.legs", "cape"];
    const first = [
      "first_person_base_pose",
      "first_person_breathing_bob",
      { first_person_swap_item: "!q.blocking" },
      { first_person_shield_block: "q.blocking" },
      { first_person_attack_controller: "v.attack_time>0&&!" + has("filled_map") + "&&!" + spear },
      { first_person_empty_hand: "!(" + map + ")" },
      { first_person_walk: "v.bob_animation" },
      { first_person_map_controller: map + "||" + off("filled_map") },
      { first_person_crossbow_equipped: has("crossbow") + "&&" + using },
      { first_person_melee_spear_controller: spear },
    ];
    const body = [
      base[0],
      { look_at_target: "!q.is_emoting&&!q.is_sleeping" },
      ...base.slice(1),
      ...["root", "arms", "legs"].map((k) => ({ ["riding." + k]: "q.is_riding" })),
      "holding",
      { brandish_spear: "v.is_brandishing_spear" },
      { holding_spyglass: "v.is_holding_spyglass" },
      { charging: "q.is_charging" },
      { sneaking: "!q.is_sleeping&&q.is_sneaking" },
      { bob: "!v.is_using_brush&&!v.is_holding_spyglass&&!v.is_tooting_goat_horn" },
    ];
    for (const [name, on] of [
      ["swimming", "v.swim_amount>0"],
      ["crawling", "q.is_crawling"],
    ])
      body.push(
        { [name]: on + "&&!" + spear },
        { [name + ".no_right_arm"]: on + "&&" + spear },
        { [name + ".legs"]: on }
      );
    body.push(
      {
        use_item_progress:
          "v.use_item_interval_progress>0||(v.use_item_startup_progress>0&&!v.is_brandishing_spear&&!v.is_holding_spyglass&&!v.is_tooting_goat_horn&&!" +
          has("bow") +
          ")",
      },
      { sleeping: "q.is_alive&&q.is_sleeping" },
      { "attack.positions": attack },
      { "attack.rotations": attack },
      { shield_block_main_hand: "q.blocking&&" + has("shield") + "&&!" + shield },
      { shield_block_off_hand: "q.blocking&&" + shield },
      { crossbow_controller: has("crossbow") },
      { third_person_bow_equipped: has("bow") + "&&" + using },
      { tooting_goat_horn: "v.is_tooting_goat_horn" },
      { holding_brush: has("brush") },
      { brushing: "v.is_using_brush" },
      { holding_heavy_core: has("heavy_core") },
      { third_person_melee_spear_controller: spear }
    );
    // Run the input publisher in the live perspectives only. Its last
    // statement returns the normal transition result, never an action ID.
    const view = (animations, next, condition) => ({
      animations,
      transitions: [
        { paperdoll: script + "return v.is_paperdoll;" },
        { map_player: "v.map_face_icon" },
        { [next]: condition },
      ],
    });
    const states = {
      first_person: view(first, "third_person", "!v.is_first_person"),
      third_person: view(body, "first_person", "v.is_first_person"),
      paperdoll: {
        animations: [base[0], "look_at_target_ui", ...base.slice(1)],
        transitions: [
          { map_player: "v.map_face_icon" },
          { first_person: "!v.is_paperdoll&&v.is_first_person" },
          { third_person: "!v.is_paperdoll&&!v.is_first_person" },
        ],
      },
      map_player: {
        transitions: [
          { paperdoll: "v.is_paperdoll" },
          { first_person: "!v.map_face_icon&&v.is_first_person" },
          { third_person: "!v.map_face_icon&&!v.is_first_person" },
        ],
      },
    };
    return {
      format_version: "1.10.0",
      animation_controllers: {
        "controller.animation.player.root": { initial_state: "first_person", states },
      },
    };
  }
  HC.playerAnimation = playerAnimation;
})();
