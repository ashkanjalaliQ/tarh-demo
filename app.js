const $ = (id) => document.getElementById(id),
  fmt = (v) =>
    v == null ? "—" : v.toLocaleString("fa-IR", { maximumFractionDigits: 2 });
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const uid = () => Math.random().toString(36).slice(2);
const machine = (id, name, op, x, y, a = 2, b = 90, manual = 0.3) => ({
  id,
  name,
  op,
  x,
  y,
  a,
  b,
  manual,
});
const edge = (from, to, rate, rework = false) => ({ from, to, rate, rework });
function sample() {
  return {
    goal: 400,
    shift: 450,
    start: { id: "start", name: "مواد اولیه", x: 24, y: 152 },
    end: { id: "end", name: "محصول سالم", x: 820, y: 152 },
    ops: [
      { id: "cut", name: "برش", time: 1.6 },
      { id: "test", name: "کنترل کیفیت", time: 1.1 },
    ],
    machines: [
      machine("a", "برش ۱", "cut", 280, 72, 8, 95, 0.65),
      machine("b", "برش ۲", "cut", 280, 258, 2, 85, 0.75),
      machine("c", "بازرسی ۱", "test", 557, 152, 1, 92, 0.55),
    ],
    edges: [
      edge("start", "a", 55),
      edge("start", "b", 45),
      edge("a", "c", 100),
      edge("b", "c", 100),
      edge("c", "end", 92),
      edge("c", "b", 8, true),
    ],
  };
}
function bookExample() {
  const p = sample();
  p.goal = 1000;
  p.start.x = 10;
  p.end.x = 1400;
  p.start.y = p.end.y = 80;
  p.ops = [1, 2, 3, 4, 5, 6].map((i) => ({
    id: "s" + i,
    name: "ایستگاه " + fmt(i),
    time: 1,
  }));
  p.machines = [
    [230, 80, 0],
    [390, 340, 20],
    [545, 80, 10],
    [860, 80, 0],
    [860, 340, 30],
    [1175, 80, 20],
  ].map(([x, y, a], i) =>
    machine(
      "m" + (i + 1),
      "ماشین " + fmt(i + 1),
      "s" + (i + 1),
      x,
      y,
      a,
      100,
      0.3,
    ),
  );
  p.edges = [
    edge("start", "m1", 100),
    edge("m1", "m3", 90),
    edge("m1", "m2", 10, true),
    edge("m2", "m3", 100),
    edge("m3", "m4", 100),
    edge("m4", "m6", 80),
    edge("m4", "m5", 20, true),
    edge("m5", "m4", 100),
    edge("m6", "end", 100),
  ];
  p.book = true;
  return p;
}
function icon(path, color = "currentColor") {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
}
const marks = [
  icon("M4 13v7h16v-7M12 3v12m-5-5 5 5 5-5", "#328863"),
  icon("M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7", "#cf5140"),
  icon("M8 3 3 8l5 5M3 8h11a6 6 0 0 1 0 12h-4", "#da641e"),
  icon("M3 18a10 10 0 1 1 18 0M12 15l5-6M11 15h2", "#496cd8"),
  icon("M3 20V4h5v9l6-4v4l7-4v11zM8 17h1m4 0h1m4 0h1", "#7655be"),
  icon("M4 21a8 7 0 0 1 16 0M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0", "#218983"),
];
for (const [id, graphic] of Object.entries({
  settings: icon(
    "M4 7h8m4 0h4M4 17h3m4 0h9M16 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  ),
  solve: icon("M6 4l13 8-13 8Z"),
  addOp: icon("M12 5v14M5 12h14"),
  add: marks[4],
  navLine: icon("M3 4h6v6H3zM15 14h6v6h-6zM9 7h9v7"),
  navTeam: marks[5],
  navSim: icon("M2 12h5l3-8 4 16 3-8h5"),
  navReport: icon("M4 20V10m8 10V4m8 16v-7"),
  back: marks[2],
  save: icon("M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5"),
  undo: icon("M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12"),
  connect: icon("M3 5h6v6H3zM15 13h6v6h-6zM9 8h3v8h3", "#398963"),
  load: icon("M2 6h8l2 3h10v11H2z"),
}))
  $(id).insertAdjacentHTML("afterbegin", graphic);
// Merge legacy machine routes only when the station has a unique routing rule.
function migrate(q) {
  if (!q.machines) {
    validate(q);
    return physicalPlan(q);
  }
  const machineOp = (id) => q.machines.find((m) => m.id === id)?.op ?? id;
  function routes(id, from) {
    const out = [];
    for (const e of q.edges.filter((e) => e.from === id && e.rate > 0)) {
      const to = machineOp(e.to),
        t = out.find((a) => a.to === to && a.rework === !!e.rework);
      if (t) t.rate += e.rate;
      else out.push(edge(from, to, e.rate, !!e.rework));
    }
    return out.sort((a, b) => a.to.localeCompare(b.to));
  }
  const edges = routes("start", "start"),
    ops = [];
  for (const op of q.ops) {
    const members = q.machines.filter((m) => m.op === op.id);
    if (!members.length) continue;
    const paths = members
      .map((m) => routes(m.id, op.id))
      .filter((a) => a.length);
    if (paths.some((a) => JSON.stringify(a) !== JSON.stringify(paths[0])))
      throw Error(
        "مسیر خروجی ماشین‌های یک ایستگاه متفاوت است. برای ویرایش این طرح از tarh-legacy.html استفاده کنید.",
      );
    edges.push(...(paths[0] || []));
    ops.push({
      ...op,
      x: members[0].x,
      y: members[0].y,
      types: members.map(({ a, b, manual, name }) => ({ a, b, manual, name })),
    });
  }
  const { machines, ...rest } = q;
  const next = { ...rest, ops, edges };
  validate(next);
  return next;
}
function example(book = false) {
  const q = migrate(book ? bookExample() : sample());
  if (book) {
    const inventory = [4, 1, 4, 4, 1, 3];
    q.ops.forEach((op, i) => {
      op.types = Array.from({ length: inventory[i] }, (_, j) => ({
        ...op.types[0],
        name: op.types[0].name + " · " + fmt(j + 1),
      }));
    });
  } else q.ops[1].types.push({ ...q.ops[1].types[0], name: "بازرسی ۲" });
  if (!book)
    for (const [i, n] of [q.start, ...q.ops, q.end].entries()) {
      n.y = 110;
      n.x = 15 + i * 306;
    }
  else for (const n of [q.start, ...q.ops, q.end]) n.x *= 1.23;
  return q;
}
const nodes = () => [p.start, ...p.ops, p.end],
  node = (id) => nodes().find((n) => n.id === id);
function annualExample() {
  const names = ["start", "a1", "a2", "a3", "end"];
  return {
    annual: true,
    goal: 134000,
    shift: 2000 * 60,
    start: { id: "start", name: "مواد اولیه", x: 10, y: 100 },
    end: { id: "end", name: "محصول سالم", x: 1130, y: 100 },
    ops: [1, 1.5, 1.2].map((time, i) => ({
      id: names[i + 1],
      name: "عملیات " + fmt(i + 1),
      time,
      x: 290 + i * 280,
      y: 100,
      types: [1, 2].map((j) => ({
        name: "دستگاه " + fmt(j),
        a: [5, 5, 0][i],
        b: 90,
        manual: null,
      })),
    })),
    edges: names.slice(1).map((id, i) => edge(names[i], id, 100)),
  };
}
let p =
    (window.savedPlan ? physicalPlan(window.savedPlan) : null) ??
    (document.documentElement.hasAttribute("data-annual")
      ? annualExample()
      : example()),
  selected = p.ops[0]?.id || "",
  ei = -1,
  mode = "",
  source = "",
  zoom = 1,
  grouped = false,
  result,
  shortage,
  drag,
  highs,
  busy = false;
const historyList = [];
function remember() {
  historyList.push(JSON.stringify(p));
  if (historyList.length > 60) historyList.shift();
  $("undo").disabled = false;
}
function select(id = "", i = -1) {
  selected = id;
  ei = i;
  mode = source = "";
  draw();
  panel();
  $("undo").disabled = !historyList.length;
}
let staffView = false,
  staff,
  staffMessage = "";
function staffDemo() {
  const q = example();
  q.payMode = "person";
  q.shift = 60;
  q.goal = 100;
  q.edges = [
    edge("start", "cut", 100),
    edge("cut", "test", 100),
    edge("test", "end", 100),
  ];
  const cut = {
    name: "فرز",
    a: 0,
    b: 100,
    manual: 0.8,
    min: 1,
    max: 2,
    skills: ["فرز"],
    delta: 5,
  };
  cut.devices = [
    { ...cut, min: 2, rate: 100000 },
    { ...cut, rate: 160000 },
  ];
  Object.assign(q.ops[0], { name: "فرز", time: 1, types: [cut] });
  Object.assign(q.ops[1], {
    name: "بازرسی",
    time: 0.5,
    types: [
      {
        name: "کنترل",
        a: 0,
        b: 100,
        manual: 0.3,
        rate: 90000,
        min: 1,
        max: 1,
        skills: ["بازرسی"],
      },
    ],
  });
  q.workers = [
    { name: "اپراتور 1", cost: 96000, skills: ["فرز"] },
    { name: "اپراتور 2", cost: 118000, skills: ["فرز", "بازرسی"] },
    { name: "اپراتور 3", cost: 86000, skills: ["بازرسی"] },
    { name: "اپراتور 4", cost: 156000, skills: ["فرز"] },
  ];
  return q;
}
function assignStaff() {
  staff = null;
  staffMessage = "";
  $("payMode").value = p.payMode || "person";
  $("requirements").disabled = !p.ops.length;
  $("workers").textContent =
    "بانک اپراتورها (" + fmt(p.workers?.length || 0) + ")";
  if (!result) {
    staffMessage = shortage
      ? "ابتدا کسری ظرفیت خط را رفع کنید."
      : "ابتدا طرح تولید را تکمیل کنید.";
    return;
  }
  if (
    p.workers === undefined &&
    result.rows.some((r) => r.count && r.manual !== 0)
  ) {
    staffMessage = "تخصیص هنوز انجام نشده است.";
    return;
  }
  try {
    staff = staffPlan({ ...p, payMode: p.payMode || "person" }, result, highs);
    staffMessage =
      fmt(staff.count) + " نفر · " + fmt(staff.cost) + " تومان در دوره";
  } catch (err) {
    staffMessage = err.message;
  }
  result.operators = staff?.count ?? null;
  for (const s of result.stations)
    s.operators = staff
      ? staff.people.filter((w) => w.station === s.id).length
      : null;
}
function deviceText(d) {
  return (
    esc(d.name) +
    " · " +
    (d.assignments.length
      ? d.assignments
          .map((a) => esc(a.name) + " " + fmt(a.minutes) + " د")
          .join("، ")
      : "خودکار")
  );
}
function staffNode(o, s) {
  const people = staff.people.filter((w) => w.station === o.id);
  const lines = staff.devices
    .filter((d) => d.station === o.id)
    .map((d) => "<div>" + deviceText(d) + "</div>")
    .join("");
  return `<b>${esc(o.name)} · ${fmt(people.length)} نفر</b><em>${fmt(s.count)} دستگاه · ${fmt(people.reduce((v, w) => v + w.pay, 0))} تومان</em><div class="alloc crew">${lines || "بدون بار"}</div><em>زمان‌ها به دقیقه در دوره</em>`;
}
function staffReport() {
  $("staffStatus").textContent = staffMessage;
  $("staffStatus").className = !staff && p.workers ? "warn" : "";
  const el = $("staffReport");
  el.hidden = !staff;
  if (!staff) {
    el.innerHTML = "";
    return;
  }
  el.innerHTML = `<div class="heading row"><h2>تخصیص اپراتورها</h2><small>${staffMessage}</small><button class="push" id="staffDownload">خروجی تخصیص ↓</button></div>
 <div style="overflow:auto"><table><tr><th>نام</th><th>ایستگاه</th><th>دستگاه و زمان (دقیقه)</th><th>مجموع دقیقه</th><th>اشتغال</th><th>پرداخت دوره (تومان)</th></tr>
 ${staff.people
   .map((w, i) => {
     const jobs = staff.devices.flatMap((d) =>
       d.assignments
         .filter((a) => a.person === i)
         .map(
           (a) =>
             esc(d.name) +
             " · " +
             fmt(a.minutes) +
             " دقیقه" +
             (a.pay == null
               ? ""
               : " × " + fmt(a.rate) + " ÷ ۶۰ = " + fmt(a.pay)),
         ),
     );
     return `<tr><td>${esc(w.name)}</td><td>${w.station ? esc(node(w.station).name) : "بدون تخصیص"}</td><td>${jobs.join("، ") || "—"}</td><td>${fmt(w.minutes)}</td><td>${fmt((100 * w.minutes) / p.shift)}٪</td><td>${fmt(w.pay)}</td></tr>`;
   })
   .join(
     "",
   )}</table></div><div class="note">${staff.mode === "machine" ? "نرخ دستگاه برای همهٔ افراد یکسان است. با بار ثابت، هزینهٔ کل ثابت است و مدل تعداد نفرات، ارتباط‌ها و بیشترین بار را کمینه می‌کند." : staff.mode === "period" ? "برای هر فرد فعال، مزد کل دوره یک‌بار محاسبه شده است." : "مزد هر نفر بر اساس مجموع دقیقه‌های کار روی دستگاه‌هاست."} این جدول تقسیم زمان را نشان می‌دهد و زمان‌بندی مراجعه نیست.</div>`;
  $("staffDownload").onclick = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify({ plan: p, allocation: staff }, null, 2)], {
        type: "application/json",
      }),
    );
    link.download = "allocation.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 3000);
  };
}
$("payMode").onchange = () => {
  remember();
  p.payMode = $("payMode").value;
  staffView = true;
  render();
};
$("workers").onclick = () => workerForm();
$("requirements").onclick = () => serviceForm();
$("pumpExample").onclick = () =>
  forkProject(pumpScenario(10), "پوستهٔ پمپ");
