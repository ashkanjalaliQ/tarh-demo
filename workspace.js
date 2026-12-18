// File builds keep projects in this browser. The localhost build uses storage.js.
const memoryFallback = new Map();
function readLocal(key) {
  try {
    return memoryFallback.get(key) ?? localStorage.getItem(key);
  } catch {
    return memoryFallback.get(key);
  }
}
function writeLocal(key, value) {
  try {
    localStorage.setItem(key, value);
    memoryFallback.delete(key);
    return true;
  } catch {
    memoryFallback.set(key, value);
    return false;
  }
}
if (location.protocol === "file:" || location.hostname.endsWith(".github.io")) {
  const prefix = "madar.library." + location.pathname;
  const library = JSON.parse(readLocal(prefix) || "{}");
  window.projectId = library[readLocal(prefix + ".active")]
    ? readLocal(prefix + ".active")
    : "main";
  window.savedPlan = library[window.projectId]?.data;
  function storeProject(id, plan) {
    library[id] = {
      data: JSON.parse(JSON.stringify(plan)),
      updated: Date.now(),
    };
    const ok = writeLocal(prefix, JSON.stringify(library));
    document.getElementById("saveState").textContent = ok
      ? "ذخیره در مرورگر"
      : "ذخیره موقت · خروجی JSON بگیرید";
  }
  window.savePlan = (plan) => storeProject(window.projectId, plan);
  window.projectLibrary = {
    list: () =>
      Object.entries(library).map(([id, { data, updated }]) => ({
        id,
        title: data.title || "طرح تولید",
        count: data.ops.length,
        updated,
      })),
    create(plan) {
      const id = uid();
      storeProject(id, plan);
      return id;
    },
    open(id, next) {
      saveSimPosition();
      window.projectId = id;
      writeLocal(prefix + ".active", id);
      historyList.length = 0;
      simPlan = null;
      scenario = null;
      simulation = null;
      change(JSON.parse(JSON.stringify(library[id].data)));
      navigate(next || "line");
    },
  };
}
async function createProject(plan, next = "line") {
  plan = physicalPlan(plan);
  validate(plan);
  const id = await window.projectLibrary.create(plan);
  await window.projectLibrary.open(id, next);
}
function forkProject(plan, title, next) {
  if (!plan.title) plan.title = title;
  createProject(plan, next).catch((err) => alert(err.message));
}
async function projectManager() {
  const box = document.createElement("dialog");
  box.className = "library";
  box.innerHTML =
    '<div class="row"><h2>پروژه‌ها</h2><button class="push" aria-label="بستن">×</button></div><div class="row projectActions"><button class="primary">＋ طرح جدید</button><button>کپی پروژهٔ جاری</button><button>تغییر نام پروژهٔ جاری</button></div><div class="projectList"></div><small role="alert"></small>';
  document.body.append(box);
  box.onclose = () => box.remove();
  const [close, add, copy, rename] = box.querySelectorAll("button");
  close.onclick = () => box.close();
  add.onclick = () => {
    box.close();
    $("blank").click();
  };
  copy.onclick = () => {
    box.close();
    projectNameForm(true);
  };
  rename.onclick = () => {
    box.close();
    projectNameForm(false);
  };
  const fail = (err) => (box.querySelector("small").textContent = err.message);
  box.showModal();
  try {
    for (const entry of await window.projectLibrary.list()) {
      const item = document.createElement("button");
      const current = entry.id === window.projectId;
      item.innerHTML =
        "<b>" +
        esc(entry.title) +
        "</b><small>" +
        fmt(entry.count) +
        " ایستگاه · " +
        new Date(entry.updated).toLocaleString("fa-IR") +
        "</small><span>" +
        (current ? "جاری" : "باز کردن ←") +
        "</span>";
      item.disabled = current;
      item.onclick = async () => {
        try {
          saveSimPosition();
          await window.projectLibrary.open(entry.id);
          box.close();
        } catch (err) {
          fail(err);
        }
      };
      box.querySelector(".projectList").append(item);
    }
  } catch (err) {
    fail(err);
  }
}
function projectNameForm(copy) {
  const action = copy ? "ساخت کپی" : "تغییر نام";
  showBuilder(
    action,
    '<label>نام پروژه<input id="projectTitle" required value="' +
      esc(titlesByPlan() + (copy ? " · کپی" : "")) +
      '"></label>',
    action,
    () => {
      p.title = readName("projectTitle");
      return [selected];
    },
    copy ? p : null,
  );
}
function simKey() {
  return "madar.run." + location.pathname + "." + (window.projectId || "main");
}
function modelSignature() {
  return (
    "physical-1:" +
    JSON.stringify(p, (key, v) =>
      ["x", "y", "title"].includes(key) ? undefined : v,
    )
  );
}
function randomRunSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}
function savedRun() {
  try {
    const saved = JSON.parse(readLocal(simKey()) || "null");
    if (saved?.scenario?.arrival === "uniform") {
      saved.time = 0;
      saved.scenario.seed = randomRunSeed();
      delete saved.scenario.arrival;
      writeLocal(simKey(), JSON.stringify(saved));
    }
    return saved;
  } catch {
    return null;
  }
}
function saveSimPosition() {
  if (!simulation || !scenario || !simPlan || simPlan !== modelSignature())
    return;
  writeLocal(
    simKey(),
    JSON.stringify({
      signature: simPlan,
      scenario,
      time: simulation.time,
      speed: $("simSpeed").value,
    }),
  );
}
window.addEventListener("pagehide", saveSimPosition);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) saveSimPosition();
});

