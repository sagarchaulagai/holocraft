(() => {
  "use strict";
  HC.controlPanel = (project, refresh) => {
    const select = document.getElementById("controlMode");
    const info = document.getElementById("controlInfo");
    select.onchange = () => {
      project.hud = select.value === "hud";
      project.items = project.hud || select.value === "items";
      project.menu = select.value === "settings";
      refresh();
    };
    return (switching = false) => {
      select.value = project.hud
        ? "hud"
        : project.items
          ? "items"
          : project.menu
            ? "settings"
            : "fixed";
      info.textContent = switching
        ? "Switch packs with F10, Tools or an arrow swing."
        : project.hud
          ? "Tab for materials, F10 for tools or tap the HUD."
          : project.items
            ? "Swing items in empty air to control your guide."
            : project.menu
              ? "Use the resource pack gear to adjust your guide."
              : "Exports the visible selection without live controls.";
    };
  };
})();
