// Bedrock JSON UI. Adapted from the upstream touch, keyboard and scrolling
// list technique, with HoloCraft's own layouts, controls and material rows.
(() => {
  "use strict";
  const ns = "holocraft";
  const ink = [0.045, 0.085, 0.13],
    slate = [0.12, 0.2, 0.27],
    mint = [0.38, 1, 0.81],
    white = [1, 1, 1];
  const at = (anchor, x = 0, y = 0) => ({ anchor_from: anchor, anchor_to: anchor, offset: [x, y] });
  const view = (source, target = "#visible", control) => ({
    binding_type: "view",
    source_property_name: source,
    target_property_name: target,
    ...(control ? { source_control_name: control } : {}),
  });
  const bind = (name) => [{ binding_name: name, binding_name_override: "#visible" }];
  const bg = (color, alpha = 1) => ({
    type: "image",
    texture: "textures/ui/White",
    size: ["100%", "100%"],
    color,
    alpha,
  });
  const label = (text, color = white) => ({
    type: "label",
    text,
    color,
    localize: false,
    shadow: false,
    text_alignment: "center",
    layer: 2,
  });
  const icon = (id, x = 3) => ({
    type: "image",
    texture: HC.icons.path(id),
    size: [16, 16],
    ...at("left_middle", x),
    layer: 2,
    keep_ratio: true,
  });
  const map = (from, to = "button.menu_select", type = "global") => ({
    from_button_id: "button." + from,
    to_button_id: to,
    mapping_type: type,
  });
  const preview = () => ({ type: "custom", renderer: "equipment_preview_renderer", size: [0, 0] });
  function materials(rows, multi) {
    const entries = rows.map(({ label: name, fluid, count, stacks, heading }, i) => ({
      ["row" + i]: {
        type: "panel",
        size: ["100%", 15],
        controls: [
          { stripe: bg(i % 2 ? slate : ink, 0.75) },
          {
            item: {
              ...label(name, heading ? mint : white),
              ...at("left_middle", 5),
              size: [heading ? 210 : 133, 10],
              text_alignment: "left",
              enable_scissor_test: true,
            },
          },
          {
            split: {
              ...label(fluid ? "cells" : stacks, [0.68, 0.8, 0.88]),
              ...at("right_middle", -40),
              font_size: "small",
            },
          },
          { amount: { ...label(String(count), mint), ...at("right_middle", -6) } },
        ],
      },
    }));
    return {
      entries: {
        type: "stack_panel",
        orientation: "vertical",
        ...at("top_left"),
        size: ["100%", 15 * rows.length],
        controls: entries,
      },
      list: {
        type: "input_panel",
        prevent_touch_input: true,
        layer: 65,
        ...at("top_middle", 0, 27),
        size: [247, rows.length * 15 + 23],
        max_size: ["96%", "100% - 70px"],
        controls: [
          { background: bg(ink, 0.96) },
          { clipboard: { ...icon("list"), ...at("top_left", 4, 2) } },
          {
            header: {
              ...label(multi ? "Materials  /  All guides" : "Materials  /  Full build", mint),
              ...at("top_left", 23, 5),
            },
          },
          { total: { ...label("Qty"), ...at("top_right", -14, 5) } },
          {
            "rows@common.scrolling_panel": {
              ...at("bottom_middle"),
              size: ["100% - 4px", "100% - 20px"],
              $scrolling_content: ns + ".entries",
              $always_handle_scrolling: true,
              $show_background: false,
            },
          },
        ],
      },
    };
  }
  function launcher(name, x) {
    return {
      type: "input_panel",
      prevent_touch_input: true,
      ...at("top_middle", x, 1),
      size: [39, 22],
      layer: 55,
      controls: [
        {
          "switch@common_toggles.light_content_toggle": {
            size: ["100%", "100%"],
            $toggle_name: "",
            $toggle_focus_enabled: false,
            $default_border_visible: false,
            $hover_border_visible: false,
            $toggle_view_binding_name: name,
            $button_content: ns + "." + name + "_title",
            $button_content_size: ["100% - 2px", "100% - 2px"],
          },
        },
      ],
    };
  }
  function button(text, id, x, y, names, w = 58, pack = false) {
    const face = (color) => [
      { surface: bg(color) },
      ...(pack ? [] : [{ symbol: icon(id) }]),
      {
        caption: {
          ...label(text),
          ...at("center", pack ? 0 : 9),
          font_size: pack || text.length > 6 ? "small" : "normal",
        },
      },
    ];
    return {
      type: "button",
      size: [w, 23],
      ...at("top_left", x, y),
      layer: 2,
      sound_name: "random.click",
      pressed_control: "pressed",
      button_mappings: [map("menu_select", "button.menu_select", "pressed")],
      controls: [
        ...face(slate),
        {
          pressed: {
            type: "panel",
            layer: 4,
            controls: [
              ...face([0.07, 0.48, 0.42]),
              {
                send: {
                  ...preview(),
                  property_bag: { "#item_id_aux": HC.uiInput.buttonId(id, names) * 65536 },
                },
              },
            ],
          },
        },
      ],
    };
  }
  function touch(multi, names, smart) {
    const l = "hc_list",
      m = "hc_tools";
    const tools = [{ back: bg(ink, 0.96) }];
    const grid = [
      [
        ["Prev", 8],
        ["Next", 7],
        ["All", 5],
        ["Mode", 9],
      ],
      [
        ["Toggle", 1],
        ["Check", 11],
        ["Dim", 4],
        ["Bright", 3],
      ],
      [
        ["Turn L", 20],
        ["Turn R", 19],
        ["X -", 14],
        ["X +", 13],
      ],
      [
        ["Y -", 16],
        ["Y +", 15],
        ["Z -", 18],
        ["Z +", 17],
      ],
    ];
    if (smart) {
      grid[0] = [
        ["Prev", 8],
        ["Next", 7],
        ["Build", 5],
        ["View", 9],
      ];
      grid[1] = [
        ["Hide", 1],
        ["Confirm", 2],
        ["Dim", 4],
        ["Bright", 3],
      ];
      grid.push([
        ["Pillars", 11],
        ["Route", 12],
        ["Done", 10],
      ]);
    }
    const header =
      multi && !names
        ? [
            ["Guide -", 22],
            ["Guide +", 21],
            ["Reset", 6],
          ]
        : [["Reset", 6]];
    if (names) {
      const step = Math.floor(183 / names.length);
      names.forEach((name, i) =>
        tools.push({
          ["pack" + i]: button(
            name.slice(0, Math.floor((step - 6) / 4)),
            21 + i,
            3 + i * step,
            3,
            names,
            step - 3,
            true
          ),
        })
      );
    } else
      tools.push(
        { sliders: { ...icon("tools"), ...at("top_left", 5, 6) } },
        { title: { ...label(multi ? "HC" : "HoloCraft", mint), ...at("top_left", 25, 10) } }
      );
    header.forEach(([name, id], i) =>
      tools.push({ ["key" + id]: button(name, id, 244 - (header.length - i) * 61, 3, names) })
    );
    grid.forEach((row, j) =>
      row.forEach(([name, id], i) =>
        tools.push({ ["key" + id]: button(name, id, 3 + i * 61, 29 + 26 * j, names) })
      )
    );
    return {
      hc_tools_title: label("Tools", ink),
      hc_list_title: label("List", ink),
      touch: {
        type: "panel",
        controls: [
          {
            visible_hud: {
              type: "panel",
              bindings: [{ ...bind("#hud_visible")[0], binding_type: "global" }],
              controls: [
                { materials_button: launcher(l, -57) },
                { tools_button: launcher(m, 57) },
                {
                  tools: {
                    type: "input_panel",
                    prevent_touch_input: true,
                    layer: 56,
                    ...at("top_middle", 0, 27),
                    size: [247, smart ? 159 : 133],
                    bindings: [
                      view("#toggle_state", "#tools", m),
                      view("#toggle_state", "#list", l),
                      view("(#tools and (not #list))"),
                    ],
                    controls: tools,
                  },
                },
                {
                  "materials@holocraft.list": { bindings: [view("#toggle_state", "#visible", l)] },
                },
              ],
            },
          },
        ],
      },
    };
  }
  function trigger(key, pressed, off = { type: "panel" }) {
    return {
      type: "button",
      size: ["100%", "100%"],
      pressed_control: "pressed",
      default_control: "off",
      hover_control: "off",
      button_mappings: [map(key, "button.dummy")],
      controls: [{ pressed }, { off }],
    };
  }
  // Native checked/unchecked children keep the state across key releases.
  // The closed branch owns hotbar scrolling, the open list owns wheel input.
  function keyToggle(name, key, open, closed = { type: "panel" }) {
    const toggle = {
      type: "toggle",
      toggle_name: name,
      toggle_default_state: false,
      reset_on_focus_lost: false,
      enable_directional_toggling: false,
      button_mappings: [map(key)],
      controls: [{ open }, { closed }],
    };
    for (const suffix of ["", "_hover", "_locked", "_locked_hover"]) {
      toggle["checked" + suffix + "_control"] = "open";
      toggle["unchecked" + suffix + "_control"] = "closed";
    }
    return { [name]: toggle };
  }
  function desktop(multi, list, names, smart) {
    const rows = HC.uiInput.actions(multi, names, smart);
    const keys = {
      $next_page_button_event: "button.arrow_right",
      $prev_page_button_event: "button.arrow_left",
    };
    const collection = "hc_commands";
    const emit = (i) => ({
      ...preview(),
      bindings: [
        {
          binding_type: "collection",
          binding_collection_name: collection,
          binding_name: "#collection_index",
        },
        view("(#collection_index * 131072 + " + 65536 * i + ")", "#item_id_aux"),
      ],
    });
    const hotbar = {
      type: "input_panel",
      button_mappings: ["left", "right"].map((d) =>
        map("inventory_" + d, "button.hotbar_inventory_" + d)
      ),
    };
    const title = ([name, up, down]) =>
      name === "Pack"
        ? "Up  " + up + "     Down  " + down
        : up === down
          ? name + "    Up / Down   " + up
          : name + "    Up  " + up.replace("Turn ", "") + "     Down  " + down.replace("Turn ", "");
    const palette = {
      type: "panel",
      ...at("top_middle", 0, 4),
      layer: 40,
      size: [246, 35],
      controls: [
        { bar: bg(ink, 0.93) },
        {
          tip: {
            ...label("Left / Right   Select              F10   Close", mint),
            ...at("top_middle", 12, 5),
            font_size: "small",
          },
        },
        {
          "icon_cycler@common.common_cycler": {
            type: "image_cycler",
            ...keys,
            size: [16, 16],
            ...at("left_middle", 6),
            images: rows.map((_, i) => ({
              texture_path: HC.icons.path(Math.min(21, HC.uiInput.buttonId(2 * i + 1, names))),
            })),
          },
        },
        {
          "selection@common.common_cycler": {
            type: "label_cycler",
            ...keys,
            ...at("bottom_middle", 12, -6),
            text_labels: rows.map(title),
          },
        },
        {
          options: {
            type: "grid_page_indicator",
            size: [240, 30],
            grid_item_template: ns + ".action",
            grid_item_when_current: "current",
            cycler_manager_size_control_target: "icon_cycler",
            collection_name: collection,
          },
        },
      ],
    };
    return {
      action: {
        type: "panel",
        controls: [
          {
            current: {
              type: "panel",
              controls: [
                { up: trigger("arrow_up", emit(1)) },
                { down: trigger("arrow_down", emit(2)) },
              ],
            },
          },
        ],
      },
      desktop: {
        type: "panel",
        controls: [
          keyToggle(
            "hc_materials",
            "scoreboard",
            {
              ...list,
              ...at("top_middle", 0, 43),
              max_size: ["96%", "100% - 82px"],
              // Only the checked branch turns Back into the parent's Tab event.
              button_mappings: ["menu_cancel", "menu_exit"].map((id) =>
                map(id, "button.scoreboard")
              ),
              controls: [
                ...list.controls,
                {
                  dismiss: {
                    ...label("Esc Close", mint),
                    font_size: "small",
                    ...at("top_right", -45, 6),
                  },
                },
              ],
            },
            hotbar
          ),
          keyToggle("hc_palette", "hide_tooltips", palette),
        ],
      },
    };
  }
  async function install(key, guides, extras, library = false) {
    const multi = guides.length > 1,
      smart = guides.some((g) => g.smart);
    const rows = library
      ? guides.flatMap((g, i) => [
          { heading: true, label: i + 1 + ". " + g.scene.name, count: "", stacks: "" },
          ...(g.rows ?? HC.materials([g])),
        ])
      : HC.materials(guides);
    const sheet = materials(rows, multi);
    const names = guides.some((g) => g.link)
      ? guides.map((g, i) => i + 1 + " " + g.scene.name.slice(0, 11))
      : null;
    if (library) {
      const order = guides.map((g, i) => i + 1 + ". " + g.scene.name).join("   /   ");
      if (names) {
        const help =
          (guides[0].link ? "Activate the selector" : "Activate " + guides[0].scene.name) +
          " above the other packs. Place a red cushion.\n" +
          order +
          "\nF10 shows the pack names first. Up or Down selects a name. Left or Right changes pages. Touch Tools and tap its name.\n" +
          "Swing an arrow for the next pack. Sneak and swing for the previous pack.";
        extras["PACKS.txt"] = new TextEncoder().encode(help);
      } else
        extras["LIBRARY.txt"] = new TextEncoder().encode(
          order + "\n" + HC.items.instructions(true, true)
        );
    }
    await HC.icons.install(extras, multi);
    const path = "ui/holocraft.json";
    extras["ui/_ui_defs.json"] = { ui_defs: [path] };
    extras[path] = {
      namespace: ns,
      ...sheet,
      ...touch(multi, names, smart),
      ...desktop(multi, sheet.list, names, smart),
    };
    extras["ui/hud_screen.json"] = {
      namespace: "hud",
      hud_content: {
        modifications: [
          {
            array_name: "controls",
            operation: "insert_front",
            value: [
              { "hc_touch@holocraft.touch": { bindings: bind("#inventory_touch_button") } },
              {
                "hc_keyboard@holocraft.desktop": {
                  bindings: bind("(not #inventory_touch_button)"),
                },
              },
            ],
          },
        ],
      },
      hud_screen: {
        modifications: ["left", "right"].map((d) => ({
          array_name: "button_mappings",
          operation: "remove",
          where: { from_button_id: "button.inventory_" + d },
        })),
      },
    };
    extras["entity/armor_stand.entity.json"] = HC.uiInput.preview(key, multi, names, smart);
    extras["MATERIALS.txt"] = new TextEncoder().encode(HC.materialText(rows));
  }
  HC.hud = { install };
})();
