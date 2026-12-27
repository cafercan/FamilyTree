// Uygulama durumu, kişi listesi, sekmeler ve kişi ayrıntısı.
"use strict";

const state = {
  persons: [],
  byId: new Map(),
  selected: null,
  tab: "both",
  view: "Horizontal",
  gens: 8,
  relA: null,
  relB: null,
  search: "",
  // Dar pencerede ağaca yer kalsın: kişi paneli ağaçta bir kişiye tıklanınca açılır
  detailClosed: window.innerWidth < 1400,
};

const $ = (id) => document.getElementById(id);

state.tree = "";

function renderTrees(list) {
  state.tree = list.current;
  const sel = $("tree-select");
  sel.replaceChildren(...list.names.map((n) => h("option", { value: n, selected: n === list.current }, n)));
  document.title = `FamilyTree — ${list.current}`;
}

/** Ağaç değişince kişi seçimleri sıfırlanır: ağaçlar birbirinden bağımsızdır. */
async function afterTreeChange(list) {
  renderTrees(list);
  state.selected = null;
  state.root = null;
  state.home = await call("get_home");
  state.relA = null;
  state.relB = null;
  state.search = "";
  $("search").value = "";
  await refresh();
}

async function newTree() {
  const name = await promptBox("Yeni soy ağacı", "Ağacın adı (ör. Eşimin ağacı). Yeni ağaç boş açılır; diğer ağaçlarla karışmaz.", "", "Oluştur");
  if (!name) return;
  await afterTreeChange(await call("create_tree", { name }));
  toast(`"${name}" açıldı. Şimdi PDF içe aktarabilirsiniz.`);
}

async function renameTree() {
  const name = await promptBox("Ağacı yeniden adlandır", "Yeni ad", state.tree, "Adlandır");
  if (name && name !== state.tree) {
    renderTrees(await call("rename_tree", { name }));
    toast(`Ağacın adı "${name}" oldu`);
  }
}

async function completeTopParents() {
  const n = await call("complete_top_parents");
  toast(n ? `${n} kişi baba/ana adlarından eklendi` : "Eklenecek kişi bulunamadı");
  if (n) await refresh(true);
}

async function saveBackup() {
  if (await call("export_backup")) toast("Yedek kaydedildi");
}

async function restoreBackup() {
  if (!(await confirmBox("Yedekten yükle", `Yedek, açık ağacın ("${state.tree}") tüm kayıtlarının yerini alır; diğer ağaçlar etkilenmez. Başka bir ağaca yüklemek için önce Yeni ağaç ile boş bir ağaç açın. Devam edilsin mi?`, "Devam", true))) return;
  if (await call("import_backup")) {
    toast("Yedek yüklendi");
    state.selected = null;
    await refresh();
  }
}

/** Açık olmayan ağaçları silme */
async function deleteTrees() {
  const list = await call("list_trees");
  const others = list.names.filter((n) => n !== list.current);
  const body = h("div", {},
    others.length
      ? h("ul", { class: "rows" }, others.map((n) => h("li", {}, h("span", {}, n),
        h("button", {
          class: "danger",
          onclick: async () => {
            document.getElementById("dlg").close();
            if (!(await confirmBox("Ağacı sil", `"${n}" ağacı ve içindeki tüm kişiler kalıcı olarak silinsin mi? Önce yedek almak isteyebilirsiniz.`, "Sil", true))) return;
            renderTrees(await call("delete_tree", { name: n }));
            toast(`"${n}" silindi`);
          },
        }, "Sil"))))
      : h("p", {}, "Başka ağaç yok."),
    h("p", { class: "note" }, "Açık olan ağaç silinemez; silmek için önce başka bir ağaca geçin."));
  await openDialog("Ağaç sil", body, [{ label: "Kapat", value: null }]);
}

function treeMenu() {
  openMenu({ anchor: $("btn-tree-more") }, state.tree, [
    ["plus", "Yeni ağaç…", newTree],
    ["edit", "Yeniden adlandır…", renameTree],
    ["tree", "En üst kuşağı tamamla", completeTopParents, { title: "PDF'te satırı olmayan ama baba/ana adı bilinen en üst kuşak kişilerini ekler" }],
    null,
    ["download", "Yedek al…", saveBackup],
    ["restore", "Yedekten yükle…", restoreBackup],
    null,
    ["trash", "Ağaç sil…", deleteTrees, { danger: true }],
  ]);
}