$("demoStaff").onclick = () =>
  forkProject(staffDemo(), "تخصیص اپراتورها", "team");
$("viewStaff").onclick = () => {
  if (!staff) {
    navigate("team");
    if (!p.workers?.length) workerForm();
    else if (result) serviceForm();
    return;
  }
  staffView = !staffView;
  draw();
};

let page = "line";
const titles = {
  sim: "شبیه‌ساز تولید و اپراتورها",
  line: "خط تولید",
  team: "اپراتورها",
  results: "گزارش‌ها",
};
const titlesByPlan = () =>
  p.title ||
  (p.annual ? "طرح تولید سالانه" : p.book ? "خط دوباره‌کاری" : "طرح تولید");
const peak = (s) => Math.max(0, ...s.group.map((r) => r.util));
function bottleneck() {
  return result?.stations
    .filter((s) => s.input > 0)
    .sort((a, b) => peak(b) - peak(a))[0];
}
function navigate(next) {
  $("catalog").hidden = true;
  document.body.classList.remove("atHome");
  if ($("mapArea").classList.contains("expanded")) $("expand").click();
  if (page === "sim") saveSimPosition();
  stopPlayback();
  page = next;
  staffView = page === "team";
  mode = source = "";
  document.body.dataset.page = page;
  for (const tab of document.querySelectorAll("[data-tab]"))
    tab.setAttribute(
      "aria-current",
      tab.dataset.tab === page ? "page" : "false",
    );
  $("mapArea").hidden = page === "results" || page === "sim";
  $("simulation").hidden = page !== "sim";
  $("teamTools").hidden = page !== "team";
  $("reports").hidden = page !== "results";
  $("mapName").textContent = page === "team" ? "نقشهٔ تخصیص" : "نقشهٔ جریان";
  updatePage();
  draw();
  panel();
  if (page !== "results") fit();
}
function updatePage() {
  $("pageName").textContent = page === "line" ? titlesByPlan() : titles[page];
  $("context").textContent = [
    page === "line" ? null : titlesByPlan(),
    fmt(p.goal) + " قطعه سالم",
    fmt(p.annual ? p.shift / 60 : p.shift) +
      (p.annual ? " ساعت در سال" : " دقیقه در شیفت"),
    fmt(p.ops.length) + " ایستگاه",
  ]
    .filter(Boolean)
    .join("   ·   ");
  $("undo").disabled = !historyList.length;
  $("staffReport").hidden = page === "line" || page === "sim" || !staff;
  if (page === "sim") prepareSimulation();
  if (page === "results") analysisReport();
  $("csv").disabled = !result;
  const b = bottleneck(),
    r = result;
  const metrics =
    shortage && page !== "team"
      ? [
          ["هدف تولید", p.goal, 0, "قطعه"],
          ["حداکثر خروجی سالم", shortage.maximum, 3, "قطعه"],
          ["کسری ظرفیت", shortage.shortfall, 1, "قطعه"],
          [
            "دستگاه موجود",
            p.ops.reduce((n, o) => n + o.types.length, 0),
            4,
            "دستگاه",
          ],
        ]
      : page === "team"
        ? [
            ["اپراتور در بانک", p.workers?.length || 0, 5, "نفر"],
            ["اپراتور فعال", staff?.count, 4, "نفر"],
            [
              "میانگین اشتغال",
              staff?.count
                ? (staff.people.reduce((a, w) => a + w.minutes, 0) * 100) /
                  p.shift /
                  staff.count
                : null,
              3,
              "٪",
            ],
            ["هزینهٔ دوره", staff?.cost, 0, "تومان"],
          ]
        : [
            ["ورودی خام", r?.raw, 0, "قطعه"],
            [
              "ضایعات خط",
              r?.scrap,
              1,
              r ? fmt((100 * r.scrap) / r.raw) + "٪" : "",
            ],
            ["ماشین لازم", r?.count, 4, "دستگاه"],
            ["بیشترین بار", b ? peak(b) : null, 3, b?.name || ""],
          ];
  $("cards").innerHTML = metrics
    .map(
      ([label, value, i, unit], k) =>
        `<div class="card"><small>${marks[i]}${label}</small><div><b>${fmt(value)}${k === 3 && page !== "team" && b ? "٪" : ""}</b><span>${esc(unit)}</span></div></div>`,
    )
    .join("");
  $("payHelp").textContent = {
    person: "فقط زمان کار هر فرد در نرخ او ضرب می‌شود.",
    machine:
      "با بار ثابت، مجموع هزینه ثابت است. سهم هر فرد به دستگاه و زمان کارش بستگی دارد.",
    period: "برای هر نفر فعال، مزد تمام ساعات دوره پرداخت می‌شود.",
  }[$("payMode").value];
  const workforce = p.workers || [];
  const info = workforce
    .map((w, i) => {
      const person = staff?.people[i];
      return `<tr><td>${esc(w.name)}</td><td>${esc(w.skills.join("، ") || "—")}</td><td>${fmt(w.cost)}</td><td>${person?.station ? esc(node(person.station).name) : staff ? "آزاد" : "—"}</td><td>${person ? fmt((person.minutes * 100) / p.shift) + "٪" : "—"}</td></tr>`;
    })
    .join("");
  const needs = p.ops
    .map((o) => {
      const required = o.types.filter(
        (t) =>
          t.manual == null ||
          (p.payMode === "machine" && t.manual > 0 && t.rate == null),
      ).length;
      return `<button data-config="${o.id}">${esc(o.name)}<span class="${required ? "warn" : ""}">${required ? fmt(required) + " ناقص" : fmt(o.types.length) + " دستگاه"}</span></button>`;
    })
    .join("");
  $("readiness").innerHTML = needs;
  $("readiness")
    .querySelectorAll("button")
    .forEach((btn) => (btn.onclick = () => serviceForm(btn.dataset.config)));
  $("teamList").innerHTML = info
    ? "<table><tr><th>نام</th><th>مهارت</th><th>تومان / ساعت</th><th>ایستگاه</th><th>اشتغال</th></tr>" +
      info +
      "</table>"
    : '<div class="note">ابتدا نام و مهارت افراد را در بانک اپراتورها ثبت کنید. سپس زمان دستی و شرایط هر دستگاه را در «نیاز دستگاه‌ها» مشخص کنید.</div>';
  $("routesTable").innerHTML =
    `<div class="heading row"><h2>جریان قطعات</h2><small class="push">کل پردازش ${fmt(r?.visits)} · دوباره‌کاری ${fmt(r?.rework)}</small></div><table><tr><th>مبدأ</th><th>مقصد</th><th>مسیر</th><th>سهم</th><th>قطعه</th></tr>${p.edges.map((a, i) => `<tr><td>${esc(node(a.from).name)}</td><td>${esc(node(a.to).name)}</td><td>${a.rework ? "دوباره‌کاری" : "عادی"}</td><td>${fmt(a.rate)}٪</td><td>${fmt(r?.flows[i])}</td></tr>`).join("")}${p.ops
      .filter((o) => o.discard)
      .map(
        (o) =>
          `<tr><td>${esc(o.name)}</td><td>ضایعات قطعی</td><td>دورریز خروجی</td><td>${fmt(o.discard)}٪</td><td>${fmt(r?.stations.find((s) => s.id === o.id)?.discarded)}</td></tr>`,
      )
      .join("")}</table>`;
  $("mapLegend").innerHTML =
    staff && staffView
      ? "زمان خدمت · دقیقه"
      : '<i></i> بار ماشین <i class="hot"></i> بیشترین بار';
}
for (const btn of document.querySelectorAll("[data-tab]"))
  btn.onclick = () => navigate(btn.dataset.tab);
