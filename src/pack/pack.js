(() => {
  "use strict";
  const { need } = HC;
  const { modes, settings } = HC.controls;
  const integer = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  function validate({ title, host, guides }) {
    need(
      title.trim() && title.length <= 48 && !/[\x00-\x1f§]/.test(title),
      "Enter a pack name up to 48 characters."
    );
    need(["cushion", "leash_knot"].includes(host), "Select an anchor.");
    need(guides.length > 0 && guides.length <= 4, "Choose one to four structures.");
    const keys = new Set();
    let total = 0;
    for (const g of guides) {
      total += g.scene.blocks.length;
      HC.checkBlockCount(total);
      need(
        integer(g.turn, 0, 3) &&
          ["outline", "solid", "bedrock", "pixel", "full", "atlas", "print"].includes(g.style),
        "Invalid guide style or turn."
      );
      need(
        g.offset.length === 3 && g.offset.every((n) => integer(n, -64, 64)),
        "Use whole offsets from −64 to 64."
      );
      need(
        Object.hasOwn(modes, g.mode) && integer(g.layer, 0, g.scene.size[1] - 1),
        "Invalid layer."
      );
      need(
        HC.levels(g.scene).some((y) => HC.visible(y, g)),
        "The selected layers are empty for " + g.scene.name + "."
      );
      if (host === "cushion") {
        if (guides.length > 1)
          need(
            /^[A-Za-z0-9_-]{1,18}$/.test(g.label),
            "Use 1–18 letters, digits, underscores or hyphens for cushion names."
          );
        need(HC.dyes.includes(g.dye), "Choose a cushion color.");
      } else {
        need(
          g.site.length === 3 && g.site.every((n) => integer(n, -30000000, 30000000)),
          "Enter the three whole block coordinates of the knot."
        );
      }
      const key =
        host === "cushion" ? (guides.length > 1 ? g.label.toLowerCase() : g.dye) : g.site.join(",");
      need(
        !keys.has(key),
        host === "cushion"
          ? "Give each cushion a different name."
          : "Use a different knot position for each guide."
      );
      keys.add(key);
    }
  }

  const faces = ["north", "east", "south", "west", "up", "down"];
  const round = (n) => Math.round(n * 1000) / 1000;
  function cube(b, offset, knot, sides, full, uvFor) {
    // Scale all pieces of one block around its cell center. Keep a tiny gap
    // at internal joins so adjacent parts never share a depth plane.
    const scale = full ? 0.96 : 1;
    const size = [b.w, b.h, b.d].map((n) => n * 16 * scale);
    const padding = size.map((n) => Math.min(full ? 0.025 : 0.65, n * 0.1));
    const pos = [b.x, b.y, b.z].map((n, i) => {
      const center = b.center?.[i] ?? Math.floor(n) + 0.5;
      return (
        (center + (n - center) * scale + offset[i]) * 16 + padding[i] - (i === 1 && !knot ? 0 : 8)
      );
    });
    return {
      origin: pos.map(round),
      size: size.map((n, i) => round(n - 2 * padding[i])),
      uv: Object.fromEntries(sides.map((side) => [side, uvFor(side)])),
    };
  }
  function atlas(tiles, height, images, percent = 100) {
    const colors = Array.from(tiles.keys(), (key) =>
      key.startsWith("@")
        ? images.get(key.slice(1))
        : [
            ...key
              .slice(0, 6)
              .match(/../g)
              .map((n) => parseInt(n, 16)),
            key.slice(6),
          ]
    );
    const sample = (x, y) => {
      const color = colors[Math.floor(x / 32) + 8 * Math.floor(y / 32)];
      if (!color) return [0, 0, 0, 0];
      if (color instanceof Uint8Array) {
        const u = Math.max(0, Math.min(15, (x % 32) - 8)),
          v = Math.max(0, Math.min(15, (y % 32) - 8));
        const i = 4 * (16 * v + u);
        return color.subarray(i, i + 4);
      }
      const [r, g, b, kind] = color;
      if (kind !== "solid" && kind !== "outline")
        return HC.surfaces.pixel(color, kind, (x % 32) - 8, (y % 32) - 8);
      const margin = Math.min(x % 32, y % 32, 31 - (x % 32), 31 - (y % 32)) - 8;
      return [r, g, b, kind === "solid" || margin < 2 ? 255 : 0];
    };
    return HC.png(256, height, (x, y) => {
      const color = sample(x, y);
      if (percent === 100) return color;
      return [color[0], color[1], color[2], Math.round((color[3] * percent) / 100)];
    });
  }
  function icon() {
    const rows = ["10010111", "10010100", "11110100", "10010100", "10010111"];
    return HC.png(64, 64, (x, y) => {
      const row = rows[Math.floor((y - 17) / 6)];
      return row?.[Math.floor((x - 8) / 6)] === "1" ? [106, 248, 203, 255] : [15, 26, 40, 255];
    });
  }

  function packSummary({ host, guides, library }) {
    if (library) {
      const linked = guides.filter((guide) => guide.link);
      if (linked.length) {
        return "HoloCraft | Activate above " + linked.map((guide) => guide.scene.name).join(" / ");
      }
      return "HoloCraft Library | " + guides.length + " builds | Red cushion";
    }

    const anchors = guides.map((guide) => {
      if (host !== "cushion") return guide.site.join(", ");
      return guide.dye + (guides.length === 1 ? " cushion" : " " + guide.label);
    });
    return "HoloCraft · " + anchors.join(" / ");
  }

  const detailed = (g) => g.style === "full" || g.style === "atlas" || g.style === "print";
  // Limit by faces, not the number of textures. A solid build can have only
  // one texture. Keep existing batch boundaries and never split a block.
  const FILE_FACES = 60000;
  function* meshGroups(passes) {
    for (const [path, parts] of passes) {
      let start = 0,
        faces = 0;
      for (const [i, part] of parts.entries()) {
        if (faces + part.faces > FILE_FACES) {
          yield [path, parts.slice(start, i)];
          start = i;
          faces = 0;
        }
        faces += part.faces;
      }
      yield [path, parts.slice(start)];
    }
  }

  async function resources(project) {
    validate(project);
    project = HC.smartPack.prepare(project);
    const { title, host, menu, items, guides, hud, library } = project;
    need(
      !library ||
        (host === "cushion" && hud && guides.length >= 2 && guides.every((g) => g.dye === "red")),
      "A library requires two to four red cushion guides with HUD controls."
    );
    need(!hud || items, "The HUD requires item controls.");
    need(!(menu && items), "Select a single control method.");
    const live = menu || items;
    const images = new Map(project.images);
    if (images.has("#hologram"))
      need(
        guides.filter((g) => !g.link).length === 1 && guides[0].style === "print",
        "Use one guide with the default renderer for this atlas."
      );
    const uuid = crypto.randomUUID(),
      key = "hc_" + uuid.slice(0, 8);
    const version = menu ? "1.0.15" : [1, 0, 15];
    const single = library || guides.length === 1;
    const selector = (g, knot) =>
      knot
        ? g.site.map((n, i) => "math.floor(query.position(" + i + ")) == " + n).join(" && ")
        : "query.variant == " +
          HC.dyes.indexOf(g.dye) +
          (single ? "" : " && query.is_name_any('" + g.label + "')");
    const manifest = {
      format_version: menu ? 3 : 2,
      header: {
        name: title.trim(),
        description: packSummary(project) + "\nSubscribe to ReheSagar on YouTube",
        uuid,
        version,
        min_engine_version: menu ? "1.26.50" : [1, 26, 50],
      },
      modules: [{ type: "resources", uuid: crypto.randomUUID(), version }],
    };
    if (menu || items || guides.some((g) => g.style === "print"))
      manifest.metadata = { authors: ["HoloCraft"] };
    if (menu) manifest.settings = [];
    const extras = {};
    let page,
      pageFaces = 0,
      pageIndex = 0;
    function addModel(model, faces) {
      if (!page || pageFaces + faces > FILE_FACES) {
        const suffix = pageIndex ? "_" + pageIndex : "";
        page = [];
        extras["models/entity/" + key + "_hp" + suffix + ".geo.json"] = {
          format_version: "1.16.0",
          "minecraft:geometry": page,
        };
        pageIndex++;
        pageFaces = 0;
      }
      page.push(model);
      pageFaces += faces;
    }
    const knot = host === "leash_knot";
    const textures = knot
      ? { default: "textures/entity/lead_knot" }
      : Object.fromEntries(HC.dyes.map((d) => [d, "textures/entity/cushion/" + d + "_cushion"]));
    const desc = {
      identifier: "minecraft:" + host,
      materials: { default: host, hc: "entity_alphatest" },
      textures,
      geometry: { default: "geometry." + host },
      render_controllers: ["controller.render." + host],
    };
    const models = [],
      controllers = {},
      tiles = new Map(),
      animations = {},
      aliases = new Map(),
      atlasModels = [];
    const textured = guides.filter((g) => g.style === "bedrock").length;
    const sheets = new Set();
    const limit = Math.floor(20 / Math.max(1, textured));
    if (live) Object.assign(desc, { animations: {}, scripts: { animate: [] } });
    const hasDetail = guides.some(detailed);
    if (hasDetail) {
      desc.scripts ??= {};
      desc.scripts.should_update_bones_and_effects_offscreen = true;
    }
    const opacity = hasDetail && live ? HC.opacity(items, key, desc, extras, sheets) : null;
    if (hud) await HC.hud.install(key, guides, extras, library);
    const itemStates = items
      ? await HC.items.install({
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
        })
      : null;
    for (const [index, g] of guides.entries()) {
      const ref = "guide" + index,
        id = key + "_" + ref;
      const setting = key + ":" + ref;
      const full = detailed(g);
      const state = menu
        ? settings(manifest.settings, g, setting, knot, full, single)
        : itemStates?.[index];
      const match = selector(g, knot);
      const gate = match + (state?.show ? " && " + state.show : "");
      const { filter, transform, alpha = 1 } = state ?? {};
      const motion = "animation." + id + ".adjust";
      if (live) {
        desc.animations[ref] = motion;
        // Linked providers can share bone names. Animate only the selected guide.
        desc.scripts.animate.push({ [ref]: gate });
        animations[motion] = { loop: true, bones: {} };
      }
      if (state?.smart)
        await HC.smartPack.install({
          key,
          index,
          g,
          knot,
          desc,
          extras,
          state,
          gate: match,
          controllers,
          models,
          animation: animations[motion],
          cube,
          faces,
        });
      const print =
        g.prebuilt ?? (g.style === "print" ? await HC.print.compile(g, knot, live, images) : null);
      const {
        boxes,
        size: [w, h, d],
      } = print ? { boxes: [], size: g.scene.size } : HC.plan(g.scene, g.turn, full);
      const active = boxes.filter((b) => live || HC.visible(b.layer, g));
      const groups = print
        ? g.prebuilt
          ? print.passes
          : meshGroups(print.passes)
        : full
          ? HC.detail.batches(active, g.turn, images, g.style === "atlas")
          : g.style === "bedrock"
            ? HC.surfaces.assign(active, g.turn, limit)
            : new Map([["", active.map((b) => ({ b, sides: faces }))]]);
      const [x, y, z] = g.offset;
      const radius =
        live || print
          ? Math.max(Math.abs(x), Math.abs(z)) + Math.max(w, d) + 8
          : Math.max(Math.abs(x), Math.abs(z), Math.abs(x + w), Math.abs(z + d));
      let pass = 0;
      for (const [path, parts] of groups) {
        const part = pass === 0 ? ref : ref + "_p" + pass;
        pass++;
        // A separately installed model retains its own guide0 bone names.
        const sourcePart = g.link ? part.replace(ref, "guide0") : part;
        const root = sourcePart + "_anchor",
          rc = "controller.render." + key + "_" + part;
        let alias = "hc";
        if (path) {
          if (!aliases.has(path)) aliases.set(path, "block" + aliases.size);
          alias = aliases.get(path);
          textures[alias] = print
            ? path
            : (path.startsWith("entity/") ? "textures/" : "textures/blocks/") + path;
        } else if (print) {
          alias = ref + "_atlas";
          if (g.link) {
            for (const [p, path] of print.steps)
              textures[alias + (p === 100 ? "" : "_" + p)] = path;
          } else if (!textures[alias]) {
            textures[alias] = "textures/hc/" + id;
            extras[textures[alias] + ".png"] = await print.mapped.png();
          }
        }
        // The first model also owns the validation locators. Keep it active
        // even when its texture is absent on the current layer.
        const visible =
          print && pass > 1 && state?.inRange ? gate + " && " + state.inRange(parts) : gate;
        desc.render_controllers.push({ [rc]: visible });
        const material = g.style === "solid" ? "Material.default" : "Material.hc";
        const render = (controllers[rc] = {
          geometry: "Geometry." + part,
          materials: [{ "*": material }],
          textures: ["Texture." + alias],
        });
        if (full && live)
          await opacity(
            render,
            alias,
            alpha,
            print && !path ? print.mapped.png : null,
            print?.hologram
          );
        const anchor = {
          name: root,
          pivot: [print ? -x * 16 + 8 : x * 16 - 8, y * 16 - (knot ? 8 : 0), z * 16 - 8],
        };
        if (items && pass === 1)
          await HC.validation.install({
            key,
            index,
            g,
            knot,
            desc,
            extras,
            state,
            gate: library ? selector(g, knot) : gate,
            root: anchor,
            reference: g.link ? undefined : images.get("#hologram")?.structure,
          });
        if (print) {
          const bones = parts.map((p) => ({
            name:
              sourcePart +
              "_y" +
              p.y +
              "_" +
              p.index +
              (p.step === undefined ? "" : "_s" + p.step + "_m" + p.focus),
            pivot: [0, 0, 0],
            // zip() serializes and compresses one geometry file at a time.
            get poly_mesh() {
              return p.poly_mesh;
            },
          }));
          // Keep both visibility paths identical. Mesh bones can require a
          // zero scale even when the corresponding part is already hidden.
          const conditions =
            filter &&
            parts.map((p) => (state.smart ? state.smart.texture(p, filter(p.y)) : filter(p.y)));
          if (conditions)
            render.part_visibility = bones.map((bone, i) => ({ [bone.name]: conditions[i] }));
          if (live) {
            animations[motion].bones[root] = {
              ...transform,
              position: transform.position.map((p, i) => (i ? p : "-(" + p + ")")),
            };
            // Mesh visibility also follows the layer bone scale.
            // Leave the independent input receiver active.
            for (const [i, bone] of bones.entries()) {
              bone.parent = root;
              animations[motion].bones[bone.name] = { scale: "(" + conditions[i] + ") ? 1 : 0" };
            }
            bones.unshift(anchor);
          }
          if (g.link) {
            desc.geometry[part] = "geometry." + g.link.key + "_" + sourcePart;
            continue;
          }
          const identifier = (desc.geometry[part] = "geometry." + key + "_" + part);
          addModel(
            {
              description: {
                identifier,
                texture_width: path ? 16 : print.mapped.width,
                texture_height: path ? 16 : print.mapped.height,
                visible_bounds_width: 2 * radius + 4,
                visible_bounds_height: h + (live ? 20 : 4),
                visible_bounds_offset: [0, y + h / 2, 0],
              },
              bones,
            },
            parts.reduce((n, p) => n + p.faces, 0)
          );
          continue;
        }
        if (!path) sheets.add(100);
        const layers = new Map();
        for (const { b, sides, views } of parts) {
          if (!layers.has(b.layer))
            layers.set(b.layer, { name: part + "_y" + b.layer, pivot: [0, 0, 0], cubes: [] });
          layers.get(b.layer).cubes.push(
            cube(b, g.offset, knot, sides, full, (side) => {
              const view = views?.[side];
              const [u, v, w, h] = view?.region ?? [0, 0, 16, 16];
              let x = 0,
                y = 0;
              if (!path) {
                if (view?.dust && !images.has(view.dust.key))
                  images.set(view.dust.key, HC.detail.dustPixels(view.dust, images));
                const image = view?.dust?.key ?? view?.path;
                const tile = image
                  ? "@" + image
                  : full || g.style === "pixel" || g.style === "bedrock"
                    ? HC.surfaces.tile(b, side)
                    : b.swatch + g.style;
                if (!tiles.has(tile)) tiles.set(tile, tiles.size);
                const i = tiles.get(tile);
                x = (i % 8) * 32 + 8;
                y = Math.floor(i / 8) * 32 + 8;
              }
              const face = { uv: [x + u, y + v], uv_size: [w, h] };
              if (view?.spin) face.uv_rotation = view.spin * 90;
              return face;
            })
          );
        }
        if (filter)
          render.part_visibility = Array.from(layers, ([y, bone]) => ({ [bone.name]: filter(y) }));
        const identifier = (desc.geometry[part] = "geometry." + key + "_" + part);
        const bones = [...layers.values()];
        if (live) {
          animations[motion].bones[root] = transform;
          for (const bone of bones) bone.parent = root;
          bones.unshift(anchor);
        }
        const chest = path.startsWith("entity/chest/");
        const model = {
          description: {
            identifier,
            texture_width: chest ? (path.includes("double") ? 128 : 64) : path ? 16 : 256,
            texture_height: chest ? 64 : 16,
            visible_bounds_width: 2 * radius + 4,
            visible_bounds_height: h + (live ? 20 : 4),
            visible_bounds_offset: [0, y + h / 2, 0],
          },
          bones,
        };
        models.push(model);
        if (!path) atlasModels.push(model);
      }
    }
    const height = 32 * 2 ** Math.ceil(Math.log2(Math.max(1, Math.ceil(tiles.size / 8))));
    for (const model of atlasModels) model.description.texture_height = height;
    const pngs = {};
    for (const value of sheets) {
      const name = value === 100 ? "hc" : "hc" + value;
      const path = (textures[name] = "textures/hc/" + key + "_" + name);
      pngs[path + ".png"] = await atlas(tiles, height, images, value);
    }
    if (models.length)
      extras["models/entity/" + key + ".geo.json"] = {
        format_version: hasDetail ? "1.21.0" : "1.12.0",
        "minecraft:geometry": models,
      };
    return {
      "manifest.json": manifest,
      "pack_icon.png": await icon(),
      ...extras,
      ...(live
        ? { ["animations/" + key + ".animation.json"]: { format_version: "1.8.0", animations } }
        : {}),
      ...pngs,
      ["entity/" + host + ".entity.json"]: {
        format_version: "1.10.0",
        "minecraft:client_entity": { description: desc },
      },
      ["render_controllers/" + key + ".render_controllers.json"]: {
        format_version: "1.10.0",
        render_controllers: controllers,
      },
    };
  }

  // Single-file API defaults match the editor's initial Classic export.
  async function convertFile(file) {
    need(file.size > 0 && file.size <= HC.MAX_FILE_BYTES, "Choose a nonempty file up to 16 MiB.");
    const scene = await HC.parse(file.name, new Uint8Array(await file.arrayBuffer()));
    const base = file.name
      .split(/[\\/]/)
      .pop()
      .replace(/\.(litematic|mcstructure)$/i, "");
    scene.name = base.replace(/[\x00-\x1f\x7f§]/g, " ").trim() || "HoloCraft";
    const title = scene.name.slice(0, 48).toWellFormed().trim();
    const guide = { ...HC.configure(scene, 1), style: "print" };
    const bytes = await HC.build({
      title,
      host: "cushion",
      items: true,
      hud: true,
      guides: [guide],
    });
    return { name: HC.packName(title), bytes };
  }

  Object.assign(HC, {
    convertFile,
    resources,
    validate,
    build: async (project) => HC.zip(await resources(project)),
  });
})();
