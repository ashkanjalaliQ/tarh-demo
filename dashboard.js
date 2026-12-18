function pumpScenario(rate) {
  const plan = JSON.parse($("pumpData").textContent);
  for (const e of plan.edges)
    if (e.from === "qa") e.rate = e.rework ? rate : 100 - rate;
  plan.title = "پوستهٔ پمپ · " + fmt(rate) + "٪ دوباره‌کاری";
  return plan;
}

function productionExamples() {
  const lean = staffDemo();
  lean.workers.shift();
  const straight = example();
  straight.edges = straight.edges.filter(e => !e.rework);
  straight.edges.forEach(e => e.rate = 100);
  return [
    ["پوستهٔ پمپ · ۱۰٪ برگشت", "دوباره‌کاری", "از هر ۱۰ قطعه در کنترل ابعاد، یکی برای اصلاح سطح برمی‌گردد.", pumpScenario(10)],
    ["پوستهٔ پمپ · ۵٪ برگشت", "دوباره‌کاری", "با همان ماشین‌ها و نفرات، بار ایستگاه پرداخت را با نمونهٔ ۱۰٪ مقایسه کنید.", pumpScenario(5)],
    ["دو مسیر دوباره‌کاری", "دوباره‌کاری", "اثر انشعاب ۱۰٪ در ایستگاه اول و برگشت ۲۰٪ در ایستگاه چهارم را دنبال کنید.", example(true)],
    ["سه فرز با کارایی متفاوت", "ماشین‌ها", "برای تولید ۴۰۰ قطعه، کدام فرزها با توجه به سرعت و دورریز فعال می‌شوند؟", threeMills()],
    ["برش و بازرسی موازی", "ماشین‌ها", "۸٪ قطعات از کنترل کیفیت به برش برمی‌گردند. سهم هر دستگاه را ببینید.", example()],
    ["برش بدون برگشت", "ماشین‌ها", "با حذف مسیر برگشت، ورودی خام و بار برش را با خط موازی مقایسه کنید.", straight],
    ["تیم چهار نفره", "اپراتورها", "یک نفر هم فرزکاری و هم بازرسی بلد است. تقسیم زمان او را در تب اپراتورها ببینید.", staffDemo()],
    ["شیفت با یک نفر کمتر", "اپراتورها", "یک فرزکار از تیم حذف شده است. آیا سه نفر می‌توانند هدف ۱۰۰ قطعه را پوشش دهند؟", lean],
    ["برنامهٔ سالانه", "ماشین‌ها", "برای ۱۳۴ هزار قطعه در سال، نیاز سه ایستگاه به دستگاه را مقایسه کنید.", annualExample()],
  ];
}

// Draw the actual routes, with the input on the left as in the editor.
function routePreview(plan) {
  const points = [plan.start, ...plan.ops, plan.end];
  const xs = points.map(n => n.x), ys = points.map(n => n.y);
  const pos = new Map(points.map(n => [n.id, [
    18 + 264 * (n.x - Math.min(...xs)) / (Math.max(...xs) - Math.min(...xs) || 1),
    Math.max(...ys) === Math.min(...ys) ? 32 :
      20 + 42 * (n.y - Math.min(...ys)) / (Math.max(...ys) - Math.min(...ys))
  ]]));
  let svg = '<svg class="routePreview" viewBox="0 0 300 84" aria-hidden="true">';
  for (const e of plan.edges) {
    const [x,y] = pos.get(e.from), [u,v] = pos.get(e.to);
    const bend = e.rework ? (y === v ? 'Q' + (x+u)/2 + ' 108 ' : 'Q' + (x+u+64)/2 + ' ' + (y+v)/2 + ' ') : 'L';
    svg += '<path d="M'+x+' '+y+bend+u+' '+v+'" fill="none" stroke="'+(e.rework?'#d56824':'#8caaa2')+'" stroke-width="2" '+(e.rework?'stroke-dasharray="4 3"':'')+'/>';
  }
  for (const [id,[x,y]] of pos) {
    const op = plan.ops.find(n => n.id === id);
    svg += op ? '<rect x="'+(x-12)+'" y="'+(y-10)+'" width="24" height="20" rx="5" fill="white" stroke="currentColor" stroke-width="1.6"/><path d="M'+(x-5)+' '+y+'h10" stroke="currentColor" stroke-width="3"/>' :
      '<circle cx="'+x+'" cy="'+y+'" r="6" fill="currentColor"/>';
  }
  return svg + '</svg>';
}

