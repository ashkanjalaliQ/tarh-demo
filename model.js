function validate(p) {
  const check = (v, msg) => {
    if (!v) throw Error(msg);
  };
  const range = (x, a, b) => Number.isFinite(x) && x >= a && x <= b;
  check(
    range(p.goal, 0.001, 1e9) &&
      range(p.shift, 1, p.annual ? 366 * 1440 : 1440),
    "هدف و زمان دوره را بررسی کنید.",
  );
  const ns = [p.start, ...p.ops, p.end],
    ids = ns.map((o) => o.id);
  check(
    p.start.id === "start" &&
      p.end.id === "end" &&
      new Set(ids).size === ids.length &&
      ns.every(
        (o) =>
          typeof o.id === "string" &&
          /^[a-z0-9]+$/.test(o.id) &&
          typeof o.name === "string" &&
          range(o.x, 0, 1e6) &&
          range(o.y, 0, 1e6),
      ),
    "شناسه یا مختصات نامعتبر است.",
  );
  check(
    ["period", "person", "machine"].includes(p.payMode ?? "person"),
    "روش پرداخت نامعتبر است.",
  );
  const skills = (a) =>
    Array.isArray(a) && a.every((s) => typeof s === "string" && s.trim());
  if (p.workers !== undefined)
    check(
      Array.isArray(p.workers) &&
        p.workers.every(
          (w) =>
            typeof w.name === "string" &&
            w.name.trim() &&
            range(w.cost, 0, 1e10) &&
            skills(w.skills),
        ),
      "نام، مهارت یا هزینهٔ اپراتور نامعتبر است.",
    );
  for (const o of p.ops) {
    check(
      range(o.discard ?? 0, 0, 100),
      "درصد دورریز خروجی ایستگاه نامعتبر است.",
    );
    for (const t of o.types) {
      check(
        t.devices === undefined || Array.isArray(t.devices),
        "فهرست دستگاه‌ها نامعتبر است.",
      );
      for (const d of [t, ...(t.devices || []).filter(Boolean)]) {
        const min = d.min ?? (d.manual === 0 ? 0 : 1);
        check(
          (d.rate == null || range(d.rate, 0, 1e10)) &&
            (d.manual === null || range(d.manual, 0, o.time)) &&
            Number.isInteger(min) &&
            min >= 0 &&
            (d.max == null || (Number.isInteger(d.max) && d.max >= min)) &&
            range(d.delta ?? 0.01, 0.000001, 1e9) &&
            skills(d.skills ?? []),
          "زمان، مهارت یا حداقل و حداکثر اپراتور در " + o.name + " معتبر نیست.",
        );
      }
    }
    check(
      range(o.time, 0.001, 1e6) && Array.isArray(o.types) && o.types.length,
      "زمان یا فهرست دستگاه‌ها را در " + o.name + " بررسی کنید.",
    );
    for (const t of o.types)
      check(
        typeof t.name === "string" &&
          range(t.a, 0, 100) &&
          range(t.b, 0.001, 100) &&
          (t.manual === null || range(t.manual, 0, o.time)),
        "مشخصات ماشین در " + o.name + " معتبر نیست.",
      );
  }
  for (const e of p.edges)
    check(
      ids.slice(0, -1).includes(e.from) &&
        ids.slice(1).includes(e.to) &&
        !(e.from === "start" && e.to === "end") &&
        range(e.rate, 0, 100),
      "مسیر نامعتبر است.",
    );
}

