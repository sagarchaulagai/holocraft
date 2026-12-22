// Local, bounded NBT readers. No source NBT or player data is included in a pack.
(() => {
  "use strict";
  const LIMIT = 16 * 1024 ** 2,
    VOLUME = 524288,
    MAX_BLOCKS = 65536,
    SPAN = 128;
  const air = /^(?:minecraft:)?(?:cave_air|void_air|air|structure_void)$/;
  class ConversionError extends Error {
    name = "ConversionError";
  }

  function need(condition, problem) {
    if (!condition) throw new ConversionError(problem);
  }

  function checkBlockCount(count) {
    if (count > MAX_BLOCKS)
      throw new ConversionError(
        "Use up to " +
          MAX_BLOCKS.toLocaleString("en-US") +
          " occupied blocks across all structures."
      );
  }

  async function inflate(bytes, format) {
    need(
      typeof DecompressionStream !== "undefined",
      "Open this file in a browser with decompression support."
    );
    const reader = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream(format))
      .getReader();
    const parts = [];
    let total = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > LIMIT) {
        await reader.cancel();
        throw new Error("Expanded NBT exceeds 16 MiB.");
      }
      parts.push(value);
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  }

  function nbt(bytes, little) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 0,
      budget = 1200000,
      objects = 0;
    const take = (n) => {
      need(n >= 0 && offset + n <= bytes.length, "Truncated NBT data.");
      offset += n;
      return offset - n;
    };
    const byte = () => view.getUint8(take(1));
    const int = () => view.getInt32(take(4), little);
    const long = () => view.getBigInt64(take(8), little);
    const decoder = new TextDecoder();
    function string() {
      const length = view.getUint16(take(2), little);
      const i = take(length);
      // Non-ASCII metadata is never used for model identifiers.
      return decoder.decode(bytes.subarray(i, i + length));
    }
    function count(max) {
      const n = int();
      need(n >= 0 && n <= max, "Invalid NBT collection length.");
      return n;
    }
    function read(tag, depth) {
      need(--budget >= 0 && depth <= 40, "NBT complexity limit reached.");
      switch (tag) {
        case 1:
          return view.getInt8(take(1));
        case 2:
          return view.getInt16(take(2), little);
        case 3:
          return int();
        case 4:
          return long();
        case 5:
          return view.getFloat32(take(4), little);
        case 6:
          return view.getFloat64(take(8), little);
        case 7: {
          const length = count(LIMIT);
          return bytes.subarray(take(length), offset);
        }
        case 8:
          return string();
        case 9: {
          const type = byte(),
            n = count(VOLUME);
          need(type <= 12 && (type !== 0 || n === 0) && n <= budget, "Malformed NBT list.");
          const values = [];
          for (let i = 0; i < n; ++i) values.push(read(type, depth + 1));
          return values;
        }
        case 10: {
          need(++objects <= 75000, "Too many NBT objects.");
          const obj = Object.create(null);
          for (let type; (type = byte());) {
            const key = string();
            need(!Object.hasOwn(obj, key), "Duplicate NBT key.");
            obj[key] = read(type, depth + 1);
          }
          return obj;
        }
        case 11:
        case 12: {
          const n = count(VOLUME);
          need(offset + n * (tag === 11 ? 4 : 8) <= bytes.length, "Truncated NBT array.");
          const data = tag === 11 ? new Int32Array(n) : new BigInt64Array(n);
          for (let i = 0; i < n; ++i) data[i] = tag === 11 ? int() : long();
          return data;
        }
        default:
          throw new Error("Unknown NBT tag.");
      }
    }
    need(byte() === 10, "Expected a root NBT compound.");
    string();
    const root = read(10, 0);
    need(offset === bytes.length, "Unexpected bytes after NBT root.");
    return root;
  }

  function dimensions(values) {
    need(
      values?.length === 3 && values.every((n) => Number.isInteger(n) && n > 0 && n <= SPAN),
      "Each dimension must be between 1 and 128 blocks."
    );
    const volume = values[0] * values[1] * values[2];
    need(volume <= VOLUME, "Limit each file to 524,288 positions, including air.");
    return volume;
  }

  function palette(rows, java) {
    need(
      Array.isArray(rows) && rows.length && rows.length <= 16384,
      "Missing or oversized block palette."
    );
    return rows.map((row) => {
      const name = java ? row?.Name : row?.name;
      need(
        typeof name === "string" && /^[a-z0-9_.:/-]{1,180}$/.test(name),
        "Invalid block identifier."
      );
      if (air.test(name)) return null;
      const props = (java ? row.Properties : row.states) ?? {};
      const keys = Object.keys(props).sort();
      need(keys.length <= 64, "Too many block properties.");
      const states = Object.create(null);
      for (const key of keys) {
        const value = props[key];
        need(
          key.length <= 96 &&
            ["number", "string", "boolean"].includes(typeof value) &&
            String(value).length <= 160,
          "Invalid block property."
        );
        states[key] = value;
      }
      return { name: name.replace(/^minecraft:/, ""), states };
    });
  }

  async function bedrock(root) {
    const version = root.format_version;
    need(version === 1 || version === 2, "Supported MCStructure versions are 1 and 2.");
    const size = root.size,
      volume = dimensions(size);
    const [, height, depth] = size;
    let body = root.structure;
    if (version === 2 && root.compression === 1) {
      need(body instanceof Uint8Array, "Missing compressed structure.");
      body = nbt(await inflate(body, "deflate"), true);
    } else need((root.compression ?? 0) === 0, "Unsupported MCStructure compression.");
    const types = palette(body?.palette?.default?.block_palette, false);
    const layers = body.block_indices;
    need(
      Array.isArray(layers) &&
        (layers.length === 2 || (version === 2 && layers.length === 1)) &&
        layers.every(
          (a) => (version === 1 ? Array.isArray(a) : a instanceof Int32Array) && a.length === volume
        ),
      "Invalid MCStructure layer lengths or types."
    );
    const at = (i) => {
      need(
        Number.isInteger(i) && i >= -1 && i < types.length,
        "Bedrock palette index out of range."
      );
      return i === -1 ? null : types[i];
    };
    const blocks = [];
    let overlays = 0;
    for (let i = 0; i < volume; ++i) {
      const primary = at(layers[0][i]),
        secondary = layers.length === 2 ? at(layers[1][i]) : null;
      if (primary && secondary) overlays++;
      if (primary || secondary) {
        checkBlockCount(blocks.length + 1);
        const block = {
          x: Math.floor(i / depth / height),
          y: Math.floor(i / depth) % height,
          z: i % depth,
          type: primary || secondary,
        };
        if (["chest", "trapped_chest"].includes(block.type.name)) {
          // Retain only an adjacent relative offset. Discard inventory and world coordinates.
          const data = body.palette.default.block_position_data?.[i]?.block_entity_data;
          if (data && [data.x, data.z, data.pairx, data.pairz].every(Number.isInteger)) {
            const dx = data.pairx - data.x,
              dz = data.pairz - data.z;
            if (Math.abs(dx) + Math.abs(dz) === 1) block.pair = [dx, dz];
          }
        }
        if (["piston", "sticky_piston"].includes(block.type.name)) {
          const state = body.palette.default.block_position_data?.[i]?.block_entity_data?.State;
          if ([0, 1, 2, 3].includes(state))
            block.type = {
              name: block.type.name,
              states: { ...block.type.states, hc_piston_state: state },
            };
        }
        blocks.push(block);
      }
    }
    return { size: Array.from(size), blocks, overlays, format: "Bedrock v" + version };
  }

  const axes = ["x", "y", "z"];
  function javaScene(root) {
    need([5, 6, 7].includes(root.Version), "Supported Litematica versions are 5, 6 and 7.");
    const regions = Object.values(root.Regions ?? {});
    need(regions.length && regions.length <= 128, "Expected 1–128 Litematica regions.");
    const min = [Infinity, Infinity, Infinity],
      max = min.map(() => -Infinity);
    let total = 0;
    const parts = regions.map((r) => {
      const size = axes.map((k) => Math.abs(r.Size?.[k]));
      const volume = dimensions(size);
      total += volume;
      need(total <= VOLUME, "Combined regions exceed 524,288 positions.");
      const start = axes.map((k, i) => {
        const p = r.Position?.[k],
          d = r.Size[k];
        need(Number.isInteger(p) && Number.isInteger(d), "Invalid Litematica bounds.");
        const lo = Math.min(p, p + d - Math.sign(d));
        min[i] = Math.min(min[i], lo);
        max[i] = Math.max(max[i], lo + size[i]);
        return lo;
      });
      return {
        size,
        start,
        volume,
        types: palette(r.BlockStatePalette, true),
        words: r.BlockStates,
      };
    });
    const size = max.map((n, i) => n - min[i]);
    need(
      size.every((n) => n <= SPAN),
      "Combined regions span more than 128 blocks on an axis."
    );
    const seen = new Map(),
      blocks = [];
    for (const {
      size: [w, , d],
      start,
      volume,
      types,
      words,
    } of parts) {
      const bits = Math.max(2, Math.ceil(Math.log2(types.length)));
      need(
        words instanceof BigInt64Array && words.length === Math.ceil((volume * bits) / 64),
        "Invalid Litematica packed block length."
      );
      const mask = (1n << BigInt(bits)) - 1n;
      const [ox, oy, oz] = start.map((n, i) => n - min[i]);
      for (let i = 0; i < volume; ++i) {
        const bit = i * bits,
          j = Math.floor(bit / 64),
          shift = bit % 64;
        let value = BigInt.asUintN(64, words[j]) >> BigInt(shift);
        if (shift + bits > 64) value |= words[j + 1] << BigInt(64 - shift);
        const id = Number(value & mask);
        need(id < types.length, "Litematica palette index out of range.");
        const x = ox + (i % w),
          y = oy + Math.floor(i / w / d),
          z = oz + (Math.floor(i / w) % d);
        const key = (y * SPAN + z) * SPAN + x,
          type = types[id];
        if (parts.length > 1) {
          if (seen.has(key)) {
            const prior = seen.get(key);
            need(
              prior === type || JSON.stringify(prior) === JSON.stringify(type),
              "Overlapping regions disagree. Resolve the overlap before export."
            );
            continue;
          }
          seen.set(key, type);
        }
        if (type) {
          checkBlockCount(blocks.length + 1);
          blocks.push({ x, y, z, type });
        }
      }
    }
    return { size, blocks, overlays: 0, format: "Litematica v" + root.Version };
  }

  async function parse(name, bytes) {
    need(bytes instanceof Uint8Array && bytes.length <= LIMIT, "File must be at most 16 MiB.");
    const java = /\.litematic$/i.test(name);
    need(java || /\.mcstructure$/i.test(name), "Choose a .litematic or .mcstructure file.");
    if (bytes[0] === 31 && bytes[1] === 139) bytes = await inflate(bytes, "gzip");
    const root = nbt(bytes, !java);
    const scene = java ? javaScene(root) : await bedrock(root);
    need(scene.blocks.length, "No visible blocks found.");
    return scene;
  }

  globalThis.HC = { parse, MAX_BLOCKS, MAX_FILE_BYTES: LIMIT, checkBlockCount, need };
})();