async function refresh(keepView) {
  state.persons = await call("list_persons");
  state.byId = new Map(state.persons.map((p) => [p.id, p]));
  if (state.selected !== null && !state.byId.has(state.selected)) state.selected = null;
  if (state.root !== null && state.root !== undefined && !state.byId.has(state.root)) state.root = null;
  if (state.home !== null && state.home !== undefined && !state.byId.has(state.home)) state.home = null;
  if (state.selected === null && state.persons.length) {
    state.selected = state.home ?? state.persons.find((p) => !p.placeholder)?.id ?? state.persons[0].id;
    state.root = state.selected;
  }
  renderList();
  renderRelationSelects();
  await Promise.all([renderDuplicates(), renderConsanguinity()]);
  // Önce ayrıntı paneli: tuvalin genişliğini belirler, ağaç kalan alana sığdırılır
  await renderDetail();
  await render(keepView);
}

/** Kişinin baş harfli, cinsiyet renginde simgesi */
function avatar(p) {
  const initials = [p.given_name, p.surname].map((x) => (x || "").trim().charAt(0)).join("");
  return h("span", { class: `avatar ${sexClass(p.sex)}${p.placeholder ? " placeholder" : ""}`, "aria-hidden": "true" }, initials || "?");
}

function renderList() {
  const q = state.search.toLocaleLowerCase("tr");
  const ul = $("person-list");
  const scroll = ul.scrollTop;
  const hadFocus = ul.contains(document.activeElement);
  let shown = 0;
  ul.replaceChildren();
  for (const p of state.persons) {
    if (q && !fullName(p).toLocaleLowerCase("tr").includes(q)) continue;
    shown++;
    const place = (p.province_district || "").split("/").slice(0, 2).join("/");
    const open = () => select(p.id);
    ul.append(
      h("li", {
        class: p.id === state.selected ? "selected" : "",
        title: [fullName(p), p.birth_date, p.province_district].filter(Boolean).join("\n"),
        tabindex: "0",
        "aria-current": p.id === state.selected ? "true" : null,
        onclick: open,
        onkeydown: (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open();
          } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const li = e.currentTarget;
            (e.key === "ArrowDown" ? li.nextElementSibling : li.previousElementSibling)?.focus();
          }
        },
        oncontextmenu: (e) => personMenu(e, p.id),
      },
      avatar(p),
      h("span", { class: "who" },
        h("span", { class: "name" }, fullName(p) + deathMark(p.alive)),
        h("small", {}, [yearsOf(p), p.placeholder ? "Yer tutucu" : "", place].filter(Boolean).join(" · ") || "Bilgi girilmemiş")),
      p.id === state.home ? h("span", { class: "home-mark", title: "Başlangıç kişisi" }, icon("home")) : null),
    );
  }
  if (!shown && state.persons.length) ul.append(h("li", { class: "none" }, "Eşleşen kişi yok"));
  $("person-count").textContent = q ? `${shown} / ${state.persons.length}` : String(state.persons.length);
  ul.scrollTop = scroll;
  if (hadFocus) ul.querySelector("li.selected")?.focus({ preventScroll: true });
}

async function renderDuplicates() {
  const list = await call("duplicate_suggestions");
  const ul = $("dup-list");
  ul.replaceChildren();
  $("dup-section").hidden = !list.length;
  for (const [a, b, score] of list) {
    const pa = state.byId.get(a);
    const pb = state.byId.get(b);
    if (!pa || !pb) continue;
    ul.append(h("li", {},
      `${fullName(pa)} (${yearsOf(pa) || "?"}) ↔ ${fullName(pb)} (${yearsOf(pb) || "?"}) — %${score}`,
      h("div", { class: "row" },
        h("button", {
          onclick: async () => {
            if (!(await confirmBox("Kişileri birleştir", `${fullName(pa)} ve ${fullName(pb)} tek kişi olarak birleştirilsin mi? Bağları ve bilgileri tek kayıtta toplanır.`, "Birleştir"))) return;
            await call("merge_persons", { keep: a, drop: b });
            state.selected = a;
            await refresh();
          },
        }, "Birleştir"),
        h("button", {
          onclick: async () => {
            await call("mark_not_same", { a, b });
            await refresh(true);
          },
        }, "Farklı kişiler"))));
  }
}