const menu = document.querySelector(".menu");
document.addEventListener("click", (e) => {
  if (!e.target.closest(".menu summary")) menu.open = false;
});
$("settings").onclick = () => {
  showBuilder(
    "تنظیمات طرح",
    `<label>نام طرح<input id="planTitle" value="${esc(titlesByPlan())}" required></label>
 <label>دورهٔ تولید<select id="period"><option value="shift">شیفت</option><option value="annual">سال</option></select></label>
 <div class="fields"><label>هدف محصول سالم (قطعه)${decimal("goal", p.goal, "هدف")}</label><label><span id="timeLabel"></span>${decimal("shift", p.annual ? p.shift / 60 : p.shift, "زمان")}</label></div>`,
    "اعمال و محاسبه",
    () => {
      p.title = readName("planTitle");
      p.annual = $("period").value === "annual";
      p.goal = readNumber("goal", 0.001, 1e9, "هدف");
      p.shift =
        readNumber(
          "shift",
          p.annual ? 1 / 60 : 1,
          p.annual ? 8784 : 1440,
          "زمان",
        ) * (p.annual ? 60 : 1);
      return [selected];
    },
  );
  const period = $("period");
  period.value = p.annual ? "annual" : "shift";
  function labels() {
    $("timeLabel").textContent =
      period.value === "annual" ? "ساعت کار سالانه" : "دقیقه در شیفت";
    $("preview").textContent =
      "هدف و زمان در دسترس باید مربوط به یک دوره باشند. زمان استاندارد ماشین‌ها همیشه بر حسب دقیقه است.";
  }
  period.onchange = () => {
    labels();
    $("shift").value = "";
    $("goal").value = "";
    $("goal").focus();
  };
  labels();
};
$("csv").onclick = () => {
  const lines = Array.from($("report").querySelectorAll("tr"), (tr) =>
    Array.from(tr.cells, (c) => {
      const v = localDigits(c.textContent.trim());
      return (
        '"' + (/^[=+@-]/.test(v) ? "'" : "") + v.replaceAll('"', '""') + '"'
      );
    }).join(","),
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  a.download = "production.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

function render() {
  stopPlayback();
  window.savePlan?.(p);
  $("reportTitle").textContent = p.annual ? "گزارش سالانه" : "گزارش هر شیفت";
  $("annualNote").hidden = !p.annual;
  $("annualNote").textContent =
    "زمان سالانه " +
    fmt(p.shift) +
    " دقیقه است. کسر ماشین از تقسیم بار زمانی بر زمان در دسترس با احتساب کارایی به دست می‌آید. برای محاسبهٔ اپراتور، زمان دستی را وارد کنید.";
  $("bookNote").hidden = !p.book;
  $("back").disabled = $("connect").disabled = !p.ops.length;
  $("error").textContent = "";
  if (!p.ops.length) {
    $("error").textContent = "برای بهینه‌سازی ابتدا یک ایستگاه بسازید. ";
    const add = document.createElement("button");
    add.textContent = "ساخت اولین ایستگاه";
    add.onclick = () => stationForm();
    $("error").append(add);
  }
  result = null;
  shortage = null;
  if (highs && p.ops.length)
    try {
      result = calculate(p, highs);
    } catch (err) {
      $("error").textContent = err.message;
      if (err.shortfall != null) {
        shortage = err;
        for (const id of err.limiting) {
          const btn = document.createElement("button");
          btn.textContent = "ویرایش " + node(id).name;
          btn.onclick = () => stationForm(node(id));
          $("error").append(" ", btn);
        }
      }
      const idx = p.edges.findIndex((a) => {
        const sum = p.edges
          .filter((e) => e.from === a.from)
          .reduce((s, e) => s + e.rate, node(a.from).discard ?? 0);
        return Math.abs(sum - 100) > 1e-7;
      });
      if (idx >= 0) {
        const e = p.edges[idx],
          btn = document.createElement("button");
        btn.textContent = "اصلاح سهم خروجی " + node(e.from).name;
        btn.onclick = () => routeForm(e.rework, e.from, e.to, idx);
        $("error").append(" ", btn);
      }
    }
  if (result) {
    const unused = result.stations.filter((s) => !s.input);
    if (unused.length)
      $("error").textContent =
        "ایستگاه‌های بدون جریان · " + unused.map((s) => s.name).join("، ");
  }
  assignStaff();
  staffReport();
  report();
  draw();
  panel();
}
function fit() {
  zoom = Math.max(
    $("viewport").clientWidth && $("viewport").clientWidth < 625 ? 0.68 : 0.15,
    Math.min(
      1,
      ($("viewport").clientWidth || 1050) /
        (Math.max(...nodes().map((n) => n.x)) + 240),
      ($("viewport").clientHeight || 430) /
        (Math.max(...nodes().map((n) => n.y)) + 230),
    ),
  );
  draw();
}
function edgeGeometry(a, b, e, ha = 74, hb = 74) {
  let x = a.x + 100,
    y = a.y + ha,
    X = b.x + 100,
    Y = b.y + hb,
    dx = X - x,
    dy = Y - y;
  let d, tx, ty;
  if (a === b) {
    d = "M" + (x + 38) + " " + (y + ha) + " c50 82 -126 82 -76 0";
    tx = x;
    ty = y + ha + 66;
  } else if (Math.abs(dx) < 205 && Math.abs(dy) > 190) {
    // Keep both legs of a repair loop visible on opposite sides.
    const side = Math.abs(dx) > 95 ? Math.sign(dx) : dy > 0 ? 1 : -1;
    const reach = side * 112;
    if (Math.abs(dx) > 95) {
      if (dy > 0) {
        y += ha;
        X -= 100 * side;
      } else {
        x += 100 * side;
        Y += hb;
      }
      const cx = dy > 0 ? x : X,
        cy = dy > 0 ? Y : y;
      d = `M${x} ${y} Q${cx} ${cy} ${X} ${Y}`;
      tx = (x + 2 * cx + X) / 4;
      ty = (y + 2 * cy + Y) / 4;
    } else {
      x += 100 * side;
      X += 100 * side;
      d = `M${x} ${y} C${x + reach} ${y} ${X + reach} ${Y} ${X} ${Y}`;
      tx = (x + X) / 2 + 0.75 * reach;
      ty = (y + Y) / 2;
    }
  } else {
    const horizontal = Math.abs(dx) > Math.abs(dy) * 0.8;
    const bend = e.rework ? 82 : 0;
    if (horizontal) {
      x += Math.sign(dx) * 100;
      X -= Math.sign(dx) * 100;
    } else {
      y += Math.sign(dy) * ha;
      Y -= Math.sign(dy) * hb;
    }
    const cx = (x + X) / 2 + (horizontal ? 0 : bend),
      cy = (y + Y) / 2 + (horizontal ? bend : 0);
    d = "M" + x + " " + y + " Q" + cx + " " + cy + " " + X + " " + Y;
    tx = (x + 2 * cx + X) / 4;
    ty = (y + 2 * cy + Y) / 4;
  }
  return { d, tx, ty };
}
function draw() {
  $("viewStaff").setAttribute("aria-pressed", !!staff && staffView);
  $("viewStaff").textContent =
    staff && staffView ? "نمای تولید" : "تخصیص روی گراف";
  for (const id of ["connect", "back"])
    $(id).setAttribute("aria-pressed", mode === id);
  $("fit").textContent = fmt(Math.round(100 * zoom)) + "٪";
  const ns = nodes(),
    w = Math.max(...ns.map((n) => n.x)) + 240,
    h = Math.max(...ns.map((n) => n.y)) + 240;
  $("frame").style.cssText =
    "width:" + w * zoom + "px;height:" + h * zoom + "px";
  $("board").style.cssText =
    "width:" + w + "px;height:" + h + "px;transform:scale(" + zoom + ")";
  const topStation = bottleneck();
  const lines = p.edges
    .map((e, i) => {
      const a = node(e.from),
        b = node(e.to),
        color = i === ei ? "#3466eb" : e.rework ? "#da641e" : "#737373";
      const { d, tx, ty } = edgeGeometry(a, b, e);
      return `<g data-edge="${i}"><defs><marker id="arr${i}" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6Z" fill="${color}"/></marker></defs><path d="${d}" stroke="transparent" stroke-width="16" fill="none" style="cursor:pointer"/><path d="${d}" stroke="${color}" stroke-width="1.7" fill="none" stroke-dasharray="${e.rework ? "6 4" : "none"}" marker-end="url(#arr${i})"/><text x="${tx}" y="${ty - 5}" text-anchor="middle" fill="${color}">${fmt(e.rate)}٪</text></g>`;
    })
    .join("");
  $("board").innerHTML =
    '<svg width="100%" height="100%">' +
    lines +
    "</svg>" +
    ns
      .map((o) => {
        const s = result?.stations.find((v) => v.id === o.id);
        const load = s ? peak(s) : 0;
        const hot = shortage
          ? shortage.limiting.includes(o.id)
          : topStation && s === topStation;
        const contents =
          staffView && staff && s
            ? staffNode(o, s)
            : o.types
              ? `<div class="nodeName"><i class="${hot ? "hot" : ""}"></i><b>${esc(o.name)}</b></div>
        <div class="nodeCount">${s ? fmt(s.count) + " از " + fmt(o.types.length) + " فعال" : fmt(o.types.length) + " دستگاه موجود"}</div>
        <div class="meter"><div style="width:${Math.min(load, 100)}%;background:${hot ? "#e98438" : "#18a079"}"></div></div>
        <div class="nodeRatio"><span>${s ? "بار" : "ظرفیت سالم"}</span><b>${s ? fmt(load) + "٪" : fmt(stationCapacity(o))}</b></div>`
              : `<b>${esc(o.name)}</b><small>${shortage && o.id === "end" ? "حداکثر " : ""}${fmt(o.id === "start" ? result?.raw : (shortage?.maximum ?? p.goal))} قطعه</small>`;
        return `<div data-node="${o.id}" class="node ${o.types ? "" : "terminal"} ${[selected, source].includes(o.id) ? "selected" : ""}" style="left:${o.x}px;top:${o.y}px">${contents}${o.discard ? `<span class="discardBadge">دورریز خروجی ${fmt(o.discard)}٪</span>` : ""}</div>`;
      })
      .join("");
  $("hint").textContent = mode
    ? (source ? "مقصد را انتخاب کنید." : "مبدأ را انتخاب کنید.") + " لغو با Esc"
    : "";
}
function stationCapacity(o) {
  return (
    o.types.reduce(
      (v, t) => v + ((p.shift * t.b) / 100 / o.time) * (1 - t.a / 100),
      0,
    ) *
    (1 - (o.discard || 0) / 100)
  );
}
function report() {
  const r = result;
  updatePage();
  decisionReport(r, shortage);
  $("byMachine").setAttribute("aria-pressed", !grouped);
  $("byOp").setAttribute("aria-pressed", grouped);
  if (!r) {
    $("report").innerHTML = "";
    return;
  }
  const cols = grouped
    ? ["ایستگاه", "اپراتور", "α مؤثر ٪", "دوباره‌کاری"]
    : ["دستگاه", "ایستگاه", "سهم ٪", "ظرفیت واحد", "استفاده ٪"];
  cols.push(
    "کسر ماشین",
    grouped ? "تعداد فعال" : "وضعیت",
    "ورودی",
    "خروجی",
    "ضایعات",
  );
  $("report").innerHTML =
    "<table><tr>" +
    cols.map((c) => "<th>" + c + "</th>").join("") +
    "</tr>" +
    (grouped ? r.stations : r.rows)
      .map((x) => {
        const row = grouped
          ? [x.name, x.operators, x.alpha, x.rework]
          : [x.name, x.station, x.share, x.capacity, x.util];
        return (
          "<tr>" +
          row
            .concat([
              x.load.toLocaleString("fa-IR", { maximumFractionDigits: 5 }),
              grouped ? x.count : x.count ? "فعال" : "غیرفعال",
              x.input,
              x.output,
              x.scrap,
            ])
            .map(
              (v) =>
                "<td>" +
                esc(v == null ? "—" : typeof v === "number" ? fmt(v) : v) +
                "</td>",
            )
            .join("") +
          "</tr>"
        );
      })
      .join("") +
    "</table>";
}
function panel() {
  const el = $("panel"),
    o = node(selected),
    e = p.edges[ei],
    s = result?.stations.find((x) => x.id === selected);
  const list = (id) =>
    p.edges
      .map((a, i) =>
        a.from === id
          ? `<button data-index="${i}" class="${a.rework ? "warn" : ""}">${esc(node(a.to).name)} · ${fmt(a.rate)}٪</button>`
          : "",
      )
      .join(" ");
  let html = "";
  if (e) {
    html = `<div class="row"><h2>${e.rework ? "دوباره‌کاری" : "مسیر تولید"}</h2><span>از ${esc(node(e.from).name)} به ${esc(node(e.to).name)} · ${fmt(e.rate)}٪ · ${fmt(result?.flows[ei])} قطعه</span><button class="push" id="editPath">ویرایش سهم</button><button id="remove">حذف مسیر</button></div><div class="row sub">مسیرهای مبدأ ${list(e.from)}</div>`;
  } else if (o?.types) {
    html = `<div class="row inspector"><h2>${esc(o.name)}</h2><small>${fmt(o.time)} دقیقه / قطعه</small><button class="push" id="bulkEdit">ویرایش ایستگاه</button><button id="editNeeds">نیاز اپراتور</button><button id="repairHere">دوباره‌کاری</button><button id="remove">حذف</button></div>
 <div class="strip">${[
   ["ورودی", s?.input],
   ["خروجی", s?.output],
   ["دورریز", s?.scrap],
   [
     "کسر ماشین",
     s?.load?.toLocaleString("fa-IR", { maximumFractionDigits: 4 }),
   ],
   ["دستگاه", s?.count],
   [staff ? "اپراتور" : "برآورد نفر", s?.operators],
 ]
   .map(([k, v]) => `<div><small>${k}</small><b>${fmt(v)}</b></div>`)
   .join("")}</div>
 ${
   staff && staffView
     ? staff.devices
         .filter((d) => d.station === o.id)
         .map((d) => '<p class="note">' + deviceText(d) + "</p>")
         .join("")
     : o.types
         .map(
           (t, i) =>
             `<div class="row typeLine"><b>${esc(t.name)}</b><span>کارایی ${fmt(t.b)}٪</span><span>دورریز ${fmt(t.a)}٪</span><span>ظرفیت سالم ${fmt(((p.shift * t.b) / 100 / o.time) * (1 - t.a / 100))}</span>${s ? "<span>ورودی " + fmt(s.group[i].input) + " · سهم " + fmt(s.group[i].share) + "٪</span>" : ""}<b class="push">${s ? (s.group[i].count ? "فعال" : "غیرفعال") : "موجود"}</b></div>`,
         )
         .join("")
 }
 <div class="row sub"><small>مسیر خروجی</small>${list(o.id) || "مسیر را متصل کنید"}</div>`;
  } else
    html = `<div class="row"><h2>${esc(o?.name || "انتخاب ایستگاه")}</h2>${list(selected)}<button class="push" id="first">＋ ایستگاه</button></div>`;
  if (o?.discard)
    html += `<p class="note">ضایعات ماشین ${fmt(s?.machineScrap)} قطعه · دورریز خروجی ${fmt(o.discard)}٪ از ${fmt(s?.routed)} قطعه، معادل ${fmt(s?.discarded)} قطعه</p>`;
  el.innerHTML = html;
  if ($("editNeeds")) $("editNeeds").onclick = () => serviceForm(o.id);
  if ($("first")) $("first").onclick = () => stationForm();
  if ($("bulkEdit")) $("bulkEdit").onclick = () => stationForm(o);
  if ($("repairHere")) $("repairHere").onclick = () => routeForm(true, o.id);
  if ($("editPath"))
    $("editPath").onclick = () => routeForm(e.rework, e.from, e.to, ei);
  if ($("remove"))
    $("remove").onclick = () => {
      remember();
      if (e) {
        p.edges.splice(ei, 1);
        balanceNormal(e.from);
      } else {
        p.ops = p.ops.filter((v) => v !== o);
        const affected = p.edges.filter((a) => a.to === o.id);
        p.edges = p.edges.filter((a) => a.from !== o.id && a.to !== o.id);
        affected.forEach((a) => balanceNormal(a.from));
      }
      selected = "";
      ei = -1;
      render();
    };
  el.querySelectorAll("[data-op]").forEach(
    (b) => (b.onclick = () => select(b.dataset.op)),
  );
  el.querySelectorAll("[data-index]").forEach(
    (b) => (b.onclick = () => select("", +b.dataset.index)),
  );
}
$("addOp").onclick = () => stationForm();
$("add").onclick = () =>
  stationForm(node(selected)?.types ? node(selected) : p.ops[0], true);
$("solve").onclick = () => {
  render();
  if (!result && $("error").textContent)
    $("error").scrollIntoView?.({ block: "nearest" });
  if (page === "results") {
    $("solve").textContent = result ? "محاسبه شد" : "بررسی ورودی‌ها";
    setTimeout(() => ($("solve").textContent = "بهینه‌سازی"), 1400);
    return;
  }
  if (page === "team") {
    $("staffStatus").textContent = staffMessage;
    return;
  }
  if (result)
    $("hint").textContent =
      "جواب بهینه تأیید شد · " +
      fmt(result.count) +
      " دستگاه برای " +
      fmt(p.goal) +
      " قطعه سالم";
};
$("back").onclick = () =>
  routeForm(true, node(selected)?.types ? selected : p.ops[0].id);
$("connect").onclick = () => {
  mode = mode ? "" : "connect";
  source = "";
  draw();
};
$("byOp").onclick = () => {
  grouped = true;
  report();
};
$("byMachine").onclick = () => {
  grouped = false;
  report();
};
$("fit").onclick = () => {
  fit();
  $("viewport").scrollLeft = 0;
  $("viewport").scrollTop = 0;
};
window.addEventListener("resize", () => {
  if (page !== "results") fit();
});
$("expand").onclick = () => {
  const expanded = $("mapArea").classList.toggle("expanded");
  document.body.classList.toggle("expandedMap", expanded);
  $("expand").textContent = expanded ? "خروج" : "⛶";
  fit();
};
$("minus").onclick = () => {
  zoom = Math.max(0.15, zoom - 0.1);
  draw();
};
$("plus").onclick = () => {
  zoom = Math.min(2, zoom + 0.1);
  draw();
};
document.onkeydown = (e) => {
  if (e.key === "Escape") {
    menu.open = false;
    if (!$("builder").open && $("mapArea").classList.contains("expanded"))
      $("expand").click();
  }
  if (e.key === "Escape" && !$("builder").open) select();
};
$("board").onpointerdown = (ev) => {
  if (ev.target.closest(".alloc")?.scrollHeight > 61 && !mode) {
    selected = ev.target.closest("[data-node]").dataset.node;
    ei = -1;
    panel();
    return;
  }
  const id = ev.target.closest("[data-node]")?.dataset.node;
  if (!id) {
    const g = ev.target.closest("[data-edge]");
    if (g) select("", +g.dataset.edge);
    return;
  }
  if (mode) {
    if (!source) {
      if (id !== "end") {
        source = id;
        draw();
      }
      return;
    }
    if (id === "start" || (source === "start" && id === "end")) return;
    const i = p.edges.findIndex((a) => a.from === source && a.to === id);
    routeForm(i >= 0 ? !!p.edges[i].rework : false, source, id, i);
    return;
  }
  const n = node(id);
  drag = { n, x: n.x, y: n.y, px: ev.clientX, py: ev.clientY };
  $("board").setPointerCapture?.(ev.pointerId);
};
$("board").onpointermove = (ev) => {
  if (!drag) return;
  const d = drag,
    dx = ev.clientX - d.px,
    dy = ev.clientY - d.py;
  if (!d.moved) {
    if (Math.abs(dx) + Math.abs(dy) < 4) return;
    remember();
    d.moved = true;
  }
  d.n.x = Math.max(6, d.x + dx / zoom);
  d.n.y = Math.max(6, d.y + dy / zoom);
  draw();
};
$("board").onpointerup = $("board").onpointercancel = () => {
  if (drag) {
    if (drag.moved) window.savePlan?.(p);
    const id = drag.n.id;
    drag = null;
    select(id);
  }
};
function change(q) {
  if (page !== "line") navigate("line");
  staffView = !!q.workers;
  p = physicalPlan(q);
  selected = p.ops[0]?.id || "";
  ei = -1;
  mode = source = "";
  render();
  fit();
}
$("undo").onclick = () => {
  if (historyList.length) change(JSON.parse(historyList.pop()));
};
$("millDemo").onclick = () => forkProject(threeMills(), "سه فرز");
$("projects").onclick = projectManager;
$("sample").onclick = () => forkProject(example(), "ماشین‌های موازی");
$("annual").onclick = () => forkProject(annualExample(), "تولید سالانه");
$("book").onclick = () => forkProject(example(true), "حلقهٔ دوباره‌کاری");
$("blank").onclick = () =>
  stationForm(undefined, false, {
    ...example(),
    goal: p.goal,
    shift: p.shift,
    annual: p.annual,
    workers: p.workers,
    payMode: p.payMode,
    ops: [],
    edges: [],
  });
$("save").onclick = () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(p, null, 2)], { type: "application/json" }),
  );
  link.download = "tarh.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
};
$("load").onclick = () => $("file").click();
$("file").onchange = async (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text()),
      next = migrate(data);
    await createProject({
      ...next,
      title: next.title || file.name.replace(/\.json$/i, ""),
    });
    if (data.machines)
      $("hint").textContent =
        "دستگاه‌های ثبت‌شده به فهرست ایستگاه‌ها منتقل شدند.";
  } catch (err) {
    alert("خطا در خواندن طرح · " + err.message);
  }
  ev.target.value = "";
};
let playback, scenario, simulation, simPlan;
render();
navigate(location.hash === "#team" ? "team" : "line");
fit();
$("solve").disabled = true;
(async () => {
  if (!window.binary) return Module({ locateFile: () => "vendor/highs.wasm" });
  const compiled = await WebAssembly.compile(window.binary);
  return Module({
    instantiateWasm: (imports, ready) =>
      ready(new WebAssembly.Instance(compiled, imports)),
  });
})()
  .then((h) => {
    highs = h;
    $("solve").disabled = false;
    render();
  })
  .catch((err) => {
    $("error").textContent =
      "بارگذاری حل‌گر انجام نشد. فایل کامل tarh.html را باز کنید.";
    console.error(err);
  });

