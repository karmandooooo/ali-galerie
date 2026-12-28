import * as THREE from "three";

// Ein einziger großer Rundraum: Alle Arbeiten hängen nebeneinander an einer Wand,
// man gleitet beim Scrollen oder Wischen daran entlang. Maße in Metern.
const H = 5, HANG = 1.85, GAP = .95, FOV = 50, TAN = Math.tan(FOV*Math.PI/360), PI = Math.PI;
const LOGO = "M109 39H182L338 282H264ZM80 209 126 282H34ZM396 39H487L441 111ZM323 33C300 56 290 78 290 101C291 141 340 175 400 187C443 196 465 225 465 283C480 250 487 228 487 206C487 165 455 139 420 130C365 118 323 88 323 33Z";
const FONT = '"Schibsted Grotesk Variable",system-ui,sans-serif';

function canvas(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function grain(g, w, h, amount) {                  // verhindert Streifen in weichen Verläufen
  const d = g.getImageData(0, 0, w, h), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const n = (Math.random()-.5)*amount; p[i] += n; p[i+1] += n; p[i+2] += n; }
  g.putImageData(d, 0, 0);
}
const wallMap = () => canvas(256, 512, (g, w, h) => {
  const v = g.createLinearGradient(0, 0, 0, h);
  v.addColorStop(0, "#e6e6e4"); v.addColorStop(.3, "#d9d9d7"); v.addColorStop(.8, "#cfcfcd"); v.addColorStop(1, "#b4b4b2");
  g.fillStyle = v; g.fillRect(0, 0, w, h); grain(g, w, h, 3);
});
const poolMap = () => canvas(256, 256, (g, w) => { // weicher Lichtkegel über jedem Bild
  const r = g.createRadialGradient(w/2, w*.46, 0, w/2, w/2, w/2);
  for (let k = 0; k <= 8; k++) r.addColorStop(k/8, `rgba(255,253,249,${.92*(.5+.5*Math.cos(PI*k/8))})`);
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});
const floorMap = () => canvas(1024, 1024, (g, w) => {
  g.fillStyle = "#aeaeac"; g.fillRect(0, 0, w, w); g.imageSmoothingQuality = "high";
  for (const [n, a] of [[5, .14], [13, .1], [40, .07], [150, .05]]) {
    const s = document.createElement("canvas"); s.width = s.height = n; const q = s.getContext("2d");
    for (let i = 0; i < n*n; i++) { q.fillStyle = Math.random() > .5 ? "#fff" : "#000"; q.globalAlpha = Math.random(); q.fillRect(i%n, i/n|0, 1, 1); }
    g.globalAlpha = a; g.drawImage(s, 0, 0, w, w);
  }
  g.globalAlpha = 1; grain(g, w, w, 5);
});
const floorMat = map => new THREE.ShaderMaterial({ // poliert: flacher Blick spiegelt stärker
  uniforms: { map: { value: map } }, transparent: true,
  vertexShader: "varying vec3 p; void main(){ vec4 w=modelMatrix*vec4(position,1.); p=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
  fragmentShader: "uniform sampler2D map; varying vec3 p; void main(){ float c=normalize(cameraPosition-p).y; gl_FragColor=vec4(texture2D(map,p.xz/14.).rgb, mix(.95,.55,pow(1.-c,3.))); \n#include <colorspace_fragment>\n}",
});
const basic = o => new THREE.MeshBasicMaterial(o);
const overlay = (map, more) => basic({ map, transparent: true, depthWrite: false, ...more });

