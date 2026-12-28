import { ENDPOINT, NAME, FULL_NAME } from "./config.js?v=7";
import { BILDER } from "./bilder.js?v=7";

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
const MAX = 30 * 1024 * 1024;
const KEY = new URLSearchParams(location.hash.slice(1)).get("k") || "";
const TOUCH = matchMedia("(pointer:coarse)").matches;

async function post(data) {
  // text/plain vermeidet die CORS-Vorabfrage, die Google Apps Script nicht beantwortet.
  const r = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ key: KEY, ...data }) });
  const j = await r.json(); if (!j.ok) throw new Error(j.error || "unbekannt"); return j;
}
const toBlob = async b64 => (await fetch("data:image/jpeg;base64," + b64)).blob();

/* Hinweis zur Steuerung: bleibt, bis man losläuft. Gedrückte Tasten leuchten mit. */
let leaving = 0;
function moved() {
  if (leaving || $("hint").hidden) return;
  $("hint").classList.add("used"); $("stick").classList.remove("demo");
  leaving = setTimeout(() => $("hint").classList.add("off"), 2500);
}
for (const [type, on] of [["keydown", true], ["keyup", false]]) addEventListener(type, e => {
  for (const k of document.querySelectorAll("#hint kbd")) if (k.dataset.k.split(" ").includes(e.code)) k.classList.toggle("on", on);
});

/* Galerie */
// Die feste Auswahl hängt immer, neue Uploads kommen dahinter.
const fest = BILDER.map(([file, title]) => ({ title, load: async () => { const r = await fetch("bilder/" + file); return r.ok ? r.blob() : null; } }));
let works = fest, room = null;
try {
  const { createRoom } = await import("./room.js?v=7");
  room = createRoom($("room"), {
    name: FULL_NAME,
    onMove(i, here, rooms) {
      const w = works[i];
      $("where").textContent = i === null ? `Raum ${here + 1} von ${rooms}` : w ? w.title || `Bild ${i + 1} von ${works.length}` : "Noch leer";
    },
    onPick(i) { if (!works[i]) openPanel(); },
    onWalk: moved,
  });
  room.setWorks(works);
} catch (e) { console.error(e); }

// Alles, was schon im Drive liegt, hängt für jeden mit dem persönlichen Link.
const loaded = (async () => {
  if (!ENDPOINT || !KEY) return;
  try {
    const { items } = await post({ action: "list" });
    works = [...fest, ...items.map(w => ({ ...w, load: async () => { const { data } = await post({ action: "thumb", file: w.file }); return data ? toBlob(data) : null; } }))];
    room?.setWorks(works);
  } catch (e) { console.error("Galerie konnte nicht geladen werden", e); }
})();

/* Gespräch */
const say = async (text, cls = "") => {
  const p = document.createElement("p"); p.className = "dots"; p.textContent = "..."; $("log").append(p);
  await wait(Math.min(1100, 300 + text.length * 8));
  p.className = cls; p.textContent = "";
  text.split(/\[(.+?)\]\((.+?)\)/).forEach((t, i, all) => {        // [Text](Adresse) wird ein Link
    if (i % 3 === 0) p.append(t);
    if (i % 3 === 1) { const a = document.createElement("a"); a.textContent = t; a.href = all[i+1]; a.target = "_blank"; a.rel = "noopener"; p.append(a); }
  });
  $("log").scrollTop = 1e6; await wait(350);
};
const ask = opts => new Promise(done => {
  $("replies").replaceChildren(...opts.map(([label, value], i) => {
    const b = document.createElement("button"); b.className = i ? "btn" : "btn main"; b.textContent = label;
    b.onclick = () => {
      $("replies").replaceChildren(); $("log").replaceChildren();
      const p = document.createElement("p"); p.className = "me"; p.textContent = label; $("log").append(p);
      done(value);
    };
    return b;
  }));
});
let hinted = false;
function explore() {
  $("chat").hidden = true; $("openUpload").hidden = false;
  if (!room) return;
  $("walk").hidden = false; $("stick").hidden = !TOUCH; $("room").focus({ preventScroll: true });
  if (hinted) return; hinted = true;
  $("hint").hidden = false; $("hint").classList.toggle("touch", TOUCH); $("stick").classList.toggle("demo", TOUCH);
}
async function talk() {
  await say(`Hi, bist du ${NAME}?`, "first");
  while (!await ask([["Ja, bin ich", true], ["Nee", false]])) {
    await say(`Ah okay, dann ist der Link falsch gelandet. Schick ihn mal an ${NAME} weiter.`);
    await say("Oder bist du's doch?");
  }
  await Promise.race([loaded, wait(4000)]);
  if (works.length > fest.length) await say("Hey, da bist du ja wieder! Deine Sachen hängen schon. Wenn dir noch was einfällt, immer her damit.");
  else {
    await say("Hey, schön dass du da bist! Wir bauen dir gerade eine eigene Portfolio-Seite.");
    await say("Die Idee haben wir von [Frantz Lamothe](https://frantz-lamothe.com/), das ist ein Maler. Auf seiner Seite läufst du durch eine Galerie und schaust dir seine Bilder an. Fanden wir richtig stark, also gibt's das jetzt für dich, mit deinem Logo.");
    await say("Ein paar deiner besten Arbeiten hängen schon. Lauf einfach mal durch. Wenn dir was fehlt, her damit, ums Aufhängen musst du dich nicht kümmern.");
  }
  for (;;) {
    const a = await ask([["Galerie anschauen", "look"], ["Mehr hochladen", "up"], ["Was braucht ihr genau?", "what"]]);
    if (a === "what") {
      await say("Alles, worauf du stolz bist: Kampagnen, Shootings, Logos, Entwürfe. Bilder oder PDFs, am liebsten in voller Auflösung.");
      await say("Du kannst alles auf einmal auswählen. Titel kannst du dazuschreiben, muss aber nicht sein.");
      continue;
    }
    explore(); if (a === "up") openPanel();
    return;
  }
}