function simulationRoster(open = false) {
  const btn = $("simRoster"),
    details = $("simDetails");
  btn.setAttribute("aria-expanded", String(open));
  btn.innerHTML = staff
    ? fmt(staff.count) +
      " نفر · " +
      fmt(result.count) +
      " دستگاه<span>" +
      (open ? "بستن ↑" : "اطلاعات اپراتورها ↓") +
      "</span>"
    : "تخصیص ناقص<span>تکمیل تخصیص ←</span>";
  details.hidden = !open;
  details.innerHTML = "";
  if (!open || !staff) return;
  const rows = staff.people.flatMap((w, i) => {
    if (!w.station) return [];
    const jobs = staff.devices.flatMap((d) =>
      d.assignments
        .filter((a) => a.person === i)
        .map(
          (a) =>
            esc(d.name) +
            " · " +
            fmt(a.minutes) +
            " دقیقه" +
            (staff.mode === "machine"
              ? " · " + fmt(a.rate) + " تومان در ساعت"
              : ""),
        ),
    );
    return [
      "<tr>" +
        [
          esc(w.name),
          esc(node(w.station).name),
          esc(p.workers[i].skills.join("، ") || "—"),
          jobs.join("<br>"),
          fmt(w.cost),
          fmt(w.pay),
        ]
          .map((v) => "<td>" + v + "</td>")
          .join("") +
        "</tr>",
    ];
  });
  details.innerHTML = rows.length
    ? "<table><thead><tr><th>اپراتور</th><th>ایستگاه</th><th>مهارت‌ها</th><th>دستگاه و زمان تخصیص</th><th>نرخ فرد (تومان در ساعت)</th><th>مزد برنامه (تومان)</th></tr></thead><tbody>" +
      rows.join("") +
      "</tbody></table>"
    : "همهٔ دستگاه‌ها خودکارند.";
  const edit = document.createElement("button");
  edit.textContent = "ویرایش اطلاعات اپراتورها";
  edit.onclick = () => navigate("team");
  details.append(edit);
}
$("simRoster").onclick = () =>
  staff ? simulationRoster($("simDetails").hidden) : navigate("team");
