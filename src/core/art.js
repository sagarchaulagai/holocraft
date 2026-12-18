// Read only requested image and mesh data from a local resource pack. No extraction
// to disk, execution of scripts, path resolution or external requests.
(() => {
  "use strict";
  const { need } = HC;
  const view = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const MB = 1024 ** 2;
  async function inflate(bytes, format, expected) {
    const output = new Uint8Array(expected);
    const reader = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream(format))
      .getReader();
    let used = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        need(value.length <= expected - used, "Unexpected expanded image length.");
        output.set(value, used);
        used += value.length;
      }
      need(used === expected, "Incomplete compressed image.");
      return output;
    } finally {
      await reader.cancel().catch(() => {});
    }
  }

  function openArchive(bytes, select, limit = 4 * MB) {
    need(
      bytes instanceof Uint8Array && bytes.length <= 128 * MB,
      "Texture pack must be at most 128 MiB."
    );
    const data = view(bytes),
      u16 = (i) => data.getUint16(i, true),
      u32 = (i) => data.getUint32(i, true);
    let end = bytes.length - 22;
    const floor = Math.max(0, end - 65535);
    while (end >= floor && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length))
      end--;
    need(
      end >= floor && !u32(end + 4) && u16(end + 10) <= 32000,
      "Choose a standard ZIP or .mcpack resource pack."
    );
    const files = new Map(),
      decoder = new TextDecoder();
    let pos = u32(end + 16);
    for (let i = 0; i < u16(end + 10); i++) {
      need(pos + 46 <= end && u32(pos) === 0x02014b50, "Invalid directory entry.");
      const len = u16(pos + 28),
        next = pos + 46 + len + u16(pos + 30) + u16(pos + 32);
      need(next <= end, "Truncated resource pack.");
      const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + len)).toLowerCase();
      const id = select(name);
      if (id) {
        need(
          !files.has(id),
          "Ambiguous pack. Select a single resource pack without duplicate entries."
        );
        files.set(id, pos);
      }
      pos = next;
    }
    async function read(id) {
      need(files.has(id), "Missing pack entry " + id + ".");
      const p = files.get(id),
        method = u16(p + 10),
        offset = u32(p + 42);
      const size = u32(p + 24),
        length = u32(p + 20);
      need(
        size <= limit &&
          length <= limit + MB &&
          (method === 0 || method === 8) &&
          !(u16(p + 8) & 1),
        "Use unencrypted pack entries up to " + limit / MB + " MiB each."
      );
      need(offset + 30 <= end && u32(offset) === 0x04034b50, "Invalid image entry.");
      const start = offset + 30 + u16(offset + 26) + u16(offset + 28);
      need(start + length <= end, "Truncated image entry.");
      const raw = bytes.subarray(start, start + length);
      const image = method === 0 ? raw : await inflate(raw, "deflate-raw", size);
      need(image.length === size && HC.crc(image) === u32(p + 16), "Image checksum failed.");
      return image;
    }
    return { files, read };
  }
  function open(bytes) {
    // Match the namespace in the model path, geometry ID and opacity sheets.
    // ZIP entries can arrive in any order, including sheets before the model.
    let model,
      namespace,
      blockArt = false;
    const decoder = new TextDecoder();
    const { files, read } = openArchive(bytes, (name) => {
      const mesh = name.match(/^models\/entity\/([a-z0-9_-]+)\.hologram\.geo\.json$/);
      if (mesh) {
        need(!model, "Choose a pack with a single hologram model.");
        model = name;
        namespace = mesh[1];
        return name;
      }
      const match = name.match(/(?:^|\/)textures\/blocks\/([a-z0-9_/-]+)\.(png|tga)$/);
      if (match) blockArt = true;
      if (
        match ||
        name === ".mcstructure.gzip" ||
        /^textures\/[a-z0-9_-]+\/entity\/hologram_opacity_(?:1|0\.[4-9])\.png$/.test(name)
      ) {
        return match ? match[1] + "." + match[2] : name;
      }
    });
    const sheet = (p) => "textures/" + namespace + "/entity/hologram_opacity_" + p / 100 + ".png";
    const hasModel = model && files.has(sheet(100));
    need(blockArt || hasModel, "No block textures or matching hologram atlas found.");
    // Only consume the numeric mesh and its matching sheet. No manifest,
    // controller, script, material or other executable pack data is imported.
    if (hasModel) {
      const load = async () => {
        const doc = JSON.parse(decoder.decode(await read(model)));
        const id = new RegExp("^geometry\\." + namespace + "\\.hologram_\\d+$");
        const models = doc["minecraft:geometry"]?.filter((m) => id.test(m.description?.identifier));
        need(models?.length === 1, "Use a hologram pack for just this structure.");
        const original = await read(sheet(100));
        const base = await decodePNG(original, false, true);
        // Preserve canvas rounding for any supplied levels.
        // A missing or unrelated image is regenerated from the base sheet.
        const steps = new Map([[100, original]]);
        for (let p = 40; p < 100; p += 10)
          if (files.has(sheet(p))) {
            const bytes = await read(sheet(p));
            const img = await decodePNG(bytes, false, true);
            if (
              img.width === base.width &&
              img.height === base.height &&
              sameArt(base.data, img.data, p)
            )
              steps.set(p, bytes);
          }
        const structure = files.has(".mcstructure.gzip")
          ? await HC.parse("reference.mcstructure", await read(".mcstructure.gzip"))
          : null;
        return new Map([["#hologram", { ...base, steps, structure, bones: models[0].bones }]]);
      };
      load.hologram = true;
      return load;
    }
    return async function load(paths, hd = false) {
      const images = new Map();
      let count = 0;
      for (const path of new Set(paths)) {
        const png = files.has(path + ".png");
        if (!png && !files.has(path + ".tga")) continue;
        need(++count <= 256, "Too many custom tiles.");
        try {
          const bytes = await read(path + (png ? ".png" : ".tga"));
          const rgba = png ? await decodePNG(bytes, hd) : decodeTGA(bytes, hd);
          images.set(path, rgba);
          if (hd && !png) images.set("#tga/" + path, true);
        } catch (e) {
          throw new Error(path + " — " + e.message);
        }
      }
      return images;
    };
  }

  function sameArt(base, dim, percent) {
    for (let i = 0; i < base.length; i += 4) {
      const alpha = dim[i + 3];
      if (Math.abs((base[i + 3] * percent) / 100 - alpha) > 1) return false;
      // Canvas premultiplication can round a color channel by up to two steps.
      for (let c = 0; c < 3; c++)
        if (Math.abs(base[i + c] - dim[i + c]) * alpha > 510) return false;
    }
    return true;
  }

  function dimensions(w, h) {
    need(
      w >= 1 && w <= 512 && h >= w && h % w === 0 && w * h <= 1048576,
      "Use square textures or a vertical strip of square frames up to 512 pixels wide."
    );
  }
  // Nearest-neighbor sample of the first frame. Bleed margins are added by pack.js.
  function tile(w, hd, at) {
    const size = hd ? Math.min(w, 64) : 16;
    const rgba = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        rgba.set(
          at(Math.floor(((x + 0.5) * w) / size), Math.floor(((y + 0.5) * w) / size)),
          (size * y + x) * 4
        );
      }
    return rgba;
  }

  function decodeTGA(bytes, hd) {
    const v = view(bytes),
      w = v.getUint16(12, true),
      h = v.getUint16(14, true);
    dimensions(w, h);
    const channels = bytes[16] / 8,
      rle = bytes[2] === 10;
    need(
      !bytes[1] && (rle || bytes[2] === 2) && [3, 4].includes(channels),
      "Expected true-color TGA."
    );
    let pos = 18 + bytes[0],
      i = 0;
    const raw = new Uint8Array(w * h * 4);
    while (i < w * h) {
      const tag = rle ? bytes[pos++] : 0;
      const count = (tag & 127) + 1;
      need(
        i + count <= w * h && pos + channels * (tag & 128 ? 1 : count) <= bytes.length,
        "Invalid TGA run."
      );
      for (let j = 0; j < count; j++, i++) {
        raw[i * 4] = bytes[pos + 2];
        raw[i * 4 + 1] = bytes[pos + 1];
        raw[i * 4 + 2] = bytes[pos];
        raw[i * 4 + 3] = channels === 4 ? bytes[pos + 3] : 255;
        if (!(tag & 128) || j === count - 1) pos += channels;
      }
    }
    return tile(w, hd, (x, y) => {
      const idx = ((bytes[17] & 32 ? y : h - y - 1) * w + (bytes[17] & 16 ? w - x - 1 : x)) * 4;
      return raw.subarray(idx, idx + 4);
    });
  }

  function predictor(a, b, c) {
    const da = Math.abs(b - c),
      db = Math.abs(a - c),
      dc = Math.abs(a + b - 2 * c);
    return da <= db && da <= dc ? a : db <= dc ? b : c;
  }
  async function decodePNG(bytes, hd, atlas = false) {
    const data = view(bytes);
    need(
      data.getUint32(0) === 0x89504e47 &&
        data.getUint32(4) === 0x0d0a1a0a &&
        data.getUint32(12) === 0x49484452,
      "Invalid PNG."
    );
    const w = data.getUint32(16),
      h = data.getUint32(20),
      bits = bytes[24],
      type = bytes[25];
    if (atlas)
      need(
        w > 0 && h > 0 && w <= 2048 && h <= 2048 && type === 6,
        "Use an RGBA atlas up to 2048 by 2048."
      );
    else dimensions(w, h);
    const channels = [1, 0, 3, 1, 2, 0, 4][type];
    need(
      channels &&
        (bits === 8 || (type === 3 && [1, 2, 4].includes(bits))) &&
        !bytes[26] &&
        !bytes[27] &&
        !bytes[28],
      "Use a non-interlaced 8-bit or indexed PNG."
    );
    const stride = Math.ceil((w * channels * bits) / 8),
      chunks = [];
    let palette, alpha;
    for (let p = 8; p + 12 <= bytes.length;) {
      const length = data.getUint32(p),
        key = data.getUint32(p + 4),
        end = p + 8 + length;
      need(
        end + 4 <= bytes.length && HC.crc(bytes.subarray(p + 4, end)) === data.getUint32(end),
        "PNG checksum failed."
      );
      const raw = bytes.subarray(p + 8, end);
      if (key === 0x504c5445) palette = raw;
      if (key === 0x74524e53) alpha = raw;
      if (key === 0x49444154) chunks.push(raw);
      if (key === 0x49454e44) break;
      p = end + 4;
    }
    const raw = await inflate(await new Blob(chunks).arrayBuffer(), "deflate", h * (stride + 1));
    const rows = atlas ? h : w;
    const frame = new Uint8Array(stride * rows);
    for (let y = 0; y < rows; y++) {
      const off = y * (stride + 1),
        filter = raw[off];
      need(filter <= 4, "Unknown PNG row filter.");
      for (let x = 0; x < stride; x++) {
        const p = y * stride + x,
          a = x >= channels ? frame[p - channels] : 0,
          b = y ? frame[p - stride] : 0,
          c = y && x >= channels ? frame[p - stride - channels] : 0;
        const delta =
          filter === 0
            ? 0
            : filter === 1
              ? a
              : filter === 2
                ? b
                : filter === 3
                  ? (a + b) >> 1
                  : predictor(a, b, c);
        frame[p] = raw[off + 1 + x] + delta;
      }
    }
    if (atlas) return { width: w, height: h, data: frame };
    return tile(w, hd, (x, y) => {
      const p = y * stride + x * channels,
        r = frame[p];
      if (type === 3) {
        const index =
          (frame[y * stride + Math.floor((x * bits) / 8)] >> (8 - bits - ((x * bits) % 8))) &
          ((1 << bits) - 1);
        need(palette && index * 3 + 2 < palette.length, "PNG palette index out of range.");
        return [
          palette[index * 3],
          palette[index * 3 + 1],
          palette[index * 3 + 2],
          alpha?.[index] ?? 255,
        ];
      }
      if (type === 0 || type === 4)
        return [r, r, r, type === 4 ? frame[p + 1] : alpha?.[1] === r ? 0 : 255];
      const g = frame[p + 1],
        b = frame[p + 2];
      const clear = alpha?.[1] === r && alpha[3] === g && alpha[5] === b;
      return [r, g, b, type === 6 ? frame[p + 3] : clear ? 0 : 255];
    });
  }
  Object.assign(HC, {
    openArt: open,
    openArchive,
    decodeAtlas: (bytes) => decodePNG(bytes, false, true),
  });
})();
