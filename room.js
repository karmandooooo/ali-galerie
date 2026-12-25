import * as THREE from "three";

// Zwei Räume hintereinander, verbunden durch einen Bogen. Maße in Metern.
const W = 12, H = 5, D = 10, GAP = 0.35, EYE = 1.62, HANG = 1.72;
const Z1 = -D / 2, Z2 = Z1 - GAP, Z3 = Z2 - D;
const PI = Math.PI;

const SLOTS = [
  ...[3.1, 0, -3.1].map(z => ({ x: -W/2, z, r: PI/2, room: 1 })),
  { x: -3.7, z: Z1, r: 0, room: 1 }, { x: 3.7, z: Z1, r: 0, room: 1 },
  ...[-3.1, 0, 3.1].map(z => ({ x: W/2, z, r: -PI/2, room: 1 })),
  ...[Z2-3, Z2-7].map(z => ({ x: -W/2, z, r: PI/2, room: 2 })),
  ...[-3.7, 0, 3.7].map(x => ({ x, z: Z3, r: 0, room: 2 })),
  ...[Z2-7, Z2-3].map(z => ({ x: W/2, z, r: -PI/2, room: 2 })),
];
export const SLOT_COUNT = SLOTS.length;

const FORMATS = [[1.5,1.1],[1.1,1.5],[1.4,1.4],[1.2,1.6],[1.2,1.6],[1.7,1.15],[1.1,1.4],[1.4,1.1],[1.6,1.2],[1.2,1.5],[1.2,1.6],[2,1.5],[1.2,1.6],[1.4,1.4],[1.6,1.1]];

