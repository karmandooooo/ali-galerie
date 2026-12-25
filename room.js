import * as THREE from "three";

// Räume in einer Kette: weiß, schwarz, weiß ... verbunden durch schräge Durchgänge
// im Winkel der Diagonale aus Alis Logo. Maße in Metern, Norden ist -z.
const W = 14, D = 13, H = 5, T = .5, EYE = 1.62, HANG = 1.78, R = .6;
const LEAN = 156/243, OPEN = 4.2, HALF = 1.5, PI = Math.PI;
const LOGO = "M109 39H182L338 282H264ZM80 209 126 282H34ZM396 39H487L441 111ZM323 33C300 56 290 78 290 101C291 141 340 175 400 187C443 196 465 225 465 283C480 250 487 228 487 206C487 165 455 139 420 130C365 118 323 88 323 33Z";
const centre = i => -i*(D+T);
const exitAt = i => i % 2 ? -2.6 : 4.2;           // Mitte der Öffnung am Boden
const wayAt = i => exitAt(i) - .5;                // hier passt man auch auf Augenhöhe durch

function slotsOf(i, last) {
  const z = centre(i), s = [], add = (x, z, r, w = 2.4, h = 2.3) => s.push({ x, z, r, w, h, room: i });
  const south = z + D/2, north = z - D/2, dark = i % 2;
  if (i) add(exitAt(i-1) > 0 ? -3.8 : 3.6, south, PI, 3, 2.5);
  for (const d of [3.9, 0, -3.9]) add(-W/2, z+d, PI/2);
  if (dark) add(0, z+.16, 0, 3.7, 2.5);
  if (i === last) { add(-3.5, north, 0, 3, 2.5); add(3.5, north, 0, 3, 2.5); }
  else if (i) add(exitAt(i) > 0 ? -3.4 : 3.6, north, 0, 3, 2.5);
  if (dark) add(0, z-.16, PI, 3.7, 2.5);
  for (const d of [-3.9, 0, 3.9]) add(W/2, z+d, -PI/2);
  if (!i) { add(3.5, south, PI, 3, 2.5); add(-3.5, south, PI, 3, 2.5); }
  return s;
}
export function roomsFor(n) {
  let r = 2; const count = r => { let c = 0; for (let i = 0; i < r; i++) c += slotsOf(i, r-1).length; return c; };
  while (count(r) < n) r++;
  return r;
}

function canvas(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function grain(g, w, h, amount) {                  // verhindert Streifen in weichen Verläufen
  const d = g.getImageData(0, 0, w, h), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const n = (Math.random()-.5)*amount; p[i] += n; p[i+1] += n; p[i+2] += n; }
  g.putImageData(d, 0, 0);
}
// Wand mit eingerechnetem Licht: ein weicher Lichtkegel über jedem Bild.
function wallMap(width, pools, dark) {
  return canvas(1024, Math.round(1024*H/width), (g, w, h) => {
    const m = w/width, tone = (c, a) => `rgba(${c},${a})`;
    g.fillStyle = dark ? "#121213" : "#cdcdcb"; g.fillRect(0, 0, w, h);
    const v = g.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, tone("255,255,255", dark ? .05 : .5)); v.addColorStop(.35, tone("255,255,255", 0));
    v.addColorStop(.8, tone("0,0,0", 0)); v.addColorStop(1, tone("0,0,0", dark ? .5 : .13));
    g.fillStyle = v; g.fillRect(0, 0, w, h);
    for (const [x, size] of pools) {
      g.save(); g.translate((x+width/2)*m, h - 2.5*m); g.scale(size*.92*m, 2.7*m);
      const r = g.createRadialGradient(0, -.12, 0, 0, 0, 1), a = dark ? .36 : .9;
      for (let k = 0; k <= 8; k++) r.addColorStop(k/8, tone("255,253,249", a*(.5+.5*Math.cos(PI*k/8))));
      g.fillStyle = r; g.fillRect(-1, -1, 2, 2); g.restore();
    }
    const c = g.createLinearGradient(0, 0, w, 0), e = tone("0,0,0", dark ? .55 : .12);
    c.addColorStop(0, e); c.addColorStop(.07, tone("0,0,0", 0)); c.addColorStop(.93, tone("0,0,0", 0)); c.addColorStop(1, e);
    g.fillStyle = c; g.fillRect(0, 0, w, h);
    grain(g, w, h, dark ? 4 : 3);
  });
}
function concrete(dark) {                          // weiche Wolken in mehreren Größen
  return canvas(1024, 1024, (g, w) => {
    g.fillStyle = dark ? "#1c1c1e" : "#aeaeac"; g.fillRect(0, 0, w, w); g.imageSmoothingQuality = "high";
    for (const [n, a] of [[5, .16], [13, .11], [40, .07], [150, .05]]) {
      const s = document.createElement("canvas"); s.width = s.height = n; const q = s.getContext("2d");
      for (let i = 0; i < n*n; i++) { q.fillStyle = Math.random() > .5 ? "#fff" : "#000"; q.globalAlpha = Math.random(); q.fillRect(i%n, i/n|0, 1, 1); }
      g.globalAlpha = dark ? a*.45 : a; g.drawImage(s, 0, 0, w, w);
    }
    g.globalAlpha = 1; grain(g, w, w, 5);
    g.fillStyle = dark ? "rgba(0,0,0,.6)" : "rgba(40,40,40,.28)";     // Dehnungsfugen
    for (const k of [1/3, 2/3]) { g.fillRect(w*k, 0, 1.5, w); g.fillRect(0, w*k, w, 1.5); }
  });
}
const floorMat = map => new THREE.ShaderMaterial({ // poliert: flacher Blick spiegelt stärker
  uniforms: { map: { value: map } }, transparent: true,
  vertexShader: "varying vec2 u; varying vec3 p; void main(){ u=uv; vec4 w=modelMatrix*vec4(position,1.); p=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
  fragmentShader: "uniform sampler2D map; varying vec2 u; varying vec3 p; void main(){ float c=normalize(cameraPosition-p).y; gl_FragColor=vec4(texture2D(map,u).rgb, mix(.94,.5,pow(1.-c,3.))); \n#include <colorspace_fragment>\n}",
});
const basic = o => new THREE.MeshBasicMaterial(o);