async function renderConsanguinity() {
  const list = await call("consanguinity_report");
  const btn = $("btn-consang");
  btn.hidden = !list.length;
  btn.replaceChildren(icon("warning"), h("span", {}, "Akraba evlilikleri"), h("span", { class: "count" }, String(list.length)));
  btn.onclick = async () => {
    const body = h("ul", {}, list.map((it) => {
      const hu = state.byId.get(it.husband);
      const wi = state.byId.get(it.wife);
      const anc = it.relationship.closest.map((c) => fullName(state.byId.get(c.ancestor) || {})).join(", ");
      return h("li", {},
        h("a", {
          href: "#",
          onclick: (e) => {
            e.preventDefault();
            document.getElementById("dlg").close();
            showRelation(it.husband, it.wife);
          },
        }, `${fullName(hu)} ile ${fullName(wi)}`),
        ` — ${fullName(wi)}, ${fullName(hu)} kişisinin ${it.relationship.label.toLocaleLowerCase("tr")}. Ortak ata: ${anc}.`);
    }));
    await openDialog("Akraba evlilikleri", body, [{ label: "Kapat", value: null }]);
  };
}

function renderRelationSelects() {
  for (const [id, key] of [["rel-a", "relA"], ["rel-b", "relB"]]) {
    const sel = $(id);
    sel.replaceChildren(h("option", { value: "" }, "Kişi seçin…"));
    for (const p of state.persons) {
      sel.append(h("option", { value: String(p.id), selected: p.id === state[key] }, `${fullName(p)} ${yearsOf(p) ? "(" + yearsOf(p) + ")" : ""}`));
    }
  }
}

async function render(keepView) {
  const empty = !state.persons.length;
  $("empty").hidden = !empty;
  $("relation-bar").hidden = state.tab !== "relation";
  const text = state.view === "Text";
  $("svg").style.display = text || empty ? "none" : "";
  $("text-view").hidden = !text || empty;
  $("zoom").hidden = text || empty;
  $("btn-export-view").disabled = empty;
  if (text || empty) $("legend").hidden = true;
  if (empty) return;
  if (state.tab === "relation") return renderRelation(keepView);
  // Ağacın kökü: listeden seçilen ya da çift tıklanan kişi; ağaçta tek tıklama kökü değiştirmez
  if (state.root === null || state.root === undefined) state.root = state.selected;
  const root = state.root;
  if (root === null || root === undefined) return;
  if (text) {
    const up = () => call("outline", { id: root, gens: state.gens, ancestors: true });
    const down = () => call("outline", { id: root, gens: state.gens, ancestors: false });
    $("text-view").textContent = state.tab === "both"
      ? `ATALAR\n${await up()}\nTORUNLAR\n${await down()}`
      : await (state.tab === "ancestors" ? up() : down());
    return;
  }
  const layout = await call("tree_layout", {
    kind: state.tab, id: root, gens: state.gens, projection: state.view, twins: settings.collapse !== "merge",
  });
  Tree.selectedId = state.selected;
  Tree.draw(layout, keepView);
}

async function renderRelation(keepView) {
  const label = $("rel-label");
  label.textContent = "";
  Tree.draw(null);
  $("text-view").textContent = "";
  if (state.relA === null || state.relB === null) {
    label.textContent = "İki kişi seçin.";
    return;
  }
  const proj = state.view === "Text" ? "Vertical" : state.view;
  const res = await call("relationship_layout", { a: state.relA, b: state.relB, projection: proj });
  const a = state.byId.get(state.relA);
  const b = state.byId.get(state.relB);
  if (!res) {
    label.textContent = "Ortak ata bulunamadı (kayıtlı bilgilere göre akraba değiller).";
    return;
  }
  const anc = res.relationship.closest.map((c) => fullName(state.byId.get(c.ancestor) || {})).join(", ");
  label.textContent = `${fullName(b)}, ${fullName(a)} kişisinin ${res.relationship.label.toLocaleLowerCase("tr")}. Ortak ata: ${anc}.`;
  if (state.view === "Text") {
    const lines = res.relationship.closest.map((c) => {
      const pa = c.path_a.map((id) => fullName(state.byId.get(id) || {})).join(" → ");
      const pb = c.path_b.map((id) => fullName(state.byId.get(id) || {})).join(" → ");
      return `* ${fullName(state.byId.get(c.ancestor) || {})}\n** ${pa}\n** ${pb}`;
    });
    $("text-view").textContent = lines.join("\n\n");
    return;
  }
  Tree.selectedId = null;
  Tree.draw(res.layout, keepView);
}

