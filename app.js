import { ENDPOINT, FULL_NAME } from "./config.js?v=10";
import { BEREICHE } from "./bilder.js?v=10";

const $ = id => document.getElementById(id);
const MAX = 30 * 1024 * 1024;
const KEY = new URLSearchParams(location.hash.slice(1)).get("k") || "";
const TOUCH = matchMedia("(pointer:coarse)").matches;

async function post(data) {
  // text/plain vermeidet die CORS-Vorabfrage, die Google Apps Script nicht beantwortet.
  const r = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ key: KEY, ...data }) });
  const j = await r.json(); if (!j.ok) throw new Error(j.error || "unbekannt"); return j;
}
const toBlob = async b64 => (await fetch("data:image/jpeg;base64," + b64)).blob();

/* Galerie: feste Bereiche, neue Uploads kommen als eigener Bereich ans Ende. */
const hole = async pfad => { const r = await fetch(pfad); return r.ok ? r.blob() : null; };
const bild = ([file, title, w, h]) => ({ title, w, h, src: "bilder/" + file, load: () => hole("bilder/" + file), small: () => hole("bilder/klein/" + file) });
const fest = BEREICHE.map(([name, list]) => ({ name, works: list.map(e => Array.isArray(e[1]) ? { title: e[0], parts: e[1].map(bild) } : bild(e)) }));
let neu = [], room = null;
const groups = () => neu.length ? [...fest, { name: "Neu dazugekommen", works: neu }] : fest;

function show() {
  $("groups").replaceChildren(...groups().map((g, i) => { const b = document.createElement("button"); b.textContent = g.name; b.onclick = () => { moved(); room ? room.group(i) : document.querySelectorAll("#plain h2")[i].scrollIntoView({ behavior: "smooth" }); }; return b; }));
  if (room) return room.setWorks(groups());
  // Ohne 3D: dieselben Arbeiten als einfache Seite.
  document.body.classList.add("flat"); $("room").hidden = true; $("plain").hidden = false;
  $("plain").replaceChildren(...groups().flatMap(g => {
    const h = document.createElement("h2"); h.textContent = g.name;
    return [h, ...g.works.flatMap(w => w.parts ? w.parts.map(p => ({ ...p, title: `${w.title}, ${p.title}` })) : [w]).filter(w => w.src).map(w => { const f = document.createElement("figure"), i = new Image(); i.loading = "lazy"; i.width = w.w; i.height = w.h; i.src = w.src; i.alt = w.title; const c = document.createElement("figcaption"); c.textContent = w.title; f.append(i, c); return f; })];
  }));
}
function moved() { $("hint").classList.add("off"); }
try {
  const { createRoom } = await import("./room.js?v=10");
  room = createRoom($("room"), {
    name: FULL_NAME, onWalk: moved,
    onMove(s, zoom) {
      const b = document.createElement("strong"), n = document.createElement("span");
      b.textContent = s.kind === "intro" ? FULL_NAME : s.title || `Bild ${s.nr}`;
      n.textContent = s.kind === "work" ? s.parts.length > 1 ? `${s.parts[s.part].title}, Bild ${s.part + 1} von ${s.parts.length}` : groups()[s.group].name : s.kind === "head" ? `${s.count} Arbeiten` : "Portfolio";
      $("where").replaceChildren(b, n); $("small").hidden = !zoom;
      [...$("groups").children].forEach((c, i) => { const on = i === s.group; if (on && !c.hasAttribute("aria-current")) $("groups").scrollTo({ left: c.offsetLeft - 20, behavior: "smooth" }); c.toggleAttribute("aria-current", on); });
    },
  });
  $("walk").hidden = $("hint").hidden = false;
  $("hint").textContent = TOUCH ? "Wisch dich an der Wand entlang. Tipp ein Bild an, dann wird es groß." : "Scroll dich an der Wand entlang. Klick ein Bild an, dann wird es groß.";
} catch (e) { console.error(e); }
show();

// Alles, was schon im Drive liegt, hängt für jeden mit dem persönlichen Link.
const loaded = (async () => {
  if (!ENDPOINT || !KEY) return;
  try {
    const { items } = await post({ action: "list" });
    neu = items.map(w => ({ ...w, load: async () => { const { data } = await post({ action: "thumb", file: w.file }); return data ? toBlob(data) : null; } }));
    if (neu.length) show();
  } catch (e) { console.error("Galerie konnte nicht geladen werden", e); }
})();

/* Upload */
let items = [], busy = false, sentAbout = "";
const panel = $("panel"), note = t => { $("note").textContent = t; };
const label = () => { $("send").textContent = items.length > 1 ? `${items.length} Dateien hochladen` : "Hochladen"; };
function openPanel() { room?.unzoom(); if (!panel.open) panel.showModal(); if (!ENDPOINT) note("Der Upload wird gerade noch eingerichtet. Bald kannst du hier alles hochladen."); }
$("openUpload").onclick = openPanel;
$("close").onclick = () => panel.close();
$("prev").onclick = () => { moved(); room.step(-1); };
$("next").onclick = () => { moved(); room.step(1); };
$("small").onclick = () => room.unzoom();
$("home").onclick = () => room ? room.home() : scrollTo({ top: 0, behavior: "smooth" });