// Compare the entire horizon without advancing the user's live playback.
let lastAnalysis;
function analysisReport() {
  const el = $("analysisPanel");
  el.innerHTML =
    '<div class="heading row"><h2>برنامه و عملکرد پایان دوره</h2><button class="push">تنظیم شبیه‌سازی</button></div><div class="comparison"></div>';
  el.querySelector("button").onclick = () => navigate("sim");
  const body = el.lastElementChild;
  if (!result || !staff) {
    body.textContent = !result
      ? shortage
        ? "برای مقایسه، کسری ظرفیت را رفع کنید."
        : "برای مقایسه، ابتدا خط تولید را کامل کنید."
      : staffMessage;
    const btn = el.querySelector("button");
    btn.textContent = result ? "تکمیل تخصیص" : "خط تولید";
    btn.onclick = () => navigate(result ? "team" : "line");
    return;
  }
  const saved = savedRun();
  const signature = modelSignature();
  const cfg =
    saved?.signature === signature
      ? saved.scenario
      : {
          seed: randomRunSeed(),
          raw: Math.max(1, Math.ceil(result.raw - 1e-9)),
        };
  if (saved?.signature !== signature)
    writeLocal(
      simKey(),
      JSON.stringify({ signature, scenario: cfg, time: 0, speed: "detail" }),
    );
  try {
    const analysisKey = JSON.stringify(cfg);
    if (lastAnalysis?.result !== result || lastAnalysis.key !== analysisKey) {
      lastAnalysis = {
        result,
        key: analysisKey,
        run: simulateLine(p, result, staff, cfg).advance(p.shift),
      };
    }
    const run = lastAnalysis.run;
    const metrics = [
      ["محصول سالم", p.goal, run.good],
      ["ورودی خام", result.raw, run.raw],
      ["دورریز", result.scrap, run.scrap],
      ["دوباره‌کاری", result.rework, run.rework],
      ["مزد دوره (تومان)", staff.cost, run.cost],
    ];
    const delta = (v) =>
      (v > 0.005 ? "+" : "") + fmt(Math.abs(v) < 0.005 ? 0 : v);
    const chart = metrics
      .map(([label, plan, actual]) => {
        const width = (n) => (100 * n) / Math.max(plan, actual, 1e-10);
        return (
          '<div class="metricPair"><b>' +
          label +
          "</b><div><span>مدل " +
          fmt(plan) +
          "</span><span>اجرا " +
          fmt(actual) +
          '</span></div><i style="width:' +
          width(plan) +
          '%"></i><i style="width:' +
          width(actual) +
          '%"></i><small>اختلاف <bdi dir="ltr">' +
          delta(actual - plan) +
          "</bdi></small></div>"
        );
      })
      .join("");
    const stations = result.stations
      .filter((o) => o.count)
      .map((o) => {
        const machines = run.machines.filter((m) => m.station === o.id);
        const sum = (k) => machines.reduce((n, m) => n + m[k], 0);
        const ratio = (k) => (100 * sum(k)) / (machines.length * p.shift);
        return {
          name: o.name,
          load: peak(o),
          busy: ratio("busy"),
          queue: ratio("queuedBusy"),
          wait: ratio("wait"),
          gap: ratio("gap"),
          waitMin: sum("wait"),
          gapMin: sum("gap"),
        };
      });
    const strongest = (key, condition) =>
      stations.filter(condition).sort((a, b) => b[key] - a[key])[0];
    const cap = strongest("busy", (o) => o.busy >= 95 && o.queue >= 5);
    const labor = strongest("wait", (o) => o.waitMin > 0.001);
    const supply = strongest("gap", (o) => o.gapMin > 0.001);
    const signal = (title, o, detail) =>
      "<div><small>" +
      title +
      "</small><b>" +
      (o ? esc(o.name) : "مشاهده نشد") +
      "</b><span>" +
      (o ? detail(o) : "—") +
      "</span></div>";
    body.innerHTML =
      '<div class="row runTitle"><b>' +
      (run.good >= p.goal
        ? "هدف محقق شد"
        : fmt(p.goal - run.good) + " قطعه تا هدف") +
      "</b><span>موجودی پایان دوره " +
      fmt(run.wip) +
      ' قطعه</span></div><div class="compareGrid">' +
      chart +
      '</div><h3>نشانه‌های گلوگاه در این اجرا</h3><div class="signals">' +
      signal(
        "فشار ظرفیت ماشین",
        cap,
        (o) => fmt(o.busy) + "٪ اشتغال · " + fmt(o.queue) + "٪ زمان دوره با صف",
      ) +
      signal(
        "بیشترین انتظار اپراتور",
        labor,
        (o) => fmt(o.waitMin) + " دقیقه‌دستگاه · " + fmt(o.wait) + "٪",
      ) +
      signal(
        "بیشترین انتظار قطعه",
        supply,
        (o) => fmt(o.gapMin) + " دقیقه‌دستگاه · " + fmt(o.gap) + "٪",
      ) +
      "</div>" +
      "<details><summary>جزئیات ایستگاه‌ها و روش تشخیص</summary><p>این گزارش یک اجرای تصادفی است. فشار ظرفیت را وقتی علامت می‌زنیم که میانگین اشتغال دستگاه‌های ایستگاه حداقل ۹۵٪ باشد و حداقل ۵٪ زمان دوره در حال کار با صف باشند. انتظار اپراتور یعنی قطعه آماده است اما فرد تخصیص‌یافته آزاد نیست. انتظار قطعه فقط فاصلهٔ بیکاری بین دو کار است. این شاخص می‌تواند از نرخ ورود یا توزیع بار هم اثر بگیرد. رتبه‌بندی براساس سهم زمان از کل زمان دستگاه‌هاست و به‌تنهایی نیاز به خرید ماشین یا استخدام را ثابت نمی‌کند.</p>" +
      "<table><tr><th>ایستگاه</th><th>بیشترین بار مدل ٪</th><th>اشتغال اجرا ٪</th><th>کار با صف ٪</th><th>انتظار اپراتور ٪</th><th>انتظار قطعه ٪</th></tr>" +
      stations
        .map(
          (o) =>
            "<tr><td>" +
            esc(o.name) +
            "</td>" +
            [o.load, o.busy, o.queue, o.wait, o.gap]
              .map((v) => "<td>" + fmt(v) + "</td>")
              .join("") +
            "</tr>",
        )
        .join("") +
      "</table></details>";
  } catch (error) {
    body.textContent = error.message;
  }
}