function simPlayLabel(playing) {
  $("simPlay").innerHTML =
    icon(playing ? "M8 5v14M16 5v14" : "M6 4l13 8-13 8Z") +
    (playing ? "مکث" : "پخش");
}
function stopPlayback() {
  clearInterval(playback);
  playback = null;
  simPlayLabel(false);
}
function prepareSimulation() {
  stopPlayback();
  const key = modelSignature();
  const saved = savedRun();
  const match = saved?.signature === key;
  const last =
    key === simPlan && simulation
      ? { scenario, time: simulation.time, speed: $("simSpeed").value }
      : match
        ? saved
        : null;
  if (key !== simPlan || !simulation) {
    $("simRaw").value =
      last?.scenario.raw ??
      (result ? Math.max(1, Math.ceil(result.raw - 1e-9)) : "");
    $("simSpeed").value = last?.speed ?? "detail";
  }
  simPlan = key;
  simulationRoster();
  $("simSuggested").disabled = !result;
  $("simSuggested").title = result
    ? "بازگشت به پیشنهاد مدل · " +
      fmt(Math.max(1, Math.ceil(result.raw - 1e-9))) +
      " قطعه"
    : "ورودی پیشنهادی موجود نیست";
  $("simTotal").textContent = "از " + fmt(p.shift) + " دقیقه";
  resetSimulation(last?.time || 0, last?.scenario.seed);
}
function simError(err) {
  stopPlayback();
  simulation = null;
  $("simOutput").hidden = true;
  $("simSeek").value = 0;
  $("simSeek").style.setProperty("--played", "0%");
  $("simSeek").setAttribute("aria-valuetext", "۰ دقیقه");
  $("simNow").textContent = "۰";
  $("simNote").textContent = err.message;
  $("simNote").className = "warn";
  for (const k of ["simPlay", "simEnd", "simSeek"]) $(k).disabled = true;
}
function resetSimulation(resume = 0, seed = randomRunSeed()) {
  stopPlayback();
  try {
    if (!result)
      throw Error(
        shortage
          ? "شبیه‌سازی تا رفع کسری ظرفیت متوقف است."
          : "ابتدا مسیر و داده‌های خط تولید را تکمیل کنید.",
      );
    if (!staff)
      throw Error(
        "برای اجرای شبیه‌سازی، تخصیص اپراتورها را تکمیل کنید. " + staffMessage,
      );
    scenario = { seed, raw: $("simRaw").valueAsNumber };
    simulation = simulateLine(p, result, staff, scenario);
    $("simOutput").hidden = false;
    $("simNote").className = "";
    $("simNote").textContent = "";
    for (const k of ["simPlay", "simEnd", "simSeek"]) $(k).disabled = false;
    buildMotionGraph(simulation);
    showSimulation(typeof resume === "number" ? Math.min(resume, p.shift) : 0);
  } catch (e) {
    simError(e);
  }
}
function showSimulation(t) {
  try {
    if (t < simulation.time)
      simulation = simulateLine(p, result, staff, scenario);
    const s = simulation.advance(t);
    if (t >= p.shift) stopPlayback();
    if (!playback) saveSimPosition();
    $("simNow").textContent = fmt(t);
    $("simSeek").style.setProperty("--played", (100 * t) / p.shift + "%");
    $("simSeek").setAttribute(
      "aria-valuetext",
      fmt(t) + " از " + fmt(p.shift) + " دقیقه",
    );
    $("simSeek").value = (1000 * t) / p.shift;
    updateMotionGraph(s);
    if (playback && t < p.shift && performance.now() - motion.lastReport < 140)
      return;
    motion.lastReport = performance.now();
    const stats = [
      ["محصول سالم", s.good, "هدف " + fmt(p.goal), 0],
      ["دورریز", s.scrap, "قطعه", 1],
      ["دوباره‌کاری", s.rework, "ارسال", 2],
      ["در جریان ساخت", s.wip, "قطعه", 4],
    ];
    $("simStats").innerHTML = stats
      .map(
        ([label, n, unit, i]) =>
          '<div class="card"><small>' +
          marks[i] +
          label +
          "</small><div><b>" +
          fmt(n) +
          "</b><span>" +
          unit +
          "</span></div></div>",
      )
      .join("");
    $("simLoss").textContent =
      "دورریز ماشین " +
      fmt(s.scrap - s.discard) +
      " · دورریز مسیر " +
      fmt(s.discard);
    const bar = (minutes) => {
      const v = t ? Math.min(100, (100 * minutes) / t) : 0;
      return (
        '<div class="simBar"><i style="width:' +
        v +
        '%"></i></div>' +
        fmt(v) +
        "٪"
      );
    };
    const rows = (id, data) => {
      $(id).innerHTML = data
        .map(
          (cols) =>
            "<tr>" + cols.map((c) => "<td>" + c + "</td>").join("") + "</tr>",
        )
        .join("");
    };
    const status = (text, color = "") =>
      '<span class="simDot ' + color + '">' + esc(text) + "</span>";
    $("simProgress").textContent =
      fmt((s.good / p.goal) * 100) +
      "٪ هدف · " +
      fmt(s.machines.filter((m) => m.operator).length) +
      " نفر در حال خدمت";
    rows(
      "simMachines",
      s.machines.map((m) => [
        esc(node(m.station).name) + "<small>" + esc(m.name) + "</small>",
        m.operator
          ? status(m.operator.worker.name, "serving")
          : m.end !== Infinity
            ? status("پردازش", "active")
            : m.waiting !== Infinity
              ? status("انتظار اپراتور", "waiting")
              : status(t === p.shift ? "پایان دوره" : "آزاد"),
        fmt(m.queue),
        fmt(m.done),
        fmt(m.scrap),
        fmt(m.wait),
        bar(m.busy),
      ]),
    );
    if (!$("simLabor").hidden) {
      $("simPay").textContent =
        "مزد تا این لحظه " +
        fmt(s.cost) +
        " تومان · برنامهٔ کل دوره " +
        fmt(staff.cost);
      rows(
        "simWorkers",
        s.people
          .filter((w) => w.station)
          .map((w) => [
            esc(w.name),
            w.station ? esc(node(w.station).name) : "—",
            w.current
              ? status(w.current.name, "serving")
              : status(w.station ? "آزاد" : "بدون تخصیص"),
            fmt(w.minutes),
            fmt(w.pay),
            bar(w.minutes),
          ]),
      );
    }
  } catch (e) {
    simError(e);
  }
}
for (const [id, path] of Object.entries({
  simSuggested: "M3 11a9 9 0 1 1 2.3 7M3 4v7h7",
  simReset: "M5 5v14M19 5 8 12l11 7Z",
  simEnd: "M19 5v14M5 5l11 7-11 7Z",
}))
  $(id).innerHTML = icon(path);