function showRelation(a, b) {
  state.relA = a;
  state.relB = b;
  setTab("relation");
  renderRelationSelects();
}

function setTab(tab) {
  state.tab = tab;
  if (tab !== "relation") {
    settings.tab = tab;
    saveSettings();
  }
  markActive();
  render();
}

/** Üst çubukta seçili kapsamı ve çizim biçimini işaretler */
function markActive() {
  for (const [key, value] of [["tab", state.tab], ["view", state.view]]) {
    for (const b of document.querySelectorAll(`[data-${key}]`)) {
      const on = b.dataset[key] === value;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    }
  }
}

async function setHome(id) {
  await call("set_home", { id });
  state.home = id;
  renderList();
  await renderDetail();
  toast(`${fullName(state.byId.get(id) || {})} başlangıç kişisi oldu: program ve bu ağaç her açıldığında ondan başlar`);
}

function startRelation(id) {
  state.relA = id;
  if (state.relB === id) state.relB = null;
  setTab("relation");
  renderRelationSelects();
}

async function editPerson(p) {
  const input = await personForm(`${fullName(p)} — düzenle`, p);
  if (!input) return;
  await call("update_person", { id: p.id, input });
  await refresh(true);
}

async function deletePerson(p) {
  if (!(await confirmBox("Kişiyi sil", `${fullName(p)} ve tüm bağları silinsin mi? Bu işlem geri alınamaz.`, "Sil", true))) return;
  await call("delete_person", { id: p.id });
  state.selected = null;
  await refresh();
}

/** Kişi üzerinde sağ tık menüsü (listede ve ağaçta) */
function personMenu(e, id) {
  e.preventDefault();
  const p = state.byId.get(id);
  if (!p) return;
  openMenu({ x: e.clientX, y: e.clientY }, fullName(p), [
    ["info", "Bilgilerini göster", () => selectInTree(id)],
    ["tree", "Ağacı bu kişiden başlat", () => select(id)],
    ["relation", "Akrabalığını bul…", () => startRelation(id)],
    ["edit", "Düzenle…", () => editPerson(p)],
    null,
    id === state.home
      ? ["home", "Başlangıç kişisi", null]
      : ["home", "Başlangıç kişisi olarak ata", () => setHome(id)],
  ]);
}

/**
 * Açılır menü. `at`: {x, y} ya da {anchor: düğme}. `items`: [simge, ad, işlev, {danger, title}];
 * null ayırıcıdır, işlevi null olan satır seçilemez. Aynı düğmeye ikinci basış menüyü kapatır.
 */
function openMenu(at, title, items) {
  const again = at.anchor && menuAnchor === at.anchor;
  closeMenu();
  if (again) return;
  $("theme-switch").classList.remove("open");
  $("btn-theme-menu").setAttribute("aria-expanded", "false");
  const menu = h("div", {
    id: "ctx-menu",
    class: "ctx-menu",
    role: "menu",
    onkeydown: (e) => {
      if (e.key === "Tab") return closeMenu();
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const all = [...menu.querySelectorAll("button:not(:disabled)")];
      const i = all.indexOf(document.activeElement);
      all[(i + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length].focus();
    },
  },
  h("div", { class: "ctx-title" }, title),
  items.map((it) => {
    if (!it) return h("hr");
    const [ic, label, fn, opt] = it;
    return h("button", {
      role: "menuitem",
      class: opt?.danger ? "danger" : "",
      title: opt?.title,
      disabled: !fn,
      onclick: () => {
        closeMenu();
        fn();
      },
    }, icon(ic), label);
  }));
  document.body.append(menu);
  const r = menu.getBoundingClientRect();
  let { x, y } = at;
  if (at.anchor) {
    const a = at.anchor.getBoundingClientRect();
    x = a.left + r.width > window.innerWidth - 8 ? a.right - r.width : a.left;
    y = a.bottom + 4;
    menuAnchor = at.anchor;
    menuAnchor.setAttribute("aria-expanded", "true");
  }
  menu.style.left = Math.max(8, Math.min(x, window.innerWidth - r.width - 8)) + "px";
  menu.style.top = Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) + "px";
  menu.querySelector("button:not(:disabled)")?.focus({ preventScroll: true });
}