// Keep real tables (and unchanged CSV cell contents) while labeling stacked mobile rows.
function labelTables(container) {
  for (const table of container.querySelectorAll("table")) {
    const headers = Array.from(
      table.querySelectorAll("th"),
      (c) => c.textContent,
    );
    if (!headers.length) continue;
    for (const tr of table.rows) {
      if (tr.cells[0]?.tagName === "TH") {
        tr.classList.add("headRow");
        continue;
      }
      for (const c of tr.cells) c.dataset.caption = headers[c.cellIndex] || "";
    }
  }
}
const tableObserver = new MutationObserver((records) => {
  const changed = new Set();
  for (const r of records) {
    if (r.target.nodeType !== 1) continue;
    if (r.target.closest("table"))
      changed.add(r.target.closest("table").parentElement);
    else if (
      [...r.addedNodes].some(
        (n) =>
          n.nodeType === 1 && (n.matches("table") || n.querySelector("table")),
      )
    )
      changed.add(r.target);
  }
  for (const root of changed) labelTables(root);
});
for (const id of [
  "reports",
  "teamList",
  "staffReport",
  "simLabor",
  "simDetails",
  "simMachines",
])
  tableObserver.observe(document.getElementById(id), {
    childList: true,
    subtree: true,
  });

function threeMills() {
  const q = annualExample();
  q.title = "انتخاب دستگاه · سه فرز";
  q.annual = false;
  q.shift = 480;
  q.goal = 400;
  q.ops = [
    {
      id: "mill",
      name: "فرزکاری",
      x: 320,
      y: 100,
      time: 2,
      types: [
        [1, 82],
        [5, 96],
        [3, 90],
      ].map(([a, b], i) => ({
        id: "mill" + (i + 1),
        name: "فرز " + fmt(i + 1),
        a,
        b,
        manual: 0.6,
        skills: ["فرز"],
        min: 1,
        max: 1,
        rate: 120000,
      })),
    },
  ];
  q.end.x = 630;
  q.edges = [edge("start", "mill", 100), edge("mill", "end", 100)];
  q.workers = [{ name: "اپراتور فرز", skills: ["فرز"], cost: 128000 }];
  q.payMode = "person";
  return q;
}
function decisionReport(r, error) {
  const el = $("decisionReport");
  el.hidden = !r && !error;
  if (el.hidden) {
    el.innerHTML = "";
    return;
  }
  const heading = error
    ? "موجودی و ظرفیت ایستگاه‌ها"
    : r.method === "DP"
      ? "تصمیم‌ها از آخرین مرحله تا اولین مرحله"
      : "انتخاب دودویی دستگاه‌ها در کل شبکه";
  const intro = error
    ? "ظرفیت هر ایستگاه مستقل از سایر ایستگاه‌هاست. حداکثر خروجی خط با موازنهٔ همهٔ مسیرها و موجودی فعلی محاسبه شده است."
    : r.method === "DP"
      ? "برنامه‌ریزی پویا · خروجی موردنیاز، ورودی تازه و دستگاه‌های منتخب هر مرحله"
      : "مدل عدد صحیح برای شبکه‌های چندشاخه یا فضای جست‌وجوی بزرگ · هر دستگاه حداکثر یک بار";
  const data =
    r?.method === "DP"
      ? r.steps.map((step) => [
          step.stations.join(" + ") + (step.loop ? " · حلقه" : ""),
          fmt(step.demand),
          fmt(step.input),
          step.indices.map((j) => r.rows[j].name).join("، "),
        ])
      : p.ops.map((o, i) => [
          o.name,
          fmt(o.types.length),
          fmt(stationCapacity(o)),
          error
            ? error.limiting.includes(o.id)
              ? "ظرفیت کامل"
              : "—"
            : r.stations[i].group
                .filter((x) => x.count)
                .map((x) => x.name)
                .join("، ") || "—",
        ]);
  const headers =
    r?.method === "DP"
      ? ["مرحله", "نیاز خروجی", "ورودی تازه", "دستگاه‌های فعال"]
      : [
          "ایستگاه",
          "موجود",
          "ظرفیت سالم",
          error ? "وضعیت در حداکثر تولید" : "دستگاه‌های فعال",
        ];
  el.innerHTML =
    '<div class="heading row"><h2>' +
    heading +
    '</h2></div><div class="note">' +
    intro +
    '</div><div class="simScroll"><table><tr>' +
    headers.map((h) => "<th>" + h + "</th>").join("") +
    "</tr>" +
    data
      .map(
        (row) =>
          "<tr>" + row.map((v) => "<td>" + esc(v) + "</td>").join("") + "</tr>",
      )
      .join("") +
    "</table></div>";
}