// "types" remains the JSON key for compatibility. Only explicitly recorded
// device slots represent separate machines. Never infer inventory from demand.
function physicalPlan(p) {
  if (!p.ops.some((o) => o.types.some((t) => t.devices))) return p;
  return {
    ...p,
    ops: p.ops.map((o) => ({
      ...o,
      types: o.types.flatMap((t) => {
        const { devices, ...base } = t;
        if (!devices?.length) return [base];
        return devices.map((settings, k) => ({
          ...base,
          ...settings,
          name:
            devices.length === 1
              ? t.name
              : t.name + " · " + (k + 1).toLocaleString("fa-IR"),
        }));
      }),
    })),
  };
}
function flowConstraints(rows, edges) {
  const sources = new Map(rows.map((r) => [r.op, "y" + r.i]));
  sources.set("start", "raw");
  function incoming(to) {
    const rates = new Map();
    for (const e of edges)
      if (e.to === to && e.rate > 0)
        rates.set(e.from, (rates.get(e.from) || 0) + e.rate / 100);
    return [...rates]
      .map(([from, v]) => " - " + v + " " + sources.get(from))
      .join("");
  }
  const cons = [];
  for (const id of new Set(rows.map((r) => r.op))) {
    const group = rows.filter((r) => r.op === id);
    cons.push(
      sources.get(id) +
        group
          .filter((r) => r.a < 100)
          .map((r) => " - " + (1 - r.a / 100) + " x" + r.j)
          .join("") +
        " = 0",
    );
    cons.push(group.map((r) => "x" + r.j).join(" + ") + incoming(id) + " = 0");
  }
  cons.push("product" + incoming("end") + " = 0");
  return cons;
}
function optimize(highs, cons, obj, binaries = []) {
  const lp = [
    "Minimize",
    obj,
    "Subject To",
    ...cons,
    ...(binaries.length ? ["Binaries", binaries.join(" ")] : []),
    "End",
  ].join("\n");
  const res = highs.solve(lp, {
    output_flag: false,
    mip_rel_gap: 0,
    mip_abs_gap: 0,
    mip_feasibility_tolerance: 1e-8,
    time_limit: 10,
  });
  if (res.Status === "Infeasible") return null;
  if (res.Status !== "Optimal")
    throw Error("بهینگی حل تأیید نشد · " + res.Status);
  return (key) => res.Columns[key].Primal;
}
function inventoryShortage(rows, edges, goal, highs) {
  const cons = flowConstraints(rows, edges);
  for (const r of rows) cons.push("x" + r.j + " <= " + r.capacity);
  const val = optimize(highs, cons, "- product");
  if (!val) throw Error("موازنهٔ جریان قابل حل نیست.");
  const maximum = Math.max(0, val("product")),
    shortfall = Math.max(0, goal - maximum);
  if (shortfall < 1e-7)
    throw Error("حل عددی تأیید نشد. ظرفیت خط برای هدف کافی است.");
  const fmt = (n) => n.toLocaleString("fa-IR", { maximumFractionDigits: 6 });
  const limiting = [...new Set(rows.map((r) => r.op))].filter((id) =>
    rows
      .filter((r) => r.op === id)
      .every((r) => r.a === 100 || val("x" + r.j) >= r.capacity - 1e-7),
  );
  const names = limiting.map((id) => rows.find((r) => r.op === id).station);
  const error = Error(
    "ظرفیت دستگاه‌های موجود کافی نیست. حداکثر خروجی سالم " +
      fmt(maximum) +
      " قطعه از هدف " +
      fmt(goal) +
      " · کسری " +
      fmt(shortfall) +
      " قطعه" +
      (names.length ? " · ظرفیت کامل در " + names.join("، ") : ""),
  );
  Object.assign(error, { maximum, shortfall, limiting });
  throw error;
}
// Tarjan SCCs in reverse topological order. Scalar demand is sufficient
// only if each block has a single incoming and outgoing boundary.
function serialBlocks(rows, edges) {
  if (
    edges.filter((e) => e.from === "start").length !== 1 ||
    edges.filter((e) => e.to === "end").length !== 1
  )
    return null;
  const ids = [...new Set(rows.map((r) => r.op))],
    stack = [],
    active = new Set(),
    order = new Map(),
    low = new Map(),
    blocks = [];
  function visit(id) {
    order.set(id, order.size);
    low.set(id, order.get(id));
    stack.push(id);
    active.add(id);
    for (const e of edges)
      if (e.from === id && e.to !== "end") {
        if (!order.has(e.to)) {
          visit(e.to);
          low.set(id, Math.min(low.get(id), low.get(e.to)));
        } else if (active.has(e.to))
          low.set(id, Math.min(low.get(id), order.get(e.to)));
      }
    if (low.get(id) === order.get(id)) {
      const block = new Set();
      let v;
      do {
        v = stack.pop();
        block.add(v);
        active.delete(v);
      } while (v !== id);
      blocks.push(block);
    }
  }
  for (const id of ids) if (!order.has(id)) visit(id);
  const chain = [];
  for (const b of blocks) {
    const entering = edges.filter((e) => b.has(e.to) && !b.has(e.from));
    const leaving = edges.filter((e) => b.has(e.from) && !b.has(e.to));
    if (entering.length !== 1 || leaving.length !== 1) return null;
    const inside = edges.filter((e) => b.has(e.from) && b.has(e.to));
    const group = rows.filter((r) => b.has(r.op));
    if (inside.length && group.some((r) => r.a === 100)) return null;
    chain.push({
      rows: group,
      simple: !inside.length,
      rate: leaving[0].rate / 100,
      edges: [
        { from: "start", to: entering[0].to, rate: 100 },
        ...inside,
        { ...leaving[0], to: "end" },
      ],
    });
  }
  return chain;
}
function lineMILP(rows, edges, goal, highs) {
  const names = rows.map((r) => "n" + r.j),
    counts = names.join(" + ");
  const cons = [
    ...flowConstraints(rows, edges),
    "product = " + goal,
    ...rows.map((r) => "x" + r.j + " - " + r.capacity + " n" + r.j + " <= 0"),
  ];
  const solve = (obj) => optimize(highs, cons, obj, names);
  const first = solve(counts);
  if (!first) return null;
  const count = Math.round(names.reduce((s, n) => s + first(n), 0));
  cons.push(counts + " = " + count);
  const second = solve("raw");
  if (!second) throw Error("کنترل تعداد دستگاه‌ها ناموفق بود.");
  const raw = second("raw");
  cons.push("raw = " + raw);
  const val = solve(rows.map((r) => "x" + r.j).join(" + "));
  if (!val) throw Error("موازنهٔ ورودی تأیید نشد.");
  return {
    count,
    raw,
    loads: rows.map((r) => val("x" + r.j)),
    method: "MILP",
    steps: [],
  };
}
// Keep the best suffix for each total device count. Less boundary demand
// dominates: any feasible upstream solution can be scaled down continuously.
function backwardDP(rows, edges, goal, highs) {
  const chain = serialBlocks(
    rows,
    edges.filter((e) => e.rate > 0),
  );
  if (!chain) return undefined;
  let states = [
    { count: 0, raw: goal, visits: 0, steps: [], loads: rows.map(() => 0) },
  ];
  let budget = 50000;
  for (const block of chain) {
    const list = block.rows,
      n = list.length;
    budget -= states.length * 2 ** n * (block.simple ? 1 : 250);
    if (budget < 0) return undefined;
    const cons = block.simple ? [] : flowConstraints(list, block.edges);
    const next = new Map();
    for (const suffix of states) {
      const demand = suffix.raw;
      const sorted = list.slice().sort((a, b) => a.a - b.a || b.b - a.b);
      for (let mask = 1; mask < 2 ** n; mask++) {
        const chosen = sorted.filter((r, k) => mask & (1 << k));
        let raw = 0,
          loads = new Map();
        if (block.simple) {
          let need = demand / block.rate;
          for (const r of chosen) {
            if (r.a === 100 || need <= 1e-10) break;
            const yieldRate = 1 - r.a / 100,
              x = Math.min(r.capacity, need / yieldRate);
            loads.set(r, x);
            raw += x;
            need -= x * yieldRate;
          }
          if (need > 1e-8 || loads.size !== chosen.length) continue;
          // Equivalent production characteristics share work evenly as a tie-break.
        } else {
          if (!list.every((r) => chosen.some((c) => c.i === r.i))) continue;
          const fixed = [
            ...cons,
            "product = " + demand,
            ...list.map(
              (r) => "x" + r.j + " <= " + (chosen.includes(r) ? r.capacity : 0),
            ),
          ];
          const best = optimize(highs, fixed, "raw");
          if (!best) continue;
          raw = best("raw");
          const val = optimize(
            highs,
            [...fixed, "raw = " + raw],
            list.map((r) => "x" + r.j).join(" + "),
          );
          if (!val) return undefined;
          for (const r of chosen)
            if (val("x" + r.j) > 1e-10) loads.set(r, val("x" + r.j));
          if (loads.size !== chosen.length) continue;
        }
        const count = suffix.count + loads.size;
        const visits =
          suffix.visits + [...loads.values()].reduce((s, v) => s + v, 0);
        const prev = next.get(count);
        if (
          prev &&
          (prev.raw < raw - 1e-9 ||
            (Math.abs(prev.raw - raw) <= 1e-9 && prev.visits <= visits + 1e-9))
        )
          continue;
        const vector = suffix.loads.slice();
        for (const [r, x] of loads) vector[r.j] = x;
        const step = {
          stations: [...new Set(list.map((r) => r.station))],
          demand,
          input: raw,
          indices: [...loads.keys()].map((r) => r.j),
          loop: !block.simple,
        };
        next.set(count, {
          count,
          raw,
          visits,
          steps: [...suffix.steps, step],
          loads: vector,
        });
      }
    }
    if (!next.size) return null;
    states = [...next.values()].sort((a, b) => a.count - b.count);
  }
  return { ...states[0], method: "DP" };
}