export function createRoom(el, { name, onMove, onWalk }) {
  const renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, powerPreference: "high-performance" });
  let ratio = Math.min(devicePixelRatio, 2), dirty = true, slow = 0;
  renderer.setPixelRatio(ratio); renderer.autoClear = false; renderer.setClearColor("#cfcfcd");
  const cam = new THREE.PerspectiveCamera(FOV, 1, .05, 90); cam.rotation.order = "YXZ";
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;

  const unit = new THREE.PlaneGeometry(1, 1), box = new THREE.BoxGeometry(1, 1, 1);
  const soft = canvas(256, 256, (g, w) => {        // weicher Schatten, ohne Canvas-Filter (den kennt Safari nicht)
    const d = g.createImageData(w, w), f = x => { const t = Math.min(1, Math.min(x, w-1-x)/46); return t*t*(3-2*t); };
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) d.data[(y*w+x)*4+3] = 150*f(x)*f(y);
    g.putImageData(d, 0, 0);
  });
  const wallTex = wallMap(), pool = poolMap(), concrete = floorMap();
  wallTex.wrapS = concrete.wrapS = concrete.wrapT = THREE.MirroredRepeatWrapping;
  const logo = canvas(1024, 564, (g, w) => { g.scale(w/454, w/454); g.translate(-34, -33); g.fill(new Path2D(LOGO)); });
  const text = (big, small) => canvas(1400, 420, g => {
    g.fillStyle = "#000"; g.textBaseline = "alphabetic"; let px = 190;
    do { g.font = `600 ${px}px ${FONT}`; g.letterSpacing = `${-px*.03}px`; px -= 6; } while (g.measureText(big).width > 1380);
    g.fillText(big, 0, 220);
    g.letterSpacing = "0px"; g.fillStyle = "#4a4a49"; px = 88;
    do { g.font = `500 ${px}px ${FONT}`; px -= 3; } while (g.measureText(small).width > 1380); g.fillText(small, 4, 345);
  });

  // stops: alles, wovor man stehen bleiben kann. Der erste ist die Eingangswand.
  let scene = null, stops = [], r = 30, L = 188;
  let u = 0, to = 0, vel = 0, dist = 9, zoom = false, idle = 0, near = -1, told = "", high = 0, hidden = false;
  const wrap = d => ((d % L) + L*1.5) % L - L/2;     // kürzester Weg im Kreis

  const LOW = -.545;                               // Unterkante des großen Bildes einer Serie
  function frame(s, a) {                           // Rahmen passt sich dem Format des Bildes an
    const h = Math.min(s.h, s.w/a), w = h*a; s.fw = w; s.fh = h; s.y = s.parts.length > 1 ? LOW+h/2 : 0;
    s.face.scale.set(w, h, 1); s.edge.scale.set(w+.012, h+.012, .07); s.shadow.scale.set(w+.42, h+.42, 1);
    s.face.position.y = s.edge.position.y = s.y; s.shadow.position.y = s.y-.07;
  }
  function mark(s) {                               // das gezeigte kleine Bild bekommt einen kräftigen Rahmen
    s.minis.forEach((m, k) => { const on = k === s.part ? .055 : .01; m.e.scale.set(m.w+on, m.h+on, .04); });
  }
  function pick(s, k) { if (k !== s.part) { s.part = k; mark(s); s.state = 0; } dirty = true; }

  function build(groups) {
    if (scene) {
      stops.forEach(s => { s.tex?.dispose(); s.minis?.forEach(m => m.tex?.dispose()); });
      scene.traverse(o => { if (o.isMesh) { if (o.geometry !== unit && o.geometry !== box) o.geometry.dispose(); if (o.userData.own) o.material.map.dispose(); o.material.dispose(); } });
    }
    scene = new THREE.Scene(); stops = [];
    let at = 0;
    const add = s => { stops.push({ ...s, u: at+s.w/2 }); at += s.w+GAP; };
    add({ kind: "intro", w: 4.4, h: 2.9, group: -1 });
    groups.forEach((g, i) => {
      add({ kind: "head", w: 2.9, h: 1, group: i, title: g.name, count: g.works.reduce((n, w) => n+(w.parts?.length || 1), 0) });
      g.works.forEach((w, k) => {
        if (w.parts) return add({ kind: "work", w: 2.4, h: 1.65, group: i, nr: k+1, title: w.title, parts: w.parts, part: 0, state: 0 });
        const a = w.w && w.h ? w.w/w.h : 1.2, h = Math.min(2.1, 2.5/a, 1.78/Math.sqrt(a)*1.05);
        add({ kind: "work", w: h*a, h, group: i, nr: k+1, title: w.title, parts: [w], part: 0, state: 0 });
      });
    });
    L = Math.max(at+1, 70); r = L/(2*PI);
    const first = stops[0].u; stops.forEach(s => { s.u -= first; });

    wallTex.repeat.x = Math.round(L/2.5);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r, H, 256, 1, true), basic({ map: wallTex, side: THREE.BackSide }));
    wall.position.y = H/2; scene.add(wall);
    const ring = (a, b, y, mat, up) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 256, 1), mat); m.rotation.x = up ? -PI/2 : PI/2; m.position.y = y; scene.add(m); return m; };
    const floor = ring(Math.max(.1, r-22), r, 0, floorMat(concrete), true); floor.layers.set(1);
    ring(Math.max(.1, r-22), r, H, basic({ color: "#dededc" }));
    ring(r-1.75, r-1.55, H-.01, basic({ color: "#fff" }));           // Lichtlinie folgt der Rundung
    ring(r-6, r-5.2, H-.01, basic({ color: "#fff" }));
    const base = new THREE.Mesh(new THREE.CylinderGeometry(r-.012, r-.012, .09, 256, 1, true), basic({ color: "#8e8e8c", side: THREE.BackSide })); base.position.y = .045; scene.add(base);

    const light = (t, w, h) => {                     // folgt der Rundung, sonst schneidet die Wand die Ränder ab
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r-.02, r-.02, h, 24, 1, true, PI-t-w/2/r, w/r), overlay(pool, { side: THREE.BackSide }));
      m.position.y = HANG+.1; m.renderOrder = 1; scene.add(m);
    };
    stops.forEach((s, i) => {
      const t = s.u/r, g = new THREE.Group(), q = r-.05; s.g = g;
      g.position.set(Math.sin(t)*q, HANG, -Math.cos(t)*q); g.rotation.y = -t; scene.add(g);
      const mk = (geo, mat, x, y, z, w, h, d = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(w, h, d); g.add(m); return m; };
      if (s.kind === "work") {
        light(t, s.w+2.1, s.h+2.2);
        s.shadow = mk(unit, overlay(soft, { opacity: .75 }), 0, 0, .025, 1, 1); s.shadow.renderOrder = 2;
        s.edge = mk(box, basic({ color: "#1b1b1c" }), 0, 0, .045, 1, 1, .07);
        s.face = mk(unit, basic({ color: "#e4e4e2" }), 0, 0, .082, 1, 1); s.face.userData.i = i;
        const n = s.parts.length, p = s.parts[0]; frame(s, p.w && p.h ? p.w/p.h : s.w/s.h); s.minis = [];
        if (n > 1) s.parts.forEach((p, k) => {         // die kleinen Bilder unter dem großen
          const w = Math.min(.56, (s.w-(n-1)*.09)/n), h = w*.75, x = (k-(n-1)/2)*(w+.09), y = LOW-.15-h/2;
          const sh = mk(unit, overlay(soft, { opacity: .5 }), x, y-.02, .02, w+.13, h+.13); sh.renderOrder = 2;
          const e = mk(box, basic({ color: "#1b1b1c" }), x, y, .035, w+.01, h+.01, .04), f = mk(unit, basic({ color: "#e4e4e2" }), x, y, .058, w, h);
          f.userData.i = i; f.userData.part = k; s.minis.push({ w, h, e, f, sh });
        });
        mark(s);
      } else if (s.kind === "head") s.label = mk(unit, overlay(null, { visible: false }), 0, .1, .03, 2.9, .87);
      else {
        light(t, 7.5, 5.6);
        mk(unit, overlay(logo), 0, .42, .03, 3.5, 1.928).renderOrder = 2;
        s.label = mk(unit, overlay(null, { visible: false }), 0, -1.14, .03, 3.5, 1.05);
      }
      if (s.label) s.label.renderOrder = 3;
    });
    const mine = scene;
    document.fonts.load(`600 100px "Schibsted Grotesk Variable"`).catch(() => {}).then(() => {
      if (mine !== scene) return;
      for (const s of stops) if (s.label) {
        const m = s.label.material; s.label.userData.own = true;
        m.map = s.kind === "intro" ? text(name, "Logos, Design, Kalligrafie, Illustration") : text(s.title, s.count === 1 ? "1 Arbeit" : `${s.count} Arbeiten`);
        m.visible = true; m.needsUpdate = true;
      }
      dirty = true;
    });
    near = -1; told = ""; dirty = true;
  }

  // Bilder laden, wenn man in der Nähe ist, und wieder freigeben, wenn man weg ist.
  function texture(bmp) {
    const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; c.getContext("2d").drawImage(bmp, 0, 0); bmp.close();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  let loading = 0;
  function stream() {
    if (Math.abs(vel) > 16) return;
    for (const s of [...stops].sort((a, b) => Math.abs(wrap(a.u-u))-Math.abs(wrap(b.u-u)))) {
      if (s.kind !== "work") continue;
      const d = Math.abs(wrap(s.u-u));
      if (d < 15 && !s.mini && s.minis.length) {
        s.mini = true; const mine = scene;
        s.minis.forEach((m, k) => s.parts[k].small().then(b => createImageBitmap(b)).then(bmp => {
          if (mine !== scene) return bmp.close();
          m.tex = texture(bmp); m.f.material.dispose(); m.f.material = basic({ map: m.tex }); dirty = true;
        }).catch(() => {}));
      }
      if (d < 15 && s.state === 0 && loading < 5) {
        s.state = 1; loading++; const mine = scene, k = s.part;
        s.parts[k].load().then(b => b && createImageBitmap(b)).then(bmp => {
          if (k !== s.part) return bmp?.close();         // inzwischen ein anderes Bild gewählt
          if (!bmp) { s.state = 3; return; }
          if (mine !== scene) return bmp.close();
          s.tex?.dispose(); s.tex = texture(bmp); frame(s, s.tex.image.width/s.tex.image.height);
          s.face.material.dispose(); s.face.material = basic({ map: s.tex }); s.state = 2; dirty = true;
        }).catch(() => { if (k === s.part) s.state = 3; }).finally(() => { loading--; });
      } else if (d > 34 && s.state === 2) { s.tex.dispose(); s.tex = null; s.face.material.dispose(); s.face.material = basic({ color: "#e4e4e2" }); s.state = 0; }
    }
  }

  /* Bewegen */
  const closest = x => stops.reduce((b, s, i) => Math.abs(wrap(s.u-x)) < Math.abs(wrap(stops[b].u-x)) ? i : b, 0);
  const go = i => { i = (i+stops.length) % stops.length; to = u+wrap(stops[i].u-u); fling = 0; idle = 9; if (stops[i].kind !== "work") zoom = false; dirty = true; };
  const push = d => { to += d; idle = 0; dirty = true; onWalk?.(); };
  let fling = 0, drag = null;
  const perPixel = () => 2*dist*TAN/innerHeight;
  el.addEventListener("wheel", e => {
    e.preventDefault(); if (e.ctrlKey) return;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    push(Math.max(-150, Math.min(150, d*(e.deltaMode ? 30 : 1)))*.011*(zoom ? .6 : 1));
  }, { passive: false });
  el.addEventListener("pointerdown", e => { if (drag) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, t: performance.now(), v: 0 }; fling = 0; to = u; el.setPointerCapture(e.pointerId); });
  el.addEventListener("pointermove", e => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX-drag.x, dy = e.clientY-drag.y; drag.far += Math.hypot(dx, dy); drag.x = e.clientX; drag.y = e.clientY;
    if (drag.far < 7) return;
    drag.axis ||= Math.abs(dx) >= Math.abs(dy) ? "x" : "y"; // hoch wischen geht genauso weiter wie nach links
    const d = -(drag.axis === "x" ? dx : dy)*perPixel()*(e.pointerType === "touch" ? 1.25 : 1), now = performance.now();
    drag.v = drag.v*.6+d/Math.max(8, now-drag.t)*400; drag.t = now; push(d);
  });
  el.addEventListener("pointercancel", () => { drag = null; });
  const ray = new THREE.Raycaster();
  el.addEventListener("pointerup", e => {
    if (!drag || drag.id !== e.pointerId) return;
    const { far, v, t } = drag; drag = null;
    if (far >= 7) { fling = performance.now()-t < 90 ? Math.max(-14, Math.min(14, v)) : 0; return; }
    ray.setFromCamera(new THREE.Vector2(e.clientX/innerWidth*2-1, 1-e.clientY/innerHeight*2), cam);
    const hit = ray.intersectObjects(stops.flatMap(s => s.face ? [s.face, ...s.minis.map(m => m.f).filter(f => f.visible)] : []))[0]; onWalk?.();
    if (!hit) { zoom = false; dirty = true; return; }
    const { i, part } = hit.object.userData; if (part !== undefined) { pick(stops[i], part); return go(i); }
    const here = closest(u) === i; zoom = !(zoom && here); go(i);
  });
  const held = new Set();
  addEventListener("keydown", e => {
    if (document.querySelector("dialog[open]") || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const d = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.code];
    if (d) { e.preventDefault(); if (!held.has(e.code) || e.repeat) step(d); held.add(e.code); onWalk?.(); }
    if (e.code === "Home") go(0);
    if (e.code === "Escape") { zoom = false; dirty = true; }
    if (e.code === "Enter" && e.target === el) { zoom = !zoom; go(closest(u)); }
  });
  addEventListener("keyup", e => held.delete(e.code));
  function step(d) {
    const s = stops[closest(to)], k = s.part+d;       // groß gezeigte Serie: erst durch ihre Bilder
    if (zoom && s.parts && k >= 0 && k < s.parts.length) return pick(s, k);
    go(closest(to)+d);
  }

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth/innerHeight; cam.updateProjectionMatrix(); dirty = true;
  }
  addEventListener("resize", resize); resize();
  function wanted() {                                // Abstand zur Wand
    const s = stops[closest(to)], a = cam.aspect;
    if (zoom && s.kind === "work") return Math.max(1, s.fh/2/TAN*(innerHeight/Math.max(200, innerHeight-(innerWidth <= 1080 ? 365 : 268))), s.fw/2/TAN/a*1.08)+.1;
    return Math.min(8.5, Math.max(s.kind === "intro" ? 5.7 : 4.7, (s.kind === "intro" ? 4.5 : 2.85)/2/TAN/a));
  }

  let before = performance.now(), was = "";
  renderer.setAnimationLoop(now => {
    if (!scene) return;
    const dt = Math.min(.05, (now-before)/1000); before = now;
    if (fling && !drag) { to += fling*dt; fling *= Math.exp(-2.6*dt); idle = 0; if (Math.abs(fling) < .25) fling = 0; }
    if (!drag && !fling) idle += dt;
    if (idle > .3 && idle < 8 && (zoom || cam.aspect < 1)) { to = u+wrap(stops[closest(to)].u-u); idle = 9; }   // rastet sanft vor dem Bild ein
    const old = u, k = calm ? 1 : 1-Math.exp(-(drag ? 22 : 5.5)*dt), lim = 60*dt;
    u += calm ? to-u : Math.max(-lim, Math.min(lim, (to-u)*k)); vel = (u-old)/(dt || .016);
    dist += (wanted()-dist)*(calm ? 1 : 1-Math.exp(-4*dt));
    if (Math.abs(to-u) < .0005) u = to;
    const mid = stops[closest(to)], up = zoom && mid.y || 0; high += (up-high)*(calm ? 1 : 1-Math.exp(-4*dt));
    if (zoom !== hidden) { hidden = zoom; dirty = true; }
    for (const s of stops) if (s.minis?.length) { const show = !zoom || cam.aspect < 1 && s.fw > 2; for (const m of s.minis) m.e.visible = m.f.visible = m.sh.visible = show; }   // groß nur, wenn darunter Platz ist
    stream();
    const t = u/r, q = r-dist;
    cam.position.set(Math.sin(t)*q, HANG-.03+high, -Math.cos(t)*q); cam.rotation.set(0, -t, 0);
    // Nur zeichnen, wenn sich etwas ändert. Schwache Geräte bekommen weniger Auflösung.
    const is = `${u.toFixed(4)},${dist.toFixed(3)},${high.toFixed(3)}`;
    if (is === was && !dirty) { slow = 0; return; }
    if (is !== was && dt > .026) slow++; else slow = Math.max(0, slow-1);
    if (slow > 14 && ratio > 1) { ratio = Math.max(1, ratio-.5); renderer.setPixelRatio(ratio); slow = 0; }
    was = is; dirty = false;
    near = closest(u); const key = `${near},${stops[near].part},${zoom}`; if (key !== told) { told = key; onMove(stops[near], zoom); }
    renderer.clear(); cam.layers.set(0); scene.scale.y = -1; renderer.render(scene, cam);   // Spiegelbild im Boden
    renderer.clearDepth(); cam.layers.enable(1); scene.scale.y = 1; renderer.render(scene, cam);
  });

  return {
    setWorks: build, step,
    group(i) { zoom = false; go(stops.findIndex(s => s.kind === "head" && s.group === i)); },
    home() { go(0); },
    unzoom() { zoom = false; dirty = true; },
    get at() { return { u, to, near, dist, zoom, L, stops: stops.map(s => ({ kind: s.kind, title: s.title, state: s.state, u: s.u, part: s.part, n: s.parts?.length })) }; },
  };
}
