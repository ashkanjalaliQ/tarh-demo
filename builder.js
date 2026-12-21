const dialog = $("builder");
function localDigits(s) {
  return s
    .replace(/٬/g, "")
    .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) % 16))
    .replace(/[٫,،]/g, ".");
}
function decimal(id, v, title) {
  return `<input id="${id}" type="text" inputmode="decimal" aria-label="${title}" value="${v}" required>`;
}
function readNumber(id, min, max, title) {
  const el = $(id),
    s = localDigits(el.value.trim()),
    v = Number(s);
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(s) || v < min || v > max) {
    const field = el.closest("[data-site]");
    if (field?.hidden)
      dialog
        .querySelector('[data-filter="' + field.dataset.site + '"]')
        ?.click();
    if (el.closest("details")) el.closest("details").open = true;
    el.focus();
    throw Error(title + " باید بین " + fmt(min) + " و " + fmt(max) + " باشد.");
  }
  return v;
}
function readName(id) {
  const v = $(id).value.trim();
  if (!v) {
    $(id).focus();
    throw Error("نام را وارد کنید.");
  }
  return v;
}
function choices(items, current) {
  return items
    .map(
      (x) =>
        `<option value="${x.id}" ${x.id === current ? "selected" : ""}>${esc(x.name)}</option>`,
    )
    .join("");
}
function showBuilder(title, body, action, submit, draft = null) {
  mode = source = "";
  draw();
  dialog.innerHTML = `<form id="createForm"><div class="row"><h2>${title}</h2><button class="push" id="dismiss" type="button" aria-label="بستن">×</button></div>
 ${body}<div class="preview" id="preview" aria-live="polite"></div><div id="formError" role="alert"></div>
 <div class="row actions"><button class="primary" type="submit">${action}</button><button type="button" id="cancel">انصراف</button></div></form>`;
  $("dismiss").onclick = $("cancel").onclick = () => dialog.close();
  $("createForm").onsubmit = async (ev) => {
    ev.preventDefault();
    const old = p;
    p = JSON.parse(JSON.stringify(draft || old));
    try {
      const focus = submit();
      validate(p);
      const next = p;
      p = old;
      if (draft) {
        const form = $("createForm");
        if (form.dataset.saving) return;
        form.dataset.saving = "1";
        const prevent = (ev) => ev.preventDefault();
        dialog.addEventListener("cancel", prevent);
        form.querySelectorAll("button").forEach((b) => (b.disabled = true));
        try {
          await createProject(next);
          dialog.close();
        } finally {
          dialog.removeEventListener("cancel", prevent);
          form.dataset.saving = "";
          form.querySelectorAll("button").forEach((b) => (b.disabled = false));
        }
        return;
      }
      remember();
      p = next;
      dialog.close();
      selected = focus[0];
      ei = focus[1] ?? -1;
      render();
      fit();
    } catch (err) {
      p = old;
      $("formError").textContent = err.message;
      $("formError").scrollIntoView?.({ block: "nearest" });
    }
  };
  dialog.showModal();
  dialog.scrollTop = 0;
}
const machineHead =
  '<div class="machineGrid titles"><span>نام ماشین</span><span>دورریز α ٪</span><span>کارایی β ٪</span><span>دستی (دقیقه)</span></div>';