let menuAnchor = null;

function closeMenu() {
  document.getElementById("ctx-menu")?.remove();
  menuAnchor?.removeAttribute("aria-expanded");
  menuAnchor = null;
}

/** Listeden ya da bağlantıdan seçim: kişi hem seçilir hem ağacın kökü olur. */
async function select(id) {
  state.selected = id;
  state.root = id;
  renderList();
  await renderDetail();
  if (state.tab !== "relation") await render();
  else Tree.markSelected(id);
}

/** Ağaçta tek tıklama: kişi seçilir, bilgileri gösterilir; ağaç yerinde kalır. */
async function selectInTree(id) {
  state.detailClosed = false;
  state.selected = id;
  renderList();
  Tree.markSelected(id);
  await renderDetail();
  Tree.reveal(id);
  const li = document.querySelector("#person-list li.selected");
  if (li) li.scrollIntoView({ block: "nearest" });
}

function parseDate(s) {
  const m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec((s || "").trim());
  return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : null;
}

/** Yaş (hayattaysa bugüne, vefat ettiyse ölüm tarihine göre) */
function ageText(p) {
  const b = parseDate(p.birth_date);
  if (!b) return null;
  const end = p.alive === false ? parseDate(p.death_date) : p.alive === true ? new Date() : null;
  if (!end) return null;
  let age = end.getFullYear() - b.getFullYear();
  if (end.getMonth() < b.getMonth() || (end.getMonth() === b.getMonth() && end.getDate() < b.getDate())) age--;
  if (age < 0 || age > 130) return null;
  return p.alive === false ? `${age} yaşında vefat` : `${age}`;
}

/** Bilgi tablosu etiketinin alan adı (elle düzeltme işareti için) */
function infoField(label) {
  return {
    "Cinsiyet": "sex", "Doğum yeri": "birth_place", "Doğum tarihi": "birth_date", "Durumu": "alive",
    "Ölüm tarihi": "death_date", "Baba adı": "father_name", "Ana adı": "mother_name",
    "Medeni hali": "marital_status", "Nüfusa kayıtlı yer": "province_district",
    "Cilt-Hane-Birey No": "register_no", "Mahalle/Köy": "neighborhood", "T.C. kimlik no": "tc",
  }[label] || "";
}

/** Aile bölümünün bir satırı: "Babası" ve kişiler; `onRemove` varsa bağ kaldırılabilir */
function familyRow(title, persons, onRemove) {
  if (!persons.length) return null;
  return h("div", { class: "family-row" }, h("h4", {}, title),
    persons.map((p) => h("div", { class: "relative" },
      h("button", { class: "relative-name", onclick: () => select(p.id), title: "Ağacı bu kişiden başlat" },
        avatar(p),
        h("span", { class: "name" }, fullName(p) + deathMark(p.alive)),
        h("small", {}, yearsOf(p))),
      onRemove
        ? h("button", {
          class: "icon-btn quiet unlink",
          title: `${title}: bağı kaldır`,
          "aria-label": `${fullName(p)}: bağı kaldır`,
          onclick: () => onRemove(p),
        }, icon("unlink"))
        : null)));
}