function calculate(p, highs, { forceMILP = false } = {}) {
  p = physicalPlan(p);
  validate(p);
  const { ops, edges, goal, shift } = p;
  const reached = new Set(["start"]);
  for (const id of reached) {
    if (id === "end") continue;
    const out = edges.filter((e) => e.from === id && e.rate > 0);
    const station = [p.start, ...ops].find((o) => o.id === id);
    const total = out.reduce(
      (s, e) => s + e.rate,
      id === "start" ? 0 : (station.discard ?? 0),
    );
    if (Math.abs(total - 100) > 1e-7)
      throw Error(
        "مجموع سهم مسیرها و دورریز خروجی «" +
          [p.start, ...ops].find((o) => o.id === id).name +
          "» برابر " +
          total.toLocaleString("fa-IR") +
          "٪ است و باید ۱۰۰٪ باشد. سهم باقی‌مانده را در تنظیم مسیر مشخص کنید.",
      );
    out.forEach((e) => reached.add(e.to));
  }
  if (!reached.has("end"))
    throw Error("مسیر تولید را تا محصول سالم کامل کنید.");
  // An explicit disposal sink also drains a branch, even without a path to product.
  const live = new Set([
    "end",
    ...ops.filter((o) => o.discard > 0).map((o) => o.id),
  ]);
  for (const id of live)
    for (const e of edges) if (e.to === id && e.rate > 0) live.add(e.from);
  if ([...reached].some((id) => !live.has(id)))
    throw Error("شاخهٔ بسته وجود دارد. مسیر خروج از حلقه را مشخص کنید.");
  const rows = ops.flatMap((o, i) =>
    o.types.map((t) => ({
      ...t,
      i,
      op: o.id,
      station: o.name,
      capacity: (shift * (t.b / 100)) / o.time,
    })),
  );
  rows.forEach((r, j) => (r.j = j));
  let solution = forceMILP ? undefined : backwardDP(rows, edges, goal, highs);
  if (solution === undefined) solution = lineMILP(rows, edges, goal, highs);
  if (!solution) inventoryShortage(rows, edges, goal, highs);
  const { count, raw, loads, method, steps } = solution;
  // Split equivalent machines equally without changing any production objective.
  const pools = new Map();
  for (const r of rows)
    if (loads[r.j] > 1e-10) {
      const key = [r.i, r.a, r.b].join("/");
      if (!pools.has(key)) pools.set(key, []);
      pools.get(key).push(r.j);
    }
  for (const js of pools.values()) {
    const mean = js.reduce((s, j) => s + loads[j], 0) / js.length;
    for (const j of js) loads[j] = mean;
  }
  const sum = (rs, k) => rs.reduce((s, r) => s + r[k], 0);
  rows.forEach((r, j) => {
    const input = Math.max(0, loads[j]),
      machineScrap = (input * r.a) / 100,
      routed = input - machineScrap,
      discarded = (routed * (ops[r.i].discard ?? 0)) / 100,
      scrap = machineScrap + discarded,
      n = Number(input > 1e-10),
      load = input / r.capacity;
    Object.assign(r, {
      input,
      scrap,
      machineScrap,
      routed,
      discarded,
      output: input - scrap,
      load,
      count: n,
      util: n ? (100 * load) / n : 0,
      labor: n && r.manual == null ? null : r.manual * input,
    });
  });
  const stations = ops.map((o, i) => {
    const group = rows.filter((r) => r.i === i),
      s = { id: o.id, name: o.name, group };
    for (const k of [
      "input",
      "output",
      "scrap",
      "count",
      "load",
      "labor",
      "machineScrap",
      "routed",
      "discarded",
    ])
      s[k] = sum(group, k);
    if (group.some((r) => r.labor === null)) s.labor = null;
    s.operators = s.labor === null ? null : Math.ceil(s.labor / shift - 1e-10);
    s.alpha = s.input ? (100 * s.scrap) / s.input : 0;
    for (const r of group) r.share = s.input ? (100 * r.input) / s.input : 0;
    return s;
  });
  const flows = edges.map(
    (e) =>
      (e.rate / 100) *
      (e.from === "start" ? raw : stations.find((s) => s.id === e.from).routed),
  );
  const flow = (fn) => edges.reduce((s, e, i) => s + (fn(e) ? flows[i] : 0), 0);
  for (const s of stations) s.rework = flow((e) => e.from === s.id && e.rework);
  const scrap = sum(rows, "scrap");
  const close = (a, b) => Math.abs(a - b) < 1e-6 + 1e-8 * Math.max(a, b);
  if (
    !close(raw, goal + scrap) ||
    !close(
      flow((e) => e.to === "end"),
      goal,
    ) ||
    sum(rows, "count") !== count ||
    rows.some((r) => r.load > r.count + 1e-6) ||
    stations.some(
      (s) =>
        !close(
          s.input,
          flow((e) => e.to === s.id),
        ),
    )
  )
    throw Error("کنترل موازنه یا ظرفیت ناموفق بود.");
  return {
    rows,
    method,
    steps,
    stations,
    flows,
    raw,
    count,
    scrap,
    rework: sum(stations, "rework"),
    operators: stations.some((s) => s.operators === null)
      ? null
      : sum(stations, "operators"),
    visits: sum(rows, "input"),
  };
}
if (typeof module !== "undefined") module.exports = calculate;
if (typeof module !== "undefined") module.exports.validate = validate;

