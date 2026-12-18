// Keep installed pack selection independent of the schematic being edited.
(() => {
  "use strict";
  HC.packPicker = (download, project, update) => {
    const $ = (id) => document.getElementById(id);
    const dialog = $("selectorDialog"),
      list = $("packOptions"),
      build = $("makeSelector");
    let options = [],
      links = [],
      busy = false;
    const link = $("linkPacks");
    const selected = () => options.filter((o) => o.check.checked);
    function status(text, error = false) {
      $("packStatus").classList.toggle("error", error);
      $("packStatus").textContent = text;
    }
    function refresh() {
      const count = selected().length;
      build.disabled = busy || count < 2 || count > 4;
      link.disabled = busy || !count || count + project.guides.length > 4 || !HC.canSwitch(project);
      $("scan").disabled = $("pickPacks").disabled = list.inert = busy;
      if (!busy)
        status(
          count && !HC.canSwitch(project)
            ? "Linking needs red cushions and HUD + item controls."
            : count +
                " selected. Choose up to " +
                (4 - project.guides.length) +
                " to link to this export."
        );
    }
    async function process(text, fn) {
      if (busy) return;
      busy = true;
      refresh();
      status(text);
      try {
        const message = await fn();
        busy = false;
        refresh();
        if (message) status(message);
      } catch (e) {
        busy = false;
        refresh();
        status(e.message, true);
      }
    }
    $("selector").onclick = () => {
      refresh();
      dialog.showModal();
    };
    function setLinks(next) {
      links = next;
      $("linkInfo").textContent = links.length
        ? "Linked: " + links.map((o) => o.name).join(", ") + ". Activate this export above them."
        : "";
      $("unlink").hidden = !links.length;
      update();
    }
    $("unlink").onclick = () => setLinks([]);
    link.onclick = () => {
      setLinks(selected());
      dialog.close();
    };
    $("scan").hidden = !("webkitdirectory" in $("installed"));
    $("scan").onclick = () => $("installed").click();
    $("pickPacks").onclick = () => $("packs").click();
    for (const id of ["installed", "packs"])
      $(id).onchange = (e) => {
        const files = Array.from(e.target.files);
        e.target.value = "";
        if (!files.length) return;
        process("Checking packs...", async () => {
          list.replaceChildren();
          options = [];
          const found =
            id === "installed"
              ? await HC.scanInstalled(files)
              : files.map((file) => ({ file, name: file.name }));
          HC.need(
            found.length,
            "No compatible packs found. Select the resource_packs folder or the original .mcpack files."
          );
          for (const entry of found) {
            const row = document.createElement("label"),
              check = document.createElement("input");
            check.type = "checkbox";
            check.checked = found.length <= 4;
            check.onchange = refresh;
            row.append(check, entry.name);
            list.append(row);
            options.push({ ...entry, check });
          }
        });
      };
    async function inputs(picks) {
      HC.need(
        picks.reduce((n, o) => n + (o.file?.size ?? 0), 0) <= 128 * 1024 ** 2,
        "Select up to 128 MiB of files."
      );
      return Promise.all(
        picks.map(async (o) => o.archive ?? new Uint8Array(await o.file.arrayBuffer()))
      );
    }
    build.onclick = () =>
      process("Preparing pack links...", async () => {
        download(await HC.makeSelector(await inputs(selected())), HC.packName("HC-Pack-Selector"));
        return "Activate the selector above all selected packs. Place a red cushion and use F10, Tools or an arrow swing.";
      });
    dialog.onclose = () => {
      if (!busy) {
        list.replaceChildren();
        options = [];
        build.disabled = true;
        status("");
      }
    };
    $("downloads").onclose = () => $("downloadRows").replaceChildren();
    return {
      get count() {
        return links.length;
      },
      read: () => inputs(links),
      show(outputs) {
        const rows = $("downloadRows");
        rows.replaceChildren();
        for (const [i, file] of outputs.entries()) {
          const row = document.createElement("button");
          row.textContent = i + 1 + ". Download " + file.name;
          row.onclick = () => {
            download(file.bytes, file.name);
            row.dataset.saved = "true";
            row.textContent = i + 1 + ". Download again: " + file.name;
          };
          rows.append(row);
        }
        $("downloads").showModal();
      },
    };
  };
})();
