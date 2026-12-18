// Original HUD sprites. Coordinates are native pixels at the 16-unit GUI
// size. Write each image independently so the HUD cycler can address it.
(() => {
  "use strict";
  const colors = {
    k: "081522",
    w: "effaff",
    s: "9ebbd3",
    b: "517394",
    d: "2d4967",
    m: "53e7c3",
    g: "149e98",
    l: "baffea",
    y: "ffcb56",
    h: "fff4ab",
    o: "df8231",
    r: "ff766c",
    p: "ffaaa1",
    v: "a998ff",
    a: "62bdff",
  };
  const rgba = Object.fromEntries(
    Object.entries(colors).map(([id, hex]) => [
      id,
      [...hex.match(/../g).map((x) => parseInt(x, 16)), 255],
    ])
  );
  const tiles = new Map();
  function tile(name, draw, flip = false) {
    const pixels = Array.from({ length: 16 }, () => Array(16).fill(" "));
    const box = (x, y, w, h, c) => {
      for (let j = y; j < y + h; j++)
        for (let i = x; i < x + w; i++) pixels[j][flip ? 15 - i : i] = c;
    };
    const stamp = (x, y, rows) =>
      rows.forEach((row, j) =>
        [...row].forEach((c, i) => {
          if (c !== " ") box(x + i, y + j, 1, 1, c);
        })
      );
    draw(box, stamp);
    // A dark, one-pixel keyline remains legible over snow and bright skies.
    const data = pixels.map((row, y) =>
      row.map((c, x) => {
        if (c !== " ") return rgba[c];
        return [
          [-1, 0],
          [1, 0],
          [0, 1],
          [0, -1],
        ].some(([dx, dy]) => rgba[pixels[y + dy]?.[x + dx]])
          ? rgba.k
          : [0, 0, 0, 0];
      })
    );
    tiles.set(name, (x, y) => data[y][x]);
  }
  const slab = [
    "     ll     ",
    "   llmmlw   ",
    " llmmmmmmlw ",
    "lmmmmmmmmmml",
    "ggmmmmmmmmgg",
    "  ggmmmmgg  ",
    "    gggg    ",
  ];
  const stone = slab.map((row) =>
    row.replace(/[lw]/g, "s").replaceAll("m", "b").replaceAll("g", "d")
  );
  tile("eye", (_, s) =>
    s(1, 3, [
      "    wwwwww    ",
      "  wwwlmmmwww  ",
      " wwgmkkkmgwww ",
      "wwgmkwkkkmggww",
      "wwgmkkkkkmggww",
      " ssgmkkkmgwss ",
      "  sssggggsss  ",
      "    ssssss    ",
    ])
  );
  tile("sun", (b, s) => {
    for (const [x, y] of [
      [7, 1],
      [7, 13],
      [1, 7],
      [13, 7],
      [2, 2],
      [12, 2],
      [2, 12],
      [12, 12],
    ])
      b(x, y, 2, 2, "y");
    s(4, 4, [
      "  hhhh  ",
      " hhhyyy ",
      "hhhyyyyy",
      "hhyyyyyy",
      "yyyyyyyo",
      "yyyyyyoo",
      " yyyooo ",
      "  oooo  ",
    ]);
  });
  tile("moon", (_, s) =>
    s(2, 1, [
      "    www   h ",
      "  wwws   hhh",
      " wwws     h ",
      " wws        ",
      "wwws        ",
      "wwws   h    ",
      "wwwws       ",
      "swwwss      ",
      "swwwwss    w",
      " swwwwwsswws",
      " sswwwwwwws ",
      "  bsssssss  ",
      "    bbbb    ",
    ])
  );
  tile("all", (_, s) => {
    s(2, 8, stone);
    s(2, 5, slab);
    s(2, 2, slab);
  });
  tile("mode", (_, s) => {
    s(2, 8, stone);
    s(2, 1, slab);
  });
  for (const up of [true, false])
    tile(up ? "next" : "prev", (_, s) => {
      s(2, up ? 8 : 1, stone);
      const arrow = ["   ll   ", "  llll  ", " lmmmmm ", "mmmmmmmm", "   mm   ", "   gg   "];
      s(4, up ? 1 : 9, up ? arrow : arrow.reverse());
    });
  tile("check", (b, s) => {
    b(2, 3, 11, 11, "b");
    b(2, 2, 11, 11, "w");
    b(3, 3, 9, 9, "d");
    s(4, 4, [
      "         ll",
      "        llm",
      "       lmm ",
      "      lmm  ",
      "ll   lmm   ",
      "lmm lmm    ",
      " mmmmm     ",
      "  gmg      ",
    ]);
  });
  const turn = [
    "       l     ",
    "       ml    ",
    "   llllmmm   ",
    "  lmmmmmmmm  ",
    " lmmmmmmmmmm ",
    " mmg   mmmm  ",
    "mmg    mmm   ",
    "mmg    mg    ",
    "mmg    g     ",
    " mmg         ",
    "  mmgg       ",
    "   gggg      ",
  ];
  for (const right of [true, false])
    tile(right ? "right" : "left", (_, s) => s(2, 2, turn), !right);
  tile("reset", (_, s) =>
    s(1, 1, [
      "  h           ",
      "  hh    hhh   ",
      "  hyy hhyyyh  ",
      "  hyyyyyyyyyh ",
      "  hyyyy  ooyyh",
      "  hyyyyy   oyo",
      "  ooooooo  oyo",
      "           oyo",
      " yy       oyy ",
      " yyyo    oyy  ",
      "  yyyoooyyy   ",
      "   oyyyyyo    ",
      "    ooooo     ",
    ])
  );
  const axes = {
    x: ["##  ##", "##  ##", " #### ", "  ##  ", " #### ", "##  ##", "##  ##"],
    y: ["##  ##", "##  ##", " #### ", "  ##  ", "  ##  ", "  ##  ", "  ##  "],
    z: ["######", "######", "   ## ", "  ##  ", " ##   ", "######", "######"],
  };
  for (const [axis, rows] of Object.entries(axes))
    for (const sign of ["plus", "minus"]) {
      const c = { x: "r", y: "m", z: "a" }[axis];
      tile(axis + "_" + sign, (b, s) => {
        s(
          1,
          5,
          rows.map((r) => r.replaceAll("#", c))
        );
        b(9, 7, 6, 2, "w");
        if (sign === "plus") b(11, 5, 2, 6, "w");
      });
    }
  for (const right of [true, false])
    tile(
      right ? "forward" : "back",
      (_, s) => {
        s(1, 3, [
          "   ww    ",
          "  wvvw   ",
          " wvvvvw  ",
          "wvvvvvvw ",
          "svvvvvvs ",
          "svvssvvs ",
          "ssvssvss ",
          " sssssss ",
          "   ss    ",
        ]);
        s(10, 5, ["m    ", "mm   ", "mmm  ", "mmmm ", "mmm  ", "mm   ", "m    "]);
      },
      !right
    );
  tile("list", (b) => {
    b(2, 2, 12, 13, "b");
    b(3, 2, 10, 12, "w");
    b(5, 1, 6, 3, "g");
    b(6, 1, 4, 2, "m");
    for (const y of [5, 8, 11]) {
      b(4, y, 2, 2, "g");
      b(7, y, 5, 1, "d");
      b(7, y + 1, 4, 1, "s");
    }
  });
  tile("tools", (b) => {
    for (const [x, y] of [
      [4, 3],
      [9, 8],
      [5, 13],
    ]) {
      b(1, y, 14, 1, "s");
      b(x - 1, y - 2, 4, 4, "g");
      b(x - 1, y - 2, 4, 3, "m");
      b(x, y - 2, 2, 1, "l");
    }
  });
  const names = [
    null,
    "eye",
    "eye",
    "sun",
    "moon",
    "all",
    "reset",
    "next",
    "prev",
    "mode",
    "mode",
    "check",
    "check",
    "x_plus",
    "x_minus",
    "y_plus",
    "y_minus",
    "z_plus",
    "z_minus",
    "right",
    "left",
    "forward",
    "back",
  ];
  const path = (id) => "textures/holocraft/hud/" + (typeof id === "number" ? names[id] : id);
  async function install(extras, multi) {
    await Promise.all(
      [...tiles].map(async ([name, pixel]) => {
        if (!multi && ["forward", "back"].includes(name)) return;
        extras[path(name) + ".png"] = await HC.png(16, 16, pixel);
      })
    );
  }
  HC.icons = { path, install, tiles };
})();