function machineRow(i, name, base) {
  return `<div class="machineGrid"><input aria-label="نام ماشین" required id="mn${i}" value="${esc(name)}">${decimal("ma" + i, base?.a ?? 0, "دورریز")}${decimal("mb" + i, base?.b ?? 100, "کارایی")}${decimal("mm" + i, base?.manual === null ? "" : (base?.manual ?? 0.3), "زمان دستی").replace(" required", "")}</div>`;
}
function opFields(name) {
  return `<div class="fields"><label>نام عملیات<input id="opName" value="${esc(name)}" required></label><label>زمان استاندارد هر قطعه (دقیقه)${decimal("opTime", 1, "زمان استاندارد")}</label></div>`;
}
function balanceNormal(from) {
  const routes = p.edges.filter((e) => e.from === from);
  const normal = routes.filter((e) => !e.rework);
  const spare =
    100 -
    (node(from)?.discard ?? 0) -
    routes.filter((e) => e.rework).reduce((s, e) => s + e.rate, 0);
  const total = normal.reduce((s, e) => s + e.rate, 0);
  if (spare < 0 || (!normal.length && spare > 0)) return false;
  for (const e of normal)
    e.rate = spare * (total ? e.rate / total : 1 / normal.length);
  return true;
}
function machineValues(i, time) {
  return {
    name: readName("mn" + i),
    a: readNumber("ma" + i, 0, 100, "دورریز"),
    b: readNumber("mb" + i, 0.001, 100, "کارایی"),
    manual:
      $("mm" + i).value.trim() === ""
        ? null
        : readNumber("mm" + i, 0, time, "زمان دستی هر قطعه"),
  };
}
function stationForm(o, extra = false, draft = null) {
  const fresh = !o;
  const name = o?.name || "عملیات " + fmt(draft ? 1 : p.ops.length + 1);
  const append = draft || !p.ops.length || p.edges.some((e) => e.to === "end");
  showBuilder(
    draft
      ? "طرح جدید · اولین ایستگاه"
      : fresh
        ? "ایستگاه جدید"
        : "بانک ماشین‌های ایستگاه",
    (draft
      ? '<label>نام پروژه<input id="projectTitle" required value="طرح جدید"></label><small>پروژه پس از ثبت اولین ایستگاه ساخته می‌شود. بانک اپراتورها و دوره از طرح جاری کپی می‌شوند.</small>'
      : "") +
      opFields(name) +
      `<div class="row batch"><b>دستگاه‌های موجود</b><button type="button" id="another">＋ دستگاه</button><button type="button" id="spread">تکرار مشخصات اول</button></div>
 <div class="machines">${machineHead}<div id="rows"></div></div>
 <small>هر ردیف یک دستگاه واقعی است. همهٔ دستگاه‌ها عملیات و زمان استاندارد مشترک دارند. برای هر دستگاه نام، دورریز و کارایی خودش را وارد کنید.</small>
 ${fresh ? '<label>اتصال به خط<select id="wiring">' + (append ? '<option value="append">اتصال خودکار در انتهای خط</option>' : "") + '<option value="manual">اتصال دستی</option></select></label>' : ""}`,
    fresh ? "ساخت ایستگاه" : "ذخیره و بهینه‌سازی",
    () => {
      if (draft) p.title = readName("projectTitle");
      const next = {
        id: o?.id || uid(),
        name: readName("opName"),
        time: readNumber("opTime", 0.001, 1e6, "زمان استاندارد"),
      };
      next.types = Array.from($("rows").children).map((r) => {
        const old = originals.get(r.dataset.i);
        const values = machineValues(r.dataset.i, next.time);
        return { ...old, ...values, id: old?.id || uid() };
      });
      if (new Set(next.types.map((t) => t.name)).size !== next.types.length)
        throw Error("برای هر دستگاه در ایستگاه نام متمایز وارد کنید.");
      if (!fresh) Object.assign(node(next.id), next);
      else {
        next.x = Math.max(p.start.x, ...p.ops.map((n) => n.x)) + 314;
        next.y = 110;
        if ($("wiring").value === "append") {
          if (!p.ops.length) p.edges.push(edge("start", next.id, 100));
          else for (const e of p.edges) if (e.to === "end") e.to = next.id;
          p.edges.push(edge(next.id, "end", 100));
          p.end.x = next.x + 314;
          p.end.y = 110;
        } else if (Math.abs(p.end.x - next.x) < 240) next.y = 370;
        p.ops.push(next);
      }
      return [next.id];
    },
    draft,
  );
  $("opTime").value = o?.time ?? 1;
  const rows = $("rows");
  const originals = new Map();
  let serial = 0;
  function add(t) {
    const i = serial++;
    rows.insertAdjacentHTML(
      "beforeend",
      machineRow(i, t?.name || "دستگاه " + fmt(i + 1), t),
    );
    const r = rows.lastElementChild;
    r.dataset.i = i;
    originals.set(String(i), t);
    const del = document.createElement("button");
    del.type = "button";
    del.textContent = "×";
    del.title = "حذف دستگاه";
    del.onclick = () => {
      if (rows.children.length > 1) r.remove();
      else $("formError").textContent = "حداقل یک دستگاه لازم است.";
    };
    r.append(del);
  }
  o?.types.forEach(add);
  if (fresh || extra) add();
  $("another").onclick = () => {
    add();
    $("mn" + (serial - 1)).select();
  };
  $("spread").onclick = () => {
    for (const r of rows.children)
      for (const key of ["ma", "mb", "mm"])
        $(key + r.dataset.i).value = $(
          key + rows.firstElementChild.dataset.i,
        ).value;
  };
  $("preview").textContent =
    "حل‌گر هر دستگاه را حداکثر یک بار انتخاب می‌کند. برای تغییر تعداد موجود، ردیف اضافه یا حذف کنید.";
  if (extra) $("mn" + (serial - 1)).select();
  else $("opName").select();
}
function routeForm(rework, from, to, index = -1) {
  const editing = index >= 0;
  const origin = from;
  const options = rework ? p.ops : [p.start, ...p.ops];
  showBuilder(
    rework ? "مسیر دوباره‌کاری" : "مسیر تولید",
    `<div class="fields">
 <label>مبدأ<select id="origin" ${editing ? "disabled" : ""}>${choices(options, from)}</select></label>
 <label>مقصد<select id="target" ${editing ? "disabled" : ""}></select></label></div>
 <label>سهم از خروجی پس از دورریز (٪)${decimal("portion", editing ? p.edges[index].rate : rework ? 10 : 100, "درصد مسیر")}</label>
 <label id="discardField">دورریز خروجی ایستگاه پس از ضایعات ماشین (٪)${decimal("discardShare", node(from).discard ?? 0, "دورریز خروجی")}</label>
 <label id="leftField" hidden>مقصد سهم باقی‌مانده<select id="leftChoice"></select></label>
 <div id="repairFields" hidden>${opFields("اصلاح")}<div class="machines">${machineHead}${machineRow(0, "ماشین اصلاح")}</div><label>مقصد پس از اصلاح<select id="returnTo">${choices([...p.ops, p.end], from)}</select></label></div>`,
    "ثبت مسیر",
    () => {
      const src = $("origin").value,
        rate = readNumber("portion", 0.001, 100, "سهم مسیر");
      let dest = $("target").value;
      if (dest === "new") {
        const n = node(src);
        dest = uid();
        const time = readNumber("opTime", 0.001, 1e6, "زمان استاندارد");
        p.ops.push({
          id: dest,
          name: readName("opName"),
          time,
          types: [machineValues(0, time)],
          x: n.x,
          y:
            Math.max(
              ...nodes()
                .filter((v) => Math.abs(v.x - n.x) < 230)
                .map((v) => v.y),
            ) + 270,
        });
        p.edges.push(edge(dest, $("returnTo").value, 100));
      }
      if (!editing && p.edges.some((e) => e.from === src && e.to === dest && !!e.rework === !!rework))
        throw Error("این مسیر موجود است. درصد آن را روی نقشه ویرایش کنید.");
      const i = editing ? index : p.edges.length;
      p.edges[i] = edge(src, dest, rate, rework);
      const others = p.edges.filter(
        (a, j) => j !== i && a.from === src && !a.rework,
      );
      const discard =
        src === "start"
          ? 0
          : readNumber("discardShare", 0, 100, "دورریز خروجی");
      if (src !== "start") node(src).discard = discard;
      const spare =
        100 -
        discard -
        rate -
        p.edges.reduce(
          (v, a, j) => v + (j !== i && a.from === src && a.rework ? a.rate : 0),
          0,
        );
      if (spare < -1e-8) throw Error("مجموع سهم مسیرها بیشتر از ۱۰۰٪ است.");
      if (!others.length && spare > 1e-7) {
        const choice = $("leftChoice").value;
        if (!choice)
          throw Error(
            "برای " +
              fmt(spare) +
              "٪ باقی‌مانده، مقصد یا دورریز را انتخاب کنید.",
          );
        if (choice === "discard") node(src).discard += spare;
        else p.edges.push(edge(src, choice, spare));
      }
      const total = others.reduce((s, a) => s + a.rate, 0);
      for (const a of others)
        a.rate =
          Math.max(0, spare) * (total ? a.rate / total : 1 / others.length);
      return ["", i];
    },
  );
  function preview() {
    const create = $("target").value === "new";
    $("repairFields").hidden = !create;
    $("repairFields")
      .querySelectorAll("input,select")
      .forEach((el) => (el.disabled = !create));
    const src = $("origin").value;
    const rest =
      100 -
      (src === "start" ? 0 : Number(localDigits($("discardShare").value))) -
      Number(localDigits($("portion").value)) -
      p.edges.reduce(
        (s, e, i) =>
          s + (e.from === src && e.rework && i !== index ? e.rate : 0),
        0,
      );
    const others = p.edges.filter(
      (a, j) => j !== index && a.from === src && !a.rework,
    );
    const missing = !others.length && rest > 1e-7;
    $("leftField").hidden = !missing;
    $("discardField").hidden = src === "start";
    const previous = $("leftChoice").value;
    const options = [{ id: "", name: "انتخاب کنید" }];
    if (src !== "start") options.push({ id: "discard", name: "دورریز قطعی" });
    options.push(
      ...[...p.ops, p.end].filter(
        (o) =>
          o.id !== src &&
          o.id !== $("target").value &&
          !(src === "start" && o.id === "end") &&
          !p.edges.some((e) => e.from === src && e.to === o.id),
      ),
    );
    $("leftChoice").innerHTML = choices(options, previous);
    $("preview").textContent = missing
      ? fmt(rest) +
        "٪ خروجی باقی مانده است. مقصد آن را انتخاب کنید یا سهم مسیر را افزایش دهید."
      : rest >= -1e-7
        ? others.length
          ? "سهم سایر مسیرهای عادی " +
            fmt(Math.max(0, rest)) +
            "٪ است. نسبت قبلی حفظ می‌شود."
          : "تمام خروجی بین مسیرها و دورریز تقسیم شد."
        : "مجموع درصدها را بررسی کنید.";
  }
  function setup() {
    const src = $("origin").value;
    $("discardShare").value = node(src).discard ?? 0;
    const targets = [...p.ops];
    if (rework && !editing)
      targets.unshift({ id: "new", name: "＋ ایستگاه اصلاح جدید" });
    if (!rework && src !== "start") targets.push(p.end);
    $("target").innerHTML = choices(targets, to);
    $("returnTo").value = src;
    if (!editing) {
      const free =
        100 -
        (node(src).discard ?? 0) -
        p.edges
          .filter((e) => e.from === src && e.rework)
          .reduce((s, e) => s + e.rate, 0);
      $("portion").value = rework
        ? Math.min(10, free)
        : p.edges.some((e) => e.from === src && !e.rework)
          ? free / 2
          : free;
    }
    preview();
  }
  $("origin").onchange = setup;
  $("target").onchange = preview;
  $("discardShare").oninput = preview;
  $("portion").oninput = preview;
  setup();
}