async function renderDetail() {
  const box = $("detail");
  if (state.selected === null || state.detailClosed) {
    box.hidden = true;
    return;
  }
  const d = await call("person_detail", { id: state.selected });
  const p = d.person;
  const id = p.id;
  const age = ageText(p);
  const info = [
    ["Cinsiyet", p.sex === "E" ? "Erkek" : p.sex === "K" ? "Kadın" : ""],
    ["Durumu", p.alive === false ? "Vefat etmiş" : p.alive === true ? "Hayatta" : ""],
    ["Doğum tarihi", p.birth_date],
    ["Doğum yeri", p.birth_place],
    ["Ölüm tarihi", p.death_date],
    [p.alive === false ? "Vefat yaşı" : "Yaşı", age ? age.replace(" yaşında vefat", "") : ""],
    ["Baba adı", p.father_name],
    ["Ana adı", p.mother_name],
    ["Medeni hali", p.marital_status],
    ["Cilt-Hane-Birey No", p.register_no],
    ["Nüfusa kayıtlı yer", p.province_district, true],
    ["Mahalle/Köy", p.neighborhood, true],
    ["T.C. kimlik no", p.tc],
  ].filter(([, v]) => v);
  const manual = new Set(p.manual_fields || []);
  const unlinkParent = (role) => async () => {
    await call("remove_parent", { child: id, role });
    await refresh(true);
  };
  const add = (kind, label, preset) => ["plus", label, async () => {
    const input = await personForm(`${fullName(p)} — ${label.toLocaleLowerCase("tr")}`, null, preset);
    if (!input) return;
    const newId = await call("create_person", { input, relation: { to: id, kind } });
    toast(`${fullName(input)} eklendi`);
    state.selected = newId;
    await refresh(true);
  }];
  const hasSex = p.sex === "E" || p.sex === "K";
  const addMenu = (e) => openMenu({ anchor: e.currentTarget }, "Akraba ekle", [
    d.father ? undefined : add("father", "Baba", { sex: "E", given_name: p.father_name }),
    d.mother ? undefined : add("mother", "Anne", { sex: "K", given_name: p.mother_name }),
    add("sibling", "Kardeş", { father_name: p.father_name, mother_name: p.mother_name }),
    hasSex
      ? add("child", "Çocuk", p.sex === "E" ? { father_name: p.given_name } : { mother_name: p.given_name })
      : ["plus", "Çocuk (önce cinsiyeti girin)", null],
    add("spouse", "Eş", { sex: p.sex === "E" ? "K" : p.sex === "K" ? "E" : null }),
    null,
    ["link", "Mevcut kişiyle bağla…", () => linkExisting(p)],
  ].filter((x) => x !== undefined));
  const moreMenu = (e) => openMenu({ anchor: e.currentTarget }, fullName(p), [
    ["tree", "Ağacı bu kişiden başlat", () => select(id)],
    ["relation", "Akrabalığını bul…", () => startRelation(id)],
    id === state.home
      ? ["home", "Başlangıç kişisi", null]
      : ["home", "Başlangıç kişisi yap", () => setHome(id), { title: "Program ve bu ağaç her açıldığında bu kişiden başlasın" }],
    null,
    ["trash", "Kişiyi sil…", () => deletePerson(p), { danger: true }],
  ]);
  const family = [
    familyRow("Babası", d.father ? [d.father] : [], unlinkParent("E")),
    familyRow("Annesi", d.mother ? [d.mother] : [], unlinkParent("K")),
    familyRow(d.spouses.length > 1 ? "Eşleri" : "Eşi", d.spouses, async (x) => {
      await call("remove_spouse", { a: id, b: x.id });
      await refresh(true);
    }),
    familyRow("Kardeşleri", d.siblings),
    familyRow("Çocukları", d.children),
  ].filter(Boolean);
  const sources = [...new Map(d.sources.map((x) => [`${x.file_name}|${x.relation_text}`, x])).values()];
  box.replaceChildren(...[
    h("header", { class: "detail-head" },
      avatar(p),
      h("div", { class: "who" },
        h("h2", {}, fullName(p) + deathMark(p.alive)),
        h("small", {}, [yearsOf(p), p.birth_place].filter(Boolean).join(" · "))),
      h("button", {
        class: "icon-btn quiet",
        title: "Paneli kapat (bir kişiye tıklayınca yeniden açılır)",
        "aria-label": "Paneli kapat",
        onclick: () => {
          state.detailClosed = true;
          renderDetail();
          Tree.refit();
        },
      }, icon("close"))),
    id === state.home
      ? h("div", { class: "home-badge", title: "Program ve bu ağaç her açıldığında bu kişiden başlar" }, icon("home"), "Başlangıç kişisi")
      : null,
    h("div", { class: "buttons" },
      h("button", { onclick: () => editPerson(p) }, icon("edit"), "Düzenle"),
      h("button", { "data-menu": "", "aria-haspopup": "menu", onclick: addMenu }, icon("personAdd"), "Akraba ekle"),
      h("button", { class: "icon-btn", "data-menu": "", "aria-haspopup": "menu", title: "Diğer işlemler", "aria-label": "Diğer işlemler", onclick: moreMenu }, icon("more"))),
    p.placeholder ? h("p", { class: "warn" }, "Yer tutucu: bu kişinin PDF'te kendi satırı yok; bilgilerini Düzenle ile girebilirsiniz.") : null,
    h("section", {}, h("h3", {}, "Aile"), family.length ? family : h("p", { class: "note" }, "Henüz bağlı akraba yok.")),
    info.length
      ? h("section", {}, h("h3", {}, "Bilgiler"),
        h("dl", { class: "info" }, info.map(([k, v, wide]) => {
          const edited = manual.has(infoField(k));
          return h("div", { class: wide ? "wide" : "", title: edited ? "Elle düzeltildi" : null },
            h("dt", {}, k, edited ? icon("edit") : null), h("dd", {}, v));
        })))
      : null,
    p.notes ? h("section", {}, h("h3", {}, "Notlar"), h("div", { class: "notes" }, p.notes)) : null,
    h("section", { class: "sources" }, h("h3", {}, "Kaynak"),
      sources.length
        ? sources.map((x) => h("div", {}, `${x.file_name} — "${x.relation_text}"`))
        : "Elle eklendi (PDF kaynağı yok)"),
  ].filter(Boolean));
  if (box.dataset.person !== String(id)) box.scrollTop = 0;
  box.dataset.person = id;
  box.hidden = false;
}

