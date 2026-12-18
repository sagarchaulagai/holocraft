// Select an image with a baked alpha channel. The render
// controller's color mask is unreliable for cushion and knot actors.
(() => {
  "use strict";
  function opacity(items, key, desc, extras, sheets) {
    const levels = items ? [40, 50, 60, 70, 80, 90, 100] : [25, 50, 75, 100];
    const material = (desc.materials.hc_ghost = key + "_ghost");
    extras["materials/entity.material"] = {
      materials: {
        version: "1.0.0",
        [material + ":entity_alphablend"]: { "+states": ["DisableCulling"] },
      },
    };
    return async (render, alias, alpha, make, hologram) => {
      // An installed path has no pixel data to fade. Keep the original
      // texture and material instead of switching to unrelated artwork.
      if (!make && alias !== "hc") return;
      const choices = [];
      for (const percent of levels) {
        const name = percent === 100 ? alias : alias + (alias === "hc" ? "" : "_") + percent;
        choices.push("Texture." + name);
        // Native cube passes share an atlas finalized after all guides.
        if (alias === "hc") {
          sheets.add(percent);
          continue;
        }
        if (percent === 100 || desc.textures[name]) continue;
        const path = (desc.textures[name] = "textures/hc/" + key + "_" + name);
        extras[path + ".png"] = await make(percent);
      }
      const index = "math.round(" + alpha + "*" + (items ? 10 : 4) + ")-" + (items ? 4 : 1);
      render.arrays = { textures: { "Array.hc_levels": choices } };
      if (hologram) {
        // Draw the finished sheet with one unlit, two-sided
        // material, including at full opacity. Only the image index varies.
        render.materials = [{ "*": "Material.hc_ghost" }];
        render.ignore_lighting = true;
        render.is_hurt_color = render.on_fire_color = { r: 0, g: 0, b: 0, a: 0 };
      } else {
        render.arrays.materials = { "Array.hc_surface": ["Material.hc", "Material.hc_ghost"] };
        render.materials = [{ "*": "Array.hc_surface[" + alpha + " < 0.999]" }];
      }
      render.textures = ["Array.hc_levels[" + index + "]"];
    };
  }
  HC.opacity = opacity;
})();