/* Steuerkreis für Touch */
{
  const s = $("stick"), knob = s.firstElementChild; let id = null;
  const set = (x, y) => { if (room) { room.stick.x = x; room.stick.y = -y; } knob.style.transform = `translate(${x*36}px,${y*36}px)`; };
  const read = e => { const r = s.getBoundingClientRect(); let x = (e.clientX-r.left-r.width/2)/45, y = (e.clientY-r.top-r.height/2)/45; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } set(x, y); };
  s.addEventListener("pointerdown", e => { id = e.pointerId; s.setPointerCapture(id); room?.halt(); moved(); read(e); });
  s.addEventListener("pointermove", e => { if (e.pointerId === id) read(e); });
  for (const t of ["pointerup", "pointercancel"]) s.addEventListener(t, e => { if (e.pointerId === id) { id = null; set(0, 0); } });
}

/* Upload */
let items = [], busy = false, sentAbout = "";
const panel = $("panel"), note = t => { $("note").textContent = t; };
const label = () => { $("send").textContent = items.length > 1 ? `${items.length} Bilder hochladen` : "Hochladen"; };
function openPanel() { if (!panel.open) panel.showModal(); }
$("openUpload").onclick = openPanel;
$("close").onclick = () => panel.close();
$("prev").onclick = () => { moved(); room.step(-1); };
$("next").onclick = () => { moved(); room.step(1); };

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
    if (!/^image\/|^application\/pdf$/.test(file.type) && !/\.(heic|heif|tiff?|pdf)$/i.test(file.name)) { bad.push(`${file.name} ist kein Bild und kein PDF.`); continue; }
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
  if (!items.length && !newAbout) return note("Wähl zuerst mindestens ein Bild aus.");
  if (!ENDPOINT) return note("Der Upload ist noch nicht eingerichtet.");
  if (!KEY) return note(REASON.key);
  busy = true; $("send").disabled = $("files").disabled = $("about").disabled = true; note("");
  await loaded;
  const queue = [...items], ready = [], first = works.length; let next = 0, done = 0, failed = 0;
  const progress = () => { $("send").textContent = `${done} von ${queue.length} angekommen`; };
  const worker = async () => {
    while (next < queue.length) {
      const n = next++, it = queue[n];
      it.del.hidden = true; it.title.disabled = it.info.disabled = true;
      it.state.className = "file"; it.state.textContent = "Lädt hoch";
      try {
        const title = it.title.value.trim(), info = it.info.value.trim();
        const r = await post({ action: "file", id: it.id, order: Date.now() + n, name: it.file.name, type: it.file.type, title, info, data: await base64(it.file), thumb: it.thumb ? await base64(it.thumb) : "" });
        ready[n] = { file: r.file, title, info, load: async () => it.thumb };
        items = items.filter(x => x !== it); it.li.remove(); done++;
      } catch (err) {
        failed++; it.state.className = "file bad"; it.state.textContent = REASON[err.message] || "Nicht angekommen. Versuch es noch einmal.";
        it.del.hidden = false; it.title.disabled = it.info.disabled = false;
      }
      progress();
    }
  };
  if (queue.length) { progress(); await Promise.all([worker(), worker()]); }
  works = [...works, ...ready.filter(Boolean)]; if (done) room?.setWorks(works);
  let aboutFailed = false;
  if (newAbout) try { await post({ action: "about", id: crypto.randomUUID(), text: about }); sentAbout = about; } catch { aboutFailed = true; }
  busy = false; $("send").disabled = $("files").disabled = $("about").disabled = false; label();
  if (failed || aboutFailed) {
    return note([done && `${done} angekommen.`, failed && `${failed} nicht angekommen, du findest ${failed === 1 ? "es" : "sie"} noch in der Liste.`, aboutFailed && "Dein Text ist nicht angekommen. Tippe noch einmal auf Hochladen."].filter(Boolean).join(" "));
  }
  panel.close(); if (done) room?.visit(first);
  $("log").replaceChildren(); $("replies").replaceChildren(); $("chat").hidden = false; $("walk").hidden = $("stick").hidden = $("hint").hidden = true;
  await say(done ? `${done === 1 ? "Dein Bild ist da und hängt" : `Alle ${done} Bilder sind da und hängen`} schon an der Wand. Sieht direkt anders aus, oder? Danke dir!` : "Dein Text ist da, danke dir!");
  await ask([["Zeig mal", 1]]); explore();
};

if (new URLSearchParams(location.search).has("test")) window.galerie = room;
talk();
