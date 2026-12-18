// Both renderers consume the same rotated box groups. The permanent model is
// partitioned once. Navigation and access cells never enter the bill of materials.
(() => {
  "use strict";
  function smartGroups(g) {
    const plan = g.plan,
      attention = new Set(plan.attention),
      groups = new Map();
    const scene = { ...g.scene, blocks: g.scene.blocks.map((b, i) => ({ ...b, displayLayer: i })) };
    const { boxes, size } = HC.plan(scene, g.turn, true);
    function append(step, kind, box, end = step) {
      const key = kind + step + "_" + end;
      if (!groups.has(key)) groups.set(key, { step, kind, end, boxes: [] });
      groups.get(key).boxes.push(box);
    }
    // Solid proxies are for context only. Optional ticks sit just in front of
    // a placement, leaving the actual textured model unobstructed.
    for (const b of boxes) {
      const step = plan.owner[b.layer];
      append(step, "context", b);
      if (g.smart.cues && !b.part)
        append(step, attention.has(b.layer) ? "warn" : "edge", {
          x: b.x + 0.08 * b.w,
          y: b.y + 0.01,
          z: b.z - 0.024,
          w: b.w * 0.84,
          h: 0.04,
          d: 0.032,
        });
    }
    const [w, , d] = scene.size;
    function marker(i, kind, [x, y, z], a, b, c, l, m, n, end = i) {
      const [u, v] = [
        [x, z],
        [d - 1 - z, x],
        [w - 1 - x, d - 1 - z],
        [z, w - 1 - x],
      ][g.turn];
      append(i, kind, { x: u + a, y: y + b, z: v + c, w: l, h: m, d: n }, end);
    }
    for (const [i, s] of plan.steps.entries()) {
      for (const id of s.add) {
        const { p, retain, last } = plan.supports[id],
          end = retain ? plan.steps.length - 1 : last;
        marker(i, "support", p, 0.035, 0.87, 0.035, 0.93, 0.12, 0.93, end);
        for (const x of [0.1, 0.78])
          for (const z of [0.1, 0.78]) marker(i, "support", p, x, 0.01, z, 0.12, 0.86, 0.12, end);
      }
      for (const p of s.stands) {
        for (const x of [0.22, 0.55]) marker(i, "nav", p, x, 0.04, 0.19, 0.23, 0.055, 0.52);
      }
      for (const p of s.route.slice(1, -1))
        marker(i, "nav", p, 0.405, 0.04, 0.405, 0.19, 0.055, 0.19);
    }
    return { groups: [...groups.values()], size };
  }
  function role(group, active, confirmed, options) {
    const { step, kind } = group;
    if (kind === "nav" || kind === "support")
      return step <= active &&
        (group.end ?? step) >= active &&
        options[kind === "nav" ? "nav" : "scaffold"]
        ? kind
        : null;
    if (kind === "warn" || kind === "edge")
      return step === active && !confirmed.has(step)
        ? kind === "warn"
          ? "attention"
          : "current"
        : null;
    if (confirmed.has(step)) return options.completed ? "done" : null;
    if (step === active) return "texture";
    return options.view === 2 || (options.view === 1 && step === active + 1) ? "next" : null;
  }
  function rgba(options, id) {
    const [hex, opacity] = options.colors[id];
    return [
      ...hex
        .slice(1)
        .match(/../g)
        .map((c) => parseInt(c, 16)),
      Math.round(2.55 * opacity),
    ];
  }
  function totals(plan, choose) {
    const map = new Map();
    for (const [i, s] of plan.steps.entries())
      if (choose(i))
        for (const row of s.materials) {
          const r = map.get(row.id) ?? { ...row, count: 0, stacks: "" };
          r.count += row.count;
          map.set(row.id, r);
        }
    return [...map.values()].sort((a, b) => b.count - a.count);
  }
  // Count the continuous run even when the step size splits it. A manually
  // confirmed step has no outstanding items and can be skipped in rehearsal.
  function batch(plan, start, confirmed) {
    const id = plan.steps[start].runs[0]?.id;
    if (!id || confirmed?.has(start)) return null;
    let count = 0,
      end = start;
    for (let j = start; j < plan.steps.length; j++) {
      if (confirmed?.has(j)) continue;
      const runs = plan.steps[j].runs;
      if (runs[0]?.id !== id) break;
      count += runs[0].count;
      end = j;
      if (runs.length > 1) break;
    }
    return { id, count, end };
  }
  function description(g) {
    const { steps, supports, warnings } = g.plan;
    const p = (a) => a.join(", ");
    const text = [
      g.scene.name + " | " + steps.length + " steps | " + g.plan.complexity + " complexity",
      "Coordinates are X, Y, Z in the source before rotation and offset. Check terrain and headroom.",
      "Temporary " +
        g.smart.material +
        " locations: " +
        supports.length +
        ". Verify access and stability before removal.",
    ];
    const issues = new Map();
    for (const { i, text } of warnings) issues.set(i, (issues.get(i) ?? []).concat(text));
    for (const [n, s] of steps.entries()) {
      text.push(
        "",
        "Step " + (n + 1) + " | After " + (s.dependencies.map((k) => k + 1).join(", ") || "start"),
        "Place in order  " +
          s.runs.map((r) => r.count + " " + r.id.replaceAll("_", " ")).join(" > "),
        "Stand at " +
          (s.stands.map(p).join(" / ") || "a position checked in game") +
          (s.checkRoute ? " | Check the route" : "")
      );
      const run = batch(g.plan, n);
      if (run && run.end > n)
        text.push(
          "Before switching items  " +
            run.count +
            " " +
            run.id.replaceAll("_", " ") +
            " through step " +
            (run.end + 1)
        );
      if (s.route.length > 1) text.push("Route " + s.route.map(p).join(" > "));
      if (s.inUse) text.push("Planned temporary cells still in use: " + s.inUse);
      if (s.add.length)
        text.push(
          "Temporary " + g.smart.material + " " + s.add.map((k) => p(supports[k].p)).join(" / ")
        );
      for (const i of s.ids) {
        const b = g.scene.blocks[i];
        text.push(
          p([b.x, b.y, b.z]) +
            "  " +
            b.type.name +
            " " +
            Object.entries(b.type.states)
              .map(([k, v]) => k + "=" + v)
              .join(" ")
        );
        text.push(...(issues.get(i) ?? []));
      }
      if (s.keep.length)
        text.push(
          "Missing permanent backing. Keep supports at " +
            s.keep.map((k) => p(supports[k].p)).join(" / ")
        );
      if (s.remove.length)
        text.push(
          "Last planned use. Check before removing " +
            s.remove.map((k) => p(supports[k].p)).join(" / ")
        );
    }
    return text.join("\r\n");
  }
  HC.smartGuide = { groups: smartGroups, role, rgba, totals, batch, description };
})();
