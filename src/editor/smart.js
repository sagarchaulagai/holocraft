(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const names = {
    current: "Placement tick",
    attention: "Check tick",
    next: "Upcoming",
    done: "Confirmed",
    support: "Supports",
    nav: "Route",
  };
  const label = (id) => id.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
  const xyz = (p) => p.join(", ");
  function smartPanel(project, get, refresh, action, run) {
    const options = HC.smartOptions();
    let previousMode;
    for (const [key, title] of Object.entries(names)) {
      const row = document.createElement("div"),
        color = document.createElement("input"),
        range = document.createElement("input"),
        out = document.createElement("output");
      const [hex, alpha] = options.colors[key];
      row.className = "row";
      row.dataset.kind = key;
      color.type = "color";
      color.value = hex;
      color.setAttribute("aria-label", title + " color");
      range.type = "range";
      range.min = 5;
      range.max = 100;
      range.value = alpha;
      range.setAttribute("aria-label", title + " opacity");
      out.textContent = alpha + "%";
      range.oninput = color.oninput = () => {
        options.colors[key] = [color.value, +range.value];
        out.textContent = range.value + "%";
        refresh();
      };
      row.append(color, title, range, out);
      $("smartColors").append(row);
    }
    async function prepare() {
      if (!project.smart) return;
      for (const g of project.guides) {
        if (
          g.plan?.size === options.size &&
          g.plan.priority === options.priority &&
          g.plan.material === options.material
        )
          continue;
        const plan = await run("construction", g.scene, options);
        Object.assign(g, { plan, cursor: 0, confirmed: new Set(), focus: false, previewItem: 0 });
      }
    }
    function select(n) {
      if (!project.smart) return;
      const g = get();
      g.previewItem = 0;
      g.cursor = Math.max(0, Math.min(g.plan.steps.length - 1, Math.round(n) || 0));
      refresh();
    }
    function classic() {
      delete project.smart;
      if (previousMode) {
        $("controlMode").value = previousMode;
        previousMode = null;
        $("controlMode").dispatchEvent(new Event("change"));
      } else refresh();
    }
    function plan() {
      action("Planning construction...", async () => {
        project.smart = options;
        if (!project.items) {
          previousMode = $("controlMode").value;
          project.hud = project.items = true;
          project.menu = false;
        }
        try {
          await prepare();
          refresh();
        } catch (e) {
          classic();
          throw e;
        }
      });
    }
    $("classicMode").onclick = classic;
    $("smartMode").onclick = plan;
    $("stepSize").onchange = $("priority").onchange = () => {
      options.size = $("stepSize").value;
      options.priority = $("priority").value;
      plan();
    };
    $("tempMaterial").onchange = (e) => {
      options.material = e.target.value
        .trim()
        .toLowerCase()
        .replace(/^minecraft:/, "")
        .replaceAll(" ", "_");
      if (!/^[a-z0-9_]{1,48}$/.test(options.material)) options.material = "scaffolding";
      e.target.value = options.material;
      plan();
    };
    $("stepView").onchange = (e) => {
      options.view = +e.target.value;
      refresh();
    };
    for (const k of ["nav", "scaffold", "completed", "held", "cues"])
      $(k).onchange = (e) => {
        options[k] = e.target.checked;
        refresh();
      };
    $("stepBack").onclick = () => select(get().cursor - 1);
    $("stepNext").onclick = () => select(get().cursor + 1);
    $("jump").onchange = $("scrub").oninput = (e) => select(+e.target.value - 1);
    $("focusStep").onclick = () => {
      get().focus = !get().focus;
      refresh();
    };
    $("confirmStep").onclick = () => {
      const g = get();
      if (g.confirmed.has(g.cursor)) {
        g.confirmed.delete(g.cursor);
        refresh();
        return;
      }
      g.confirmed.add(g.cursor);
      select(g.cursor + 1);
    };
    $("resetSteps").onclick = () => {
      get().confirmed.clear();
      select(0);
    };
    function render() {
      const on = !!project.smart,
        g = get();
      $("smartMode").setAttribute("aria-pressed", on);
      $("classicMode").setAttribute("aria-pressed", !on);
      $("timeline").hidden = $("stepPanel").hidden = !on;
      $("classicLayers").hidden = on;
      for (const opt of $("controlMode").options)
        if (["fixed", "settings"].includes(opt.value)) opt.disabled = on;
      if (!on || !g.plan) return g;
      const { steps, complexity, warnings, supports } = g.plan,
        i = g.cursor,
        s = steps[i];
      $("stepName").textContent = "Step " + (i + 1) + " of " + steps.length;
      $("difficulty").textContent = complexity + " complexity";
      $("stepCount").textContent = s.ids.length + " cells";
      $("totalSteps").textContent = "/ " + steps.length;
      for (const id of ["scrub", "jump"]) {
        $(id).max = steps.length;
        $(id).value = i + 1;
      }
      $("stepBack").disabled = i === 0;
      $("stepNext").disabled = i === steps.length - 1;
      $("focusStep").setAttribute("aria-pressed", g.focus);
      const legend = {
        current: "Place",
        attention: "Check",
        next: "Upcoming",
        support: "Support",
        nav: "Route",
        done: "Confirmed",
      };
      const keys = options.cues && !g.previewItem ? ["current", "attention"] : [];
      for (const row of $("smartColors").children)
        row.hidden = !options.cues && ["current", "attention"].includes(row.dataset.kind);
      $("switches").textContent =
        g.plan.switches + " planned item changes across " + steps.length + " steps.";
      if (options.view) keys.push("next");
      if (options.scaffold && s.inUse) keys.push("support");
      if (options.nav) keys.push("nav");
      if (options.completed && g.confirmed.size) keys.push("done");
      $("stepLegend").replaceChildren(
        ...keys.map((k) => {
          const swatch = document.createElement("span");
          swatch.textContent = legend[k];
          swatch.style.setProperty("--key", options.colors[k][0]);
          return swatch;
        })
      );
      const hand =
        options.held && !g.confirmed.has(i)
          ? HC.smartControl.palette(project.guides.map((j) => j.plan))
          : [];
      const canFocus = (id) => s.focus.includes(id) && hand.includes(id);
      if (!canFocus(s.focus[g.previewItem - 1])) g.previewItem = 0;
      const held = s.focus[g.previewItem - 1],
        batch = HC.smartGuide.batch(g.plan, i, g.confirmed);
      const itemName = (id) => s.materials.find((r) => r.id === id).label;
      const runs = s.runs
        .filter((r) => r.id !== held)
        .map((r) => itemName(r.id) + " \u00d7 " + r.count);
      $("stepRun").textContent = held
        ? "Holding " + itemName(held) + ". Next, place " + runs.join(" then ") + "."
        : batch && batch.end > i
          ? "Bring " +
            itemName(batch.id) +
            " \u00d7 " +
            batch.count +
            " for steps " +
            (i + 1) +
            " through " +
            (batch.end + 1) +
            "."
          : runs.length > 1
            ? "Place " + runs.join(" then ") + "."
            : "";
      $("handHint").textContent = g.previewItem
        ? "Select the item again to see the full step."
        : s.focus.some(canFocus)
          ? "Select a highlighted item to preview holding it."
          : "";
      $("stepBill").replaceChildren(
        ...s.materials.map((r) => {
          const focusable = canFocus(r.id),
            code = s.focus.indexOf(r.id) + 1;
          const row = document.createElement(focusable ? "button" : "div"),
            b = document.createElement("strong");
          if (focusable) {
            row.setAttribute("aria-pressed", g.previewItem === code);
            row.onclick = () => {
              g.previewItem = g.previewItem === code ? 0 : code;
              refresh();
              $("stepBill").children[s.materials.indexOf(r)].focus({ preventScroll: true });
            };
          }
          b.textContent = r.count + (r.fluid ? " cells" : "");
          row.append(r.label, b);
          return row;
        })
      );
      const move = s.move
        ?.map((v, k) => (v ? (v > 0 ? "+" : "") + v + " " + "XYZ"[k] : ""))
        .filter(Boolean)
        .join(", ");
      $("stepRoute").textContent =
        (s.stands.length
          ? "Stand at " + s.stands.map(xyz).join(" / ") + " (source XYZ)."
          : "Check reach in your world.") +
        (move ? " Move " + move + "." : "") +
        (s.checkRoute ? " Check access before moving." : "");
      const notes = warnings.filter((w) => s.ids.includes(w.i));
      $("stepSupport").textContent = [
        s.add.length
          ? "Suggested " + options.material + " x " + s.add.length + ". Check the ground first."
          : "",
        s.inUse > s.add.length
          ? "Keep " + (s.inUse - s.add.length) + " earlier supports for this step."
          : "",
        s.keep.length ? "Missing permanent backing. Keep the marked supports." : "",
        s.remove.length
          ? "Last planned use of " + s.remove.length + " supports. Verify stability before removal."
          : "",
        notes.length ? notes[0].text + " See placement order." : "",
      ]
        .filter(Boolean)
        .join("\n");
      const confirmed = g.confirmed.has(i);
      $("confirmStep").textContent = confirmed
        ? "Undo confirmation"
        : i === steps.length - 1
          ? "Confirm step"
          : "Confirm & next";
      $("progressInfo").textContent =
        g.confirmed.size + " manually confirmed here. In-game progress starts fresh.";
      $("depends").textContent =
        (s.dependencies.length
          ? "After steps " + s.dependencies.map((k) => k + 1).join(", ") + ". "
          : "") + "Source coordinates before rotation and offset.";
      const cell = (p, text, detail) => {
        const li = document.createElement("li"),
          note = document.createElement("span");
        note.textContent = detail;
        li.append(text + " (" + xyz(p) + ")", note);
        return li;
      };
      $("order").replaceChildren(
        ...s.add.map((k) =>
          cell(
            supports[k].p,
            "Temporary " + options.material,
            supports[k].retain ? "Keep until permanent backing is available" : "Check terrain"
          )
        ),
        ...s.ids.map((id) => {
          const b = g.scene.blocks[id];
          const details = Object.entries(b.type.states).map(([k, v]) => label(k) + " " + v);
          return cell(
            HC.smartMath.pos(b),
            label(b.type.name),
            details.concat(notes.filter((n) => n.i === id).map((n) => n.text)).join(" / ")
          );
        }),
        ...s.remove.map((k) =>
          cell(supports[k].p, "Check for removal", "Leave in place if still needed")
        )
      );
      return { ...g, mode: "all", smart: options };
    }
    function materials(mode) {
      const g = get(),
        i = g.cursor;
      if (mode === 1) return g.plan.steps[i].materials;
      if (mode === 2) return HC.smartGuide.totals(g.plan, (n) => n > i && !g.confirmed.has(n));
      if (mode === 3) return HC.smartGuide.totals(g.plan, (n) => !g.confirmed.has(n));
      return [
        { id: options.material, label: label(options.material), count: g.plan.supports.length },
      ];
    }
    return { render, select, prepare, materials, classic };
  }
  HC.smartPanel = smartPanel;
})();