if (typeof module !== "undefined") module.exports.physicalPlan = physicalPlan;
function deviceList(p, production, all = false) {
  p = physicalPlan(p);
  return p.ops.flatMap((o) =>
    o.types.flatMap((d, index) => {
      const row = production?.stations.find((s) => s.id === o.id)?.group[index];
      if (!all && !row?.count) return [];
      const input = row?.input ?? 0;
      return [
        {
          station: o.id,
          stationName: o.name,
          index,
          deviceId: d.id || o.id + "-" + index,
          name: d.name,
          manual: d.manual,
          rate: d.rate,
          min: d.min ?? (d.manual === 0 ? 0 : 1),
          max: d.max ?? null,
          delta: d.delta ?? 0.01,
          skills: d.skills ?? [],
          input,
          need: d.manual == null ? null : d.manual * input,
        },
      ];
    }),
  );
}
function staffPlan(p, production, solver) {
  const devices = deviceList(p, production),
    workers = p.workers || [];
  const fail = (msg) => {
    throw Error(msg);
  };
  const h = p.shift;
  const mode = p.payMode ?? "person";
  const people = workers.map((w, i) => ({
    ...w,
    i,
    z: "z" + i,
    links: [],
    sites: new Map(),
    minutes: 0,
    pay: 0,
  }));
  const constraints = [],
    binary = [],
    links = [];
  const sum = (xs) => xs.join(" + ");
  for (const [j, d] of devices.entries()) {
    const label = d.stationName + "، " + d.name;
    d.assignments = [];
    if (d.need === null) fail("زمان دستی را وارد کنید · " + label);
    if (d.need === 0 && d.min === 0) continue;
    if (mode === "machine" && d.rate == null)
      fail("نرخ ساعتی دستگاه را وارد کنید · " + label);
    if (d.need < d.delta * Math.max(d.min, 1) - 1e-8)
      fail("حداقل زمان مشارکت از بار دستی بیشتر است · " + label);
    const qualified = people.filter((w) =>
      d.skills.every((skill) => w.skills.includes(skill)),
    );
    const limit = Math.min(d.max ?? people.length, qualified.length);
    if (limit < Math.max(1, d.min, Math.ceil(d.need / h - 1e-9)))
      fail("تعداد افراد واجد مهارت یا سقف نفرات کافی نیست · " + label);
    const xs = [],
      ts = [];
    for (const w of qualified) {
      if (!w.sites.has(d.station))
        w.sites.set(d.station, "y" + w.i + "s" + w.sites.size);
      const x = "x" + links.length,
        t = "t" + links.length;
      const link = { x, t, w, d };
      links.push(link);
      w.links.push(link);
      binary.push(x);
      xs.push(x);
      ts.push(t);
      constraints.push(
        x + " - " + w.sites.get(d.station) + " <= 0",
        t + " - " + Math.min(d.need, h) + " " + x + " <= 0",
        t + " - " + d.delta + " " + x + " >= 0",
      );
    }
    constraints.push(
      sum(ts) + " = " + d.need,
      sum(xs) + " >= " + Math.max(1, d.min),
      sum(xs) + " <= " + limit,
    );
  }
  const candidates = people.filter((w) => w.links.length);
  for (const w of candidates) {
    binary.push(w.z, ...w.sites.values());
    constraints.push(
      sum([...w.sites.values()]) + " - " + w.z + " = 0",
      sum(w.links.map((l) => l.t)) + " - " + h + " " + w.z + " <= 0",
      sum(w.links.map((l) => l.t)) + " - " + h + " peak <= 0",
      sum(w.links.map((l) => l.x)) + " - " + w.z + " >= 0",
    );
  }
  let optimum = 0;
  if (links.length) {
    const solve = (objective) => {
      const lp = [
        "Minimize",
        objective,
        "Subject To",
        ...constraints,
        "Binaries",
        binary.join(" "),
        "End",
      ].join("\n");
      const res = solver.solve(lp, {
        output_flag: false,
        mip_rel_gap: 0,
        mip_abs_gap: 0,
        mip_feasibility_tolerance: 1e-8,
        time_limit: 4,
      });
      if (res.Status !== "Optimal")
        fail(
          res.Status === "Infeasible"
            ? "تخصیص ممکن نیست. مهارت‌ها، زمان و محدودیت هر ایستگاه را بررسی کنید."
            : "بهینگی تخصیص تأیید نشد · " + res.Status,
        );
      return (key) => res.Columns[key].Primal;
    };
    // With fixed device loads the machine-rate objective is constant.
    // Scale personal rates to keep LP coefficients near unity.
    const scale = Math.max(1, ...candidates.map((w) => w.cost));
    const terms =
      mode === "machine"
        ? []
        : mode === "period"
          ? candidates.map((w) => [w.z, w.cost / scale])
          : links.map((l) => [l.t, l.w.cost / scale]);
    const cost = sum(
      terms.filter(([, rate]) => rate > 0).map(([v, rate]) => rate + " " + v),
    );
    if (cost) {
      const best = solve(cost);
      const objective = terms.reduce(
        (s, [v, rate]) =>
          s + rate * (mode === "period" ? Math.round(best(v)) : best(v)),
        0,
      );
      constraints.push(cost + " = " + objective);
      optimum = (objective * scale * (mode === "period" ? h : 1)) / 60;
    }
    if (mode === "machine")
      optimum = devices.reduce((s, d) => s + ((d.rate ?? 0) * d.need) / 60, 0);
    for (const vars of [candidates.map((w) => w.z), links.map((l) => l.x)]) {
      const objective = sum(vars),
        best = solve(objective);
      constraints.push(
        objective + " = " + vars.filter((k) => best(k) > 0.5).length,
      );
    }
    const val = solve("peak");
    for (const { x, t, w, d } of links)
      if (val(x) > 0.5) {
        const minutes = val(t);
        if (minutes < d.delta - 1e-7 || (w.station && w.station !== d.station))
          fail("خطای اعتبارسنجی تخصیص");
        w.station = d.station;
        w.minutes += minutes;
        const rate = mode === "machine" ? d.rate : w.cost;
        const pay = (rate * minutes) / 60;
        w.pay = mode === "period" ? (w.cost * h) / 60 : w.pay + pay;
        d.assignments.push({
          person: w.i,
          name: w.name,
          minutes,
          rate,
          pay: mode === "period" ? null : pay,
        });
      }
  }
  const active = people.filter((w) => w.station);
  for (const d of devices) {
    const a = d.assignments;
    if (
      a.length < d.min ||
      a.length > (d.max ?? workers.length) ||
      Math.abs(a.reduce((s, l) => s + l.minutes, 0) - d.need) > 1e-5
    )
      fail("پوشش زمان دستگاه تأیید نشد.");
  }
  const total = active.reduce((s, w) => s + w.pay, 0);
  if (
    active.some((w) => w.minutes > h + 1e-5) ||
    Math.abs(total - optimum) > 0.001 + 1e-7 * optimum
  )
    fail("زمان یا هزینهٔ اپراتورها تأیید نشد.");
  return {
    devices,
    people: people.map(({ name, cost, minutes, station, pay }) => ({
      name,
      cost,
      minutes,
      station,
      pay,
    })),
    mode,
    hourly: (total * 60) / h,
    cost: total,
    count: active.length,
  };
}
if (typeof module !== "undefined") module.exports.staffPlan = staffPlan;