/** Var olan iki kişi arasında ebeveyn ya da eş bağı kurar. */
async function linkExisting(p) {
  const kind = h("select", {},
    h("option", { value: "father" }, "babası"),
    h("option", { value: "mother" }, "annesi"),
    h("option", { value: "child" }, "çocuğu"),
    h("option", { value: "spouse" }, "eşi"));
  const other = h("select", {}, state.persons.filter((x) => x.id !== p.id).map((x) =>
    h("option", { value: String(x.id) }, `${fullName(x)} ${yearsOf(x) ? "(" + yearsOf(x) + ")" : ""}`)));
  const body = h("div", {}, h("p", {}, other, " kişisi, ", fullName(p), " kişisinin ", kind, " olsun."));
  const v = await openDialog("Mevcut kişiyle bağla", body, [
    { label: "Vazgeç", value: null },
    { label: "Bağla", value: "ok", primary: true },
  ]);
  if (v !== "ok" || !other.value) return;
  const o = Number(other.value);
  const op = state.byId.get(o);
  if (kind.value === "father") await call("set_parent", { child: p.id, parent: o, role: "E" });
  else if (kind.value === "mother") await call("set_parent", { child: p.id, parent: o, role: "K" });
  else if (kind.value === "spouse") await call("set_spouse", { a: p.id, b: o });
  else {
    if (p.sex !== "E" && p.sex !== "K") return toast("Önce cinsiyeti girin", true);
    await call("set_parent", { child: o, parent: p.id, role: p.sex });
  }
  toast(`${fullName(op)} bağlandı`);
  await refresh(true);
}