function canvas(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function wallTexture(hex) {
  return canvas(1536, 640, (g, w, h) => {
    g.fillStyle = hex; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { // Pinselspuren im Anstrich
      g.fillStyle = Math.random() > .5 ? "rgba(255,255,255,.007)" : "rgba(0,0,0,.009)";
      g.fillRect(Math.random()*w, Math.random()*h, 60+Math.random()*160, 20+Math.random()*90);
    }
    let s = g.createLinearGradient(0, 0, 0, h);    // Schatten an Decke und Boden
    s.addColorStop(0, "rgba(0,0,0,.24)"); s.addColorStop(.2, "rgba(0,0,0,0)");
    s.addColorStop(.8, "rgba(0,0,0,0)"); s.addColorStop(1, "rgba(0,0,0,.3)");
    g.fillStyle = s; g.fillRect(0, 0, w, h);
    s = g.createLinearGradient(0, 0, w, 0);        // Schatten in den Ecken
    s.addColorStop(0, "rgba(0,0,0,.28)"); s.addColorStop(.09, "rgba(0,0,0,0)");
    s.addColorStop(.91, "rgba(0,0,0,0)"); s.addColorStop(1, "rgba(0,0,0,.28)");
    g.fillStyle = s; g.fillRect(0, 0, w, h);
  });
}
function parquet() {                                // Fischgrät, nahtlos kachelbar
  const t = canvas(1024, 1024, (g, S) => {
    const u = 64, n = 4, tones = ["#a97a4e","#b5875a","#9d6f45","#ba8d60","#a57649"];
    g.fillStyle = "#7b5432"; g.fillRect(0, 0, S, S);
    const plank = (x, y, w, h, k) => {
      for (const ox of [-S,0,S]) for (const oy of [-S,0,S]) {
        const X = x+ox, Y = y+oy;
        if (X > S || Y > S || X+w < 0 || Y+h < 0) continue;
        g.fillStyle = tones[k % tones.length]; g.fillRect(X+1, Y+1, w-2, h-2);
        g.fillStyle = "rgba(60,30,10,.09)";
        for (let i = 1; i < 6; i++) w > h ? g.fillRect(X+2, Y+h*i/6, w-4, 1.5) : g.fillRect(X+w*i/6, Y+2, 1.5, h-4);
      }
    };
    // Jede Reihe ist um eine Brettbreite versetzt, Periode 2n Bretter.
    for (let r = 0; r < S/u; r++) for (let c = 0; c < S/u; c += 2*n) {
      plank(((r+c)*u) % S, r*u, n*u, u, r*7+c*3);
      plank(((r+c+n)*u) % S, (r-n+1)*u, u, n*u, r*5+c+2);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function createRoom(el, { name, onMove, onPick }) {
  const renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, powerPreference: "high-performance" });
  let ratio = Math.min(devicePixelRatio, 2), dirty = true, slow = 0;
  renderer.setPixelRatio(ratio);
  const scene = new THREE.Scene(); scene.background = new THREE.Color("#0f2d29");
  const cam = new THREE.PerspectiveCamera(55, 1, .05, 60); cam.rotation.order = "YXZ";
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const add = (geo, mat, x, y, z, ry = 0, rx = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0, "YXZ"); scene.add(m); dirty = true; return m;
  };
  const basic = o => new THREE.MeshBasicMaterial(o);

  // Bogen
  const aw = 1.25, spring = 2.0;
  const wallWithArch = () => {
    const s = new THREE.Shape([[-W/2,0],[-aw,0],[-aw,spring]].map(p => new THREE.Vector2(...p)));
    s.absarc(0, spring, aw, PI, 0, true);
    s.lineTo(aw, 0); s.lineTo(W/2, 0); s.lineTo(W/2, H); s.lineTo(-W/2, H);
    const g = new THREE.ShapeGeometry(s, 40), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i)/W + .5, uv.getY(i)/H);
    return g;
  };
  const reveal = () => {
    const pts = [[-aw,0],[-aw,spring]];
    for (let i = 1; i <= 40; i++) { const a = PI - PI*i/40; pts.push([Math.cos(a)*aw, spring+Math.sin(a)*aw]); }
    pts.push([aw,0]);
    const pos = [], idx = [];
    pts.forEach(([x,y], i) => { pos.push(x,y,Z1, x,y,Z2); if (i) { const a = i*2; idx.push(a-2,a-1,a, a,a-1,a+1); } });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
  };

  const wood = parquet();
  const glow = canvas(256, 384, (g, w, h) => {
    const s = g.createRadialGradient(w/2, h*.3, 0, w/2, h*.3, w*.5);
    g.save(); g.translate(0, h*-.02); g.scale(1, 1.45);
    const r = g.createRadialGradient(w/2, h*.33, 0, w/2, h*.33, w*.49);
    r.addColorStop(0, "rgba(255,226,170,.42)"); r.addColorStop(.55, "rgba(255,216,150,.17)"); r.addColorStop(1, "rgba(255,210,140,0)");
    g.fillStyle = r; g.fillRect(0, 0, w, h); g.restore();
  });
  const soft = canvas(128, 128, (g, w) => {
    g.filter = "blur(9px)"; g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(18, 18, w-36, w-36);
  });

  const build = (zc, color, skirt) => {
    const wt = basic({ map: wallTexture(color) }), side = new THREE.PlaneGeometry(D, H);
    add(side, wt, -W/2, H/2, zc, PI/2); add(side, wt, W/2, H/2, zc, -PI/2);
    const fl = wood.clone(); fl.repeat.set(W/2.6, D/2.6); fl.needsUpdate = true;
    add(new THREE.PlaneGeometry(W, D), basic({ map: fl }), 0, 0, zc, 0, -PI/2);
    const shade = canvas(256, 256, (g, w) => {
      const r = g.createRadialGradient(w/2, w/2, w*.1, w/2, w/2, w*.72);
      r.addColorStop(0, "rgba(255,240,205,.2)"); r.addColorStop(.45, "rgba(40,18,5,.06)"); r.addColorStop(1, "rgba(25,10,2,.62)");
      g.fillStyle = r; g.fillRect(0, 0, w, w);
    });
    add(new THREE.PlaneGeometry(W, D), basic({ map: shade, transparent: true, depthWrite: false }), 0, .004, zc, 0, -PI/2);
    add(new THREE.PlaneGeometry(W, D), basic({ color: "#d9ddd2" }), 0, H, zc, 0, PI/2);
    // Oberlicht
    add(new THREE.BoxGeometry(6.4, .1, 4.4), basic({ color: "#b4bbb0" }), 0, H, zc);
    add(new THREE.PlaneGeometry(6, 4), basic({ color: "#fbfdf6" }), 0, H-.06, zc, 0, PI/2);
    for (const x of [-1, 1]) add(new THREE.BoxGeometry(.05, .05, 4), basic({ color: "#8d988d" }), x, H-.07, zc);
    add(new THREE.BoxGeometry(6, .05, .05), basic({ color: "#8d988d" }), 0, H-.07, zc);
    const sk = basic({ color: skirt });
    for (const x of [-W/2+.02, W/2-.02]) add(new THREE.BoxGeometry(.04, .16, D), sk, x, .08, zc);
    return { wt, sk };
  };
  const a = build(0, "#286357", "#1b463e"), b = build(Z2 - D/2, "#dc9f95", "#bd8076");
  add(new THREE.PlaneGeometry(W, H), a.wt, 0, H/2, D/2, PI);
  add(wallWithArch(), a.wt, 0, 0, Z1);
  add(wallWithArch(), b.wt, 0, 0, Z2, PI);
  add(new THREE.PlaneGeometry(W, H), b.wt, 0, H/2, Z3);
  add(new THREE.BoxGeometry(W, .16, .04), b.sk, 0, .08, Z3+.02);
  for (const x of [-1, 1]) add(new THREE.BoxGeometry(W/2-aw, .16, .04), a.sk, x*(W/2+aw)/2, .08, Z1+.02);
  scene.add(new THREE.Mesh(reveal(), basic({ color: "#ffd15c", side: THREE.DoubleSide })));
  add(new THREE.PlaneGeometry(aw*2, GAP), basic({ color: "#8a6038" }), 0, .002, (Z1+Z2)/2, 0, -PI/2);

  // Bänke
  for (const z of [.2, Z2 - D/2]) {
    add(new THREE.PlaneGeometry(1.5, 3.1), basic({ map: soft, transparent: true, depthWrite: false }), 0, .008, z, 0, -PI/2);
    add(new THREE.BoxGeometry(.6, .1, 2.2), basic({ color: "#d9b283" }), 0, .45, z);
    add(new THREE.BoxGeometry(.61, .02, 2.21), basic({ color: "#8e6840" }), 0, .4, z);
    for (const s of [-.85, .85]) add(new THREE.BoxGeometry(.5, .4, .1), basic({ color: "#7d5936" }), 0, .2, z+s);
  }

  // Name über dem Bogen, sobald die Schrift geladen ist
  document.fonts.load('700 200px "Rethink Sans Variable"').catch(() => {}).then(() => {
    const t = canvas(1024, 384, (g, w, h) => {
      g.fillStyle = "#f3f6f1"; g.textAlign = "center"; g.textBaseline = "alphabetic";
      let size = 330; const font = () => g.font = `700 ${size}px "Rethink Sans Variable",system-ui,sans-serif`;
      font(); while (g.measureText(name).width > w*.95) { size -= 10; font(); }
      g.fillText(name, w/2, h*.84);
    });
    add(new THREE.PlaneGeometry(3.3, 1.24), basic({ map: t, transparent: true, depthWrite: false }), 0, 4.13, Z1+.01);
  });

  // Leinwände
  const linen = canvas(256, 256, (g, w) => {
    g.fillStyle = "#e9e5d6"; g.fillRect(0, 0, w, w);
    for (let i = 0; i < w; i += 3) { g.fillStyle = `rgba(110,95,60,${.03+Math.random()*.025})`; g.fillRect(i, 0, 1, w); g.fillRect(0, i, w, 1); }
  });
  const unit = new THREE.PlaneGeometry(1, 1), box = new THREE.BoxGeometry(1, 1, 1);
  const pick = [];
  const works = SLOTS.map((s, i) => {
    const g = new THREE.Group(); g.position.set(s.x, HANG, s.z); g.rotation.y = s.r; scene.add(g);
    const mk = (geo, mat, z) => { const m = new THREE.Mesh(geo, mat); m.position.z = z; g.add(m); return m; };
    const light = mk(new THREE.PlaneGeometry(3, 4.3), basic({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), .006);
    light.position.y = .35;
    const shadow = mk(unit, basic({ map: soft, transparent: true, depthWrite: false }), .012);
    const edge = mk(box, basic({ color: "#b9b29c" }), .035);
    const face = mk(unit, basic({ map: linen }), .071);
    face.userData.i = i; pick.push(face);
    const w = { ...s, face, edge, shadow };
    size(w, ...FORMATS[i]); return w;
  });
  function size(w, x, y) {
    w.face.scale.set(x, y, 1); w.edge.scale.set(x+.01, y+.01, .07);
    w.shadow.scale.set(x*1.34, y*1.34, 1); w.shadow.position.y = -.07;
  }

  // Rundgang
  const at = (w, d) => ({ x: w.x + Math.sin(w.r)*d, z: w.z + Math.cos(w.r)*d, yaw: w.r });
  const stops = [
    { x: 0, z: 4.6, yaw: 0, label: "Raum 1" },
    ...works.slice(0, 8).map((w, i) => ({ ...at(w, 3.2), slot: i })),
    { x: 0, z: 1.8, yaw: 0, label: "Zu Raum 2" },
    { x: 0, z: Z2-.6, yaw: 0, label: "Raum 2" },
    ...works.slice(8).map((w, i) => ({ ...at(w, 3.2), slot: i+8 })),
  ];
  const last = stops.length - 1;
  let goal = 0, pos = 0, near = -1, look = 0, lookGoal = 0;
  const clamp = v => Math.max(0, Math.min(last, v));
  const go = v => { goal = clamp(v); if (calm) pos = goal; };
  const step = d => go(Math.round(goal) + d);

  const paused = () => !!document.querySelector("dialog[open]");
  let snap;
  el.addEventListener("wheel", e => {
    e.preventDefault(); if (!api.free) return;
    const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    go(goal + Math.max(-.5, Math.min(.5, d * (e.deltaMode ? .06 : .0022))));
    clearTimeout(snap); snap = setTimeout(() => go(Math.round(goal)), 260);
  }, { passive: false });
  addEventListener("keydown", e => {
    if (!api.free || paused() || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (["ArrowRight","ArrowDown","PageDown"].includes(e.key)) { e.preventDefault(); step(1); }
    if (["ArrowLeft","ArrowUp","PageUp"].includes(e.key)) { e.preventDefault(); step(-1); }
  });
  let drag = null;
  el.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, moved: false }; el.setPointerCapture(e.pointerId); });
  el.addEventListener("pointermove", e => {
    if (!drag) return;
    const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
    if (Math.hypot(dx, dy) > 8) drag.moved = true;
    if (e.pointerType === "mouse") lookGoal = Math.max(-1, Math.min(1, dx*.003));
  });
  el.addEventListener("pointerup", e => {
    if (!drag) return;
    const dx = e.clientX-drag.x, dy = e.clientY-drag.y, d = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    if (api.free && !drag.moved) click(e);
    else if (api.free && e.pointerType !== "mouse" && Math.abs(d) > 30) step(d < 0 ? 1 : -1);
    drag = null; lookGoal = 0;
  });
  el.addEventListener("pointercancel", () => { drag = null; lookGoal = 0; });
  const ray = new THREE.Raycaster();
  function click(e) {
    ray.setFromCamera(new THREE.Vector2(e.clientX/innerWidth*2-1, 1-e.clientY/innerHeight*2), cam);
    const hit = ray.intersectObjects(scene.children, true).find(h => !h.object.material.transparent);
    if (!hit || hit.object.userData.i === undefined) return;
    const i = hit.object.userData.i, s = stops.findIndex(o => o.slot === i);
    if (Math.round(pos) === s) onPick(i); else go(s);
  }

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth/innerHeight;
    cam.fov = Math.min(80, Math.max(55, 2*Math.atan(Math.tan(PI/7.6)/cam.aspect)*180/PI));
    cam.updateProjectionMatrix(); dirty = true;
  }
  addEventListener("resize", resize); resize();

  let before = performance.now(), was = "";
  renderer.setAnimationLoop(now => {
    const dt = Math.min(.25, (now-before)/1000); before = now;
    pos += Math.max(-1.6*dt, Math.min(1.6*dt, (goal-pos)*(1-Math.exp(-4*dt)))) * (Math.abs(goal-pos) > 3 ? 2.5 : 1);
    if (Math.abs(goal-pos) < .0005) pos = goal;
    look += (lookGoal-look)*(1-Math.exp(-7*dt));
    const i = Math.min(last-1, Math.floor(pos)), f = pos-i, k = f*f*(3-2*f), p = stops[i], q = stops[i+1];
    cam.position.set(p.x+(q.x-p.x)*k, EYE, p.z+(q.z-p.z)*k);
    cam.rotation.y = p.yaw+(q.yaw-p.yaw)*k+look;
    const n = Math.round(pos);
    if (n !== near) { near = n; onMove(stops[n], n, last); }
    // Nur zeichnen, wenn sich etwas ändert. Schwache Geräte bekommen weniger Auflösung.
    const is = [cam.position.x, cam.position.z, cam.rotation.y].map(v => v.toFixed(4)).join();
    if (is === was && !dirty) { slow = 0; return; }
    if (is !== was && dt > .026) slow++; else slow = Math.max(0, slow-1);
    if (slow > 12 && ratio > 1) { ratio = Math.max(1, ratio-.5); renderer.setPixelRatio(ratio); slow = 0; }
    was = is; dirty = false;
    renderer.render(scene, cam);
  });

  const api = {
    free: false, step, visit: i => go(stops.findIndex(o => o.slot === i)),
    refresh: () => onMove(stops[near < 0 ? 0 : near], Math.max(0, near), last),
    async hang(i, blob) {
      const w = works[i]; if (!w) return;
      const bmp = await createImageBitmap(blob), c = document.createElement("canvas");
      c.width = bmp.width; c.height = bmp.height; c.getContext("2d").drawImage(bmp, 0, 0); bmp.close();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const r = c.width/c.height, area = Math.sqrt(2.3);
      let x = area*Math.sqrt(r), y = area/Math.sqrt(r); const f = Math.min(1, 2/x, 1.9/y);
      size(w, x*f, y*f); w.face.material = basic({ map: t }); dirty = true;
    },
  };
  return api;
}