$("simSuggested").onclick = () => {
  $("simRaw").value = Math.max(1, Math.ceil(result.raw - 1e-9));
  resetSimulation();
};
$("simRaw").onchange = () => resetSimulation();
$("simSpeed").onchange = saveSimPosition;
$("simReset").onclick = () => resetSimulation();
$("simEnd").onclick = () => showSimulation(p.shift);
$("simSeek").oninput = () => {
  stopPlayback();
  showSimulation(p.shift * ($("simSeek").value / 1000));
};
$("simPlay").onclick = () => {
  if (playback) {
    stopPlayback();
    showSimulation(simulation.time);
    return;
  }
  if (simulation.time >= p.shift) resetSimulation();
  if (!simulation) return;
  simPlayLabel(true);
  let last = performance.now();
  playback = setInterval(() => {
    const now = performance.now(),
      speed = $("simSpeed").value;
    showSimulation(
      Math.min(
        p.shift,
        simulation.time +
          ((now - last) / 1000) *
            (speed === "detail"
              ? 0.5
              : speed === "slow"
                ? 2
                : p.shift / Number(speed)),
      ),
    );
    last = now;
  }, 32);
};

// Live simulation uses the editor's positions and edge curves. Only expand
// vertical space when the station needs extra physical machine rows.
let motion;
function buildMotionGraph(s) {
  const layout = new Map(),
    slots = [],
    crew = [],
    board = $("motionBoard");
  let stretch = 1;
  for (const o of nodes()) {
    const ms = s.machines.filter((m) => m.station === o.id);
    const workers = s.people.flatMap((w, i) => (w.station === o.id ? [i] : []));
    const height = Math.max(
      148,
      40 + ms.length * 43 + Math.ceil(workers.length / 2) * 30,
    );
    stretch = Math.max(stretch, height / 148);
    layout.set(o.id, { ...o, ms, workers, height });
  }
  const ns = Array.from(layout.values());
  const x0 = Math.min(...ns.map((o) => o.x)),
    y0 = Math.min(...ns.map((o) => o.y));
  for (const o of ns) {
    o.x = o.x - x0 + 28;
    o.y = (o.y - y0) * stretch + 22;
  }
  const edges = p.edges.map((e) => {
    const a = layout.get(e.from),
      b = layout.get(e.to);
    return {
      ...edgeGeometry(a, b, e, a.height / 2, b.height / 2),
      e,
      dots: [],
    };
  });
  const width = Math.max(
      ...ns.map((o) => o.x + 228),
      ...edges.map((e) => e.tx + 40),
    ),
    height = Math.max(
      ...ns.map((o) => o.y + o.height + 24),
      ...edges.map((e) => e.ty + 24),
    );
  board.style.width = width + "px";
  board.style.height = height + "px";
  board.innerHTML =
    '<svg width="100%" height="100%">' +
    edges
      .map(({ d, e, tx, ty }, i) => {
        const color = e.rework ? "#d9681f" : "#85928f";
        return `<defs><marker id="moveArrow${i}" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6Z" fill="${color}"/></marker></defs><path d="${d}" stroke="${color}" stroke-width="1.8" fill="none" stroke-dasharray="${e.rework ? "6 4" : "none"}" marker-end="url(#moveArrow${i})"/><text id="passed${i}" x="${tx}" y="${ty - 12}" text-anchor="middle" fill="${e.rework ? "#b35619" : "#465952"}">۰</text>`;
      })
      .join("") +
    "</svg>" +
    ns
      .map((o) => {
        const rows = o.ms
          .map((m, i) => {
            slots[m.index] = 39 + 43 * i;
            return `<div class="motionMachine" id="unit${m.index}" title="${esc(m.name)}"><b>${esc(m.name.replace(/ \(دستگاه (.+)\)$/, " · $1"))}</b><small></small><i></i></div>`;
          })
          .join("");
        const labels = o.workers
          .map((id, j) => {
            crew.push({
              id,
              homeX: 9 + 92 * (j % 2),
              homeY: 38 + 43 * o.ms.length + 30 * Math.floor(j / 2),
            });
            const name = s.people[id].name;
            return `<span class="motionWorker" id="agent${id}" title="${esc(name)}">${marks[5]}<b>${esc(name.split(" ")[0])}</b></span>`;
          })
          .join("");
        return `<div dir="rtl" class="motionStation ${o.types ? "" : "endpoint"}" style="left:${o.x}px;top:${o.y}px;height:${o.height}px"><div><strong title="${esc(o.name)}">${esc(o.name)}</strong><span id="queue${o.id}"></span></div>${rows}${labels}</div>`;
      })
      .join("");
  for (const o of ns) o.counter = $("queue" + o.id);
  for (const a of crew) a.el = $("agent" + a.id);
  edges.forEach((edge, i) => (edge.label = $("passed" + i)));
  motion = {
    width,
    height,
    ns,
    slots,
    crew,
    edges,
    lastReport: -Infinity,
    units: s.machines.map((m) => $("unit" + m.index)),
  };
  const picker = $("motionStation");
  picker.innerHTML = ns
    .map((o) => '<option value="' + o.id + '">' + esc(o.name) + "</option>")
    .join("");
  picker.value = ns.find((o) => o.ms.length)?.id || "start";
  sizeMotion();
}
function centerMotion() {
  const o = motion.ns.find((n) => n.id === $("motionStation").value);
  if (!o) return;
  const viewport = $("motionViewport");
  viewport.scrollLeft = (o.x + 100) * motion.scale - viewport.clientWidth / 2;
  viewport.scrollTop =
    (o.y + Math.min(o.height / 2, 115)) * motion.scale -
    viewport.clientHeight / 2;
}
$("motionStation").onchange = () => sizeMotion(Math.max(0.92, motion.scale));
function sizeMotion(scale, overview = false) {
  if (!motion) return;
  const viewport = $("motionViewport");
  let z = scale
    ? Math.min(2.5, Math.max(0.15, scale))
    : Math.min(
        1.15,
        viewport.clientWidth / motion.width || 1,
        500 / motion.height,
      );
  if (!overview && !scale && viewport.clientWidth < 760) z = Math.max(0.92, z);
  motion.scale = z;
  $("motionFrame").style.cssText =
    "width:" + motion.width * z + "px;height:" + motion.height * z + "px";
  $("motionBoard").style.transform = "scale(" + z + ")";
  if (viewport.clientWidth < 760 && !overview) centerMotion();
  $("motionFit").textContent = "نمای کامل · " + fmt(Math.round(z * 100)) + "٪";
}
$("motionPlus").onclick = () => sizeMotion(motion.scale * 1.25);
$("motionMinus").onclick = () => sizeMotion(motion.scale / 1.25);
$("motionFit").onclick = () => sizeMotion(undefined, true);
window.addEventListener("resize", () => {
  if (page === "sim") sizeMotion();
});
function updateMotionGraph(s) {
  const { ns, slots, crew, units, edges } = motion;
  const set = (el, text) => {
    if (el.textContent !== text) el.textContent = text;
  };
  for (const o of ns) {
    set(
      o.counter,
      o.types
        ? "صف " + fmt(o.ms.reduce((n, m) => n + s.machines[m.index].queue, 0))
        : o.id === "start"
          ? fmt(s.released) + " از " + fmt(s.raw) + " وارد شد"
          : fmt(s.good) + " قطعه",
    );
  }
  for (const m of s.machines) {
    const el = units[m.index],
      running = m.end !== Infinity;
    const mode = m.operator
      ? "دستی"
      : running
        ? "خودکار"
        : m.waiting !== Infinity
          ? "انتظار"
          : "آزاد";
    set(el.children[1], mode + " · " + fmt(m.done));
    el.dataset.mode = mode;
    el.lastElementChild.style.transform =
      "scaleX(" + (running ? (s.time - m.start) / m.cycle : 0) + ")";
  }
  for (const a of crew) {
    const w = s.people[a.id],
      active = !!w.current;
    const dest = active ? w.current.index : w.lastMachine;
    const from = active ? w.previousMachine : w.lastMachine;
    const age = s.time - w.lastService;
    const manual = dest == null ? 0 : s.machines[dest].manual;
    // Resume from the exact position reached during the previous idle interval.
    const phase =
      dest == null
        ? 1
        : Math.min(
            1,
            Math.max(
              0,
              active
                ? age / Math.min(0.32, manual * 0.7)
                : (age - manual - 0.6) / 0.55,
            ),
          );
    const k = phase * phase * (3 - 2 * phase);
    const idle = active
      ? Math.min(
          1,
          Math.max(0, (w.lastService - w.previousRelease - 0.6) / 0.55),
        )
      : 0;
    const back = idle * idle * (3 - 2 * idle);
    const x0 = from == null ? a.homeX : 10 + (a.homeX - 10) * back,
      y0 =
        from == null ? a.homeY : slots[from] + (a.homeY - slots[from]) * back;
    const x1 = active ? 10 : a.homeX,
      y1 = active ? slots[dest] : a.homeY;
    a.el.style.transform =
      "translate(" +
      (x0 + (x1 - x0) * k) +
      "px," +
      (y0 + (y1 - y0) * k) +
      "px)";
    a.el.classList.toggle("on", active);
  }
  const duration =
    $("simSpeed").value === "detail"
      ? 0.75
      : $("simSpeed").value === "slow"
        ? 1.25
        : Math.max(0.75, (p.shift / Number($("simSpeed").value)) * 0.48);
  edges.forEach((edge, i) => {
    const trace = s.transfers[i];
    set(edge.label, fmt(trace.count));
    let n = 0;
    for (const at of trace.recent) {
      const pos = (s.time - at) / duration;
      if (pos >= 1 || s.time === p.shift) continue;
      let dot = edge.dots[n++];
      if (!dot) {
        dot = document.createElement("i");
        dot.className = "motionPart" + (edge.e.rework ? " repair" : "");
        dot.style.offsetPath = 'path("' + edge.d + '")';
        $("motionBoard").appendChild(dot);
        edge.dots.push(dot);
      }
      dot.hidden = false;
      dot.style.offsetDistance = 100 * pos + "%";
      dot.style.marginTop = -5 * ((n - 1) % 3) + "px";
    }
    for (; n < edge.dots.length; n++) edge.dots[n].hidden = true;
  });
}