async function thumbnail(file) {
  try {
    const b = await createImageBitmap(file), f = Math.min(1, 1200 / Math.max(b.width, b.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(b.width*f)); c.height = Math.max(1, Math.round(b.height*f));
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(b, 0, 0, c.width, c.height); b.close();
    return await new Promise(r => c.toBlob(r, "image/jpeg", .84));
  } catch { return null; }
}
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const field = (ph, max) => { const i = make("input"); i.placeholder = ph; i.setAttribute("aria-label", ph); i.maxLength = max; return i; };
async function addFiles(files) {
  if (busy) return;
  const bad = [];
  for (const file of files) {
    if (!/^image\/|^application\/pdf$/.test(file.type) && !/\.(heic|heif|tiff?|pdf|ai|eps|psd|indd|svg|zip|docx?|pptx?)$/i.test(file.name)) { bad.push(`${file.name}: Dieses Dateiformat geht nicht.`); continue; }
    if (file.size > MAX) { bad.push(`${file.name} ist größer als 30 MB.`); continue; }
    const thumb = await thumbnail(file), li = make("li");
    let pic;
    if (thumb) { pic = new Image(); pic.src = URL.createObjectURL(thumb); pic.alt = ""; pic.className = "thumb"; }
    else pic = make("div", "thumb", "Keine Vorschau");
    const state = make("span", "file", file.name), del = make("button", "btn plain", "Entfernen"); del.type = "button";
    const more = make("details"); more.append(make("summary", "", "Titel ergänzen"));
    const it = { id: crypto.randomUUID(), file, thumb, li, state, del, title: field("Titel", 150), info: field("Kunde, Jahr, deine Rolle", 300) };
    more.append(it.title, it.info);
    del.onclick = () => { items = items.filter(x => x !== it); li.remove(); label(); };
    li.append(pic, state, del, more); $("list").append(li); items.push(it); label();
  }
  note(bad.join(" "));
}
$("files").onchange = async e => { const f = [...e.target.files]; e.target.value = ""; await addFiles(f); };
const drop = $("drop");
panel.addEventListener("dragover", e => { e.preventDefault(); drop.classList.add("over"); });
panel.addEventListener("dragleave", () => drop.classList.remove("over"));
panel.addEventListener("drop", e => { e.preventDefault(); drop.classList.remove("over"); addFiles([...e.dataTransfer.files]); });
addEventListener("dragover", e => e.preventDefault()); addEventListener("drop", e => e.preventDefault());
addEventListener("beforeunload", e => { if (busy) e.preventDefault(); });

const base64 = file => new Promise((ok, no) => {
  const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1] || ""); r.onerror = () => no(r.error); r.readAsDataURL(file);
});
const REASON = { key: "Der Link ist nicht vollständig. Öffne ihn noch einmal genau so, wie du ihn bekommen hast.", full: "Der Ordner nimmt gerade nichts mehr an. Sag kurz Bescheid.", type: "Dieses Dateiformat geht nicht." };

$("form").onsubmit = async e => {
  e.preventDefault(); if (busy) return;
  const about = $("about").value.trim(), newAbout = about && about !== sentAbout;
  if (!items.length && !newAbout) return note("Wähl zuerst mindestens eine Datei aus.");
  if (!ENDPOINT) return note("Der Upload wird gerade noch eingerichtet. Bald kannst du hier alles hochladen.");
  if (!KEY) return note(REASON.key);
  busy = true; $("send").disabled = $("files").disabled = $("about").disabled = true; note("");
  await loaded;
  const queue = [...items], ready = []; let next = 0, done = 0, failed = 0;
  const progress = () => { $("send").textContent = `${done} von ${queue.length} angekommen`; };
  const worker = async () => {
    while (next < queue.length) {
      const n = next++, it = queue[n];
      it.del.hidden = true; it.title.disabled = it.info.disabled = true;
      it.state.className = "file"; it.state.textContent = "Lädt hoch";
      try {
        const title = it.title.value.trim(), info = it.info.value.trim();
        const r = await post({ action: "file", id: it.id, order: Date.now() + n, name: it.file.name, type: it.file.type, title, info, data: await base64(it.file), thumb: it.thumb ? await base64(it.thumb) : "" });
        if (it.thumb) ready[n] = { file: r.file, title, info, load: async () => it.thumb };
        items = items.filter(x => x !== it); it.li.remove(); done++;
      } catch (err) {
        failed++; it.state.className = "file bad"; it.state.textContent = REASON[err.message] || "Nicht angekommen. Versuch es noch einmal.";
        it.del.hidden = false; it.title.disabled = it.info.disabled = false;
      }
      progress();
    }
  };
  if (queue.length) { progress(); await Promise.all([worker(), worker()]); }
  if (ready.some(Boolean)) { neu = [...neu, ...ready.filter(Boolean)]; show(); }
  let aboutFailed = false;
  if (newAbout) try { await post({ action: "about", id: crypto.randomUUID(), text: about }); sentAbout = about; } catch { aboutFailed = true; }
  busy = false; $("send").disabled = $("files").disabled = $("about").disabled = false; label();
  if (failed || aboutFailed) {
    return note([done && `${done} angekommen.`, failed && `${failed} nicht angekommen, du findest ${failed === 1 ? "es" : "sie"} noch in der Liste.`, aboutFailed && "Dein Text ist nicht angekommen. Tippe noch einmal auf Hochladen."].filter(Boolean).join(" "));
  }
  note(done ? `${done === 1 ? "Deine Datei ist" : `Alle ${done} Dateien sind`} angekommen, danke dir!` : "Dein Text ist da, danke dir!");
  if (ready.some(Boolean)) room?.group(fest.length);
};

if (new URLSearchParams(location.search).has("test")) window.galerie = room;
