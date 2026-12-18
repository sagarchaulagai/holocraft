// Smart geometry is linear in placements and markers. Six small palettes
// share its step bones through native render-controller part visibility.
(() => {
  "use strict";
  // A compact seven-segment readout stays above the anchor when the guide
  // moves. Its bone count depends on the number of digits, not the step count.
  function readout(id, total, smart, knot, bones, parts) {
    const digits = String(total).length;
    const lines = [
      [0, 6, 4, 1],
      [3, 3, 1, 4],
      [3, 0, 1, 4],
      [0, 0, 4, 1],
      [0, 0, 1, 4],
      [0, 3, 1, 4],
      [0, 3, 4, 1],
    ];
    const masks = [
      "012345",
      "12",
      "01643",
      "01623",
      "5612",
      "05623",
      "056432",
      "012",
      "0123456",
      "015623",
    ];
    for (let i = 0; i < digits; i++) {
      const digit = "math.mod(math.floor((" + smart.cursor + "+1)/" + 10 ** i + "),10)";
      for (let n = 0; n < 10; n++) {
        const name = id + "_number" + i + "_" + n;
        const cubes = Array.from(masks[n], (k) => {
          const [x, y, w, h] = lines[k];
          return {
            origin: [digits * 2.5 - 4.5 - i * 5 + x, (knot ? 14 : 22) + y, 0],
            size: [w, h, 0.45],
            uv: [0, 0],
          };
        });
        bones.push({ name, pivot: [0, 0, 0], cubes });
        parts.push({ [name]: smart.nav + "&&" + digit + "==" + n });
      }
    }
  }
  async function install({
    key,
    index,
    g,
    knot,
    desc,
    extras,
    state,
    gate,
    controllers,
    models,
    animation,
    cube,
    faces,
  }) {
    // A linked Classic guide keeps its own locator names and transformed cells.
    // Plan against the original input only when it is available in this export.
    if (g.smartSource) g = { ...g, scene: g.smartSource.scene, turn: g.smartSource.turn };
    const id = "smart" + index,
      name = key + "_" + id,
      root = id + "_root";
    const {
      groups,
      size: [w, h, d],
    } = HC.smartGuide.groups(g);
    const [x, y, z] = g.offset;
    const bones = [{ name: root, pivot: [x * 16 - 8, y * 16 - (knot ? 8 : 0), z * 16 - 8] }];
    const radius = Math.max(Math.abs(x), Math.abs(z)) + Math.max(w, d) + 14;
    const identifier = (desc.geometry[id] = "geometry." + name);
    models.push({
      description: {
        identifier,
        texture_width: 16,
        texture_height: 16,
        visible_bounds_width: radius * 2,
        visible_bounds_height: h + 24,
        visible_bounds_offset: [0, y + h / 2, 0],
      },
      bones,
    });
    animation.bones[root] = state.transform;
    for (const group of groups) {
      group.bone = id + "_" + group.kind + group.step + "_" + group.end;
      bones.push({
        name: group.bone,
        parent: root,
        pivot: [0, 0, 0],
        cubes: group.boxes.map((b) =>
          cube(b, g.offset, knot, faces, true, () => ({ uv: [0, 0], uv_size: [16, 16] }))
        ),
      });
    }
    const smart = state.smart;
    const visible =
      "(" +
      gate +
      ")&&" +
      smart.active +
      "&&!" +
      smart.hidden +
      (state.show ? "&&(" + state.show + ")" : "");
    for (const role of ["current", "attention", "next", "done", "support", "nav"]) {
      const alias = id + "_" + role,
        rc = "controller.render." + key + "_" + alias;
      const parts = [{ "*": false }, { [root]: true }];
      for (const group of groups) {
        const on = smart.visible(group, role);
        if (on) parts.push({ [group.bone]: on });
      }
      if (role === "nav") readout(id, g.plan.steps.length, smart, knot, bones, parts);
      if (parts.length === 2) continue;
      const [r, gc, b, a] = HC.smartGuide.rgba(g.smart, role),
        choices = [];
      for (let dim = 0; dim <= 6; dim++) {
        const tex = alias + dim;
        const path = (desc.textures[tex] = "textures/hc/" + key + "_" + tex);
        choices.push("Texture." + tex);
        extras[path + ".png"] = await HC.png(16, 16, (u, v) => {
          const edge = Math.min(u, 15 - u, v, 15 - v) === 0,
            light = edge ? 0.8 : 1;
          return [r * light, gc * light, b * light, Math.round(a * (1 - dim * 0.1))];
        });
      }
      desc.render_controllers.push({ [rc]: visible });
      controllers[rc] = {
        geometry: "Geometry." + id,
        materials: [{ "*": "Material.hc_ghost" }],
        ignore_lighting: true,
        textures: ["Array.hc_smart[" + smart.dim + "]"],
        arrays: { textures: { "Array.hc_smart": choices } },
        part_visibility: parts,
      };
    }
    extras["SMART_BUILD_" + (index + 1) + ".txt"] = new TextEncoder().encode(
      HC.smartGuide.description(g)
    );
  }
  function prepare(project) {
    if (!project.smart) return project;
    HC.need(project.items && !project.menu, "Smart Build requires HUD or item controls.");
    const smart = HC.smartOptions(project.smart);
    const guides = project.guides.map((g) => {
      // Previously published Classic geometry has no step or item partitions.
      if (g.link && !g.smartSource) return g;
      HC.need(g.style === "print", "Use the default renderer for Smart Build.");
      const input = g.smartSource ?? g;
      const old = input.plan;
      const plan =
        old?.size === smart.size &&
        old.priority === smart.priority &&
        old.material === smart.material
          ? old
          : HC.construction(input.scene, smart);
      return { ...g, smart, plan };
    });
    smart.handItems = smart.held
      ? HC.smartControl.palette(guides.filter((g) => g.smart).map((g) => g.plan))
      : [];
    return { ...project, smart, guides };
  }
  HC.smartPack = { install, prepare };
})();
