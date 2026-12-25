import { ENDPOINT, NAME } from "./config.js";

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
const MAX = 30 * 1024 * 1024;
const KEY = new URLSearchParams(location.hash.slice(1)).get("k") || "";

/* Kleine Vorschauen bleiben in Alis Browser, damit die Bilder beim nächsten Besuch noch hängen. */
const db = new Promise((ok, no) => {
  const r = indexedDB.open("galerie", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("works", { autoIncrement: true });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
db.catch(() => {});
const store = async (mode, fn) => {
  try {
    const s = (await db).transaction("works", mode).objectStore("works"), r = fn(s);
    return await new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  } catch { return null; }
};

const hung = [];
let room = null;
try {
  const { createRoom, SLOT_COUNT } = await import("./room.js");
  room = createRoom($("room"), {
    name: NAME,
    onMove(stop, n, last) {
      const w = hung[stop.slot];
      $("where").textContent = stop.label || (w ? w.title || "Ohne Titel" : "Noch leer");
      $("prev").disabled = n === 0; $("next").disabled = n === last;
    },
    onPick(i) { if (!hung[i]) openPanel(); },
  });
  room.slots = SLOT_COUNT;
} catch (e) { console.error(e); }

async function hang(work) {
  hung.push(work); const i = hung.length - 1;
  if (room && work.thumb && i < room.slots) await room.hang(i, work.thumb).catch(console.error);
  return i;
}
for (const w of await store("readonly", s => s.getAll()) || []) await hang(w);
room?.refresh();

/* Gespräch */
const say = async (text, cls = "") => {
  const p = document.createElement("p"); p.className = "dots"; p.textContent = "..."; $("log").append(p);
  await wait(Math.min(1300, 350 + text.length * 9));
  p.className = cls; p.textContent = text; await wait(250);
};
const ask = opts => new Promise(done => {
  $("replies").replaceChildren(...opts.map(([label, value]) => {
    const b = document.createElement("button"); b.className = "btn"; b.textContent = label;
    b.onclick = () => {
      $("replies").replaceChildren(); $("log").replaceChildren();
      const p = document.createElement("p"); p.className = "me"; p.textContent = label; $("log").append(p);
      done(value);
    };
    return b;
  }));
});
function explore() {
  $("chat").hidden = true; $("openUpload").hidden = false;
  if (room) { room.free = true; $("walk").hidden = false; $("room").focus({ preventScroll: true }); }
}
async function talk() {
  await say(`Hi, bist du ${NAME}?`, "first");
  while (!await ask([["Ja, bin ich", true], ["Nein", false]])) {
    await say(`Dann war der Link für jemand anderen gedacht. Gib ihn gern an ${NAME} weiter.`);
    await say(`Oder bist du doch ${NAME}?`);
  }
  if (hung.length) await say("Schön, dass du wieder da bist. Deine Bilder hängen schon.");
  else {
    await say("Schön, dass du da bist. Das hier wird deine eigene Galerie: zwei Räume, durch die man im Browser laufen kann.");
    await say("Noch sind die Leinwände leer. Lad bitte deine Bilder hoch, damit wir die Räume füllen können.");
  }
  for (;;) {
    const a = await ask([["Bilder hochladen", "up"], ["Erst mal umschauen", "look"], ["Was soll ich schicken?", "what"]]);
    if (a === "what") {
      await say("Fotos oder Scans von deinen Werken. Am besten gerade von vorn, bei Tageslicht und ohne Blitz.");
      await say("Schick die größte Datei, die du hast. Titel, Jahr, Technik und Maße kannst du dazuschreiben, musst du aber nicht.");
      continue;
    }
    explore(); if (a === "up") openPanel();
    return;
  }
}

/* Upload */
let items = [], busy = false, sentAbout = "";
const panel = $("panel"), note = t => { $("note").textContent = t; };
function openPanel() { if (!panel.open) panel.showModal(); }
$("openUpload").onclick = openPanel;
$("close").onclick = () => panel.close();
$("prev").onclick = () => room.step(-1);
$("next").onclick = () => room.step(1);

async function thumbnail(file) {
  try {
    const b = await createImageBitmap(file), f = Math.min(1, 1200 / Math.max(b.width, b.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(b.width*f)); c.height = Math.max(1, Math.round(b.height*f));
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(b, 0, 0, c.width, c.height); b.close();
    return await new Promise(r => c.toBlob(r, "image/jpeg", .86));
  } catch { return null; }
}
const field = (ph, max) => {
  const i = document.createElement("input"); i.placeholder = ph; i.setAttribute("aria-label", ph); i.maxLength = max; return i;
};
async function addFiles(files) {
  if (busy) return;
  const bad = [];
  for (const file of files) {
    if (!/^image\/|^application\/pdf$/.test(file.type) && !/\.(heic|heif|tiff?|pdf)$/i.test(file.name)) { bad.push(`${file.name} ist kein Bild und kein PDF.`); continue; }
    if (file.size > MAX) { bad.push(`${file.name} ist größer als 30 MB.`); continue; }
    const thumb = await thumbnail(file), li = document.createElement("li");
    let pic;
    if (thumb) { pic = new Image(); pic.src = URL.createObjectURL(thumb); pic.alt = ""; }
    else { pic = document.createElement("div"); pic.textContent = "Keine Vorschau"; }
    pic.className = "thumb";
    const meta = document.createElement("div"); meta.className = "meta";
    const row = document.createElement("div"); row.className = "row";
    const state = document.createElement("span"); state.textContent = file.name;
    const del = document.createElement("button"); del.type = "button"; del.className = "btn plain"; del.textContent = "Entfernen";
    const it = { id: crypto.randomUUID(), file, thumb, li, state, del, title: field("Titel", 150), info: field("Jahr, Technik, Maße", 300) };
    del.onclick = () => { items = items.filter(x => x !== it); li.remove(); };
    row.append(state, del); meta.append(it.title, it.info, row); li.append(pic, meta); $("list").append(li); items.push(it);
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
async function post(data) {
  // text/plain vermeidet die CORS-Vorabfrage, die Google Apps Script nicht beantwortet.
  const r = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ key: KEY, ...data }) });
  const j = await r.json(); if (!j.ok) throw new Error(j.error || "unbekannt"); return j;
}
const REASON = { key: "Der Link ist nicht vollständig. Öffne ihn noch einmal genau so, wie du ihn bekommen hast.", full: "Der Ordner nimmt gerade nichts mehr an. Sag kurz Bescheid.", type: "Dieses Dateiformat geht nicht." };

$("form").onsubmit = async e => {
  e.preventDefault(); if (busy) return;
  const about = $("about").value.trim(), newAbout = about && about !== sentAbout;
  if (!items.length && !newAbout) return note("Wähl zuerst mindestens ein Bild aus.");
  if (!ENDPOINT) return note("Der Upload ist noch nicht eingerichtet.");
  if (!KEY) return note(REASON.key);
  busy = true; $("send").disabled = $("files").disabled = $("about").disabled = true;
  const queue = [...items]; let done = 0, failed = 0, first = -1;
  for (const it of queue) {
    $("send").textContent = `Lädt ${done + failed + 1} von ${queue.length} hoch`;
    it.del.hidden = true; it.title.disabled = it.info.disabled = true;
    it.state.className = ""; it.state.textContent = "Lädt hoch";
    try {
      const title = it.title.value.trim(), info = it.info.value.trim();
      await post({ action: "file", id: it.id, name: it.file.name, type: it.file.type, title, info, data: await base64(it.file) });
      const work = { title, info, thumb: it.thumb };
      await store("readwrite", s => s.add(work));
      const slot = await hang(work); if (first < 0) first = slot;
      items = items.filter(x => x !== it); it.li.remove(); done++;
    } catch (err) {
      failed++; it.state.className = "bad"; it.state.textContent = REASON[err.message] || "Nicht angekommen. Versuch es noch einmal.";
      it.del.hidden = false; it.title.disabled = it.info.disabled = false;
    }
  }
  let aboutFailed = false;
  if (newAbout) try { await post({ action: "about", id: crypto.randomUUID(), text: about }); sentAbout = about; } catch { aboutFailed = true; }
  busy = false; $("send").disabled = $("files").disabled = $("about").disabled = false; $("send").textContent = "Hochladen";
  if (failed || aboutFailed) {
    return note([done && `${done} angekommen.`, failed && `${failed} nicht angekommen, sie stehen noch in der Liste.`, aboutFailed && "Dein Text ist nicht angekommen. Tippe noch einmal auf Hochladen."].filter(Boolean).join(" "));
  }
  note(""); panel.close(); room?.refresh();
  if (first >= 0 && room && first < room.slots) room.visit(first);
  $("log").replaceChildren(); $("replies").replaceChildren(); $("chat").hidden = false; $("walk").hidden = true;
  await say(done ? `${done === 1 ? "Dein Bild ist" : `Deine ${done} Bilder sind`} angekommen. Danke dir!` : "Dein Text ist angekommen. Danke dir!");
  await ask([["Weiter durch die Galerie", 1]]); explore();
};

talk();