export function createRoom(el, { name, onMove, onPick, onWalk }) {
  const renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, powerPreference: "high-performance" });
  let ratio = Math.min(devicePixelRatio, 2), dirty = true, slow = 0;
  renderer.setPixelRatio(ratio); renderer.autoClear = false; renderer.setClearColor("#0c0c0d");
  const cam = new THREE.PerspectiveCamera(60, 1, .05, 120); cam.rotation.order = "YXZ";
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;

  const unit = new THREE.PlaneGeometry(1, 1), box = new THREE.BoxGeometry(1, 1, 1);
  const logoMap = hex => canvas(1024, 564, (g, w) => { g.scale(w/454, w/454); g.translate(-34, -33); g.fillStyle = hex; g.fill(new Path2D(LOGO)); });
  const markBlack = logoMap("#000"), markDark = logoMap("#262627"), markLight = logoMap("#d4d4d2");
  const soft = canvas(128, 128, (g, w) => {
    for (let i = 0; i < 24; i++) { g.fillStyle = "rgba(0,0,0,.045)"; g.fillRect(i, i, w-2*i, w-2*i); }
  });
  const floors = [concrete(false), concrete(true)];

  let scene, rooms = 0, slots = [], frames = [], works = [];

  function wallWithDoor(c) {
    const s = new THREE.Shape([[-W/2,0],[c-HALF,0],[c-HALF-OPEN*LEAN,OPEN],[c+HALF-OPEN*LEAN,OPEN],[c+HALF,0],[W/2,0],[W/2,H],[-W/2,H]].map(p => new THREE.Vector2(...p)));
    const g = new THREE.ShapeGeometry(s), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i)/W+.5, uv.getY(i)/H);
    return g;
  }
  function strip(a, b, z1, z2) {                   // Laibung zwischen zwei Eckpunkten
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([a[0],a[1],z1, b[0],b[1],z1, b[0],b[1],z2, a[0],a[1],z2], 3));
    g.setIndex([0,1,2,0,2,3]); return g;
  }

  function build(n) {
    if (scene) scene.traverse(o => { if (o.isMesh) { if (o.geometry !== unit && o.geometry !== box) o.geometry.dispose(); if (o.userData.own) o.material.map?.dispose(); o.material.dispose(); } });
    frames.forEach(f => f.tex?.dispose());
    scene = new THREE.Scene(); rooms = n; slots = []; frames = [];
    const put = (geo, mat, x, y, z, ry = 0, rx = 0) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0, "YXZ"); scene.add(m); return m;
    };
    for (let i = 0; i < n; i++) {
      const z = centre(i), dark = !!(i % 2), own = slotsOf(i, n-1), first = slots.length;
      slots.push(...own);
      const wall = (r, flip, x, zz, width, geo) => {
        const pools = own.filter(s => s.r === r && Math.abs(r % PI ? s.x-x : s.z-zz) < .1)
          .map(s => [flip * (r % PI ? s.z-z : s.x), s.w]);
        if (!i && r === 0) pools.push([-3.4, 6]);
        put(geo || new THREE.PlaneGeometry(width, H), basic({ map: wallMap(width, pools, dark) }), x, geo ? 0 : H/2, zz, geo ? 0 : r).userData.own = true;
      };
      wall(PI/2, -1, -W/2, z, D); wall(-PI/2, 1, W/2, z, D);
      wall(0, 1, 0, z-D/2, W, i < n-1 ? wallWithDoor(exitAt(i)) : null);
      if (i) {                                     // Südwand von innen: gleiche Form, Rückseite sichtbar
        wall(PI, 1, 0, z+D/2, W, wallWithDoor(exitAt(i-1)));
        scene.children.at(-1).material.side = THREE.BackSide;
        const c = exitAt(i-1), z1 = z+D/2, z2 = z1+T, l = OPEN*LEAN;
        const p = [[c-HALF,0],[c-HALF-l,OPEN],[c+HALF-l,OPEN],[c+HALF,0]];
        ["#8f8f8d", "#f4f4f2", "#dededc"].forEach((col, k) => scene.add(new THREE.Mesh(strip(p[k], p[k+1], z1, z2), basic({ color: col, side: THREE.DoubleSide }))));
      } else wall(PI, -1, 0, z+D/2, W);

      const f = put(new THREE.PlaneGeometry(W, D+T), floorMat(floors[+dark]), 0, 0, z+(i ? T/2 : 0), 0, -PI/2);
      f.layers.set(1); f.userData.floor = true;
      put(new THREE.PlaneGeometry(W, D), basic({ color: dark ? "#0b0b0c" : "#c3c3c1" }), 0, H, z, 0, PI/2);
      // Lichtlinien in der Logo-Schräge
      for (const x of [-4.2, 0, 4.2]) {
        const s = new THREE.Shape([[-3.2,-5],[-3.2+(dark ? .1 : .5),-5],[3.2+(dark ? .1 : .5),5],[3.2,5]].map(q => new THREE.Vector2(q[0]*.95+x, q[1])));
        put(new THREE.ShapeGeometry(s), basic({ color: "#fff" }), 0, H-.01, z, 0, PI/2);
      }
      if (dark) {                                  // freistehende Wand in der Mitte
        const t = wallMap(5, [[0, 3.7]], true), side = basic({ color: "#1d1d1f" });
        const m = put(new THREE.BoxGeometry(5, 3.7, .3), [side, side, side, side, basic({ map: t }), basic({ map: t })], 0, 1.85, z);
        m.material.dispose = () => { t.dispose(); m.material.forEach(q => q.dispose()); };
      } else {                                     // Bank
        const sh = put(unit, basic({ map: soft, transparent: true, depthWrite: false }), 0, .01, z, 0, -PI/2);
        sh.scale.set(3, 1, 1); sh.layers.set(1); sh.renderOrder = 2;
        put(box, basic({ color: "#1a1a1b" }), 0, .36, z).scale.set(2.5, .14, .55);
        put(box, basic({ color: "#050505" }), 0, .15, z).scale.set(2.1, .3, .3);
      }
      own.forEach((s, k) => {
        const g = new THREE.Group(); g.position.set(s.x, HANG, s.z); g.rotation.y = s.r; scene.add(g);
        const mk = (geo, mat, zz) => { const m = new THREE.Mesh(geo, mat); m.position.z = zz; g.add(m); return m; };
        const shadow = mk(unit, basic({ map: soft, transparent: true, depthWrite: false, opacity: dark ? .5 : .45 }), .012);
        const edge = mk(box, basic({ color: dark ? "#8b8b89" : "#1b1b1c" }), .03);
        const face = mk(unit, basic({ color: dark ? "#e9e9e7" : "#0a0a0b" }), .062);
        const mark = mk(unit, basic({ map: dark ? markLight : markDark, transparent: true, depthWrite: false }), .066);
        face.userData.i = first+k;
        const fr = { slot: s, shadow, edge, face, mark, state: 0, tex: null }; frames.push(fr);
        const portrait = !(k % 3) && s.w < 3, h = portrait ? 2.1 : s.w*.62;
        size(fr, portrait ? 1.5 : s.w*.92, h); mark.scale.set(.9, .5, 1);
      });
    }
    // Logo und Name auf der ersten Wand
    put(unit, basic({ map: markBlack, transparent: true, depthWrite: false }), -3.4, 2.75, centre(0)-D/2+.01).scale.set(4.6, 2.533, 1);
    document.fonts.load('600 100px "Schibsted Grotesk Variable"').catch(() => {}).then(() => {
      const t = canvas(1024, 160, (g, w, h) => { g.fillStyle = "#000"; g.textBaseline = "middle"; g.font = '600 112px "Schibsted Grotesk Variable",system-ui,sans-serif'; g.letterSpacing = "-3px"; g.fillText(name, 0, h/2); });
      const m = put(unit, basic({ map: t, transparent: true, depthWrite: false }), -5.7+1.75, 1.02, centre(0)-D/2+.01); m.scale.set(3.5, .547, 1); m.userData.own = true; dirty = true;
    });
    dirty = true;
  }
  function size(f, x, y) {
    f.face.scale.set(x, y, 1); f.edge.scale.set(x+.008, y+.008, .06);
    f.shadow.scale.set(x+.55, y+.55, 1); f.shadow.position.y = -.09;
  }

  // Bilder laden, wenn man in der Nähe ist, und wieder freigeben, wenn man weg ist.
  let loading = 0;
  function stream(here) {
    frames.forEach((f, i) => {
      const w = works[i], near = Math.abs(f.slot.room-here) <= 1;
      if (w && near && f.state === 0 && loading < 4) {
        f.state = 1; loading++;
        const mine = scene;
        w.load().then(b => b && createImageBitmap(b)).then(bmp => {
          if (!bmp) { f.state = 3; return; }
          if (mine !== scene) return bmp.close();
          const c = document.createElement("canvas"), k = Math.min(1, 1200/Math.max(bmp.width, bmp.height));
          c.width = bmp.width*k; c.height = bmp.height*k; c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
          f.tex = new THREE.CanvasTexture(c); f.tex.colorSpace = THREE.SRGBColorSpace; f.tex.anisotropy = 8;
          f.face.material.dispose(); f.face.material = basic({ map: f.tex }); f.mark.visible = false;
          const r = c.width/c.height, h = Math.min(f.slot.h, f.slot.w/r); size(f, h*r, h);
          f.state = 2; dirty = true;
        }).catch(() => { f.state = 3; }).finally(() => { loading--; });
      } else if (f.state === 2 && Math.abs(f.slot.room-here) > 2) {
        f.tex.dispose(); f.tex = null; f.face.material.dispose(); f.face.material = basic({ color: "#777" }); f.state = 0;
      }
    });
  }

  /* Laufen */
  const p = { x: 1.6, z: centre(0)+D/2-1.3, yaw: .1, pitch: 0 }, v = { x: 0, z: 0 };
  let route = [], face = null, stuck = 0, stop = -1, near = null, here = 0;
  const roomAt = z => Math.max(0, Math.min(rooms-1, Math.round(-z/(D+T))));
  const block = i => i % 2 ? { hx: 2.5, hz: .15 } : { hx: 1.25, hz: .28 };
  function free(x, z) {
    const i = roomAt(z), c = centre(i), b = block(i);
    if (Math.abs(x) < b.hx+.4 && Math.abs(z-c) < b.hz+.4) return false;
    if (Math.abs(x) < W/2-R && Math.abs(z-c) < D/2-R) return true;
    const k = z < c ? i : i-1;                    // Durchgang nach Norden oder Süden
    return k >= 0 && k < rooms-1 && Math.abs(x-wayAt(k)) < .75;
  }
  function move(dx, dz) {
    if (free(p.x+dx, p.z+dz)) { p.x += dx; p.z += dz; return true; }
    if (dx && free(p.x+dx, p.z)) { p.x += dx; return Math.abs(dx) > Math.abs(dz)*.3; }
    if (dz && free(p.x, p.z+dz)) { p.z += dz; return Math.abs(dz) > Math.abs(dx)*.3; }
    return false;
  }
  function goTo(x, z, yaw = null) {
    const pts = [], a = roomAt(p.z), b = roomAt(z); let from = { x: p.x, z: p.z };
    const leg = (to, i) => {                       // um Bank oder Mittelwand herum
      const c = centre(i), o = block(i), hz = o.hz+.45, d = to.z-from.z;
      if ((from.z-c)*(to.z-c) < 0 && Math.abs(d) > .01) {
        const x = from.x+(to.x-from.x)*(c-from.z)/d;
        if (Math.abs(x) < o.hx+.75) { const s = x < 0 ? -1 : 1, X = s*(o.hx+.95), n = Math.sign(from.z-c); pts.push({ x: X, z: c+n*hz }, { x: X, z: c-n*hz }); }
      }
      pts.push(to); from = to;
    };
    for (let i = a; i !== b;) {
      const s = b > a ? 1 : -1, k = s > 0 ? i : i-1, w = wayAt(k), n = { x: w, z: centre(k+1)+D/2-1 }, q = { x: w, z: centre(k)-D/2+1 };
      leg(s > 0 ? q : n, i); from = s > 0 ? n : q; pts.push(from); i += s;
    }
    leg({ x, z }, b);
    if (calm) { p.x = x; p.z = z; if (yaw !== null) p.yaw = yaw; p.pitch = 0; route = []; return; }
    route = pts; face = yaw; stuck = 0;
  }
  const halt = () => { route = []; face = null; };
  const toSlot = i => {
    const s = slots[i], d = s.w > 3 ? 4.2 : 3.6; stop = i;
    goTo(s.x+Math.sin(s.r)*d, s.z+Math.cos(s.r)*d, s.r);
  };

  const keys = new Set(), stick = { x: 0, y: 0 };
  const DIR = { KeyW: [0,1], ArrowUp: [0,1], KeyS: [0,-1], ArrowDown: [0,-1], KeyA: [-1,0], KeyD: [1,0] };
  addEventListener("keydown", e => {
    if (document.querySelector("dialog[open]") || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (DIR[e.code] || e.code === "ArrowLeft" || e.code === "ArrowRight") { e.preventDefault(); keys.add(e.code); halt(); onWalk?.(); }
  });
  addEventListener("keyup", e => keys.delete(e.code)); addEventListener("blur", () => keys.clear());

  let push = 0;
  el.addEventListener("wheel", e => {              // Scrollen geht vorwärts in Blickrichtung
    e.preventDefault(); halt(); onWalk?.();
    push = Math.max(-4, Math.min(4, push + Math.max(-120, Math.min(120, e.deltaY*(e.deltaMode ? 30 : 1)))*.011));
  }, { passive: false });
  const ray = new THREE.Raycaster(); ray.layers.enableAll();
  let drag = null;
  el.addEventListener("pointerdown", e => { if (drag) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }; el.setPointerCapture(e.pointerId); });
  el.addEventListener("pointermove", e => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX-drag.x, dy = e.clientY-drag.y, k = e.pointerType === "touch" ? .0062 : .0038;
    drag.far += Math.hypot(dx, dy); drag.x = e.clientX; drag.y = e.clientY;
    if (drag.far < 6) return;
    face = null; p.yaw += dx*k; p.pitch = Math.max(-.7, Math.min(.7, p.pitch+dy*k));
  });
  el.addEventListener("pointercancel", () => { drag = null; });
  el.addEventListener("pointerup", e => {
    if (!drag || drag.id !== e.pointerId) return;
    const tap = drag.far < 6; drag = null; if (!tap) return;
    ray.setFromCamera(new THREE.Vector2(e.clientX/innerWidth*2-1, 1-e.clientY/innerHeight*2), cam);
    const hit = ray.intersectObjects(scene.children, true).find(h => !h.object.material.transparent || h.object.userData.floor);
    if (!hit) return;
    const i = hit.object.userData.i; onWalk?.();
    if (i !== undefined) { if (near === i && !route.length) onPick(i); else toSlot(i); }
    else if (hit.object.userData.floor) {
      const r = roomAt(hit.point.z), c = centre(r), lim = (q, m) => Math.max(-m, Math.min(m, q));
      goTo(lim(hit.point.x, W/2-R-.1), c+lim(hit.point.z-c, D/2-R-.1));
    }
  });

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth/innerHeight;
    cam.fov = Math.min(78, Math.max(58, 2*Math.atan(Math.tan(PI/7)/cam.aspect)*180/PI));
    cam.updateProjectionMatrix(); dirty = true;
  }
  addEventListener("resize", resize); resize();
  if (cam.aspect < 1) { p.x = -2; p.yaw = 0; }     // hochkant: Logo ganz im Bild

  const turn = (from, to) => Math.atan2(Math.sin(to-from), Math.cos(to-from));
  function walk(dt) {
    let sx = stick.x, sy = stick.y;
    for (const k of keys) if (DIR[k]) { sx += DIR[k][0]; sy += DIR[k][1]; }
    p.yaw += ((keys.has("ArrowLeft") ? 1 : 0)-(keys.has("ArrowRight") ? 1 : 0))*1.9*dt;
    const l = Math.hypot(sx, sy); if (l > 1) { sx /= l; sy /= l; }
    sy += push; push *= Math.exp(-5*dt); if (Math.abs(push) < .01) push = 0;
    let tx, tz;
    if (route.length) {
      const q = route[0], dx = q.x-p.x, dz = q.z-p.z, d = Math.hypot(dx, dz), end = route.length === 1;
      if (d < (end ? .04 : .3)) { route.shift(); stuck = 0; }
      const speed = end ? Math.min(4, d*3+.15) : 4; tx = dx/(d||1)*speed; tz = dz/(d||1)*speed;
      const left = route.reduce((s, r, i) => s+Math.hypot(r.x-(i ? route[i-1].x : p.x), r.z-(i ? route[i-1].z : p.z)), 0);
      const want = face !== null && left < 3 ? face : d > .6 ? Math.atan2(-dx, -dz) : null;
      if (want !== null && !drag) p.yaw += turn(p.yaw, want)*(1-Math.exp(-3.2*dt));
      if (face !== null) p.pitch *= Math.exp(-3*dt);
    } else {
      if (face !== null && !drag) { const d = turn(p.yaw, face); p.yaw += d*(1-Math.exp(-5*dt)); p.pitch *= Math.exp(-4*dt); if (Math.abs(d) < .002) face = null; }
      const s = Math.sin(p.yaw), c = Math.cos(p.yaw); tx = (sx*c-sy*s)*3.4; tz = (-sx*s-sy*c)*3.4;
    }
    const e = 1-Math.exp(-9*dt); v.x += (tx-v.x)*e; v.z += (tz-v.z)*e;
    if (Math.hypot(v.x, v.z) > .003) {
      const ok = move(v.x*dt, v.z*dt);
      if (route.length && !ok && (stuck += dt) > .5) { route.shift(); stuck = 0; }
    }
  }
  function report() {
    here = roomAt(p.z); let best = null, dist = 5.2;
    slots.forEach((s, i) => {
      const dx = s.x-p.x, dz = s.z-p.z, d = Math.hypot(dx, dz);
      const front = -dx*Math.sin(s.r)-dz*Math.cos(s.r) > .2, look = -(dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw))/d > .86;
      if (s.room === here && front && look && d < dist) { dist = d; best = i; }
    });
    if (best !== null && !route.length) stop = best;
    if (best !== near || here !== report.room) { near = best; report.room = here; onMove(best, here, rooms); }
  }

  let before = performance.now(), was = "";
  renderer.setAnimationLoop(now => {
    if (!scene) return;
    const dt = Math.min(.25, (now-before)/1000); before = now;
    for (let r = dt; r > 0; r -= .02) walk(Math.min(.02, r));
    cam.position.set(p.x, EYE, p.z); cam.rotation.set(p.pitch, p.yaw, 0);
    stream(roomAt(p.z));
    // Nur zeichnen, wenn sich etwas ändert. Schwache Geräte bekommen weniger Auflösung.
    const is = [p.x, p.z, p.yaw, p.pitch].map(q => q.toFixed(4)).join();
    if (is === was && !dirty) { slow = 0; return; }
    if (is !== was && dt > .026) slow++; else slow = Math.max(0, slow-1);
    if (slow > 12 && ratio > 1) { ratio = Math.max(1, ratio-.5); renderer.setPixelRatio(ratio); slow = 0; }
    was = is; dirty = false; report();
    renderer.clear(); cam.layers.set(0); scene.scale.y = -1; renderer.render(scene, cam);   // Spiegelbild
    renderer.clearDepth(); cam.layers.enable(1); scene.scale.y = 1; renderer.render(scene, cam);
  });

  build(2);
  return {
    stick,
    setWorks(list) {
      works = list; const n = roomsFor(list.length);
      if (n !== rooms) build(n);
      near = undefined; dirty = true;
    },
    visit: toSlot, halt,
    step(d) { toSlot((stop+d+slots.length) % slots.length); },
    get at() { return { ...p, near, here, rooms, slots: slots.length, moving: route.length > 0, loaded: frames.filter(f => f.state === 2).length }; },
  };
}
