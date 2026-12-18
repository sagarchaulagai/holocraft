// Offline binary writers. All file paths in an archive come from the generator.
(() => {
  "use strict";
  const utf8 = new TextEncoder();
  const table = Uint32Array.from({ length: 256 }, (_, i) => {
    for (let n = 0; n < 8; n++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
    return i;
  });
  function crc(bytes) {
    let value = -1;
    for (const byte of bytes) value = (value >>> 8) ^ table[(value ^ byte) & 255];
    return ~value >>> 0;
  }
  function concat(...parts) {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let i = 0;
    for (const part of parts) {
      out.set(part, i);
      i += part.length;
    }
    return out;
  }
  async function compress(bytes, format) {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream(format));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  const big = (n) => Uint8Array.of(n >>> 24, n >>> 16, n >>> 8, n);
  function chunk(name, data) {
    const payload = concat(utf8.encode(name), data);
    return concat(big(data.length), payload, big(crc(payload)));
  }
  async function png(width, height, pixel) {
    const raw = new Uint8Array(height * (1 + 4 * width));
    let pos = 0;
    for (let y = 0; y < height; y++) {
      pos++; // filter None
      for (let x = 0; x < width; x++) {
        raw.set(pixel(x, y), pos);
        pos += 4;
      }
    }
    return concat(
      Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
      chunk("IHDR", concat(big(width), big(height), Uint8Array.of(8, 6, 0, 0, 0))),
      chunk("IDAT", await compress(raw, "deflate")),
      chunk("IEND", new Uint8Array())
    );
  }

  const u16 = (n) => Uint8Array.of(n, n >>> 8);
  const u32 = (n) => concat(u16(n), u16(n >>> 16));
  async function zip(files) {
    const local = [],
      directory = [];
    let cursor = 0;
    for (const [path, entry] of Object.entries(files)) {
      const name = utf8.encode(path);
      const raw = entry instanceof Uint8Array ? entry : utf8.encode(JSON.stringify(entry));
      let data = raw;
      if (raw.length > 512 && !path.endsWith(".png")) {
        try {
          data = await compress(raw, "deflate-raw");
        } catch {
          /* Older browser. STORE is also a valid ZIP method. */
        }
      }
      const fields = concat(
        u16(20),
        u16(0),
        u16(data === raw ? 0 : 8),
        u16(0),
        u16(33),
        u32(crc(raw)),
        u32(data.length),
        u32(raw.length),
        u16(name.length),
        u16(0)
      );
      const header = concat(u32(0x04034b50), fields, name);
      local.push(header, data);
      directory.push(
        concat(u32(0x02014b50), u16(20), fields, new Uint8Array(10), u32(cursor), name)
      );
      cursor += header.length + data.length;
    }
    const count = u16(directory.length);
    const index = concat(...directory);
    return concat(
      ...local,
      index,
      u32(0x06054b50),
      u32(0),
      count,
      count,
      u32(index.length),
      u32(cursor),
      u16(0)
    );
  }
  Object.assign(HC, { zip, png, crc });
})();
