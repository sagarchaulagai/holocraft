// Pack gear controls are isolated from the optional player input path.
(() => {
  "use strict";
  const modes = { all: "All layers", slice: "One layer", upto: "Up to layer" };
  function layerFilter(settings, g, id, text) {
    const { first, last } = HC.layerRange(g.scene);
    if (first === last) return null;
    const mode = id + "_mode",
      layer = id + "_layer";
    settings.push(
      {
        type: "dropdown",
        name: mode,
        text: text + " · Display",
        options: Object.entries(modes).map(([name, text]) => ({ name, text })),
        default: g.mode,
      },
      {
        type: "slider",
        name: layer,
        text: text + " · Layer",
        min: first + 1,
        max: last + 1,
        step: 1,
        default: Math.max(first, Math.min(last, g.layer)) + 1,
      }
    );
    const chosen = (value) => "query.is_pack_setting_selected('" + mode + "', '" + value + "')";
    const level = "query.get_pack_setting('" + layer + "')";
    // A missing setting reads zero. Preserve the compiled initial selection.
    return (y) =>
      "(" +
      level +
      " < 1) ? " +
      Number(HC.visible(y, g)) +
      " : (" +
      chosen("slice") +
      " ? (" +
      level +
      " == " +
      (y + 1) +
      ") : (!" +
      chosen("upto") +
      " || " +
      level +
      " >= " +
      (y + 1) +
      "))";
  }

  // Only the private root of the selected guide moves. Zero is the authored
  // transform even if a client returns zero for every setting.
  function adjustment(settings, id, text) {
    const slider = (key, label, min, max) => {
      const name = id + "_" + key;
      settings.push({
        type: "slider",
        name,
        text: text + " · " + label,
        min,
        max,
        step: 1,
        default: 0,
      });
      return "query.get_pack_setting('" + name + "')";
    };
    const position = ["x", "y", "z"].map(
      (k) => slider(k, "Shift " + k.toUpperCase(), -8, 8) + " * 16"
    );
    const rotation = [0, slider("turn", "Extra quarter turns", 0, 3) + " * 90", 0];
    return { position, rotation };
  }

  function settings(list, g, setting, knot, full, single) {
    let alpha = 1;
    const text = knot ? "Knot " + g.site.join(", ") : single ? g.dye + " cushion" : g.label;
    const hide = setting + "_hide";
    list.push({ type: "toggle", name: hide, text: "Hide " + text + " guide", default: false });
    const show = "!query.is_pack_setting_enabled('" + hide + "')";
    const filter = layerFilter(list, g, setting, text);
    const transform = adjustment(list, setting, text);
    if (full) {
      const opacity = setting + "_opacity";
      list.push({
        type: "slider",
        name: opacity,
        text: text + " · Opacity (%)",
        min: 25,
        max: 100,
        step: 25,
        default: 100,
      });
      const value = "query.get_pack_setting('" + opacity + "')";
      alpha = "(" + value + " < 25 ? 1.0 : " + value + " * 0.01)";
    }
    return { show, filter, transform, alpha };
  }
  HC.controls = { modes, settings };
})();
