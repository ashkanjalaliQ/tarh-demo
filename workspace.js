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
  document.getElementById("saveState").textContent = "ذخیره در مرورگر";
  function storeProject(id, plan) {
    const json = JSON.stringify(plan);
    if (JSON.stringify(library[id]?.data) === json) return;
    library[id] = {
      data: JSON.parse(json),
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
        templateId: data.templateId,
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
      if (copy) delete p.templateId;
      return [selected];
    },
    copy ? p : null,
  );
  if (!copy && !$("catalog").hidden)
    dialog.addEventListener("close", () => $("homeButton").click(), {once:true});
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
