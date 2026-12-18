// One cursor per guide. Browsing is independent of the manual confirmation flags.
(() => {
  "use strict";
  const help = [
    "Smart Build | Left-click in air. Sneak reverses paired actions.",
    "The current step uses block textures. Hold a matching item to focus eligible placements when enabled.",
    "Empty your hand to review the full step before confirming. Holding an item never advances the plan.",
    "Leather: browse next / previous. String: jump forward / back ten.",
    "Paper: confirm and advance / reset progress. Revisit a step with leather.",
    "Flint: cycle current, next, entire / show or hide manually confirmed work.",
    "Bone: toggle suggested supports / toggle route and standing markers.",
    "Coal: switch Smart and Classic. In Classic the usual controls apply, including iron validation.",
    "Feather, stick, copper and amethyst still control visibility, movement, turn and opacity.",
    "In Tools use Build to switch modes. Manual progress can reset when the anchor reloads.",
    "No progress is verified automatically. Check terrain before using or removing temporary supports.",
  ].join("\n");
  const when = (test, body) => "(" + test + ")?{" + body + "};";
  // Only query common materials used in mixed steps. A missed hand signal
  // should always expand the view, never change the cursor or confirm work.
  function palette(plans) {
    const counts = new Map();
    for (const plan of plans)
      for (const s of plan.steps)
        for (const { id, count } of s.materials) {
          if (s.focus.includes(id) && /^[a-z0-9_]{1,48}$/.test(id))
            counts.set(id, (counts.get(id) ?? 0) + count);
        }
    return [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a)).slice(0, 16);
  }
  function publish(p, t, items) {
    const aliases = {
      redstone_dust: "redstone",
      grass_block: "grass",
      powered_rail: "golden_rail",
      bricks: "brick_block",
    };
    const value = items.reduceRight((rest, id, i) => {
      const names = Object.hasOwn(aliases, id) ? [aliases[id], id] : [id];
      const args = names.map((n) => "'minecraft:" + n + "'").join(",");
      return (
        "q.is_item_name_any('slot.weapon.mainhand'," + args + ")?" + (i + 1) + ":(" + rest + ")"
      );
    }, "0");
    return (
      when(
        "(" + p + "handTick??-1)!=q.time_stamp",
        p + "handTick=q.time_stamp;" + p + "hand=" + value + ";"
      ) +
      t +
      "hand=" +
      p +
      "hand;" +
      t +
      "handTick=q.time_stamp;"
    );
  }
  function setup(g, v, key) {
    const last = g.plan.steps.length - 1,
      options = g.smart;
    const read = (k, d = 0) => "(" + v + k + "??" + d + ")";
    const active = read("smart", 1),
      cursor = read("step"),
      op = v + "op",
      dir = v + "dir";
    const init = {
      smart: 1,
      step: 0,
      view: options.view,
      nav: +options.nav,
      scaffold: +options.scaffold,
      completed: +options.completed,
    };
    const toggle = (k) => v + k + "=1-" + v + k + ";";
    const jump = (n) => v + "step=math.clamp(" + v + "step+" + dir + "*" + n + ",0," + last + ");";
    const reset = v + "step=0;" + v + "epoch=" + read("epoch", 1) + "+1;";
    // Record the confirmed index before advancing. Split long flag lists over
    // small pre-animation scripts rather than expanding the receiver expression.
    const confirm =
      v + "mark=" + v + "step+1;" + v + "step=math.min(" + last + "," + v + "step+1);";
    const controls =
      when(op + "==21", toggle("smart") + v + "check=0;") +
      when(
        v + "smart",
        when(op + "==2", jump(1)) +
          when(op + "==25", jump(10)) +
          when(op + "==20||(" + op + "==8&&" + dir + ">0)", confirm) +
          when(op + "==8&&" + dir + "<0", reset) +
          when(op + "==4&&" + dir + ">0", v + "view=math.mod(" + v + "view+1,3);") +
          when(op + "==24||(" + op + "==4&&" + dir + "<0)", toggle("completed")) +
          when(op + "==22&&" + dir + ">0", toggle("scaffold")) +
          when(op + "==23||(" + op + "==22&&" + dir + "<0)", toggle("nav"))
      );
    const scripts = [];
    for (let i = 0; i <= last; i += 12) {
      let batch = "";
      for (let j = i; j <= Math.min(i + 11, last); j++)
        batch += when(v + "mark==" + (j + 1), v + "ok" + j + "=" + read("epoch", 1) + ";");
      scripts.push(when(read("mark") + ">" + i + "&&" + read("mark") + "<=" + (i + 12), batch));
    }
    const shared = "v." + key + "_",
      t = "t." + key + "_",
      items = options.handItems ?? [];
    const capture = items.length
      ? when(
          "(" + t + "handTick??-1)>=0",
          shared + "hand=" + t + "hand;" + shared + "handTick=" + t + "handTick;"
        )
      : "";
    if (items.length) {
      const fresh =
        active +
        "&&math.abs(q.time_stamp-(" +
        shared +
        "handTick??-100))<=4&&(" +
        shared +
        "hand??0)>0";
      let batch = "";
      for (const [i, s] of g.plan.steps.entries()) {
        const value = s.focus.reduceRight((rest, id, j) => {
          const code = items.indexOf(id) + 1;
          return code ? shared + "hand==" + code + "?" + (j + 1) + ":(" + rest + ")" : rest;
        }, "0");
        if (value === "0") continue;
        batch += when(cursor + "==" + i, v + "focus=" + value + ";");
        if (batch.length > 950) {
          scripts.push(when(fresh, batch));
          batch = "";
        }
      }
      if (batch) scripts.push(when(fresh, batch));
    }
    function texture({ step, focus }, classic) {
      HC.need(
        Number.isInteger(step) && Number.isInteger(focus),
        "Re-export the source schematic for textured Smart Build steps."
      );
      const done = read("ok" + step) + "==" + read("epoch", 1);
      const selected = focus
        ? "(" + read("focus") + "==0||" + read("focus") + "==" + focus + ")"
        : read("focus") + "==0";
      const show =
        "!" + read("hidden") + "&&" + cursor + "==" + step + "&&!(" + done + ")&&" + selected;
      return "(" + active + "?(" + show + "):(" + classic + "))";
    }
    function visible({ kind, step, end = step }, role) {
      if (kind === "nav" || kind === "support")
        return kind === role
          ? cursor +
              ">=" +
              step +
              "&&" +
              cursor +
              "<=" +
              end +
              "&&" +
              read(
                kind === "nav" ? "nav" : "scaffold",
                +options[kind === "nav" ? "nav" : "scaffold"]
              )
          : false;
      const done = read("ok" + step) + "==" + read("epoch", 1);
      if (kind === "edge" || kind === "warn")
        return role === (kind === "edge" ? "current" : "attention")
          ? "!(" + done + ")&&" + cursor + "==" + step + "&&" + read("focus") + "==0"
          : false;
      const view = read("view", options.view);
      if (role === "done") return read("completed", +options.completed) + "&&" + done;
      if (role === "next")
        return (
          "!(" +
          done +
          ")&&" +
          cursor +
          "!=" +
          step +
          "&&(" +
          view +
          "==2||(" +
          view +
          "==1&&" +
          cursor +
          "+1==" +
          step +
          "))"
        );
      return false;
    }
    return {
      active,
      init,
      controls,
      scripts,
      capture,
      texture,
      visible,
      cursor,
      nav: read("nav", +options.nav),
      clear: v + "mark=0;" + v + "focus=0;",
      hidden: read("hidden"),
      dim: read("dim"),
    };
  }
  HC.smartControl = { help, setup, palette, publish };
})();