function skillList(id) {
  return [
    ...new Set(
      $(id)
        .value.split(/[,،;؛\n]/)
        .map((s) => s.trim().replace(/ي/g, "ی").replace(/ك/g, "ک"))
        .filter(Boolean),
    ),
  ];
}
function skillInput(id, skills) {
  return `<input id="${id}" value="${esc((skills || []).join("، "))}" placeholder="فرز، تراش" aria-label="مهارت‌ها">`;
}
function choicesForSkills(input, skills) {
  if (!skills.length) return;
  const chips = document.createElement("div");
  chips.className = "skillChips";
  input.parentElement.after(chips);
  for (const name of skills) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = name;
    const refresh = () =>
      btn.setAttribute("aria-pressed", skillList(input.id).includes(name));
    btn.onclick = () => {
      const items = skillList(input.id);
      input.value = (
        items.includes(name)
          ? items.filter((t) => t !== name)
          : items.concat(name)
      ).join("، ");
      refresh();
    };
    input.addEventListener("input", refresh);
    refresh();
    chips.append(btn);
  }
}
function workerForm() {
  let serial = 0;
  const suggestions = [
    ...new Set((result ? deviceList(p, result) : []).flatMap((d) => d.skills)),
  ];
  showBuilder(
    "بانک اپراتورها",
    `<small>مهارت‌ها را با ویرگول جدا کنید. هر نفر باید تمام مهارت‌های لازم دستگاه را داشته باشد. ${p.payMode === "machine" ? "در این روش فقط نرخ ساعتی دستگاه در دستمزد اثر دارد." : ""}</small>
 <input id="findWorker" type="search" placeholder="جست‌وجوی نام یا مهارت" aria-label="جست‌وجوی نام یا مهارت"><div id="workersList"></div><button id="newWorker" type="button">＋ افزودن اپراتور</button>`,
    "ذخیره و تخصیص",
    () => {
      $("findWorker").value = "";
      showPeople();
      const seen = new Set();
      p.workers = Array.from($("workersList").children, (r) => {
        const i = r.dataset.id,
          name = readName("person" + i);
        if (seen.has(name))
          throw Error("برای تشخیص افراد، نام متمایز وارد کنید.");
        seen.add(name);
        return {
          name,
          cost: readNumber("cost" + i, 0, 1e10, "دستمزد"),
          skills: skillList("skills" + i),
        };
      });
      staffView = true;
      return [selected];
    },
  );
  function add(w) {
    const i = serial++;
    $("workersList").insertAdjacentHTML(
      "beforeend",
      `<div data-id="${i}" class="person"><label>نام اپراتور<input required id="person${i}" value="${esc(w?.name || "")}"></label><label>تومان در ساعت${decimal("cost" + i, w?.cost ?? (p.payMode === "machine" ? 0 : ""), "دستمزد ساعتی")}</label><label>مهارت‌ها${skillInput("skills" + i, w?.skills)}</label><button type="button" aria-label="حذف اپراتور">×</button></div>`,
    );
    const row = $("workersList").lastElementChild;
    row.querySelector("button").onclick = () => row.remove();
    choicesForSkills($("skills" + i), suggestions);
  }
  for (const w of p.workers || []) add(w);
  if (!serial) add();
  function showPeople() {
    const term = $("findWorker").value.trim();
    for (const r of $("workersList").children)
      r.hidden =
        !!term &&
        ![
          $("person" + r.dataset.id).value,
          $("skills" + r.dataset.id).value,
        ].some((v) => v.includes(term));
  }
  $("findWorker").oninput = showPeople;
  $("createForm").addEventListener(
    "invalid",
    () => {
      $("findWorker").value = "";
      showPeople();
    },
    true,
  );
  $("newWorker").onclick = () => {
    $("findWorker").value = "";
    showPeople();
    add();
    $("person" + (serial - 1)).focus();
  };
  const tags = [
    ...new Set((result ? deviceList(p, result) : []).flatMap((d) => d.skills)),
  ];
  $("preview").textContent = tags.length
    ? "مهارت‌های موردنیاز · " + tags.join("، ")
    : "برای محدود کردن دسترسی افراد، مهارت‌های لازم را در «نیاز دستگاه‌ها» وارد کنید.";
}
function serviceForm(station) {
  if (!p.ops.length) return;
  const ds = deviceList(p, result, true).filter(
    (d) => !station || d.station === station,
  );
  const sites = p.ops.filter((o) => ds.some((d) => d.station === o.id));
  const tags = [...new Set((p.workers || []).flatMap((w) => w.skills))];
  const blocks = ds
    .map(
      (
        d,
        i,
      ) => `<fieldset data-site="${d.station}" class="service"><legend>${esc(d.stationName)} / ${esc(d.name)}</legend>
 <div class="serviceFields"><label>دستی (دقیقه/قطعه)${decimal("hand" + i, d.manual ?? "", "زمان دستی").replace(" required", "")}</label>
</div><details class="advanced"><summary>محدودیت‌های تخصیص · حداقل ${fmt(d.min)}، حداکثر ${d.max == null ? "آزاد" : fmt(d.max)} نفر</summary><div class="serviceFields"> <label>حداقل نفر${decimal("low" + i, d.min, "حداقل")}</label><label>حداکثر نفر${decimal("high" + i, d.max ?? "", "حداکثر").replace(" required", ' placeholder="آزاد"')}</label>
 <label>حداقل دقیقهٔ مشارکت${decimal("delta" + i, d.delta, "حداقل مشارکت")}</label></div></details>
 <label ${p.payMode === "machine" ? "" : "hidden"}>نرخ ساعتی کار روی دستگاه (تومان)${decimal("rate" + i, d.rate ?? "", "نرخ دستگاه").replace(" required", "")}</label>
 <label>مهارت‌های لازم${skillInput("need" + i, d.skills)}</label>
 <div class="row"><small id="work${i}"></small><button type="button" class="push" id="repeat${i}">اعمال به همهٔ دستگاه‌های ایستگاه</button></div></fieldset>`,
    )
    .join("");
  showBuilder(
    "نیاز دستگاه‌ها",
    `<div class="siteTabs" id="siteTabs">${sites.map((n) => `<button type="button" data-filter="${n.id}">${esc(n.name)}</button>`).join("")}</div><small>تنظیمات هر دستگاه مستقل است. فقط دستگاه‌های فعال وارد تخصیص می‌شوند. برای دستگاه خودکار، زمان دستی و حداقل نفرات را صفر بگذارید.</small><div class="serviceList">${blocks}</div>`,
    "ذخیره و تخصیص",
    () => {
      ds.forEach((d, i) => {
        const op = node(d.station),
          t = op.types[d.index];
        const manual = $("hand" + i).value.trim()
          ? readNumber("hand" + i, 0, op.time, "زمان دستی " + d.name)
          : null;
        const min = readNumber("low" + i, 0, 100000, "حداقل"),
          max = $("high" + i).value.trim()
            ? readNumber("high" + i, min, 100000, "حداکثر")
            : null;
        if (
          !Number.isInteger(min) ||
          (max !== null && !Number.isInteger(max)) ||
          (manual === 0 && min > 0) ||
          (manual > 0 && max === 0)
        ) {
          filter(d.station);
          $("low" + i).closest("details").open = true;
        }
        if (!Number.isInteger(min) || (max !== null && !Number.isInteger(max)))
          throw Error("تعداد افراد باید صحیح باشد.");
        if ((manual === 0 && min > 0) || (manual > 0 && max === 0))
          throw Error("زمان دستی و تعداد نفرات سازگار نیست · " + d.name);
        Object.assign(t, {
          manual,
          min,
          max,
          rate: $("rate" + i).value.trim()
            ? readNumber("rate" + i, 0, 1e10, "نرخ دستگاه")
            : null,
          delta: readNumber("delta" + i, 0.000001, 1e9, "حداقل مشارکت"),
          skills: skillList("need" + i),
        });
      });
      staffView = true;
      return [station || selected];
    },
  );
  const filters = Array.from($("siteTabs").children);
  function filter(id) {
    for (const f of filters)
      f.setAttribute("aria-pressed", f.dataset.filter === id);
    for (const field of dialog.querySelectorAll("[data-site]"))
      field.hidden = field.dataset.site !== id;
  }
  for (const f of filters) f.onclick = () => filter(f.dataset.filter);
  filter(sites.find((n) => n.id === selected)?.id || sites[0]?.id);
  $("createForm").addEventListener(
    "invalid",
    (ev) => {
      if (ev.target.closest("details"))
        ev.target.closest("details").open = true;
      const el = ev.target.closest("[data-site]");
      if (el) filter(el.dataset.site);
    },
    true,
  );
  function update(i) {
    const low = $("low" + i),
      high = $("high" + i);
    low.closest("details").querySelector("summary").textContent =
      "محدودیت‌های تخصیص · " +
      (low.value || "۰") +
      " تا " +
      (high.value || "بدون سقف") +
      " نفر";
    const s = localDigits($("hand" + i).value.trim());
    $("work" + i).textContent = !result
      ? "بار تعیین نشده"
      : !ds[i].input
        ? "غیرفعال"
        : "بار دستی دوره · " +
          (s && Number.isFinite(+s)
            ? fmt(+s * ds[i].input) + " دقیقه"
            : "نامشخص");
  }
  ds.forEach((d, i) => {
    update(i);
    choicesForSkills($("need" + i), tags);
    for (const k of ["hand", "low", "high"]) $(k + i).oninput = () => update(i);
    const peers = ds.flatMap((e, j) =>
      e.station === d.station && i !== j ? [j] : [],
    );
    $("repeat" + i).hidden = !peers.length;
    $("repeat" + i).onclick = () => {
      for (const j of peers) {
        for (const k of ["hand", "low", "high", "delta", "need", "rate"])
          $(k + j).value = $(k + i).value;
        $("need" + j).dispatchEvent(new Event("input"));
        update(j);
      }
    };
  });
  $("preview").textContent =
    "مهارت خالی یعنی همهٔ اپراتورها مجازند. مهارت‌ها را با ویرگول جدا کنید. حداقل مشارکت برای هر فرد روی هر دستگاه است.";
}
