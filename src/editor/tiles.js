// Original, deterministic preview tiles for resources that only exist on
// the player's device. A supplied atlas takes precedence over these colors.
(() => {
  "use strict";
  const random = (x, y, n = 0) => {
    let s = Math.imul(x + 173, 374761393) + Math.imul(y + 71, 668265263) + n * 229;
    s = Math.imul(s ^ (s >>> 13), 1274126177);
    return ((s ^ (s >>> 16)) >>> 0) / 4294967296;
  };
  const rgb = (c) => c.match(/../g).map((v) => parseInt(v, 16));
  const wood = (name) =>
    /warped/.test(name)
      ? "207a84"
      : /big_oak|dark_oak/.test(name)
        ? "633c28"
        : /spruce/.test(name)
          ? "93532e"
          : /birch/.test(name)
            ? "f0bd73"
            : /acacia/.test(name)
              ? "c86236"
              : "da8b40";
  function pixel(id, x, y) {
    const n = random(x, y),
      grain = random(x >> 1, y >> 1),
      light = n * 0.14 + grain * 0.16 + 0.86;
    let c = HC.paint(id.replace(/^(concrete|wool|terracotta)_(.+)$/, "$2_$1")),
      f = light,
      a = 255;
    if (c === "df82ff") c = "9298a3";
    // The torch model uses the center two texels for a torch cap, but maps its
    // sides to full-width planes (cropped to 11 rows on a repeater).
    if (/^(redstone_|soul_)?torch(_on|_off)?$/.test(id)) {
      const d = Math.floor(Math.abs(x - 7.5)),
        red = id.startsWith("redstone"),
        lit = !id.endsWith("_off");
      const cap = y >= 6 && y <= 7;
      if (y < 6 || (d > 0 && !(red && lit && d === 1 && cap))) a = 0;
      if (cap)
        c = red
          ? lit
            ? d
              ? "e32514"
              : y === 6
                ? "ffab72"
                : "ff3624"
            : "72191c"
          : id.startsWith("soul")
            ? "66fafa"
            : "ffda54";
      else c = red && y === 8 ? (lit ? "d2190b" : "571a17") : x === 7 ? "a86c35" : "79512d";
    } else if (/^(repeater|comparator)_(on|off)$/.test(id)) {
      const on = id.endsWith("_on"),
        dx = Math.abs(x - 7.5);
      const track = id.startsWith("repeater")
        ? dx < 1 && y >= 2 && y <= 13
        : (dx < 1 && y >= 2 && y <= 8) ||
          (dx < 4 && y === 8) ||
          (dx > 2 && dx < 4 && y >= 8 && y <= 12);
      const socket = id.startsWith("repeater")
        ? dx < 2 && (y === 2 || y === 3 || (y >= 6 && y <= 13))
        : (dx < 2 && y >= 2 && y <= 4) || (dx >= 2 && dx < 5 && y >= 10 && y <= 13);
      c = track ? (on ? "ed3328" : "7a201d") : socket ? "716361" : "c7c5be";
      f = 0.93 + n * 0.11;
    } else if (id === "stone_slab_top") {
      c = "b8b8b5";
      f = 0.92 + grain * 0.09 + n * 0.085;
    } else if (id === "brewing_stand") {
      // The two halves of the sheet show a full and an empty bottle arm.
      const d = Math.abs(x - 7.5);
      if (d < 1) c = y < 4 ? "ffbf32" : "d88713";
      else if ((y === 5 && d < 6) || (y === 6 && d > 3 && d < 7)) c = "504442";
      else if (
        x < 7 &&
        ((y >= 5 && y <= 9 && x >= 2 && x <= 3) || (y >= 10 && y <= 13 && x <= 5))
      ) {
        c = y === 5 ? "b95c28" : y < 11 || x === 0 || x === 5 ? "a5dcef" : "476eb6";
      } else a = 0;
    } else if (id === "brewing_stand_base") {
      c = grain < 0.4 ? "545052" : "797477";
    } else if (id === "lever") {
      c = y < 8 ? "766e68" : x === 7 ? "8e5c36" : "ae773e";
    } else if (id === "glow_lichen") {
      c = n > 0.62 ? "c4f0d6" : "64887e";
      if (grain < 0.51 || n < 0.3) a = 0;
    } else if (id.startsWith("shulker_")) {
      c = id === "shulker_undyed" ? "976999" : HC.paint(id.slice(8) + "_wool");
      f = (y === 7 || y === 12 ? 0.72 : 1) * light;
    } else if (/planks|wooden|bookshelf/.test(id)) {
      const seam = (x + ((y >> 2) % 2) * 8) % 16,
        cut = y % 4;
      c = wood(id);
      f =
        (cut === 3 ? 0.69 : cut === 0 ? 1.14 : 1) *
        (seam === 0 ? 0.84 : 1) *
        (0.87 + random(x >> 2, y) * 0.18 + random(0, y) * 0.08 + n * 0.065);
    } else if (/log_|_log|stem_/.test(id)) {
      if (id.endsWith("_top")) {
        const r = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        c = r > 6 ? "5e351f" : "c3884b";
        f = light * (Math.floor(r) % 2 ? 0.87 : 1.04);
      } else {
        c = /birch/.test(id) ? "e6d6bb" : /spruce/.test(id) ? "64361f" : "834828";
        f =
          (0.68 + random(x, 1) * 0.46 + random(x, y >> 2) * 0.21) * (x === 0 || x === 15 ? 0.7 : 1);
      }
    } else if (/leaves|azalea/.test(id)) {
      const colors = /cherry/.test(id)
        ? ["c34565", "ee667c", "ff8790", "ffc39f"]
        : /spruce/.test(id)
          ? ["104835", "176142", "237e45", "42974c"]
          : ["2a692e", "488829", "6aab2a", "8abf34"];
      c = colors[Math.floor((n * 0.55 + grain * 0.45) * 4)];
      f = 0.93 + n * 0.1;
      if (n < 0.065) a = 0;
    } else if (/grass_|grass$|moss_block/.test(id)) {
      c = "7cae36";
      f = 0.85 + grain * 0.17 + n * 0.14;
      if (id.includes("side") && y > 2 + random(x, 5) * 3) c = "996138";
    } else if (/dirt|farmland|path/.test(id)) {
      c = /path/.test(id) ? "d89b50" : "90532f";
      f = 0.76 + grain * 0.26 + n * 0.24;
      if (n < 0.065) c = "ac8870";
    } else if (/cobblestone|gravel/.test(id)) {
      c = id.includes("moss") && grain < 0.5 ? "728445" : "81828b";
      const u = (x + ((y >> 2) % 2) * 3) % 6;
      f = (u === 0 || y % 4 === 0 ? 0.76 : 1.03) * (0.86 + grain * 0.2 + n * 0.09);
    } else if (id.includes("deepslate")) {
      c = "525262";
      f = (x % 8 === 0 || y % 5 === 0 ? 0.73 : 1) * light;
    } else if (/brick|stone_slab|stonebrick/.test(id)) {
      const isBrick = id === "brick",
        h = isBrick ? 4 : 8;
      c = isBrick ? "b34a30" : "9998a0";
      const u = (x + (((y / h) | 0) % 2) * 5) % 9;
      f = (u === 0 || y % h === 0 ? (isBrick ? 1.39 : 0.7) : y % h === 1 ? 1.11 : 1) * light;
    } else if (/glass/.test(id)) {
      const rim = Math.min(x, 15 - x, y, 15 - y);
      c = rim < 1 ? "9ccbd0" : (x + y) % 13 < 2 ? "b0ebed" : "559cab";
      a = rim < 1 ? 246 : (x + y) % 13 < 2 ? 186 : 82;
    } else if (/water/.test(id)) {
      c = random(x >> 2, y) > 0.91 ? "68dcf5" : "249bdb";
      f = 0.9 + random(x >> 2, y) * 0.17 + n * 0.035;
    } else if (/lantern|glowstone|shroomlight/.test(id)) {
      c = n < 0.3 ? "ffb223" : "ffe081";
    } else if (/door/.test(id)) {
      c = "a55b25";
      f = (x % 7 < 2 || y % 11 === 1 ? 0.66 : 1.04) * light;
      if (x === 12 && y === 5) c = "efc342";
    } else if (/chest|barrel|crafting_table/.test(id)) {
      c = "c28133";
      if (x % 8 === 0 || y % 8 === 0) c = "5b3727";
    } else if (/flower|poppy|tulip|dandelion|fern|tallgrass/.test(id)) {
      const leaf = (x === 7 || x === 8 || Math.abs(x - 8) === y - 10) && y > 6;
      c = leaf ? "4b8e22" : /dandelion/.test(id) ? "ffcd26" : "fe4a36";
      if (!leaf && (y < 3 || y > 7 || x < 5 || x > 10)) a = 0;
    } else if (id === "redstone_block") {
      c = grain < 0.3 ? "a5140a" : "d62410";
      f = (Math.min(x, y, 15 - x, 15 - y) < 2 ? 0.8 : 1) * light;
    } else if (id.startsWith("rail_") || id === "ladder") {
      const rail = id !== "ladder",
        side = Math.min(x, 15 - x),
        bar = y % 4 < 2;
      c = rail && side >= 2 && side < 4 ? (id.includes("golden") ? "ebb536" : "bdb7ae") : "996738";
      if (rail ? !((side >= 2 && side < 4) || (side > 0 && bar)) : side < 2 || (side > 3 && !bar))
        a = 0;
    } else if (id.startsWith("scaffolding")) {
      const edge = Math.min(x, 15 - x, y, 15 - y);
      c = edge < 2 ? "e5b868" : "bd8433";
      if (id.endsWith("_side") ? y >= 2 : edge >= 2 && x % 3 && y % 3) a = 0;
    } else if (id === "soul_fire_0" || id === "fire_0") {
      c = id.startsWith("soul") ? (y > 10 ? "b6fff5" : "20c7c5") : y > 10 ? "ffd035" : "e76314";
      if (y < 3 + random(x >> 1, 7) * 8 + n * 3) a = 0;
    } else if (id.startsWith("observer_")) {
      const dx = Math.abs(x - 7.5),
        dy = Math.abs(y - 7.5);
      c = "646570";
      if (id.includes("back") && dx < 2 && dy < 2) c = id.endsWith("_lit") ? "ff3521" : "650f19";
      if (id.endsWith("front")) {
        c = "9a9a9d";
        if ((dx > 2 && dx < 5 && y >= 5 && y <= 6) || (dx < 3 && y === 10)) c = "31333b";
      }
      if (
        id.endsWith("top") &&
        ((dx < 1 && dy < 5) || (y >= 3 && y < 8 && Math.abs(dx - (y - 3)) < 1))
      )
        c = "c9c5b9";
      if (id.endsWith("side") && y % 12 < 3) c = "47454d";
      if (dx > 6 || dy > 6) f *= 0.73;
    } else if (id.startsWith("piston")) {
      const edge = Math.min(x, 15 - x, y, 15 - y);
      if (id.includes("side")) c = y < 4 ? "c49249" : y === 4 ? "554538" : "76787d";
      else if (id.includes("top"))
        c =
          edge === 0
            ? "795834"
            : edge < 3
              ? "cc9d52"
              : id.includes("sticky")
                ? "80b454"
                : y % 3
                  ? "bb8b49"
                  : "926330";
      else c = "717379";
      if (x % 12 < 4 && y % 12 < 4 && id.includes("top")) c = "b6b6b3";
    } else if (/wire|redstone/.test(id)) {
      c = id.includes("wire") ? "df2024" : "bd8360";
    } else if (/furnace|dropper|dispenser|hopper/.test(id)) {
      c = id.startsWith("hopper") ? "555864" : "86878b";
      f = light * (Math.min(x, y, 15 - x, 15 - y) < 2 ? 0.65 : 1);
      if (/front/.test(id) && Math.abs(x - 7) < 5 && Math.abs(y - 8) < 3) c = "363b41";
    }
    return [...rgb(c).map((k) => Math.min(255, k * f)), a];
  }
  // Chest UVs use the whole entity sheet, including a separate metal latch.
  // The lid and body of a double chest span 30 pixels without a center seam.
  function chest(x, y, double) {
    if (x < 2 && y < 5) return [186, 191, 202, 255];
    const width = double ? 30 : 14;
    const u = x < 14 ? x : x >= 28 + width ? x - 28 - width : (x - 14) % width;
    const w = x < 14 ? 14 : width;
    const v = y < 14 ? y : y < 18 ? y - 14 : y < 33 ? y - 19 : y - 33;
    const h = y < 14 ? 14 : y < 18 ? 4 : y < 33 ? 14 : 10;
    const edge = Math.min(u, w - u - 1, v, h - v - 1);
    const color = edge === 0 ? "4a2814" : edge === 1 ? "ad6527" : "cf862f";
    const light = 0.91 + random(x, y) * 0.12 + random(2, y) * 0.09;
    return [...rgb(color).map((k) => k * light), 255];
  }
  HC.previewTiles = (paths) => {
    const columns = Math.ceil(Math.sqrt(paths.length));
    const entities = paths.filter((p) => p.includes("/entity/chest/"));
    const size = Math.max(entities.length ? 128 : 0, columns * 16 + entities.length * 64);
    const data = new Uint8Array(size * size * 4);
    const regions = paths.map((path, i) => {
      const id = path.split("/").pop(),
        entity = entities.indexOf(path);
      const double = id.includes("double");
      const [left, top, w, h] =
        entity < 0
          ? [(i % columns) * 16, Math.floor(i / columns) * 16, 16, 16]
          : [0, columns * 16 + entity * 64, double ? 128 : 64, 64];
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          data.set(
            entity < 0 ? pixel(id, x, y) : chest(x, y, double),
            4 * ((top + y) * size + left + x)
          );
      return [left, top, w, h].map((n) => n / size);
    });
    return { data, size, regions };
  };
})();