function wire() {
  $("tree-select").onchange = async (e) => afterTreeChange(await call("switch_tree", { name: e.target.value }));
  $("btn-tree-more").onclick = treeMenu;
  // Ağaçta tek tıklama bilgileri gösterir, çift tıklama ağacı o kişiden başlatır
  Tree.onContext = (e, id) => personMenu(e, id);
  document.addEventListener("click", (e) => {
    if (!e.target.closest("#ctx-menu, [data-menu]")) closeMenu();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const anchor = menuAnchor;
      closeMenu();
      anchor?.focus();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f" && !$("dlg").open) {
      e.preventDefault();
      $("search").focus();
      $("search").select();
    }
  });
  window.addEventListener("blur", closeMenu);
  Tree.init((id) => selectInTree(id), (id) => {
    if (state.tab === "relation") {
      state.selected = id;
      state.root = id;
      setTab("ancestors");
    } else select(id);
  });
  $("btn-import").onclick = $("btn-empty-import").onclick = async () => {
    if (await importFlow()) await refresh();
  };
  $("btn-add").onclick = $("btn-empty-add").onclick = async () => {
    const input = await personForm("Yeni kişi");
    if (!input) return;
    state.selected = await call("create_person", { input, relation: null });
    await refresh();
  };
  $("search").oninput = (e) => {
    state.search = e.target.value;
    renderList();
  };
  for (const b of document.querySelectorAll("[data-tab]")) b.onclick = () => setTab(b.dataset.tab);
  for (const b of document.querySelectorAll("[data-view]")) {
    b.onclick = () => {
      state.view = b.dataset.view;
      settings.view = state.view;
      saveSettings();
      markActive();
      render();
    };
  }
  // Açılış görünümü: son seçilen (varsayılan Ata + Soy, Yatay)
  if (["ancestors", "descendants", "both"].includes(settings.tab)) state.tab = settings.tab;
  if (["Vertical", "Horizontal", "Radial", "Text"].includes(settings.view)) state.view = settings.view;
  markActive();
  // Kuşak sayısı: 2-15, son seçim hatırlanır
  state.gens = Math.min(15, Math.max(2, Number(settings.gens) || 8));
  for (let g = 2; g <= 15; g++) $("gens").append(h("option", { value: String(g), selected: g === state.gens }, String(g)));
  $("gens").onchange = (e) => {
    state.gens = Number(e.target.value);
    settings.gens = state.gens;
    saveSettings();
    render();
  };
  $("btn-fit").onclick = () => Tree.fit();
  $("btn-zoom-in").onclick = () => Tree.zoomBy(1.25);
  $("btn-zoom-out").onclick = () => Tree.zoomBy(0.8);
  $("btn-export-view").onclick = exportFlow;
  // Üst çubuk tema seçicisi
  const sw = $("theme-switch");
  for (const [id, label, bg, ac] of THEMES) {
    sw.append(h("button", {
      class: "theme-option",
      "data-theme": id,
      onclick: () => {
        settings.theme = id;
        saveSettings();
        applyTheme();
        render(true);
      },
    }, h("span", { class: "theme-swatch" + (id === "system" ? " system" : ""), style: bg ? `--sw-bg:${bg};--sw-ac:${ac}` : null }), label));
  }
  $("btn-theme-menu").onclick = (e) => {
    e.stopPropagation();
    closeMenu();
    e.currentTarget.setAttribute("aria-expanded", String(sw.classList.toggle("open")));
  };
  document.addEventListener("click", (e) => {
    if (e.target.closest("#theme-group")) return;
    sw.classList.remove("open");
    $("btn-theme-menu").setAttribute("aria-expanded", "false");
  });
  applyTheme();
  $("btn-settings").onclick = async () => {
    const sel = h("select", {},
      h("option", { value: "cross", selected: settings.death === "cross" }, "† işareti"),
      h("option", { value: "o", selected: settings.death === "o" }, "(ö.) yazısı"),
      h("option", { value: "none", selected: settings.death === "none" }, "Gösterme"));
    const col = h("select", {},
      h("option", { value: "twins", selected: settings.collapse !== "merge" }, "İkiz kart: her kolda yerinde, aynı renk (önerilen)"),
      h("option", { value: "merge", selected: settings.collapse === "merge" }, "Tek kart: ikinci koldan renkli birleşme oku"));
    const theme = h("select", {}, THEMES.map(([id, label]) => h("option", { value: id, selected: settings.theme === id }, label)));
    const accent = h("select", {}, Object.entries(ACCENTS).map(([k, a]) =>
      h("option", { value: k, selected: settings.accent === k }, a.label)));
    // Seçimler anında önizlenir; vazgeçilirse eski hale döner
    const before = { theme: settings.theme, accent: settings.accent };
    const preview = () => {
      settings.theme = theme.value;
      settings.accent = accent.value;
      applyTheme();
    };
    theme.onchange = preview;
    accent.onchange = preview;
    const body = h("div", { class: "settings" },
      h("label", {}, "Tema", theme),
      h("label", {}, "Vurgu rengi", accent),
      h("label", {}, "Vefat etmiş kişilerin adının yanında", sel),
      h("label", {}, "Akraba evliliğindeki ortak atalar", col));
    const v = await openDialog("Ayarlar", body, [
      { label: "Vazgeç", value: null },
      { label: "Kaydet", value: "ok", primary: true },
    ]);
    if (v !== "ok") {
      Object.assign(settings, before);
      applyTheme();
      return;
    }
    settings.theme = theme.value;
    settings.accent = accent.value;
    settings.death = sel.value;
    settings.collapse = col.value;
    saveSettings();
    renderList();
    await renderDetail();
    await render();
  };
  $("rel-a").onchange = (e) => {
    state.relA = e.target.value ? Number(e.target.value) : null;
    render();
  };
  $("rel-b").onchange = (e) => {
    state.relB = e.target.value ? Number(e.target.value) : null;
    render();
  };
  window.addEventListener("resize", () => Tree.refit());
}

placeIcons(document);
wire();
call("list_trees").then(async (l) => {
  renderTrees(l);
  state.home = await call("get_home");
  refresh();
});