// Discrete events: service releases and cycle completions change eligibility.
function simulateLine(
  plan,
  production,
  allocation,
  { seed = 42, raw = Math.ceil(production.raw - 1e-9) } = {},
) {
  if (
    !Number.isSafeInteger(raw) ||
    raw < 1 ||
    raw > 2000000 ||
    production.count > 500
  )
    throw Error(
      "برای شبیه‌سازی حداکثر ۲ میلیون قطعه و ۵۰۰ دستگاه انتخاب کنید.",
    );
  const stations = new Map(plan.ops.map((o) => [o.id, { ...o, machines: [] }]));
  if (
    !allocation ||
    allocation.devices.length !== production.count ||
    allocation.devices.some(
      (d) => d.manual == null || (d.manual > 0 && !d.assignments.length),
    )
  )
    throw Error("شبیه‌سازی به تخصیص معتبر اپراتورها نیاز دارد.");
  const people = allocation.people.map((w) => ({
    ...w,
    minutes: 0,
    pay: 0,
    current: null,
    previousMachine: null,
    previousRelease: -Infinity,
    lastMachine: null,
    lastService: -Infinity,
  }));
  const machines = allocation.devices.map((d, index) => {
    const s = stations.get(d.station),
      r = production.stations.find((t) => t.id === s.id).group[d.index];
    const m = {
      index,
      rng:
        (seed +
          Math.imul(
            2654435761,
            s.machines.length +
              1 +
              Array.from(stations.keys()).indexOf(s.id) * 501,
          )) >>>
        0,
      name: d.name,
      station: s.id,
      cycle: (s.time * 100) / r.b,
      alpha: r.a,
      manual: d.manual,
      links: (d.assignments || []).map((a) => ({
        ...a,
        worker: people[a.person],
        used: 0,
      })),
      weight: 1 / d.input,
      received: 0,
      queue: 0,
      busy: 0,
      wait: 0,
      queuedBusy: 0,
      gap: 0,
      pendingGap: 0,
      done: 0,
      scrap: 0,
      start: 0,
      end: Infinity,
      operator: null,
      waiting: Infinity,
    };
    s.machines.push(m);
    return m;
  });
  // Bounded per-edge event history for the live graph. No extra random draws.
  const transfers = plan.edges.map(() => ({ count: 0, recent: [] }));
  function record(e, n = 1) {
    const trace = transfers[e.index];
    trace.count += n;
    if (e.from === "start" && trace.recent.length) return;
    if (trace.recent.length === 12) trace.recent.shift();
    trace.recent.push(state.time);
  }
  const routes = new Map();
  for (const [index, e] of plan.edges.entries())
    if (e.rate > 0) {
      if (!routes.has(e.from)) routes.set(e.from, []);
      routes.get(e.from).push({ ...e, index });
    }
  const state = {
    transfers,
    machines,
    people,
    raw,
    time: 0,
    good: 0,
    scrap: 0,
    discard: 0,
    rework: 0,
    wip: 0,
    released: 0,
    cost: 0,
  };
  let events = 0;
  function random(m) {
    if (m) {
      m.rng = (Math.imul(m.rng, 1664525) + 1013904223) >>> 0;
      return (m.rng / 4294967296) * 100;
    }
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 4294967296) * 100;
  }
  function receive(id, n = 1) {
    const ms = stations.get(id).machines;
    if (!ms.length) throw Error("برای مسیر فعال دستگاهی تعیین نشده است.");
    if (ms.length === 1) {
      ms[0].queue += n;
      ms[0].received += n;
      return;
    }
    // Midpoints on the planned visit streams preserve proportional loads.
    for (let i = 0; i < n; i++) {
      let best = ms[0];
      for (const m of ms)
        if ((m.received + 0.5) * m.weight < (best.received + 0.5) * best.weight)
          best = m;
      best.queue++;
      best.received++;
    }
  }
  function route(id, m) {
    let draw = random(m);
    for (const e of routes.get(id) || []) {
      draw -= e.rate;
      if (draw >= 0) continue;
      record(e);
      if (e.rework) state.rework++;
      if (e.to === "end") state.good++;
      else receive(e.to);
      return;
    }
    if (!m) throw Error("سهم ورودی‌ها را بررسی کنید.");
    m.scrap++;
    state.scrap++;
    state.discard++;
  }
  const start = routes.get("start");
  function release(n) {
    if (start.length === 1) {
      record(start[0], n);
      receive(start[0].to, n);
    } else for (let i = 0; i < n; i++) route("start");
    state.released += n;
  }
  release(raw);
  state.wip = raw;
  function dispatch() {
    const pending = [];
    for (const m of machines)
      if (m.end === Infinity && m.queue) {
        if (m.waiting === Infinity) m.waiting = state.time;
        pending.push(m);
      }
    if (pending.length > 1) pending.sort((a, b) => a.waiting - b.waiting);
    for (const m of pending) {
      if (m.manual) {
        let best;
        for (const link of m.links)
          if (
            !link.worker.current &&
            (!best || link.used / link.minutes < best.used / best.minutes)
          )
            best = link;
        if (!best) continue;
        best.used += m.manual;
        m.operator = best;
        best.worker.previousMachine = best.worker.lastMachine;
        if (best.worker.lastMachine != null)
          best.worker.previousRelease =
            best.worker.lastService + machines[best.worker.lastMachine].manual;
        best.worker.lastMachine = m.index;
        best.worker.lastService = state.time;
        best.worker.current = m;
      }
      // Count only idle gaps between jobs, excluding startup and the final idle tail.
      m.gap += m.pendingGap;
      m.pendingGap = 0;
      m.start = state.time;
      m.end = m.start + m.cycle;
      m.queue--;
      m.waiting = Infinity;
    }
  }
  dispatch();
  state.advance = (target) => {
    if (!(target >= state.time && target <= plan.shift))
      throw Error("زمان شبیه‌سازی معتبر نیست.");
    while (state.time < target) {
      if (++events > Math.min(4000000, Math.floor(60000000 / machines.length)))
        throw Error("تعداد رویدادها زیاد است. تعداد قطعات را کاهش دهید.");
      let next = target;
      for (const m of machines)
        next = Math.min(
          next,
          m.end,
          m.operator ? m.start + m.manual : Infinity,
        );
      const dt = next - state.time;
      state.time = next;
      for (const m of machines) {
        if (m.end !== Infinity) {
          m.busy += dt;
          if (m.queue > 0) m.queuedBusy += dt;
        } else if (m.waiting !== Infinity) m.wait += dt;
        else if (m.done) m.pendingGap += dt;
      }
      for (const m of machines) {
        if (m.operator) {
          const a = m.operator,
            w = a.worker;
          w.minutes += dt;
          if (allocation.mode !== "period") w.pay += (dt * a.rate) / 60;
          if (m.start + m.manual <= next + 1e-9) {
            w.current = null;
            m.operator = null;
          }
        }
        if (m.end <= next + 1e-9) {
          m.done++;
          m.end = Infinity;
          if (random(m) < m.alpha) {
            m.scrap++;
            state.scrap++;
          } else route(m.station, m);
        }
      }
      if (next < plan.shift) dispatch();
    }
    if (allocation.mode === "period")
      for (const w of people) if (w.station) w.pay = (w.cost * state.time) / 60;
    state.cost = people.reduce((s, w) => s + w.pay, 0);
    state.wip = machines.reduce(
      (sum, m) => sum + m.queue + Number(m.end !== Infinity),
      0,
    );
    if (state.wip + state.good + state.scrap !== state.released)
      throw Error("موازنهٔ قطعات در شبیه‌ساز برقرار نیست.");
    return state;
  };
  return state;
}
if (typeof module !== "undefined") module.exports.simulateLine = simulateLine;
