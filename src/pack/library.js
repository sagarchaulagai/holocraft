// Reuse geometry and validation data from single-guide HoloCraft exports.
// Never merge the input entities, UI, controllers or MoLang into the output.
(() => {
  "use strict";
  const { need } = HC,
    decoder = new TextDecoder(),
    MB = 1024 ** 2;
  const unsupported =
    "Choose a single HoloCraft cushion pack exported with the default renderer and HUD or item controls.";
  const invalid = "Invalid or incomplete HoloCraft guide data.";
  const range = (n, max) => Number.isInteger(n) && n >= 0 && n < max;
  const vector = (v, size, min, max) =>
    Array.isArray(v) &&
    v.length === size &&
    v.every((n) => Number.isFinite(n) && n >= min && n <= max);
  function mesh({ normalized_uvs, positions, normals, uvs, polys }) {
    const arrays = [positions, normals, uvs];
    need(
      normalized_uvs === true &&
        [...arrays, polys].every(Array.isArray) &&
        positions.every((v) => vector(v, 3, -1e6, 1e6)) &&
        normals.every((v) => vector(v, 3, -1.001, 1.001)) &&
        uvs.every((v) => vector(v, 2, -0.001, 1.001)),
      invalid
    );
    for (const quad of polys)
      need(
        Array.isArray(quad) &&
          quad.length === 4 &&
          quad.every(
            (ref) =>
              Array.isArray(ref) &&
              ref.length === 3 &&
              ref.every((n, i) => range(n, arrays[i].length))
          ),
        invalid
      );
    return { normalized_uvs, positions, normals, uvs, polys };
  }
  async function* guideModels(key, desc, json) {
    // Geometry aliases declare how many passes the provider must contain.
    // Read consecutive files until all of them are accounted for. Linked
    // guides retain only layer metadata and the first anchor, not vertex data.
    const count = Object.keys(desc.geometry).filter((id) => /^guide0(?:_p\d+)?$/.test(id)).length;
    need(count > 0 && count <= 256, invalid);
    let remaining = count;
    for (let page = 0; remaining > 0; page++) {
      const suffix = page ? "_" + page : "";
      const file = "models/entity/" + key + "_hp" + suffix + ".geo.json";
      const models = (await json(file))["minecraft:geometry"];
      need(Array.isArray(models) && models.length && models.length <= remaining, invalid);
      remaining -= models.length;
      yield* models;
    }
  }
  async function artwork(key, desc, read, json, linked) {
    const rc = (await json("render_controllers/" + key + ".render_controllers.json"))
      .render_controllers;
    // Several consecutive models may use the same texture. Keep their order
    // so a linked pack can use the provider's exact geometry and bone IDs.
    const passes = [],
      steps = new Map();
    let width,
      height,
      anchor,
      hologram = false;
    for await (const { description, bones } of guideModels(key, desc, json)) {
      const i = passes.length;
      const id = "guide0" + (i ? "_p" + i : "");
      const render = rc["controller.render." + key + "_" + id];
      need(
        description.identifier === "geometry." + key + "_" + id &&
          desc.geometry[id] === description.identifier &&
          render?.geometry === "Geometry." + id,
        invalid
      );
      let path = "";
      if (desc.textures.guide0_atlas && render.arrays?.textures) {
        width ??= description.texture_width;
        height ??= description.texture_height;
        need(width === description.texture_width && height === description.texture_height, invalid);
        hologram = render.ignore_lighting === true;
        if (!steps.size) {
          for (let p = 40; p <= 100; p += 10) {
            const file =
              "textures/hc/" + key + "_guide0" + (p === 100 ? "" : "_atlas_" + p) + ".png";
            if (linked) {
              steps.set(p, file.slice(0, -4));
              continue;
            }
            const png = await read(file),
              data = await HC.decodeAtlas(png);
            need(data.width === width && data.height === height, invalid);
            steps.set(p, png);
          }
        }
      } else {
        const alias = /^Texture\.(block\d+)$/.exec(render.textures[0])?.[1];
        path = desc.textures[alias];
        need(
          alias &&
            typeof path === "string" &&
            /^textures\/(?:blocks|entity|items)\/[a-zA-Z0-9_/-]+$/.test(path),
          invalid
        );
      }
      need(bones[0].name === id + "_anchor" && bones.length > 1, invalid);
      if (!i) anchor = bones[0];
      passes.push([
        path,
        bones.slice(1).map((b) => {
          const match = /^guide0(?:_p\d+)?_y(\d+)_(\d+)(?:_s(\d+)_m(\d+))?$/.exec(b.name);
          need(match && range(+match[1], 128) && range(+match[2], 65536), invalid);
          const partition = match[3] === undefined ? {} : { step: +match[3], focus: +match[4] };
          if (match[3] !== undefined)
            need(range(partition.step, HC.MAX_BLOCKS) && range(partition.focus, 37), invalid);
          return {
            y: +match[1],
            index: +match[2],
            faces: b.poly_mesh.polys.length,
            ...partition,
            poly_mesh: linked ? undefined : mesh(b.poly_mesh),
          };
        }),
      ]);
    }
    const prebuilt = {
      passes,
      hologram,
      steps,
      mapped: { width, height, png: (p = 100) => steps.get(p) },
    };
    return { prebuilt, anchor };
  }
  async function placements(key, anchor, json) {
    const [px, py, pz] = anchor.pivot;
    const offset = [(8 - px) / 16, py / 16, (pz + 8) / 16];
    const controllers = (await json("animation_controllers/" + key + "_guide0.validation.json"))
      .animation_controllers;
    const types = new Map(),
      used = new Set(),
      blocks = [],
      size = [1, 1, 1];
    for (const [id, controller] of Object.entries(controllers)) {
      const layer = Number(id.match(/\.guide0_check(\d+)$/)?.[1]);
      need(range(layer, 128), invalid);
      for (const { locator, effect } of controller.states.scan.particle_effects) {
        need(
          blocks.length < HC.MAX_BLOCKS &&
            /^guide0_b\d+_\d+_\d+$/.test(locator) &&
            /^guide0_probe\d+$/.test(effect),
          invalid
        );
        const point = anchor.locators[locator];
        need(vector(point, 3, -4096, 4096), invalid);
        const cell = [-point[0] / 16, (point[1] - 8) / 16, point[2] / 16].map(
          (n, i) => n - offset[i]
        );
        need(cell.every((n) => range(n, 128)) && !used.has(cell.join()), invalid);
        used.add(cell.join());
        cell.forEach((n, i) => (size[i] = Math.max(size[i], n + 1)));
        if (!types.has(effect)) {
          const particle = await json("particles/" + key + "_" + effect + ".json");
          const ids = particle.particle_effect.components["minecraft:particle_expire_if_in_blocks"];
          need(
            Array.isArray(ids) &&
              ids.length > 0 &&
              ids.length <= 16 &&
              ids.every(
                (name) => typeof name === "string" && /^[a-z0-9_]+:[a-zA-Z0-9_]{1,128}$/.test(name)
              ),
            invalid
          );
          types.set(effect, ids);
        }
        const targets = types.get(effect),
          [x, y, z] = cell;
        blocks.push({
          x,
          y,
          z,
          locator,
          displayLayer: layer,
          targets,
          type: { name: targets[0].replace(/^minecraft:/, ""), states: {} },
        });
      }
    }
    need(blocks.length > 0, invalid);
    return { offset, blocks, size };
  }
  // HUD exports already count multi-cell items and double slabs. Keep those
  // totals when available, since validation targets omit block states.
  function totals(text) {
    const rows = [];
    for (const line of text.split(/\r?\n/).slice(3)) {
      if (!line) continue;
      const match = /^\s*(\d{1,6})  ([A-Za-z0-9 _.-]{1,128}?)(?: \((cells|[\d x+]+)\))?$/.exec(
        line
      );
      if (!match || rows.length >= HC.MAX_BLOCKS) return;
      rows.push({
        count: +match[1],
        label: match[2],
        fluid: match[3] === "cells",
        stacks: match[3] ?? "",
      });
    }
    if (rows.length) return rows;
  }
  async function readGuide(bytes, index = 1, linked = false) {
    const archive =
      bytes instanceof Uint8Array ? HC.openArchive(bytes, (name) => name, 32 * MB) : bytes;
    let remaining = 64 * MB;
    async function read(path) {
      need(archive.files.has(path), unsupported);
      const data = await archive.read(path);
      remaining -= data.length;
      need(remaining >= 0, "Expanded guide exceeds 64 MiB.");
      return data;
    }
    const json = async (path) => JSON.parse(decoder.decode(await read(path)));
    const { header, modules } = await json("manifest.json");
    need(
      header?.description?.startsWith("HoloCraft") &&
        modules?.length === 1 &&
        modules[0].type === "resources",
      unsupported
    );
    const desc = (await json("entity/cushion.entity.json"))["minecraft:client_entity"].description;
    const key = /^geometry\.(hc_[0-9a-f]{8})_guide0$/.exec(desc.geometry.guide0)?.[1];
    const primary = archive.files.has("primary.txt");
    need(
      key && (!desc.geometry.guide1 || primary) && desc.identifier === "minecraft:cushion",
      unsupported
    );
    const { prebuilt, anchor } = await artwork(key, desc, read, json, linked);
    if (linked)
      for (const p of prebuilt.steps.values()) need(archive.files.has(p + ".png"), invalid);
    const { offset, blocks, size } = await placements(key, anchor, json);
    const title = header.name.split("\u00b7");
    const name =
      (title[0].trim() === "HC" ? title[1] : header.name)
        ?.replace(/[^\p{L}\p{N} _.-]/gu, "")
        .trim()
        .slice(0, 36) || "Build " + index;
    const list = primary ? "primary.txt" : "materials.txt";
    const rows = archive.files.has(list) ? totals(decoder.decode(await read(list))) : undefined;
    return {
      ...HC.configure({ name, blocks, size, format: "Bedrock library" }, index),
      style: "print",
      offset,
      prebuilt,
      rows,
      link: linked ? { key, uuid: header.uuid, version: header.version } : null,
    };
  }
  async function combinePacks(inputs) {
    need(inputs.length >= 2 && inputs.length <= 4, "Select two to four HoloCraft packs.");
    need(inputs.reduce((n, b) => n + b.length, 0) <= 128 * MB, "Select up to 128 MiB of packs.");
    const guides = [];
    for (const [i, bytes] of inputs.entries()) {
      try {
        guides.push(await readGuide(bytes, i + 1));
      } catch (error) {
        throw new Error(
          "Pack " + (i + 1) + ". " + (error instanceof TypeError ? invalid : error.message)
        );
      }
    }
    const title =
      "HC Library | " +
      guides.map((g) => g.scene.name.slice(0, Math.floor(29 / guides.length))).join(", ");
    return HC.build({ title, host: "cushion", guides, hud: true, items: true, library: true });
  }
  Object.assign(HC, { readGuide, combinePacks });
})();
