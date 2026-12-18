// Shared, inline artwork keeps local and portable pages self-contained.
(() => {
  "use strict";
  const HC = (globalThis.HC ??= {});
  const paths = {
    converter: "M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4",
    packs: "M2 7 12 2l10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
    book: "M12 6C9 3 5 4 2 4v15c4-1 7-1 10 1 3-2 6-2 10-1V4c-3 0-7-1-10 2v14",
    moon: "M20.5 14A9 9 0 0 1 10 3 9 9 0 1 0 20.5 14Z",
    sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
    materials: "M3 7h18v14H3zM2 3h20v4H2zm7 8h6",
    expand: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
    shrink: "M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3",
    cube: "M12 2 3 7v10l9 5 9-5V7L12 2Zm0 10 9-5m-9 5L3 7m9 5v10",
    ruler: "M2 15 15 2l7 7L9 22zM6 11l3 3m0-6 2 2m1-5 3 3",
    sliders:
      "M3 6h5m4 0h9M3 12h11m4 0h3M3 18h5m4 0h9M12 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm6 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm-6 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
    upload: "M6 18a5 5 0 0 1-1-9.8 7 7 0 0 1 13.5 1A4.5 4.5 0 0 1 18 18M12 21V10m-4 4 4-4 4 4",
    plus: "M5 12h14M12 5v14",
    minus: "M5 12h14",
    reset: "M3 11A9 9 0 1 1 5 18M3 4v7h7",
    grid: "M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18",
    move: "M12 2v20M2 12h20M9 5l3-3 3 3m0 14-3 3-3-3M5 9l-3 3 3 3m14 0 3-3-3-3",
    paint: "M3 3h15v7H3zM18 6h3v7h-10v3m-2 0h4v6H9z",
    download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
    search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
    help: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-12-2a3 3 0 1 1 5 2l-2 1.5v.5m0 3h.01",
  };
  const custom = {
    logo: `
      <path fill="#75a8ff" d="M12 0 23 6 12 12 1 6Z"/>
      <path fill="#3168ff" d="M1 6 12 12V24L1 18Z"/>
      <path fill="#1745d9" d="M23 6 12 12V24L23 18Z"/>
      <path fill="#fff" d="M4 9.4 6 10.5v2.6l3 1.6V12l2 1.1v8.1l-2-1.1v-3l-3-1.7v3L4 17.3Z"/>
      <path fill="#dbe8ff" d="m13 13 7-3.8v2.3L15 14.3v3.4l5-2.8v2.3l-7 3.9Z"/>
    `,
    cushion: `
      <path fill="#a62730" d="M1 11 13 5l10 5v5l-12 6-10-5z"/>
      <path fill="#f95851" d="M1 11 13 5l10 5-12 6z"/>
      <path fill="#e83833" d="M1 11l10 5v5L1 16z"/>
      <path fill="#ff8d73" d="M3 11 13 6l2 1-10 5z"/>
      <path fill="#941f25" d="M11 16l12-6v2l-12 6z"/>
    `,
    knot: `
      <path fill="#865028" d="M7 3 13 1l5 2v17l-6 3-5-3z"/>
      <path fill="#cb9053" d="M7 3 13 1l5 2-6 3z"/>
      <path fill="#af6d34" d="M7 3l5 3v17l-5-3z"/>
      <path fill="#73442b" d="M4 8h13v3h4v5h-3v1H8v-1H4z"/>
      <path fill="#e0a665" d="M5 8h4v2h9v2H8v-1H5zm0 5h4v1h8v2H8v-1H5z"/>
    `,
  };
  HC.icon = (el, key) => {
    el.dataset.icon = key;
    el.innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 24 24">' +
      (custom[key] ?? '<path d="' + paths[key] + '"/>') +
      "</svg>";
  };
  for (const el of document.querySelectorAll("[data-icon]")) HC.icon(el, el.dataset.icon);
  const theme = document.getElementById("theme");
  function apply(dark) {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    HC.icon(theme, dark ? "sun" : "moon");
    theme.title = dark ? "Use light theme" : "Use dark theme";
    theme.setAttribute("aria-label", theme.title);
    document.dispatchEvent(new Event("hc-theme"));
  }
  let dark = false;
  try {
    dark = localStorage.getItem("hc-theme") === "dark";
  } catch {}
  apply(dark);
  theme.onclick = () => {
    dark = !dark;
    apply(dark);
    try {
      localStorage.setItem("hc-theme", dark ? "dark" : "light");
    } catch {}
  };
})();