(function setupCatalog() {
  const home = $("homeButton");
  const examples = productionExamples();
  const keys = ["pump10","pump5","loops","mills","parallel","straight","team4","team3","annual"];
  let projects = [], expanded = false, busy = false, generation = 0;
  home.innerHTML = icon("M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z") + "پروژه‌ها";
  $("newPlan").insertAdjacentHTML("afterbegin", icon("M12 5v14M5 12h14"));
  $("importPlan").insertAdjacentHTML("afterbegin", icon("M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5"));
  const arrow = icon("M20 12H4m6-6-6 6 6 6");
  function showProjects() {
    const query = $("findProject").value.trim();
    const matches = projects.filter(entry => entry.title.includes(query));
    $("recentPlans").replaceChildren();
    $("projectTools").hidden = projects.length <= 3 && !query;
    $("morePlans").hidden = matches.length <= 3;
    $("morePlans").textContent = expanded ? "نمایش کمتر" : "همهٔ پروژه‌ها (" + fmt(matches.length) + ")";
    if (!matches.length) $("recentPlans").textContent = "پروژه‌ای پیدا نشد.";
    for (const entry of matches.slice(0,expanded ? matches.length : 3)) {
      const current = entry.id === window.projectId;
      const item = document.createElement("button");
      item.className = "savedProject";
      item.innerHTML = icon("M2 6h8l2 3h10v11H2z") +
        '<span><b>'+esc(entry.title)+'</b><small>'+fmt(entry.count)+' ایستگاه · '+
        new Date(entry.updated).toLocaleString("fa-IR",{dateStyle:"medium",timeStyle:"short"})+
        '</small></span><em>'+(current ? "ادامه" : "باز کردن")+arrow+'</em>';
      item.onclick = () => openPlan(entry);
      $("recentPlans").append(item);
    }
  }
  async function openPlan(entry, plan, title, templateId) {
    if (busy) return;
    busy = true;
    try {
      if (entry) {
        if (entry.id === window.projectId) navigate("line");
        else await window.projectLibrary.open(entry.id);
      } else {
        const used = new Set(projects.map(e => e.title));
        let name = title;
        for (let n=2;used.has(name);n++) name = title+" · نسخهٔ "+fmt(n);
        await createProject({...structuredClone(plan),title:name,templateId});
        $("projectNotice").textContent = "«"+name+"» به پروژه‌های من اضافه شد.";
        $("projectNotice").hidden = false;
      }
      window.scrollTo(0,0);
    } catch (error) { alert(error.message); }
    finally { busy = false; }
  }
  function showExamples() {
    for (const [i,tile] of Array.from($("examples").children).entries()) {
      const [title,,,plan] = examples[i];
      // Recognize existing projects created by the original gallery as well.
      const linked = projects.find(e => e.templateId === keys[i]) ||
        projects.find(e => !e.templateId && e.title === title);
      const [open, fresh] = tile.querySelectorAll("button");
      open.querySelector("em").innerHTML = (linked ? "ادامهٔ پروژه" : "افزودن به پروژه‌ها") + arrow;
      open.onclick = () => openPlan(linked,plan,title,keys[i]);
      fresh.hidden = !linked;
      fresh.onclick = () => openPlan(null,plan,title,keys[i]);
    }
  }
  async function showHome() {
    const request = ++generation;
    if (page === "sim") saveSimPosition();
    stopPlayback();
    if ($("mapArea").classList.contains("expanded")) $("expand").click();
    $("projectNotice").hidden = true;
    $("catalog").hidden = false;
    document.body.classList.add("atHome");
    for (const tab of document.querySelectorAll("[data-tab]")) tab.removeAttribute("aria-current");
    home.setAttribute("aria-current","page");
    $("findProject").value = "";
    expanded = false;
    window.scrollTo(0,0);
    $("examples").inert = true;
    try {
      const list = await window.projectLibrary.list();
      if (generation !== request) return;
      projects = list.sort((a,b) => Number(b.id === window.projectId) - Number(a.id === window.projectId) || b.updated-a.updated);
      showProjects();
      showExamples();
      $("examples").inert = false;
    } catch (err) {
      $("recentPlans").textContent = err.message;
    }
  }
  home.onclick = $("projects").onclick = showHome;
  $("browseSamples").onclick = async () => { await showHome(); $("templates").scrollIntoView(); };
  $("copyActive").onclick = () => projectNameForm(true);
  $("renameActive").onclick = () => projectNameForm(false);
  $("newPlan").onclick = () => $("blank").click();
  $("importPlan").onclick = () => $("load").click();
  $("morePlans").onclick = () => { expanded = !expanded; showProjects(); };
  $("findProject").oninput = () => { expanded = true; showProjects(); };
  for (const [title,group,description,plan] of examples) {
    const tile = document.createElement("div");
    tile.className = "exampleTile";
    tile.dataset.group = group;
    const count = plan.ops.reduce((n,op) => n + op.types.reduce((sum,t) => sum + (t.devices?.length || 1),0),0);
    tile.innerHTML = '<button class="useSample">'+ routePreview(plan) + '<b>'+title+'</b><span>'+description+'</span><small>'+
      fmt(plan.ops.length)+' ایستگاه · '+fmt(count)+' دستگاه'+(plan.workers ? ' · '+fmt(plan.workers.length)+' نفر':'')+
      '</small><em></em></button><button class="freshSample" hidden>نسخهٔ تازه</button>';
    tile.lastElementChild.setAttribute("aria-label","نسخهٔ تازه از "+title);
    $("examples").append(tile);
  }
  for (const group of ["همه", ...new Set(examples.map(e => e[1]))]) {
    const btn = document.createElement("button");
    btn.textContent = group;
    btn.setAttribute("aria-pressed",group === "همه");
    btn.onclick = () => {
      for (const b of $("filters").children) b.setAttribute("aria-pressed", b === btn);
      for (const tile of $("examples").children) tile.hidden = group !== "همه" && tile.dataset.group !== group;
    };
    $("filters").append(btn);
  }
  if (!location.hash && !location.search.includes("project=") && !document.documentElement.hasAttribute("data-annual")) showHome();
})();
