import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { seine, photoRelief, gilding, nameplates } from './textures.js';

const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);

function archShape(w, h) {
  const sh = new THREE.Shape();
  sh.moveTo(-w / 2, 0);
  sh.lineTo(w / 2, 0);
  sh.lineTo(w / 2, h - w / 2);
  sh.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
  sh.lineTo(-w / 2, 0);
  return sh;
}

const flat = (arr) => arr.map((g) => (g.index ? g.toNonIndexed() : g));

function beam(a, b, t) {
  const d = b.clone().sub(a), g = new THREE.BoxGeometry(t, t, d.length());
  g.lookAt(d);
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

export function sign(lines, w = 1024, h = 256, bg = '#16130f', fg = '#f1e9dc') {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.textBaseline = 'middle';
  const lh = h / (lines.length + 0.6);
  lines.forEach((l, i) => {
    g.font = `${i ? 500 : 600} ${Math.round(lh * (i ? 0.56 : 0.62))}px Inter, system-ui, sans-serif`;
    g.fillStyle = i ? '#c9bfae' : fg;
    g.fillText(l, w * 0.05, lh * (i + 0.8), w * 0.9);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
}

export const ESC_V = 0.9;

export function grow(t, k) {
  const e = t.map((_, i) => Math.hypot(t[(i + 1) % 3][0] - t[(i + 2) % 3][0], t[(i + 1) % 3][1] - t[(i + 2) % 3][1])), s = e[0] + e[1] + e[2];
  const I = [0, 1].map((j) => (e[0] * t[0][j] + e[1] * t[1][j] + e[2] * t[2][j]) / s), ri = Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) / s, f = (ri + k) / ri;
  return t.map(([x, z]) => [I[0] + (x - I[0]) * f, I[1] + (z - I[1]) * f]);
}

export function makeFeatures(ctx) {
  const { add, M, boxM, obstacle } = ctx;
  let openTop;
  const bmp = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const photoTex = (url) => {
    const t = Object.assign(new THREE.Texture(), { flipY: false, colorSpace: THREE.SRGBColorSpace, anisotropy: 16 });
    bmp.load(url, (b) => { t.image = b; t.needsUpdate = true; });
    return t;
  };

  function stairs(s) {
    const along = s.axis === 'x' ? s.x1 - s.x0 : s.z0 - s.z1, across = s.axis === 'x' ? s.z0 - s.z1 : s.x1 - s.x0;
    const dy = s.y1 - s.y0, n = Math.max(2, Math.round(Math.abs(dy) / 0.165)), run = along / n, base = s.base ?? Math.min(s.y0, s.y1);
    const at = (t) => (s.axis === 'x' ? [s.x0 + t, (s.z0 + s.z1) / 2] : [(s.x0 + s.x1) / 2, s.z0 - t]);
    const mat = s.kind === 'escalator' ? M.mullion : M.plinth;
    const L = Math.hypot(along, dy), ang = Math.atan2(dy, along);
    if (s.kind === 'escalator') {
      const rh = Math.abs(dy) / n, [mx, mz] = at(along / 2), slab = s.axis === 'x' ? boxM(L, 0.6, across) : boxM(across, 0.6, L);
      if (s.axis === 'x') slab.rotateZ(ang); else slab.rotateX(ang);
      add(slab, M.steel, mx, (s.y0 + s.y1) / 2 - rh - 0.35, mz);
      if (!M.tread) {
        const c = document.createElement('canvas'), x = c.getContext('2d');
        c.width = 256;
        c.height = 4;
        x.fillStyle = '#8e9195';
        x.fillRect(0, 0, 256, 4);
        x.fillStyle = '#65686c';
        for (let i = 0; i < 256; i += 8) x.fillRect(i, 0, 3, 4);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 8;
        M.tread = new THREE.MeshStandardMaterial({ map: tex, metalness: 0.8, roughness: 0.4 });
      }
      const tm = s.axis === 'x' ? (M.treadX ??= Object.assign(M.tread.clone(), { map: Object.assign(M.tread.map.clone(), { rotation: Math.PI / 2 }) })) : M.tread;
      for (const [t, y] of [[0.15, s.y0], [along - 0.15, s.y1]]) {
        const [cx, cz] = at(t);
        add(s.axis === 'x' ? boxM(0.3, 0.024, across - 0.04) : boxM(across - 0.04, 0.024, 0.3), M.steel, cx, y + 0.012, cz);
      }
      const im = new THREE.InstancedMesh(s.axis === 'x' ? boxM(run, rh + 0.06, across - 0.04) : boxM(across - 0.04, rh + 0.06, run), tm, n);
      im.castShadow = im.receiveShadow = true;
      ctx.world.add(im);
      const m4 = new THREE.Matrix4();
      s.tick = (t) => {
        for (let i = 0; i < n; i++) {
          const u = (((i + 0.5) / n + ((s.dir ?? 1) * t * ESC_V) / along) % 1 + 1) % 1, [x, z] = at(u * along), e = Math.min(u, 1 - u) * along;
          im.setMatrixAt(i, m4.makeTranslation(x, s.y0 + dy * u - rh / 2 + 0.03 - Math.max(0, 0.12 - e), z));
        }
        im.instanceMatrix.needsUpdate = true;
      };
      s.tick(0);
      const t0 = dy > 0 ? 0.5 : 0, t1 = dy > 0 ? along : along - 0.5, [ox, oz] = at((t0 + t1) / 2), lo = Math.min(s.y0, s.y1);
      const block = (o, w) => (s.axis === 'x' ? obstacle(ox, oz + o, t1 - t0, w, lo) : obstacle(ox + o, oz, w, t1 - t0, lo));
      if (s.dir < 0) block(0, across + 0.56);
      else for (const k of [-1, 1]) block(k * (across / 2 + 0.13), 0.3);
    } else {
      const geos = [];
      for (let i = 0; i < n; i++) {
        const top = s.y0 + dy * (dy > 0 ? (i + 1) / n : i / n), [x, z] = at((i + 0.5) * run), hgt = top - base;
        const g = s.axis === 'x' ? boxM(run, hgt, across) : boxM(across, hgt, run);
        geos.push(g.translate(x, base + hgt / 2, z));
      }
      add(mergeGeometries(geos), mat, 0, 0, 0).castShadow = true;
    }
    for (const side of [-1, 1]) {
      const off = side * (across / 2 + 0.13), [cx, cz] = at(along / 2);
      const px = s.axis === 'x' ? cx : cx + off, pz = s.axis === 'x' ? cz + off : cz;
      const wallH = s.kind === 'escalator' ? 1.0 : 1.05;
      const g = new THREE.BoxGeometry(s.axis === 'x' ? L : 0.24, wallH, s.axis === 'x' ? 0.24 : L);
      if (s.axis === 'x') g.rotateZ(ang); else g.rotateX(ang);
      const mid = (s.y0 + s.y1) / 2 + wallH / 2;
      if (s.kind === 'escalator') {
        add(g.clone().scale(1, 1, 1), M.glass, px, mid, pz);
        const rail = new THREE.BoxGeometry(s.axis === 'x' ? L : 0.09, 0.07, s.axis === 'x' ? 0.09 : L);
        if (s.axis === 'x') rail.rotateZ(ang); else rail.rotateX(ang);
        add(rail, M.base, px, mid + wallH / 2, pz);
        const skirt = new THREE.BoxGeometry(s.axis === 'x' ? L : 0.3, 0.9, s.axis === 'x' ? 0.3 : L);
        if (s.axis === 'x') skirt.rotateZ(ang); else skirt.rotateX(ang);
        add(skirt, M.steel, px, (s.y0 + s.y1) / 2 - 0.3, pz);
      } else {
        add(g, M.stone, px, mid, pz);
        obstacle(px, pz, s.axis === 'x' ? along : 0.04, s.axis === 'x' ? 0.04 : along, Math.min(s.y0, s.y1));
      }
    }
  }

  function platform(p) {
    const w = p.x1 - p.x0, d = p.z0 - p.z1, hgt = p.y0 - p.base - 0.12;
    const sm = p.open ? M.peiStone : M.stone;
    add(boxM(w, hgt, d), sm, (p.x0 + p.x1) / 2, p.base + hgt / 2, (p.z0 + p.z1) / 2).castShadow = true;
    if (p.open) openTop ??= Object.assign(M.peiStone.clone(), { color: new THREE.Color('#cdbb9b') });
    add(boxM(w, 0.12, d), p.open ? openTop : M.plinth, (p.x0 + p.x1) / 2, p.y0 - 0.06, (p.z0 + p.z1) / 2, 0, true).userData.floor = true;
    const caps = [];
    for (const [ax, az, bx, bz] of p.rails ?? []) {
      const len = Math.hypot(bx - ax, bz - az), alongX = Math.abs(bx - ax) > 0.01, alongZ = Math.abs(bz - az) > 0.01;
      add(boxM(alongX ? len : 0.24, 1.0, alongZ ? len : 0.24), sm, (ax + bx) / 2, p.y0 + 0.5, (az + bz) / 2);
      obstacle((ax + bx) / 2, (az + bz) / 2, alongX ? len : 0.04, alongZ ? len : 0.04, p.y0);
      caps.push(boxM(alongX ? len + 0.08 : 0.34, 0.06, alongZ ? len + 0.08 : 0.34).translate((ax + bx) / 2, p.y0 + 1.03, (az + bz) / 2));
    }
    if (caps.length) add(mergeGeometries(caps), M.plinth, 0, 0, 0);
  }

  function lift(L) {
    const W = L.x1 - L.x0, D = L.z0 - L.z1, H = 2.3, DH = 2.1, DW = 0.55, hw = D / 2 + 0.26;
    const ys = L.stops.map((s) => s.y), bot = Math.min(...ys) - 0.4, top = Math.max(...ys) + 6;
    const rot = { W: 0, E: Math.PI, N: Math.PI / 2, S: -Math.PI / 2 }[L.face];
    const g = new THREE.Group(), cab = new THREE.Group();
    g.position.set((L.x0 + L.x1) / 2, 0, (L.z0 + L.z1) / 2);
    g.rotation.y = rot;
    const box = (arr, w, h, d, x, y, z) => arr.push(boxM(w, h, d).translate(x, y, z));
    const mesh = (arr, mat, to = g) => to.add(Object.assign(new THREE.Mesh(mergeGeometries(arr), mat), { receiveShadow: true }));
    const brushed = new THREE.MeshStandardMaterial({ color: '#c9cbcd', roughness: 0.34, metalness: 0.75, emissive: '#3b3c3e' });
    const mirror = new THREE.MeshStandardMaterial({ color: '#c9ccd0', roughness: 0.42, metalness: 0.9, emissive: '#141414', envMapIntensity: 0.35 });
    const granite = new THREE.MeshStandardMaterial({ color: '#34312e', roughness: 0.35, metalness: 0 });
    const lit = new THREE.MeshBasicMaterial({ color: '#ffcf70', toneMapped: false }), unlit = new THREE.MeshStandardMaterial({ color: '#b8bbbe', roughness: 0.3, metalness: 0.6 });
    const stone = [], trim = [], frame = [], wall = [], rails = [];
    box(stone, W + 0.38, top - bot, 0.2, 0.07, (top + bot) / 2, D / 2 + 0.16);
    box(stone, W + 0.38, top - bot, 0.2, 0.07, (top + bot) / 2, -D / 2 - 0.16);
    box(stone, 0.2, top - bot, D + 0.12, W / 2 + 0.16, (top + bot) / 2, 0);
    const fx = -W / 2 - 0.22, lx = -W / 2 - 0.336;
    box(stone, 0.2, ys[0] - bot, hw * 2, fx, (bot + ys[0]) / 2, 0);
    ys.forEach((y, i) => {
      const y1 = ys[i + 1] ?? top;
      for (const s of [-1, 1]) {
        box(stone, 0.2, DH, hw - DW, fx, y + DH / 2, s * (DW + hw) / 2);
        box(trim, 0.03, DH + 0.08, 0.08, lx, y + (DH + 0.08) / 2, s * (DW + 0.04));
      }
      box(stone, 0.2, y1 - y - DH, hw * 2, fx, (y + DH + y1) / 2, 0);
      box(trim, 0.03, 0.08, DW * 2 + 0.16, lx, y + DH + 0.04, 0);
      box(trim, 0.2, 0.012, DW * 2 + 0.1, fx, y + 0.006, 0);
    });
    mesh(stone, M.stone).castShadow = true;
    mesh(trim, brushed);
    const led = document.createElement('canvas');
    led.width = 256;
    led.height = 100;
    const ledTex = new THREE.CanvasTexture(led);
    ledTex.colorSpace = THREE.SRGBColorSpace;
    ledTex.anisotropy = 16;
    const ledMat = new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false });
    const leaf = (to, x) => [-1, 1].map((s) => {
      const m = new THREE.Mesh(boxM(0.025, DH, DW), brushed);
      m.position.set(x, DH / 2, s * DW / 2);
      m.userData.s = s;
      const seam = new THREE.Mesh(boxM(0.027, DH, 0.004), M.base);
      seam.position.z = (-s * DW) / 2;
      m.add(seam);
      to.add(m);
      return m;
    });
    L.btns = [];
    L.stops.forEach((s, i) => {
      const st = new THREE.Group();
      st.position.y = s.y;
      g.add(st);
      s.leaves = leaf(st, -W / 2 - 0.095);
      const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.14), ledMat);
      disp.position.set(lx - 0.002, DH + 0.24, 0);
      disp.rotation.y = -Math.PI / 2;
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.2), sign([s.label], 512, 170, '#2a2622', '#efe6d6'));
      plate.position.set(lx - 0.002, DH + 0.6, 0);
      plate.rotation.y = -Math.PI / 2;
      const call = new THREE.Mesh(boxM(0.01, 0.26, 0.12), brushed);
      call.position.set(lx, 1.05, DW + 0.3);
      st.add(disp, plate, call);
      for (const [dy, on] of [[0.05, i < ys.length - 1], [-0.05, i > 0]]) {
        if (!on) continue;
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 24).rotateZ(Math.PI / 2), unlit);
        b.position.set(lx - 0.008, 1.05 + dy, DW + 0.3);
        b.userData.call = s.y;
        st.add(b);
        L.btns.push(b);
      }
    });
    box(wall, W, 0.03, D, 0, -0.003, 0);
    mesh(wall.splice(0), granite, cab);
    box(wall, W + 0.08, 0.15, D + 0.08, 0, -0.09, 0);
    box(wall, W + 0.06, 0.06, D + 0.06, 0, H + 0.03, 0);
    for (const s of [-1, 1]) {
      box(wall, W, H, 0.03, 0, H / 2, s * (D / 2 + 0.015));
      box(wall, 0.03, H, D / 2 - DW, -W / 2 - 0.015, H / 2, s * (DW + (D / 2 - DW) / 2));
      box(frame, W - 0.04, 0.012, 0.005, 0, 0.1, s * (D / 2 - 0.003));
      rails.push(new THREE.CylinderGeometry(0.02, 0.02, W - 0.3, 12).rotateZ(Math.PI / 2).translate(0.05, 0.9, s * (D / 2 - 0.06)));
      for (const k of [-1, 1]) rails.push(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 8).rotateX(Math.PI / 2).translate(0.05 + k * (W / 2 - 0.4), 0.9, s * (D / 2 - 0.035)));
      for (const k of [-1, 1]) box(frame, 0.006, H, 0.008, k * W / 6, H / 2, s * (D / 2 - 0.002));
    }
    box(wall, 0.03, H - DH, DW * 2, -W / 2 - 0.015, DH + (H - DH) / 2, 0);
    box(wall, 0.03, 0.95, D, W / 2 + 0.015, 0.475, 0);
    rails.push(new THREE.CylinderGeometry(0.02, 0.02, D - 0.3, 12).rotateX(Math.PI / 2).translate(W / 2 - 0.06, 0.9, 0));
    mesh(wall, brushed, cab);
    mesh(frame, M.base, cab);
    mesh(rails, mirror, cab);
    const mir = new THREE.Mesh(boxM(0.02, H - 0.97, D - 0.02), mirror);
    mir.position.set(W / 2 + 0.01, 0.96 + (H - 0.97) / 2, 0);
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.5, D - 0.5).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff4e2' }));
    lamp.position.y = H - 0.004;
    const gap = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.44, D - 0.44).rotateX(Math.PI / 2), M.base);
    gap.position.y = H - 0.002;
    const cop = new THREE.Mesh(boxM(0.01, 0.5, 0.24), brushed);
    cop.position.set(-W / 2 + 0.005, 1.1, -(DW + (D / 2 - DW) / 2));
    const cdisp = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.12), ledMat);
    cdisp.position.set(-W / 2 + 0.002, DH + 0.1, 0);
    cdisp.rotation.y = Math.PI / 2;
    cab.add(mir, lamp, gap, cop, cdisp);
    L.stops.forEach((s, i) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 24).rotateZ(Math.PI / 2), unlit);
      b.position.set(-W / 2 + 0.012, 0.98 + i * 0.09, cop.position.z);
      b.userData.go = s.y;
      cab.add(b);
      L.btns.push(b);
    });
    L.leaves = leaf(cab, -W / 2 - 0.045);
    cab.position.y = L.y0;
    g.add(cab);
    ctx.world.add(g);
    L.cab = cab;
    L.door = 0;
    const c = Math.cos(rot), sn = Math.sin(rot), at = (x, z) => [g.position.x + x * c + z * sn, g.position.z - x * sn + z * c];
    for (const s of L.stops) {
      for (const [x, z, w, d] of [[-0.03, D / 2 + 0.16, W + 0.58, 0.2], [-0.03, -D / 2 - 0.16, W + 0.58, 0.2], [W / 2 + 0.16, 0, 0.2, D + 0.52], [fx, (0.75 + hw) / 2, 0.2, hw - 0.75], [fx, -(0.75 + hw) / 2, 0.2, hw - 0.75]]) {
        const [px, pz] = at(x, z), sw = Math.abs(sn) > 0.5;
        obstacle(px, pz, sw ? d : w, sw ? w : d, s.y);
      }
      const [px, pz] = at(fx, 0);
      s.ob = obstacle(px, pz, 0.2, DW * 2, s.y);
    }
    let kHere = null, kDir = null;
    L.draw = (to, dir, v, t) => {
      const e = L.door * L.door * (3 - 2 * L.door), o = DW * 0.96 * e;
      for (const m of L.leaves) m.position.z = m.userData.s * (DW / 2 + o);
      const here = L.stops.reduce((a, s) => (Math.abs(s.y - L.y0) < Math.abs(a.y - L.y0) ? s : a));
      for (const s of L.stops) {
        const open = s === here && Math.abs(s.y - L.y0) < 0.02;
        for (const m of s.leaves) m.position.z = m.userData.s * (DW / 2 + (open ? o : 0));
        s.ob.y = open && L.door > 0.85 ? 1e4 : s.y;
      }
      for (const b of L.btns) b.material = (b.userData.go ?? b.userData.call) === to && (b.userData.go !== undefined) === L.rider ? lit : unlit;
      cab.position.y = L.y0;
      cab.position.x = 0.004 * Math.sin(t * 1.9) * v;
      cab.rotation.z = 0.0012 * Math.sin(t * 1.3) * v;
      brushed.emissiveIntensity = L.rider && !L.door ? 2.4 : 1;
      if (here === kHere && dir === kDir) return;
      kHere = here;
      kDir = dir;
      const q = led.getContext('2d');
      q.fillStyle = '#0a0908';
      q.fillRect(0, 0, 256, 100);
      q.fillStyle = '#ffb347';
      q.font = 'bold 78px ui-monospace, Menlo, monospace';
      q.textAlign = 'center';
      q.textBaseline = 'middle';
      q.fillText(here.label.replace(/\D/g, ''), 150, 54);
      if (dir) {
        q.beginPath();
        q.moveTo(48, dir > 0 ? 24 : 76);
        q.lineTo(76, dir > 0 ? 70 : 30);
        q.lineTo(20, dir > 0 ? 70 : 30);
        q.fill();
      }
      ledTex.needsUpdate = true;
    };
    L.draw(null, 0, 0, 0);
  }

  function pyramid(r, p = r.pyramid, y = r.y + r.h, parent = ctx.world) {
    const { size: S, height: H, cx, cz, door: d } = p;
    const A = new V3(cx, y + H, cz), half = S / 2;
    const B = [new V3(cx - half, y, cz + half), new V3(cx + half, y, cz + half), new V3(cx + half, y, cz - half), new V3(cx - half, y, cz - half)];
    const glass = [], steel = [];
    const N = Math.round(Math.max(8, S / 1.22)), nodes = [];
    const xm = d && (d.x0 + d.x1) / 2, hx = d && (d.x1 - d.x0) / 2 + 0.1, ht = d && y + d.h + 0.08;
    const inHole = (q, f) => d && !f && Math.abs(q.x - xm) < hx && q.y < ht;
    const seg = (out, a, b, w, f) => {
      if (!d || f) return out.push(beam(a, b, w));
      let t0 = 0, t1 = 1;
      for (const [p0, dp, lo, hi] of [[a.x, b.x - a.x, xm - hx, xm + hx], [a.y, b.y - a.y, -Infinity, ht]]) {
        if (Math.abs(dp) < 1e-9) { if (p0 <= lo || p0 >= hi) t1 = -1; continue; }
        const u = (lo - p0) / dp, v = (hi - p0) / dp;
        t0 = Math.max(t0, Math.min(u, v));
        t1 = Math.min(t1, Math.max(u, v));
      }
      if (t0 >= t1) return out.push(beam(a, b, w));
      if (t0 > 0.01) out.push(beam(a, a.clone().lerp(b, t0), w));
      if (t1 < 0.99) out.push(beam(a.clone().lerp(b, t1), b, w));
    };
    for (let f = 0; f < 4; f++) {
      const b0 = B[f], b1 = B[(f + 1) % 4];
      let tri = new THREE.BufferGeometry().setFromPoints([b0, b1, A]);
      if (d && !f) {
        const U = b1.clone().sub(b0).normalize(), mid = b0.clone().lerp(b1, 0.5), Vd = A.clone().sub(mid).normalize(), L = A.distanceTo(mid), vd = (d.h * L) / H;
        tri = new THREE.ShapeGeometry(new THREE.Shape([[-half, 0], [d.x0 - cx, 0], [d.x0 - cx, vd], [d.x1 - cx, vd], [d.x1 - cx, 0], [half, 0], [0, L]].map(([u, v]) => new THREE.Vector2(u, v)))).toNonIndexed();
        const q = tri.attributes.position;
        for (let j = 0; j < q.count; j++) { const w = mid.clone().addScaledVector(U, q.getX(j)).addScaledVector(Vd, q.getY(j)); q.setXYZ(j, w.x, w.y, w.z); }
        tri.deleteAttribute('uv');
        const zi = cz + half - (d.h * half) / H, zf = cz + half, yt = y + d.h, P3 = (x, yy, z) => new V3(x, yy, z);
        const pane = new THREE.BufferGeometry().setFromPoints([P3(d.x0, yt, zi), P3(d.x1, yt, zi), P3(d.x1, yt, zf), P3(d.x0, yt, zi), P3(d.x1, yt, zf), P3(d.x0, yt, zf), P3(d.x0, y, zf), P3(d.x0, yt, zf), P3(d.x0, yt, zi), P3(d.x1, y, zf), P3(d.x1, yt, zf), P3(d.x1, yt, zi)]);
        pane.computeVertexNormals();
        glass.push(pane);
        for (const x of [d.x0, d.x1]) steel.push(boxM(0.09, d.h, 0.09).translate(x, y + d.h / 2, zf), beam(P3(x, yt, zi), P3(x, yt, zf), 0.07), beam(P3(x, y, zf), P3(x, yt, zi), 0.06));
        steel.push(boxM(d.x1 - d.x0 + 0.09, 0.09, 0.09).translate(xm, yt, zf), boxM(d.x1 - d.x0, 0.07, 0.07).translate(xm, yt, zi));
      }
      tri.computeVertexNormals();
      glass.push(tri);
      for (let i = 1; i < N; i++) {
        const t = i / N;
        seg(steel, b0.clone().lerp(b1, t), b0.clone().lerp(A, t), 0.06, f);
        seg(steel, b0.clone().lerp(b1, t), b1.clone().lerp(A, 1 - t), 0.06, f);
        for (let j = i + 1; j < N; j++) {
          const q = b0.clone().addScaledVector(b1.clone().sub(b0), t).addScaledVector(A.clone().sub(b0), (j - i) / N);
          if (!inHole(q, f)) nodes.push(q);
        }
      }
      steel.push(beam(b0, A, 0.18));
    }
    parent.add(new THREE.Mesh(mergeGeometries(glass), M.pyramidGlass));
    parent.add(new THREE.Mesh(mergeGeometries(steel), M.pyrSteel ??= Object.assign(M.steel.clone(), { roughness: 0.5 })));
    if (!r) return;
    const truss = [], joints = [];
    for (let f = 0; f < 4; f++) {
      const b0 = B[f], b1 = B[(f + 1) % 4], inn = new V3().subVectors(b1, b0).cross(new V3().subVectors(A, b0)).normalize().negate();
      for (let k = 1; k < 8; k++) {
        const t = k / 8, P = b0.clone().lerp(b1, t), Q = t <= 0.5 ? b0.clone().lerp(A, 2 * t) : b1.clone().lerp(A, 2 - 2 * t);
        if (inHole(P, f)) P.lerp(Q, (ht - P.y) / (Q.y - P.y));
        const Lt = P.distanceTo(Q), m = Math.max(2, Math.round(Lt / 1.1));
        const top = (i) => P.clone().lerp(Q, i / m).addScaledVector(inn, 0.12), bot = (i) => P.clone().lerp(Q, i / m).addScaledVector(inn, 0.12 + 0.7 * Math.sin((Math.PI * i) / m) * Math.min(1, Lt / 12));
        for (let i = 0; i < m; i++) {
          for (const [a, b, w] of [[top(i), top(i + 1), 0.045], [bot(i), bot(i + 1), 0.03], [top(i + 1), bot(i + 1), 0.026], [top(i), bot(i + 1), 0.022]]) seg(truss, a, b, w, f);
          if (i && !inHole(bot(i), f)) joints.push(bot(i));
        }
      }
      for (const h of [0.25, 0.5, 0.75]) truss.push(beam(b0.clone().lerp(A, h).addScaledVector(inn, 0.5), b1.clone().lerp(A, h).addScaledVector(inn, 0.5), 0.03));
    }
    const inox = new THREE.MeshStandardMaterial({ color: '#d6d9dc', roughness: 0.45, metalness: 1 });
    parent.add(new THREE.Mesh(mergeGeometries(truss), inox));
    nodes.push(...joints);
    const knots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 8, 6), inox, nodes.length), o = new THREE.Object3D();
    nodes.forEach((p, i) => { o.position.copy(p); o.updateMatrix(); knots.setMatrixAt(i, o.matrix); });
    parent.add(knots);
  }

  function spiral(sp, y0) {
    const { cx, cz, r0, r1, rise, turns } = sp, n = Math.round(rise / 0.17), geos = [];
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * turns * Math.PI * 2, top = y0 + ((i + 1) / n) * rise;
      const g = new THREE.BoxGeometry(r1 - r0 + 0.12, 0.17, ((r0 + r1) / 2) * (turns * Math.PI * 2) / n + 0.02).translate((r0 + r1) / 2, top - 0.085, 0), p = g.attributes.position;
      for (let j = 0; j < p.count; j++) p.setZ(j, (p.getZ(j) * p.getX(j) * 2) / (r0 + r1));
      geos.push(g.rotateY(-a).translate(cx, 0, cz));
    }
    const tr = add(mergeGeometries(geos), Object.assign(M.peiStone.clone(), { map: null, normalMap: null, color: new THREE.Color('#d9c8a8') }), 0, 0, 0, 0, true);
    tr.castShadow = tr.userData.floor = true;
    const band = (R, h0, h1, R1 = R) => {
      const seg = 160, pos = [], uv = [], idx = [];
      for (let i = 0; i <= seg; i++) {
        const t = i / seg, a = t * turns * Math.PI * 2, yy = y0 + t * rise;
        for (const [rr, hh] of [[R, h0], [R1, h1]]) {
          pos.push(cx + Math.cos(a) * rr, yy + hh, cz + Math.sin(a) * rr);
          uv.push(a * R, hh + rr - R);
        }
        if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const outer = add(band(r1, -0.55, 1.0), M.peiStone, 0, 0, 0);
    outer.material = M.peiStone.clone();
    outer.material.side = THREE.DoubleSide;
    add(band(r0, -0.35, 1.0), outer.material, 0, 0, 0);
    add(band(r1 + 0.14, -0.6, 1.0), outer.material, 0, 0, 0);
    add(band(r0 - 0.12, -0.35, 1.0), outer.material, 0, 0, 0);
    add(band(r1, 1.0, 1.0, r1 + 0.14), outer.material, 0, 0, 0);
    add(band(r0 - 0.12, 1.0, 1.0, r0), outer.material, 0, 0, 0);
    add(band(r0 - 0.12, -0.35, -0.6, r1 + 0.14), Object.assign(outer.material.clone(), { emissive: new THREE.Color('#6b6257') }), 0, 0, 0);
    const capShape = new THREE.Shape([[r0 - 0.12, -0.35], [r1 + 0.14, -0.6], [r1 + 0.14, 1.0], [r1, 1.0], [r1, 0], [r0, 0], [r0, 1.0], [r0 - 0.12, 1.0]].map(([u, v]) => new THREE.Vector2(u, v)));
    for (const t of [0, 1]) {
      const a = t * turns * Math.PI * 2, g = new THREE.ShapeGeometry(capShape), p = g.attributes.position;
      for (let j = 0; j < p.count; j++) { const u = p.getX(j), v = p.getY(j); p.setXYZ(j, cx + Math.cos(a) * u, y0 + t * rise + v, cz + Math.sin(a) * u); }
      g.computeVertexNormals();
      add(g, outer.material, 0, 0, 0);
    }
    const helix = (R, h) => new THREE.CatmullRomCurve3(Array.from({ length: 81 }, (_, i) => new V3(cx + Math.cos((i / 80) * turns * Math.PI * 2) * R, y0 + (i / 80) * rise + h, cz + Math.sin((i / 80) * turns * Math.PI * 2) * R)));
    for (const R of [r0 + 0.05, r1 - 0.05]) add(new THREE.TubeGeometry(helix(R, 0.92), 240, 0.022, 8), M.steel, 0, 0, 0);
  }

  function piston(sp, y0, y1) {
    const R = 1.4, gap = 0.9, chrome = new THREE.MeshStandardMaterial({ color: '#e4e6e8', roughness: 0.18, metalness: 1 });
    const brushed = new THREE.MeshStandardMaterial({ color: '#c7c9cb', roughness: 0.35, metalness: 1, side: THREE.DoubleSide });
    add(new THREE.RingGeometry(R + 0.02, R + 0.1, 64).rotateX(-Math.PI / 2), Object.assign(M.steel.clone(), { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), sp.cx, y0 + 0.001, sp.cz);
    const ram = add(new THREE.CylinderGeometry(0.28, 0.28, 1, 40, 1, true).translate(0, 0.5, 0), chrome, sp.cx, y0, sp.cz);
    const plat = new THREE.Group();
    plat.add(new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.14, 64).translate(0, -0.07, 0), M.steel));
    plat.add(new THREE.Mesh(new THREE.CylinderGeometry(R - 0.1, 0.34, 0.45, 48, 1, true).translate(0, -0.365, 0), M.mullion));
    plat.add(new THREE.Mesh(new THREE.CylinderGeometry(R, R, 1.1, 64, 1, true, Math.PI / 2 + gap / 2, Math.PI * 2 - gap).translate(0, 0.55, 0), brushed));
    plat.add(new THREE.Mesh(new THREE.RingGeometry(R - 0.05, R + 0.05, 64, 1, gap / 2, Math.PI * 2 - gap).rotateX(-Math.PI / 2).translate(0, 1.1, 0), chrome));
    plat.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 0.1).translate(-R + 0.2, 0.5, 0), brushed));
    plat.position.set(sp.cx, y0 + 0.02, sp.cz);
    ctx.world.add(plat);
    return (t) => {
      const c = (t % 48) / 12, k = c < 1 ? 0 : c < 2 ? c - 1 : c < 3 ? 1 : 4 - c, e = k * k * k * (k * (k * 6 - 15) + 10);
      plat.position.y = y0 + 0.02 + (y1 - y0) * e;
      ram.scale.y = Math.max(0.001, plat.position.y - 0.55 - y0);
    };
  }

  function desks(dk, y) {
    const pick = [], g = new THREE.Group();
    const span = (dk.n - 1) * dk.step;
    for (let i = 0; i < dk.n; i++) {
      const x = -span / 2 + i * dk.step;
      const body = new THREE.Mesh(boxM(1.8, 1.05, 0.8), M.deskWood);
      body.position.set(x, 0.525, 0);
      body.castShadow = true;
      const top = new THREE.Mesh(boxM(1.9, 0.05, 0.9), M.plinth);
      top.position.set(x, 1.075, 0);
      const screen = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.7, 0.02), M.glass);
      screen.position.set(x, 1.45, 0.3);
      const num = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.24), sign([`${dk.label} ${i + 1}`], 512, 205, '#1d4e8f', '#ffffff'));
      num.position.set(x, 2.05, 0.02);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, 0.9), M.hidden);
      hit.position.set(x, 1.1, 0);
      hit.visible = false;
      hit.userData.ticket = true;
      g.add(body, top, screen, num, hit);
      pick.push(hit);
    }
    const back = new THREE.Mesh(boxM(span + 2.4, 3.2, 0.12), M.deskWood);
    back.position.set(0, 1.6, -1.6);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.2), sign(dk.board, 1600, 320));
    board.position.set(0, 3.9, -1.5);
    g.add(back, board);
    g.position.set(dk.x, y, dk.z);
    g.rotation.y = dk.rot ?? 0;
    ctx.world.add(g);
    const along = Math.abs(Math.sin(dk.rot ?? 0)) > 0.5;
    obstacle(dk.x, dk.z, along ? 3.8 : span + 2.4, along ? span + 2.4 : 3.8);
    return pick;
  }

  function kiosk(k, y) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(boxM(0.7, 1.6, 0.5), M.steel).translateY(0.8));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), sign(['Tickets', 'Billets · Entradas'], 512, 370, '#0f2f57'));
    scr.position.set(0, 1.25, 0.26);
    scr.rotation.x = -0.25;
    g.add(scr);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.8, 0.7), M.hidden);
    hit.position.y = 0.9;
    hit.visible = false;
    hit.userData.ticket = true;
    g.add(hit);
    g.userData.hit = hit;
    g.position.set(k.x, y, k.z);
    g.rotation.y = k.rot ?? 0;
    ctx.world.add(g);
    obstacle(k.x, k.z, 0.8, 0.8);
    return g;
  }

  function hanging(sg, y) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sg.w, sg.w / 4), sign(sg.lines));
    m.position.set(sg.x, y + sg.h, sg.z);
    m.rotation.y = sg.rot ?? 0;
    ctx.world.add(m);
    const back = m.clone();
    back.rotation.y += Math.PI;
    ctx.world.add(back);
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.01, 0.01, 2.5), M.steel, sg.x + Math.cos(sg.rot ?? 0) * s * sg.w * 0.4, y + sg.h + sg.w / 8 + 1.25, sg.z - Math.sin(sg.rot ?? 0) * s * sg.w * 0.4);
  }

  const put = (arr, w, h, d, x, y, z) => arr.push(boxM(w, h, d).translate(x, y, z));
  const merged = (arr, mat) => arr.length && add(mergeGeometries(arr), mat, 0, 0, 0);
  const bronze = new THREE.MeshStandardMaterial({ color: '#8a6a44', roughness: 0.45, metalness: 0.6, emissive: '#1c140a' });
  const oak = new THREE.MeshStandardMaterial({ color: '#8a6a46', roughness: 0.5 });
  const FIG = [[0, 0], [0.3, 0], [0.3, 0.02], [0.27, 0.15], [0.24, 0.38], [0.25, 0.48], [0.21, 0.6], [0.23, 0.7], [0.22, 0.77], [0.17, 0.8], [0.085, 0.83], [0.1, 0.87], [0.11, 0.92], [0.13, 0.95], [0.13, 1], [0, 1]];
  const figure = (h, k = 1) => {
    const g = new THREE.LatheGeometry(FIG.map(([r, y]) => new THREE.Vector2(r * k, y * h)), 64), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const f = p.getY(i) / h, s = 1 + 0.08 * THREE.MathUtils.clamp((0.74 - f) / 0.12, 0, 1) * Math.min(1, f / 0.04) * Math.abs(Math.sin(9 * Math.atan2(p.getX(i), p.getZ(i)) + 3 * f));
      p.setXYZ(i, p.getX(i) * s, p.getY(i), p.getZ(i) * s);
    }
    g.computeVertexNormals();
    return g.scale(1, 1, 0.72);
  };

  function monaCase(d) {
    const W = 1.15, H = 1.35, D = 0.35, z = d.z + D / 2, e = [];
    add(boxM(W, H, D), Object.assign(M.glass.clone(), { envMapIntensity: 0.15, opacity: 0.05 }), d.x, d.y, z);
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      put(e, 0.03, H, 0.03, d.x + (a * W) / 2, d.y, z + (b * D) / 2);
      put(e, W, 0.03, 0.03, d.x, d.y + (a * H) / 2, z + (b * D) / 2);
      put(e, 0.03, 0.03, D, d.x + (a * W) / 2, d.y + (b * H) / 2, z);
    }
    merged(e, bronze);
  }

  function barrier(d) {
    const posts = [];
    add(new THREE.TorusGeometry(d.r, 0.06, 8, 64, Math.PI).rotateX(Math.PI / 2), oak, d.x, 1.0, d.z);
    for (let k = 0; k <= 8; k++) {
      const a = (k / 8) * Math.PI;
      put(posts, 0.07, 1.0, 0.07, d.x + Math.cos(a) * d.r, 0.5, d.z + Math.sin(a) * d.r);
    }
    merged(posts, oak);
    obstacle(d.x, d.z + d.r / 2, d.r * 2 + 0.2, d.r);
  }

  function lanes(d) {
    const posts = [], belts = [], n = Math.round(Math.abs(d.z1 - d.z0) / d.step) + 1;
    for (const x of d.xs) {
      for (let i = 0; i < n; i++) {
        const z = d.z0 + ((d.z1 - d.z0) * i) / (n - 1);
        posts.push(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 10).translate(x, 0.5, z), new THREE.CylinderGeometry(0.13, 0.15, 0.03, 20).translate(x, 0.015, z), new THREE.CylinderGeometry(0.04, 0.03, 0.06, 12).translate(x, 0.98, z));
      }
      put(belts, 0.008, 0.05, Math.abs(d.z1 - d.z0), x, 0.92, (d.z0 + d.z1) / 2);
      obstacle(x, (d.z0 + d.z1) / 2, 0.14, Math.abs(d.z1 - d.z0));
    }
    merged(posts, M.mullion);
    merged(belts, M.leather);
  }

  function portal(d) {
    const s = d.s, m = [], p = [], o = d.w / 2 + 0.68, R = d.w / 2 + 0.2, top = d.h + R + 0.22, z = (k) => d.z + s * k;
    for (const k of [-1, 1]) {
      const x = d.x + k * o;
      put(m, 0.7, top - 0.25, 0.6, x, (top - 0.25) / 2, z(0.3));
      put(m, 0.9, 0.45, 0.7, x, 0.225, z(0.35));
      put(m, 0.9, 0.25, 0.7, x, top - 0.125, z(0.35));
      put(p, 0.44, top - 1.5, 0.04, x, (top - 0.25) / 2 + 0.2, z(0.62));
      put(p, 0.3, top - 1.8, 0.03, x, (top - 0.25) / 2 + 0.2, z(0.645));
      p.push(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 40).rotateX(Math.PI / 2).translate(d.x + k * 2.05, top - 0.42, z(0.5)));
      p.push(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 40).rotateX(Math.PI / 2).translate(d.x + k * 2.05, top - 0.42, z(0.55)));
      obstacle(x, z(0.35), 0.9, 0.7);
    }
    put(m, 2 * o - 0.7, top - d.h, 0.1, d.x, (d.h + top) / 2, z(0.42));
    m.push(new THREE.TorusGeometry(R, 0.2, 10, 48, Math.PI).translate(d.x, d.h, z(0.45)));
    m.push(new THREE.CircleGeometry(R - 0.1, 48, 0, Math.PI).rotateY(s < 0 ? Math.PI : 0).translate(d.x, d.h, z(0.57)));
    p.push(new THREE.TorusGeometry(R + 0.27, 0.07, 8, 48, Math.PI).translate(d.x, d.h, z(0.47)));
    p.push(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 40).rotateX(Math.PI / 2).translate(d.x, d.h + 1.0, z(0.6)));
    put(m, d.w + 3.0, 0.45, 0.7, d.x, top + 0.225, z(0.35));
    put(m, d.w + 3.3, 0.12, 0.82, d.x, top + 0.51, z(0.41));
    put(p, d.w + 2.8, 0.06, 0.04, d.x, top + 0.12, z(0.72));
    merged(m, M.plinth);
    merged(p, M.trim);
  }

  function tribune(d) {
    const s = d.s, w = d.x1 - d.x0, cx = (d.x0 + d.x1) / 2, fz = d.z + s * d.d, st = [], bal = [], fig = [];
    put(st, w, 0.5, d.d, cx, d.top - 0.25, d.z + (s * d.d) / 2);
    put(st, w + 0.12, 0.14, 0.12, cx, d.top - 0.5, fz);
    put(bal, w, 0.1, 0.26, cx, d.top + 0.05, fz - s * 0.13);
    put(bal, w + 0.08, 0.1, 0.32, cx, d.top + 0.85, fz - s * 0.15);
    for (const x of [d.x0 + 0.15, d.x1 - 0.15]) put(bal, 0.3, 0.8, 0.3, x, d.top + 0.4, fz - s * 0.15);
    const bp = [[0, 0], [0.07, 0], [0.07, 0.06], [0.05, 0.1], [0.09, 0.3], [0.05, 0.5], [0.04, 0.58], [0.06, 0.64], [0.06, 0.7], [0, 0.7]].map(([r, y]) => new THREE.Vector2(r, y));
    for (let x = d.x0 + 0.45; x < d.x1 - 0.35; x += 0.25) bal.push(new THREE.LatheGeometry(bp, 10).translate(x, d.top + 0.1, fz - s * 0.13));
    for (const x of d.cary) {
      const z = fz - s * 0.4, hf = d.top - 1.2;
      put(st, 0.7, 0.4, 0.6, x, 0.2, z);
      fig.push(figure(hf).translate(x, 0.4, z));
      fig.push(new THREE.CylinderGeometry(0.3, 0.16, 0.16, 20).translate(x, d.top - 0.72, z));
      put(st, 0.72, 0.14, 0.62, x, d.top - 0.57, z);
      obstacle(x, z, 0.7, 0.6);
    }
    merged(st, M.stone).castShadow = true;
    merged(bal, M.plinth);
    merged(fig, M.column).castShadow = true;
  }

  function lunette(d) {
    const ry = d.s < 0 ? Math.PI : 0;
    add(new THREE.CircleGeometry(d.r, 48, 0, Math.PI), bronze, d.x, d.y, d.z + d.s * 0.04, ry);
    add(new THREE.TorusGeometry(d.r + 0.08, 0.07, 8, 48, Math.PI), M.trim, d.x, d.y, d.z + d.s * 0.05, ry);
    add(boxM(d.r * 2 + 0.4, 0.14, 0.18), M.trim, d.x, d.y - 0.07, d.z + d.s * 0.09);
  }

  function fireplace(d) {
    const s = d.s, w = 4.2, dd = 0.8, st = [], fig = [], z = d.z + (s * dd) / 2;
    for (const k of [-1, 1]) put(st, 0.8, 2.0, dd, d.x + k * (w / 2 - 0.4), 1.0, z);
    put(st, w, 0.6, dd, d.x, 2.3, z);
    put(st, w + 0.3, 0.15, dd + 0.15, d.x, 2.675, d.z + (s * (dd + 0.15)) / 2);
    put(st, w - 0.6, 2.05, 0.4, d.x, 3.775, d.z + s * 0.2);
    put(st, w - 0.3, 0.14, 0.5, d.x, 4.87, d.z + s * 0.25);
    put(st, w + 0.5, 0.06, dd + 0.6, d.x, 0.03, d.z + (s * (dd + 0.6)) / 2);
    for (const k of [-1, 1]) fig.push(figure(1.6, 0.85).translate(d.x + k * 1.05, 2.75, d.z + s * 0.55));
    merged(st, M.plinth).castShadow = true;
    merged(fig, M.column);
    add(boxM(w - 1.6, 2.0, 0.05), M.mullion, d.x, 1.0, d.z + s * 0.03);
    obstacle(d.x, d.z + (s * dd) / 2, w + 0.4, dd + 0.5);
  }

  function chair(d) {
    const g = [];
    for (const a of [-0.19, 0.19]) for (const b of [-0.19, 0.19]) put(g, 0.035, b > 0 ? 0.43 : 0.92, 0.035, a, b > 0 ? 0.215 : 0.46, b);
    put(g, 0.4, 0.05, 0.03, 0, 0.8, -0.19);
    put(g, 0.4, 0.03, 0.03, 0, 0.62, -0.19);
    for (const b of [-0.19, 0.19]) put(g, 0.38, 0.035, 0.03, 0, 0.3, b);
    const rot = (geo) => mergeGeometries(geo).rotateY(d.rot ?? 0);
    add(rot(g), M.base, d.x, 0, d.z);
    add(rot([boxM(0.44, 0.06, 0.44).translate(0, 0.46, 0)]), M.leather, d.x, 0, d.z).castShadow = true;
    obstacle(d.x, d.z, 0.5, 0.5);
  }

  function gate(d) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 704;
    const g = c.getContext('2d');
    const line = (w, pts) => { g.lineWidth = w; g.beginPath(); g.moveTo(...pts[0]); for (const p of pts.slice(1)) g.lineTo(...p); g.stroke(); };
    g.strokeStyle = '#1d1c1a';
    g.lineCap = 'round';
    line(12, [[8, 8], [248, 8], [248, 696], [8, 696], [8, 8]]);
    for (const y of [170, 440, 620]) line(8, [[8, y], [248, y]]);
    for (let x = 38; x < 240; x += 30) line(6, [[x, 170], [x, 696]]);
    g.lineWidth = 6;
    for (const [cx, cy, r] of [[70, 90, 52], [186, 90, 52], [128, 530, 70], [128, 300, 44]]) {
      for (const k of [-1, 1]) {
        g.beginPath();
        g.arc(cx + k * r * 0.5, cy, r * 0.5, 0, Math.PI * 2 * 0.85, k < 0);
        g.stroke();
      }
    }
    g.fillStyle = '#d6ad5c';
    for (let x = 38; x < 240; x += 30) for (const y of [170, 440, 620]) { g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); }
    for (const [cx, cy] of [[70, 90], [186, 90], [128, 530], [128, 300]]) { g.beginPath(); g.arc(cx, cy, 13, 0, Math.PI * 2); g.fill(); }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 16;
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.42 });
    const lw = d.w / 2 - 0.2;
    for (const k of [-1, 1]) {
      const z = d.z + d.s * (0.45 + lw / 2);
      add(new THREE.PlaneGeometry(lw, d.h - 0.1), mat, d.x + k * (d.w / 2 - 0.2), (d.h - 0.1) / 2, z, Math.PI / 2);
      obstacle(d.x + k * (d.w / 2 - 0.2), z, 0.1, lw);
    }
  }

  function screen(d) {
    const m = [], sh = [], top = 0.72 + d.shaft + 0.33, w = d.x1 - d.x0, cx = (d.x0 + d.x1) / 2;
    for (const x of d.xs) {
      put(m, 0.8, 0.5, 0.8, x, 0.25, d.z);
      m.push(ctx.COLBASE.clone().translate(x, 0.5, d.z), ctx.CAPITAL.clone().translate(x, 0.72 + d.shaft, d.z));
      put(m, 0.86, 0.1, 0.86, x, top - 0.05, d.z);
      sh.push(new THREE.CylinderGeometry(0.26, 0.3, d.shaft, 32).translate(x, 0.72 + d.shaft / 2, d.z));
      obstacle(x, d.z, 0.8, 0.8);
    }
    put(m, w, 0.9, 1.0, cx, top + 0.45, d.z);
    put(m, w, 0.14, 1.16, cx, top + 0.97, d.z);
    merged(m, M.plinth).castShadow = true;
    merged(sh, M.column).castShadow = true;
  }

  function prow(d, r) {
    const half = 2.38, base = 0.81, N = 28, K = 16, pos = [], idx = [];
    const wid = (u) => 1.24 * (1 - Math.max(0, (u + 0.6) / (half + 0.6)) ** 1.4);
    const keel = (u) => 0.9 * Math.max(0, (u - 1.0) / (half - 1.0)) ** 1.3;
    const deck = (u) => 1.85 + 0.16 * Math.max(0, (u - 1.2) / (half - 1.2)) ** 2;
    for (let i = 0; i <= N; i++) {
      const u = -half + (2 * half * i) / N, w = wid(u), b = keel(u), dk = deck(u);
      for (let j = 0; j <= K; j++) {
        const t = (2 * j) / K - 1, a = (t * Math.PI) / 2;
        pos.push(w * Math.sign(t) * Math.abs(Math.sin(a)) ** 0.45, base + dk - (dk - b) * Math.cos(a) ** 0.45, u);
      }
      pos.push(0, base + dk, u);
    }
    const row = K + 2;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < K; j++) {
        const a = i * row + j, c = a + row;
        idx.push(a, a + 1, c, a + 1, c + 1, c);
      }
      const a = i * row, c = a + row;
      idx.push(a, c, a + K + 1, c, c + K + 1, a + K + 1, a + K + 1, c + K + 1, a + K, c + K + 1, c + K, a + K);
    }
    for (let j = 0; j < K; j++) idx.push(K + 1, j + 1, j);
    const hull = new THREE.BufferGeometry();
    hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    hull.setIndex(idx);
    hull.computeVertexNormals();
    const ship = [hull, boxM(1.76, 0.36, 4.76).translate(0, 0.63, 0)];
    for (const k of [-1, 1]) ship.push(boxM(0.6, 0.4, 2.2).translate(k * (wid(0.6) + 0.12), base + deck(0) - 0.2, 0.5));
    ship.forEach((g) => g.deleteAttribute('uv'));
    add(mergeGeometries(ship), M.lartos, d.x, d.y, d.z).castShadow = true;
    add(boxM(2.6, 0.45, 5.2), M.stone, d.x, d.y + 0.225, d.z).castShadow = true;
    obstacle(d.x, d.z, 2.8, 5.4, r.y + d.y);
  }

  function vitrine(d, r) {
    const hand = [boxM(0.09, 0.11, 0.03).translate(0, 0.2, 0)];
    [[-0.033, 0.065], [-0.011, 0.08], [0.011, 0.075], [0.033, 0.06]].forEach(([x, l], i) => hand.push(new THREE.CylinderGeometry(0.011, 0.012, l, 8).rotateZ(0.08 * (1.5 - i)).translate(x, 0.255 + l / 2, 0.004)));
    hand.push(new THREE.CylinderGeometry(0.012, 0.013, 0.06, 8).rotateZ(1.0).translate(-0.065, 0.2, 0.006));
    hand.push(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 8).translate(0, 0.12, -0.02));
    add(mergeGeometries(hand.map((g) => g.toNonIndexed())), M.marbleStatue, d.x, d.y, d.z, d.rot);
    add(boxM(d.w, 0.05, d.d + 0.02), M.base, d.x, d.y + 0.025, d.z, d.rot);
    add(boxM(d.w, d.h, d.d), M.glass, d.x, d.y + 0.05 + d.h / 2, d.z, d.rot);
    const edge = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) edge.push(boxM(0.012, d.h, 0.012).translate((sx * d.w) / 2, d.h / 2, (sz * d.d) / 2));
    for (const sz of [-1, 1]) edge.push(boxM(d.w, 0.012, 0.012).translate(0, d.h, (sz * d.d) / 2));
    for (const sx of [-1, 1]) edge.push(boxM(0.012, 0.012, d.d).translate((sx * d.w) / 2, d.h, 0));
    add(mergeGeometries(edge), M.steel, d.x, d.y + 0.05, d.z, d.rot);
    const lb = add(new THREE.PlaneGeometry(0.2, 0.08), sign(['Hand of the Victory', 'Samothrace · found 1950'], 512, 205, '#f3efe6', '#1d1a16'), d.x + Math.sin(d.rot) * (d.d / 2 + 0.012), d.y + 0.025, d.z + Math.cos(d.rot) * (d.d / 2 + 0.012), d.rot);
    lb.receiveShadow = false;
    obstacle(d.x, d.z, Math.abs(Math.sin(d.rot)) > 0.5 ? d.d + 0.1 : d.w, Math.abs(Math.sin(d.rot)) > 0.5 ? d.w : d.d + 0.1, r.y + d.y - 1);
  }

  function wallSign(d) {
    add(boxM(d.w + 0.04, d.h + 0.04, 0.02), M.mullion, d.x - Math.sin(d.rot) * 0.005, d.y, d.z - Math.cos(d.rot) * 0.005, d.rot);
    add(new THREE.PlaneGeometry(d.w, d.h), sign(d.lines, 1536, Math.round((1536 * d.h) / d.w), '#2a2622', '#ffffff'), d.x + Math.sin(d.rot) * 0.012, d.y, d.z + Math.cos(d.rot) * 0.012, d.rot).receiveShadow = false;
  }

  const stoneM = {
    lapis: new THREE.MeshPhysicalMaterial({ color: '#25467f', roughness: 0.15, clearcoat: 0.6 }),
    agate: new THREE.MeshPhysicalMaterial({ color: '#b06a3c', roughness: 0.12, clearcoat: 0.8, sheen: 0.4, sheenColor: '#f0b080' }),
    jade: new THREE.MeshPhysicalMaterial({ color: '#7c9172', roughness: 0.2, clearcoat: 0.5 }),
    sardonyx: new THREE.MeshPhysicalMaterial({ color: '#8a3b22', roughness: 0.14, clearcoat: 0.7 }),
    clay: new THREE.MeshStandardMaterial({ color: '#9a6444', roughness: 0.85 }),
    lime: new THREE.MeshStandardMaterial({ color: '#cdbb98', roughness: 0.8 }),
    ochre: new THREE.MeshStandardMaterial({ color: '#a86b3d', roughness: 0.7 }),
  };
  const VESSELS = [
    [[0, 0], [0.4, 0], [0.42, 0.06], [0.3, 0.12], [0.55, 0.45], [0.6, 0.6], [0.45, 0.82], [0.25, 0.9], [0.3, 1], [0, 1]],
    [[0, 0], [0.35, 0], [0.32, 0.05], [0.12, 0.12], [0.12, 0.3], [0.55, 0.45], [0.62, 0.55], [0.6, 0.62], [0, 0.6]],
    [[0, 0], [0.3, 0], [0.28, 0.08], [0.45, 0.3], [0.42, 0.55], [0.18, 0.7], [0.14, 0.92], [0.24, 1], [0, 1]],
  ];
  const vessel = (k, h) => new THREE.LatheGeometry(VESSELS[k % 3].map(([r, y]) => new THREE.Vector2(r * h * 0.45, y * h)), 20);

  function showcase(d) {
    const fm = d.frame === 'steel' ? M.steel : M.gilt, t = d.frame === 'steel' ? 0.02 : 0.08, by = d.base ?? 0.6, top = d.h - (d.frame === 'steel' ? 0.06 : 0.2);
    const parts = { frame: [], base: [], glass: [], back: [], shelf: [], lamp: [], gilt: [] }, bag = {};
    const P = (k, w, h, dd, x, y, z) => parts[k].push(boxM(w, h, dd).translate(x, y, z));
    P('base', d.w, by, d.d, 0, by / 2, 0);
    P('glass', d.w - 0.02, top - by, d.d - 0.02, 0, (by + top) / 2, 0);
    P('frame', d.w + 0.04, d.h - top, d.d + 0.04, 0, (top + d.h) / 2, 0);
    P('frame', d.w + 0.03, 0.03, d.d + 0.03, 0, by, 0);
    for (const a of [-1, 1]) for (const b of [-1, 1]) P('frame', t, top - by, t, (a * (d.w - t)) / 2, (by + top) / 2, (b * (d.d - t)) / 2);
    P('lamp', d.w - 0.12, 0.01, 0.03, 0, top - 0.01, d.d / 2 - 0.08);
    if (d.frame !== 'steel') for (let x = -d.w / 2 + 0.2; x < d.w / 2 - 0.1; x += 0.4) parts.gilt.push(new THREE.SphereGeometry(0.05, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, d.h, 0));
    if (d.back) P('back', d.w - 0.04, top - by, 0.02, 0, (by + top) / 2, -d.d / 2 + 0.02);
    const fill = d.fill ?? [], shelves = d.shelves ?? [by];
    shelves.forEach((y, j) => {
      if (y > by + 0.01) P('shelf', d.w - 0.06, 0.012, d.d - 0.08, 0, y, 0);
      const n = d.per ?? 3;
      for (let i = 0; i < n; i++) {
        const mk = fill[(i + j) % fill.length], h = (d.size ?? 0.26) * (0.75 + 0.35 * (((i * 7 + j * 3) % 5) / 4)), x = (i - (n - 1) / 2) * ((d.w - 0.3) / n);
        (bag[mk] ??= []).push(vessel(i + j, h).translate(x, y + 0.006, d.back ? 0.02 : 0));
        if (d.frame !== 'steel') for (const ry of [0.02, h * 0.62]) parts.gilt.push(new THREE.TorusGeometry(h * 0.12, 0.006, 6, 20).rotateX(Math.PI / 2).translate(x, y + ry, d.back ? 0.02 : 0));
      }
    });
    const place = (arr, mat) => arr.length && add(mergeGeometries(arr.map((g) => (g.index ? g.toNonIndexed() : g))).translate(0, 0, d.back ? 0.04 : 0).rotateY(d.rot ?? 0).translate(d.x, 0, d.z), mat, 0, 0, 0);
    place(parts.base, d.frame === 'steel' ? M.lartos : M.gilt).castShadow = true;
    place(parts.frame, fm);
    place(parts.gilt, M.gilt);
    place(parts.back, M[`velvet${d.frame ?? ''}`] ??= new THREE.MeshStandardMaterial({ color: d.frame === 'steel' ? '#4a4038' : '#1e2340', roughness: 0.95 }));
    place(parts.lamp, M.lamp ??= new THREE.MeshBasicMaterial({ color: '#fff1d8' }));
    for (const [k, arr] of Object.entries(bag)) place(arr, stoneM[k]);
    place(parts.shelf, M.caseGlass);
    place(parts.glass, M.caseGlass);
    const along = Math.abs(Math.sin(d.rot ?? 0)) > 0.5;
    obstacle(d.x, d.z, along ? d.d : d.w, along ? d.w : d.d);
  }

  function deck(d) {
    const pts = d.path.map(([x, z]) => new V3(x, 0, z)), boards = [], posts = [], rails = [[], []], hw = d.w / 2;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], len = a.distanceTo(b), ang = Math.atan2(b.x - a.x, b.z - a.z);
      boards.push(boxM(d.w, 0.06, len + 0.5).rotateY(ang).translate((a.x + b.x) / 2, 0.05 + (i % 2) * 0.002, (a.z + b.z) / 2));
    }
    let L = 0;
    const seg = pts.slice(1).map((b, i) => { const a = pts[i], l = a.distanceTo(b); L += l; return { a, b, l, s: L - l }; });
    const at = (s) => { const g = seg.find((q) => s <= q.s + q.l) ?? seg.at(-1), p = g.a.clone().lerp(g.b, Math.min(1, (s - g.s) / g.l)), t = g.b.clone().sub(g.a).normalize(); return [p, new V3(-t.z, 0, t.x)]; };
    for (let s = 0, i = 0; s <= L + 0.01; s += 0.75, i++) {
      const [p, n] = at(s);
      for (const [k, side] of [[0, -1], [1, 1]]) {
        const q = p.clone().addScaledVector(n, side * (hw - 0.05));
        rails[k].push(q);
        if (i % 2 === 0) posts.push(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 8).translate(q.x, 0.58, q.z));
        obstacle(q.x, q.z, 0.05, 0.05);
      }
    }
    for (const r of rails) for (const y of [1.06, 0.55]) posts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(r.map((q) => q.clone().setY(y))), r.length * 2, y > 1 ? 0.022 : 0.008, 6));
    add(mergeGeometries(boards), M.deck, 0, 0, 0);
    add(mergeGeometries(posts.map((g) => g.toNonIndexed())), M.steel, 0, 0, 0);
  }

  function archWindow(d) {
    const arch = archShape;
    const ring = (wo, ho, wi, hi, depth) => { const sh = arch(wo, ho); sh.holes.push(arch(wi, hi)); return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 24 }); };
    const nx = Math.sin(d.rot), nz = Math.cos(d.rot), P = (o) => [d.x + nx * o, d.y, d.z + nz * o];
    const tx = seine(16);
    tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping;
    const g = new THREE.ShapeGeometry(arch(d.w, d.h), 24), uv = g.attributes.uv, pos = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / d.w + 0.5, pos.getY(i) / d.h);
    add(g, new THREE.MeshBasicMaterial({ map: tx, color: '#e6e2da' }), ...P(0.01), d.rot);
    add(ring(d.w + 0.04, d.h + 0.02, d.w, d.h, 0.34), M.trim, ...P(0), d.rot);
    add(ring(d.w + 0.4, d.h + 0.2, d.w + 0.04, d.h + 0.02, 0.06), M.gilt, ...P(0.3), d.rot);
    const bars = [boxM(0.05, d.h - d.w / 2 + 0.2, 0.05).translate(0, (d.h - d.w / 2 + 0.2) / 2, 0)];
    for (let y = 1.0; y < d.h - d.w / 2; y += 1.1) bars.push(boxM(d.w, 0.04, 0.05).translate(0, y, 0));
    add(mergeGeometries(bars), M.mullion, ...P(0.06), d.rot);
    add(boxM(d.w + 0.5, 0.08, 0.42), M.trim, ...P(0.2), d.rot);
    const [sx, , sz] = P(0.2), ax = Math.abs(nz) > 0.5;
    obstacle(sx, sz, ax ? d.w + 0.5 : 0.42, ax ? 0.42 : d.w + 0.5);
  }

  function tub(d) {
    const hw = d.w / 2, l = d.l, c = l / 2 - hw, t = d.t ?? 0.15;
    const outline = (w, y0) => { const sh = new THREE.Shape(); sh.moveTo(-w, y0); sh.lineTo(w, y0); sh.lineTo(w, c); sh.absarc(0, c, w, 0, Math.PI, false); sh.lineTo(-w, y0); return sh; };
    const shell = outline(hw, -l / 2);
    shell.holes.push(outline(hw - t, -l / 2 + t));
    const up = (g) => g.rotateX(-Math.PI / 2).rotateY(d.rot ?? 0);
    add(up(new THREE.ExtrudeGeometry(shell, { depth: d.h, bevelEnabled: false, curveSegments: 32 })), M.granite, d.x, 0, d.z).castShadow = true;
    add(up(new THREE.ExtrudeGeometry(outline(hw - t + 0.01, -l / 2 + t - 0.01), { depth: 0.25, bevelEnabled: false, curveSegments: 32 })), M.granite, d.x, 0, d.z);
    add(new THREE.PlaneGeometry(d.w + 0.6, l + 0.6).rotateX(-Math.PI / 2).rotateY(d.rot ?? 0), M.contact, d.x, 0.004, d.z);
    const sp = new THREE.SpotLight(0xffe2c0, d.spot ?? 120, 0, 0.42, 0.6, 2);
    sp.position.set(d.x + 0.6, d.top, d.z + 1.2);
    sp.target.position.set(d.x, d.h * 0.6, d.z);
    ctx.group().add(sp, sp.target);
    const along = Math.abs(Math.sin(d.rot ?? 0)) > 0.5;
    obstacle(d.x, d.z, (along ? l : d.w) + 0.1, (along ? d.w : l) + 0.1);
  }

  const photos = {};
  const photo = (src) => (photos[src] ??= photoRelief(`reliefs/${src}.jpg`, 16, 5));

  function relief(d) {
    const t = d.t ?? 0.3, y = d.y ?? 0, nx = Math.sin(d.rot), nz = Math.cos(d.rot), tx = photo(d.src);
    const face = new THREE.PlaneGeometry(d.w, d.h);
    if (d.flip) for (let i = 0, uv = face.attributes.uv; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    add(boxM(d.w, d.h, t), (M.reliefSide ??= new THREE.MeshStandardMaterial({ color: '#958977', roughness: 0.9 })), d.x, y + d.h / 2, d.z, d.rot).castShadow = true;
    add(face, (M[`relief_${d.src}`] ??= new THREE.MeshStandardMaterial({ map: tx.map, normalMap: tx.normalMap, roughness: 0.86, color: '#efe9df' })), d.x + nx * (t / 2 + 0.003), y + d.h / 2, d.z + nz * (t / 2 + 0.003), d.rot);
    const along = Math.abs(nx) > 0.5;
    obstacle(d.x, d.z, along ? t : d.w, along ? d.w : t);
  }

  function capital(d, r) {
    const g = [], P = (geo, x, y, z) => g.push(geo.translate(x, y, z));
    P(boxM(1.9, 0.4, 1.9), 0, 0.2, 0);
    const drum = new THREE.CylinderGeometry(0.72, 0.72, 1.2, 96, 1, true), dp = drum.attributes.position;
    for (let i = 0; i < dp.count; i++) {
      const k = 1 - 0.045 * (0.5 + 0.5 * Math.cos(24 * Math.atan2(dp.getZ(i), dp.getX(i))));
      dp.setXYZ(i, dp.getX(i) * k, dp.getY(i), dp.getZ(i) * k);
    }
    drum.computeVertexNormals();
    P(drum, 0, 1.0, 0);
    const palm = new THREE.LatheGeometry([[0, -0.01], [0.7, -0.01], [0.74, 0.12], [0.8, 0.38], [0.9, 0.66], [1.0, 0.9], [1.03, 1.05], [0.9, 1.1], [0, 1.1]].map(([x, y]) => new THREE.Vector2(x, y)), 96), pp = palm.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const k = 1 + 0.07 * Math.abs(Math.sin(8 * Math.atan2(pp.getZ(i), pp.getX(i)))) * Math.min(1, pp.getY(i));
      pp.setXYZ(i, pp.getX(i) * k, pp.getY(i), pp.getZ(i) * k);
    }
    palm.computeVertexNormals();
    P(palm, 0, 1.6, 0);
    P(boxM(1.8, 1.5, 1.1), 0, 3.45, 0);
    P(boxM(2.0, 0.08, 1.2), 0, 4.21, 0);
    for (const sz of [-1, 1]) {
      for (const sx of [-1, 1]) for (const y of [3.0, 3.9]) {
        P(new THREE.TorusGeometry(0.27, 0.07, 10, 28), sx * 0.52, y, sz * 0.56);
        P(new THREE.TorusGeometry(0.14, 0.05, 8, 20), sx * 0.52, y, sz * 0.6);
        P(new THREE.SphereGeometry(0.07, 12, 8), sx * 0.52, y, sz * 0.6);
      }
      P(boxM(0.14, 1.5, 0.08), 0, 3.45, sz * 0.57);
    }
    const yb = 4.25, BODY = [[0, 0], [1.95, 0], [2.05, 0.08], [2.06, 0.34], [1.97, 0.42], [1.72, 0.46], [1.76, 0.7], [1.86, 0.95], [1.95, 1.2], [1.95, 1.45], [1.85, 1.7], [1.65, 1.88], [1.35, 1.72], [1.0, 1.42], [0.6, 1.2], [0, 1.12]];
    const HEAD = [[1.8, 2.05], [2.15, 2.02], [2.45, 1.82], [2.62, 1.58], [2.72, 1.42], [2.73, 1.28], [2.66, 1.16], [2.5, 1.12], [2.25, 1.2], [2.0, 1.35], [1.82, 1.55], [1.75, 1.85]];
    const ext = (pts, dep, bv, sm) => {
      const v = pts.map(([x, y]) => new THREE.Vector2(x, y));
      const e = new THREE.ExtrudeGeometry(sm ? new THREE.Shape().moveTo(v[0].x, v[0].y).splineThru([...v.slice(1), v[0]]) : new THREE.Shape(v), { depth: dep, bevelEnabled: true, bevelThickness: bv, bevelSize: bv * 0.8, bevelSegments: 4, curveSegments: 8 });
      e.deleteAttribute('normal');
      e.deleteAttribute('uv');
      const m = mergeVertices(e).translate(0, yb, -dep / 2);
      m.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(m.attributes.position.count * 2), 2));
      m.computeVertexNormals();
      return m;
    };
    const topY = (x) => { const p = BODY.slice(9), i = p.findIndex((q, k) => k && x >= q[0]); return p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * (x - p[i - 1][0])) / (p[i][0] - p[i - 1][0]); };
    const head = ext(HEAD, 0.44, 0.07, true), hp = head.attributes.position;
    for (let i = 0; i < hp.count; i++) hp.setZ(i, hp.getZ(i) * (1 - 0.4 * THREE.MathUtils.clamp((hp.getX(i) - 2.2) / 0.55, 0, 1)));
    head.computeVertexNormals();
    const bull = [ext(BODY, 0.82, 0.09), head], B = (geo, x, y, z) => bull.push(geo.translate(x, yb + y, z));
    for (const z of [-1, 1]) {
      const horn = new THREE.ConeGeometry(0.085, 1, 14, 10), hn = horn.attributes.position;
      for (let i = 0; i < hn.count; i++) { const t = hn.getY(i) + 0.5; hn.setXYZ(i, 0.14 * t + hn.getX(i), 0.08 * t + 0.32 * t * t + hn.getZ(i), z * 0.42 * t); }
      horn.computeVertexNormals();
      B(horn, 2.02, 1.95, z * 0.12);
      B(new THREE.SphereGeometry(1, 14, 10).scale(0.06, 0.25, 0.035).rotateX(z * 1.15), 1.88, 1.98, z * 0.3);
      B(new THREE.SphereGeometry(0.055, 10, 8), 2.3, 1.74, z * 0.22);
      B(boxM(1.15, 0.13, 0.06), 1.4, 0.24, z * 0.52);
      B(boxM(0.2, 0.2, 0.07), 1.9, 0.22, z * 0.52);
      for (const [x, y] of [[1.5, 0.7], [1.56, 0.85], [1.62, 1.0], [1.67, 1.12], [1.72, 1.24], [1.7, 1.38], [1.67, 1.5], [1.6, 1.62]]) for (const k of [0, 0.1]) B(new THREE.SphereGeometry(0.045, 7, 5), x - k, y, z * 0.5);
    }
    for (let i = 0; i < 13; i++) for (const z of [-0.3, -0.1, 0.1, 0.3]) { const x = 1.75 - 0.095 * i + (z > 0 ? 0.03 : 0); B(new THREE.SphereGeometry(0.05, 7, 5), x, topY(x) + 0.08, z); }
    for (const s of [-1, 1]) for (const geo of bull) P(s > 0 ? geo.clone() : geo.clone().rotateY(Math.PI), 0, 0, 0);
    const geo = mergeGeometries(flat(g)).rotateY(d.rot ?? 0).translate(d.x, 0, d.z);
    add(geo, (M.susaStone ??= Object.assign(M.alabaster.clone(), { color: new THREE.Color('#aaa396'), roughness: 0.82, onBeforeCompile: M.alabaster.onBeforeCompile })), 0, 0, 0).castShadow = true;
    obstacle(d.x, d.z, 2.0, 2.0);
    const sp = new THREE.SpotLight(0xffe6c4, 160, 0, 0.5, 0.6, 2);
    sp.position.set(d.x + 1.5, r.h - 0.3, d.z + 2.5);
    sp.target.position.set(d.x, 4.5, d.z);
    ctx.group().add(sp, sp.target);
  }

  function wallFrames(r) {
    return [
      { x: r.x0, z: r.z0, ux: 0, uz: -1, nx: 1, nz: 0, L: r.z0 - r.z1 },
      { x: r.x1, z: r.z0, ux: 0, uz: -1, nx: -1, nz: 0, L: r.z0 - r.z1 },
      { x: r.x0, z: r.z0, ux: 1, uz: 0, nx: 0, nz: -1, L: r.x1 - r.x0 },
      { x: r.x0, z: r.z1, ux: 1, uz: 0, nx: 0, nz: 1, L: r.x1 - r.x0 },
    ];
  }

  function wallDoors(r, w, doors) {
    return doors.filter((o) => Math.abs(o.y - r.y) < 0.01 && (w.nx ? o.wall === 'x' && Math.abs(o.x - w.x) < 0.05 : o.wall !== 'x' && Math.abs(o.z - w.z) < 0.05))
      .map((o) => ({ c: w.nx ? w.z - o.z : o.x - w.x, w: o.w }));
  }

  function facade(d, r, doors) {
    const glass = [], blind = [], stone = [], [aw, ah] = d.arch, [wy, ww, wh] = d.win;
    for (const w of wallFrames(r)) {
      const ds = wallDoors(r, w, doors), rotY = Math.atan2(w.nx, w.nz);
      const put2 = (arr, geo, c, y, out) => arr.push(geo.rotateY(rotY).translate(w.x + w.ux * c + w.nx * (out + 0.01), y, w.z + w.uz * c + w.nz * (out + 0.01)));
      const clear = (c, half) => c > half + 0.2 && c < w.L - half - 0.2 && ds.every((o) => Math.abs(o.c - c) > o.w / 2 + half + 0.6);
      put2(stone, boxM(w.L, 0.35, 0.12), w.L / 2, d.string, 0.06);
      const n = Math.floor(w.L / d.bay), c0 = (w.L - (n - 1) * d.bay) / 2;
      for (let k = 0; k < n; k++) {
        const c = c0 + k * d.bay;
        put2(glass, new THREE.PlaneGeometry(ww, wh), c, wy + wh / 2, 0.015);
        for (const s of [-1, 1]) put2(stone, boxM(0.2, wh + 0.4, 0.08), c + s * (ww / 2 + 0.1), wy + wh / 2, 0.04);
        put2(stone, boxM(ww + 0.4, 0.2, 0.08), c, wy + wh + 0.1, 0.04);
        put2(stone, boxM(ww + 0.8, 0.15, 0.2), c, wy + wh + 0.4, 0.1);
        put2(stone, boxM(ww + 0.6, 0.1, 0.18), c, wy - 0.15, 0.09);
        if (clear(c, aw / 2 + 0.25)) {
          put2(blind, new THREE.ShapeGeometry(archShape(aw, ah), 24), c, 0, 0.015);
          const ring = archShape(aw + 0.5, ah + 0.25);
          ring.holes.push(archShape(aw, ah));
          put2(stone, new THREE.ExtrudeGeometry(ring, { depth: 0.06, bevelEnabled: false, curveSegments: 24 }), c, 0, 0);
        }
        for (const pc of [c - d.bay / 2, c + d.bay / 2]) if (k === 0 || pc > c) if (clear(pc, 0.3)) put2(stone, boxM(0.5, d.string - 0.15, 0.05), pc, (d.string - 0.15) / 2, 0.025);
      }
    }
    add(mergeGeometries(flat(stone)), M.stone, 0, 0, 0);
    if (blind.length) add(mergeGeometries(flat(blind)), (M.blind ??= Object.assign(M.stone.clone(), { color: M.stone.color.clone().multiplyScalar(0.78) })), 0, 0, 0);
    add(mergeGeometries(flat(glass)), (M.facadeGlass ??= new THREE.MeshStandardMaterial({ color: '#5b666e', roughness: 0.12, metalness: 0.55, envMapIntensity: 1.4 })), 0, 0, 0);
  }

  function tracks(d, r) {
    const g = [], y = r.h - 0.025;
    for (const x of d.xs) put(g, 0.06, 0.05, d.z0 - d.z1, x, y, (d.z0 + d.z1) / 2);
    for (const [tx, tz] of d.cans) {
      const x = d.xs.reduce((a, b) => (Math.abs(b - tx) < Math.abs(a - tx) ? b : a)), z = Math.min(d.z0, Math.max(d.z1, tz + 1.5));
      const dir = new V3(tx - x, 1.2 - y, tz - z).normalize();
      g.push(new THREE.CylinderGeometry(0.045, 0.04, 0.16, 14).translate(0, -0.08, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP.clone().negate(), dir)).translate(x, y - 0.06, z));
      put(g, 0.02, 0.06, 0.02, x, y - 0.03, z);
    }
    merged(flat(g), (M.track ??= new THREE.MeshStandardMaterial({ color: '#1b1b1c', roughness: 0.45, metalness: 0.4 })));
  }

  function cabinet(d, r) {
    const t = d.t ?? 0.3, cx = (d.x0 + d.x1) / 2, cz = (d.z0 + d.z1) / 2, dz = d.z0 - d.z1, walls = [], skirt = [], trim = [];
    const piece = (x, z, w, dd) => {
      put(walls, w, d.h, dd, x, d.h / 2, z);
      put(skirt, w + 0.04, 0.28, dd + 0.04, x, 0.14, z);
      put(trim, w + 0.1, 0.12, dd + 0.1, x, d.h + 0.06, z);
      obstacle(x, z, w, dd);
    };
    for (const x of [d.x0, d.x1]) piece(x, cz, t, dz);
    const fw = (d.x1 - d.x0 - d.open) / 2;
    for (const s of [-1, 1]) piece(cx + s * (d.open / 2 + fw / 2), d.z1, fw, t);
    put(trim, d.open + 0.1, 0.5, t + 0.1, cx, d.h - 0.25, d.z1);
    const lw = Math.min(4, d.x1 - d.x0 - 1.5), ll = Math.min(4, dz - 1.2);
    for (const [w, dd, x, z] of [[d.x1 - d.x0, (dz - ll) / 2, cx, d.z0 - (dz - ll) / 4], [d.x1 - d.x0, (dz - ll) / 2, cx, d.z1 + (dz - ll) / 4], [(d.x1 - d.x0 - lw) / 2, ll, d.x0 + (d.x1 - d.x0 - lw) / 4, cz], [(d.x1 - d.x0 - lw) / 2, ll, d.x1 - (d.x1 - d.x0 - lw) / 4, cz]]) put(trim, w, 0.1, dd, x, d.h + 0.05, z);
    merged(walls, M.wall(r));
    merged(skirt, M.base);
    merged(trim, M.trim);
    add(new THREE.PlaneGeometry(lw, ll).rotateX(Math.PI / 2), (M.laypanel ??= new THREE.MeshBasicMaterial({ color: '#f1efe9' })), cx, d.h + 0.08, cz);
    const grid = [];
    for (let i = 1; i < 4; i++) {
      put(grid, 0.04, 0.06, ll, cx - lw / 2 + (i * lw) / 4, d.h + 0.06, cz);
      put(grid, lw, 0.06, 0.04, cx, d.h + 0.06, cz - ll / 2 + (i * ll) / 4);
    }
    merged(grid, (M.laylight ??= new THREE.MeshStandardMaterial({ color: '#e9e6df', roughness: 0.6 })));
  }

  function pilasters(d, r, doors) {
    const g = [];
    for (const w of wallFrames(r).filter((f) => f.nx && d.xs.includes(f.x))) {
      const ds = wallDoors(r, w, doors);
      for (const z of d.zs) {
        const c = w.z - z;
        if (ds.some((o) => Math.abs(o.c - c) < o.w / 2 + 0.35 + d.w / 2 + 0.2)) continue;
        const x = w.x + w.nx * (d.d / 2 + 0.01), top = r.h - 0.95;
        put(g, d.d, top - 0.3, d.w, x, 0.3 + (top - 0.3) / 2, z);
        put(g, d.d + 0.06, 0.3, d.w + 0.1, x + w.nx * 0.03, 0.15, z);
        put(g, d.d + 0.06, 0.18, d.w + 0.1, x + w.nx * 0.03, top - 0.09, z);
        obstacle(x + w.nx * 0.03, z, d.d + 0.06, d.w + 0.1);
      }
    }
    merged(g, M.stone);
  }

  function plan(d, r, doors, rooms) {
    const c = document.createElement('canvas'), W = 600, H = 900;
    c.width = W;
    c.height = H;
    const q = c.getContext('2d'), nx = Math.sin(d.rot), nz = Math.cos(d.rot);
    q.fillStyle = '#2c2f33';
    q.fillRect(0, 0, W, H);
    q.fillStyle = '#f1ede6';
    q.font = '600 46px Inter, system-ui, sans-serif';
    q.fillText(d.lines[0], 40, 80, W - 80);
    q.fillStyle = '#b8b2a8';
    q.font = '400 28px Inter, system-ui, sans-serif';
    q.fillText(d.lines[1], 40, 128, W - 80);
    q.fillRect(40, 156, W - 80, 2);
    const lvl = rooms.filter((o) => Math.abs(o.y - r.y) < 0.01 && !o.pyramid), U = (x, z) => x * nz - z * nx, Vv = (x, z) => x * nx + z * nz;
    const pts = lvl.flatMap((o) => [[o.x0, o.z0], [o.x1, o.z1], [o.x0, o.z1], [o.x1, o.z0]]), us = pts.map(([x, z]) => U(x, z)), vs = pts.map(([x, z]) => Vv(x, z));
    const u0 = Math.min(...us), v0 = Math.min(...vs), k = Math.min((W - 80) / (Math.max(...us) - u0), (H - 260) / (Math.max(...vs) - v0));
    const px = (x, z) => [40 + (U(x, z) - u0) * k, 190 + (Vv(x, z) - v0) * k];
    q.textAlign = 'center';
    q.textBaseline = 'middle';
    for (const o of lvl) {
      const [ax, ay] = px(o.x0, o.z0), [bx, by] = px(o.x1, o.z1);
      q.fillStyle = o === r ? '#5d6670' : '#41464c';
      q.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
      q.strokeStyle = '#8d939a';
      q.lineWidth = 2;
      q.strokeRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
      q.fillStyle = '#e8e3da';
      q.font = '500 20px Inter, system-ui, sans-serif';
      if (o.room && Math.abs(bx - ax) > 40) q.fillText(o.room, (ax + bx) / 2, (ay + by) / 2);
    }
    const [hx, hy] = px(d.x, d.z);
    q.fillStyle = '#d9483b';
    q.beginPath();
    q.arc(hx, hy, 12, 0, Math.PI * 2);
    q.fill();
    q.textAlign = 'left';
    q.fillStyle = '#f1ede6';
    q.font = '500 24px Inter, system-ui, sans-serif';
    q.fillText('●  Vous êtes ici · You are here', 40, H - 40);
    q.fillStyle = '#d9483b';
    q.fillText('●', 40, H - 40);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 16;
    add(boxM(d.w + 0.04, d.h + 0.04, 0.03), M.mullion, d.x + nx * 0.015, d.y, d.z + nz * 0.015, d.rot);
    add(new THREE.PlaneGeometry(d.w, d.h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: '#d8d8d8' }), d.x + nx * 0.032, d.y, d.z + nz * 0.032, d.rot).receiveShadow = false;
  }

  function medallion(d, r) {
    const map = photoTex(`reliefs/${d.src}.jpg`);
    const y = r.h - 0.02;
    add(new THREE.CircleGeometry(d.r, 72).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map, color: '#c9c2b6' }), d.x, y, d.z);
    add(new THREE.TorusGeometry(d.r + 0.06, 0.09, 10, 72).rotateX(Math.PI / 2), M.gilt, d.x, y, d.z);
    add(new THREE.RingGeometry(d.r + 0.15, d.r + 0.55, 72).rotateX(Math.PI / 2), M.trim, d.x, y - 0.03, d.z);
    add(new THREE.TorusGeometry(d.r + 0.55, 0.05, 8, 72).rotateX(Math.PI / 2), M.gilt, d.x, y - 0.03, d.z);
  }

  function apollon(d, r) {
    const map = photoTex('reliefs/apollon-tapestries-2k.jpg');
    const G = { tap: [], plate: [], frame: [], gilt: [], inset: [] }, fr = M.gildRelief, rel = (t) => Object.assign(t.clone(), { repeat: new THREE.Vector2(1 / 0.6, 1 / 0.16) });
    const quad = (w, h, u0, v0, u1, v1) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0); return g; };
    const walls = { E: [r.x1, null, -Math.PI / 2], W: [r.x0, null, Math.PI / 2], S: [null, r.z1, 0] };
    for (const [side, at, i] of d.slots) {
      const [wx, wz, rot] = walls[side], k = i >= 24, w = k ? 2.0 : 1.3, h = k ? 1.6 : 1.625, y = side === 'W' ? 2.95 : 3.1, b = 0.16;
      const P = (arr, g, x, gy, z) => arr.push(g.translate(x, gy, z + 0.012).rotateY(rot).translate(wx ?? at, 0, wz ?? at));
      const row = Math.floor(i / 6), v1 = k ? 480 / 2480 : 1 - (row * 500) / 2480;
      P(G.tap, quad(w, h, k ? (i - 24) / 4 : (i % 6) / 6, k ? 0 : v1 - 500 / 2480, k ? (i - 23) / 4 : ((i % 6) + 1) / 6, v1), 0, y + h / 2, 0.06);
      for (const s of [-1, 1]) {
        P(G.frame, boxM(w + 2 * b, b, 0.09), 0, y + h / 2 + s * (h + b) / 2, 0.045);
        P(G.frame, boxM(h + 2 * b, b, 0.09).rotateZ(Math.PI / 2), (s * (w + b)) / 2, y + h / 2, 0.045);
        P(G.gilt, boxM(0.035, h, 0.11), (s * w) / 2, y + h / 2, 0.055);
        P(G.gilt, boxM(w, 0.035, 0.11), 0, y + h / 2 + (s * h) / 2, 0.055);
        P(G.gilt, boxM(0.16, 0.34, 0.1), s * (w / 2 + b + 0.08), y + h + b - 0.17, 0.05);
        P(G.frame, boxM(0.5, 0.16, 0.14).rotateZ(Math.PI / 2), s * 0.66, y - b - 0.22, 0.07);
      }
      P(G.gilt, boxM(w + 2 * b + 0.5, 0.12, 0.22), 0, y + h + b + 0.06, 0.11);
      P(G.gilt, boxM(w + 2 * b + 0.3, 0.05, 0.16), 0, y + h + b + 0.145, 0.08);
      P(G.plate, quad(1.08, 0.24, (i % 2) / 2, 1 - (Math.floor(i / 2) + 1) / 14, (i % 2) / 2 + 0.5, 1 - Math.floor(i / 2) / 14), 0, y - b - 0.22, 0.05);
      P(G.gilt, boxM(1.18, 0.34, 0.04), 0, y - b - 0.22, 0.02);
    }
    for (const z of r.bays) for (const [xw, s] of [[r.x0, -1], [r.x1, 1]]) {
      const P = (arr, g, x, gy, gz) => arr.push(g.translate(x, gy, gz).rotateY(-s * Math.PI / 2).translate(xw - s * 0.375, 0, z)), top = r.h - 1.5;
      P(G.inset, boxM(0.8, top - 1.2, 0.02), 0, (top + 1.2) / 2, 0.01);
      for (const x of [-0.42, 0.42]) P(G.gilt, boxM(0.05, top - 1.2, 0.04), x, (top + 1.2) / 2, 0.02);
      for (let y = 1.55; y < top - 0.2; y += 0.62) {
        P(G.gilt, new THREE.CylinderGeometry(0.16, 0.16, 0.03, 24).rotateX(Math.PI / 2), 0, y, 0.035);
        P(G.gilt, new THREE.TorusGeometry(0.115, 0.02, 6, 24), 0, y, 0.05);
        P(G.gilt, new THREE.SphereGeometry(0.06, 12, 8).scale(1, 1, 0.6), 0, y, 0.05);
      }
    }
    const tapMat = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#3c3934', roughness: 0.95 });
    merged(G.tap, tapMat);
    merged(G.plate, new THREE.MeshStandardMaterial({ map: nameplates(d.names, 16), roughness: 0.3, emissive: '#151110' }));
    merged(G.frame, Object.assign(fr.clone(), { map: rel(fr.map), normalMap: rel(fr.normalMap) }));
    merged(G.gilt, M.gilt);
    merged(G.inset, M.wall(r, 1.04));
  }

  function grilles(r, doors) {
    const g = [];
    for (const [x, n] of [[r.x0, 1], [r.x1, -1]]) {
      for (let z = r.z0 - 3.5; z > r.z1 + 2; z -= 6.5) {
        if (doors.some((d) => d.wall === 'x' && Math.abs(d.x - x) < 0.1 && Math.abs(d.z - z) < d.w / 2 + 1.2)) continue;
        const gx = x + n * 0.42;
        for (const k of [-1, 1]) {
          put(g, 0.25, 0.008, 0.025, gx, 0.004, z + k * 0.3);
          put(g, 0.025, 0.008, 0.6, gx + k * 0.115, 0.004, z);
        }
        for (let i = -2; i <= 2; i++) put(g, 0.2, 0.006, 0.014, gx, 0.003, z + i * 0.1);
        put(g, 0.2, 0.005, 0.56, gx, 0.0025, z);
      }
    }
    merged(g, M.mullion);
  }

  function plaques(r, rooms, doors) {
    const has = (o, y) => o.y <= y + 0.01 && y < o.y + o.h - 1;
    const inside = (o, x, z) => x > o.x0 && x < o.x1 && z < o.z0 && z > o.z1, sh = { box: [], exit: [], red: [], dark: [], fire: [] };
    for (const d of doors) {
      if (!has(r, d.y)) continue;
      const n = d.wall === 'x'
        ? (Math.abs(d.x - r.x0) < 0.05 ? [1, 0] : Math.abs(d.x - r.x1) < 0.05 ? [-1, 0] : null)
        : (Math.abs(d.z - r.z0) < 0.05 ? [0, -1] : Math.abs(d.z - r.z1) < 0.05 ? [0, 1] : null);
      if (!n || !inside(r, d.x + n[0] * 0.5, d.z + n[1] * 0.5)) continue;
      const o = rooms.find((q) => q !== r && has(q, d.y) && inside(q, d.x - n[0] * 0.5, d.z - n[1] * 0.5));
      if (!o) continue;
      const u = [Math.abs(n[1]), Math.abs(n[0])], off = d.w / 2 + 0.85;
      const k = inside(r, d.x + u[0] * (off + 0.4) + n[0], d.z + u[1] * (off + 0.4) + n[1]) ? 1 : -1;
      const m = add(new THREE.PlaneGeometry(0.44, 0.22), sign([o.room ?? '', o.name], 384, 192), d.x + k * u[0] * off + n[0] * 0.03, d.y - r.y + 2.1, d.z + k * u[1] * off + n[1] * 0.03, Math.atan2(n[0], n[1]));
      m.receiveShadow = false;
      const ry = Math.atan2(n[0], n[1]), at = (s, a, y, o2, geo) => geo.rotateY(ry).translate(d.x + s * u[0] * a + n[0] * o2, d.y - r.y + y, d.z + s * u[1] * a + n[1] * o2);
      if (d.h + 1.1 < r.h - 0.2) {
        sh.box.push(at(0, 0, d.h + 0.95, 0.04, boxM(0.36, 0.14, 0.07)));
        sh.exit.push(at(0, 0, d.h + 0.95, 0.076, new THREE.PlaneGeometry(0.33, 0.11)));
      }
      const e = d.w / 2 + 0.5;
      if (!inside(r, d.x - k * u[0] * (e + 0.3) + n[0], d.z - k * u[1] * (e + 0.3) + n[1])) continue;
      sh.red.push(at(-k, e, 0.58, 0.13, new THREE.CylinderGeometry(0.08, 0.08, 0.5, 20)), at(-k, e, 0.83, 0.13, new THREE.SphereGeometry(0.08, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2)));
      sh.dark.push(at(-k, e, 0.93, 0.13, new THREE.CylinderGeometry(0.022, 0.026, 0.08, 10)), at(-k, e, 0.97, 0.13, boxM(0.03, 0.02, 0.16)), at(-k, e, 0.7, 0.025, boxM(0.1, 0.5, 0.05)));
      sh.fire.push(at(-k, e, 1.55, 0.012, new THREE.PlaneGeometry(0.2, 0.2)));
      obstacle(d.x - k * u[0] * e + n[0] * 0.13, d.z - k * u[1] * e + n[1] * 0.13, 0.26, 0.26);
    }
    merged(sh.box, M.baes ??= new THREE.MeshStandardMaterial({ color: '#ecebe6', roughness: 0.5 }));
    merged(sh.exit, M.exitSign ??= new THREE.MeshBasicMaterial({ map: pict(true), toneMapped: false }));
    merged(sh.red, M.extRed ??= new THREE.MeshStandardMaterial({ color: '#b5161c', roughness: 0.3, metalness: 0.15 }));
    merged(sh.dark, M.mullion);
    merged(sh.fire, M.fireSign ??= new THREE.MeshBasicMaterial({ map: pict(false), color: '#d6d6d6' }));
  }

  function pict(exit) {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = exit ? 384 : 128;
    c.height = 128;
    g.fillStyle = exit ? '#138a43' : '#c8161d';
    g.fillRect(0, 0, c.width, 128);
    g.strokeStyle = g.fillStyle = '#ffffff';
    g.lineWidth = 12;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    if (exit) {
      g.strokeRect(262, 18, 80, 92);
      g.arc(176, 30, 13, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      for (const [a, b] of [[[166, 50], [152, 80]], [[152, 80], [182, 96]], [[182, 96], [174, 118]], [[152, 80], [124, 106]], [[164, 54], [194, 66]], [[194, 66], [214, 54]], [[162, 56], [134, 64]], [[40, 64], [100, 64]], [[76, 40], [102, 64]], [[102, 64], [76, 88]]]) { g.moveTo(...a); g.lineTo(...b); }
    } else {
      g.fillRect(46, 44, 36, 70);
      g.fillRect(54, 28, 20, 14);
      g.moveTo(70, 32);
      g.lineTo(100, 24);
      g.moveTo(82, 60);
      g.quadraticCurveTo(104, 70, 96, 100);
    }
    g.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  function cameras(r) {
    const y = Math.min(r.h - 0.8, 4.2), white = [], dome = [];
    for (const [x, z, s] of [[r.x0, r.z0 - 0.7, 1], [r.x1, r.z1 + 0.7, -1]]) {
      put(white, 0.03, 0.16, 0.12, x + s * 0.027, y, z);
      put(white, 0.24, 0.035, 0.04, x + s * 0.14, y, z);
      white.push(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 20).translate(x + s * 0.3, y - 0.02, z));
      dome.push(new THREE.SphereGeometry(0.075, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(x + s * 0.3, y - 0.045, z));
    }
    merged(white, M.baes ??= new THREE.MeshStandardMaterial({ color: '#ecebe6', roughness: 0.5 }));
    merged(dome, M.dome ??= new THREE.MeshStandardMaterial({ color: '#121212', roughness: 0.12, metalness: 0.2 }));
  }

  function details(r, list, rooms, doors) {
    for (const d of list) ({ monaCase, barrier, lanes, portal, tribune, lunette, fireplace, chair, gate, screen, prow, vitrine, wallSign, showcase, deck, archWindow, tub, relief, capital, facade, tracks, cabinet, pilasters, plan, medallion, apollon })[d.kind](d, r, doors, rooms);
    if (r.floor === 'parquet') grilles(r, doors);
    if (['etats', 'galerie', 'salon', 'apollon', 'denon-room', 'daru-room', 'mollien', 'michelange'].includes(r.id)) cameras(r);
    plaques(r, rooms, doors);
  }

  function court(C, parent) {
    const y = C.y, v2 = (x, z) => new THREE.Vector2(x, -z), shape = (t) => new THREE.Shape(t.map(([x, z]) => v2(x, z)));
    const grey = new THREE.MeshStandardMaterial({ color: '#a8a39a', roughness: 0.6, emissive: '#35332f' });
    const rims = [], water = [], jets = [], metal = [], globes = [];
    for (const t of C.basins) {
      const sh = shape(grow(t, 0.35));
      sh.holes.push(new THREE.Path(t.map(([x, z]) => v2(x, z))));
      rims.push(new THREE.ExtrudeGeometry(sh, { depth: 0.45, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y, 0));
      water.push(new THREE.ShapeGeometry(shape(t)).rotateX(-Math.PI / 2).translate(0, y + 0.33, 0));
      const c = [0, 1].map((j) => (t[0][j] + t[1][j] + t[2][j]) / 3);
      t.forEach((p, k) => jets.push([c[0] + (p[0] - c[0]) * 0.45, c[1] + (p[1] - c[1]) * 0.45, k * 2.1 + jets.length]));
      jets.push([c[0], c[1], jets.length]);
    }
    for (const m of C.minis) {
      rims.push(boxM(m.s + 0.5, 0.2, m.s + 0.5).translate(m.x, y + 0.1, m.z).toNonIndexed());
      pyramid(null, { size: m.s, height: m.s * 0.614, cx: m.x, cz: m.z }, y + 0.2, parent);
      obstacle(m.x, m.z, m.s + 0.5, m.s + 0.5, y);
    }
    for (const [x, z, rot] of C.benches) {
      const along = Math.abs(Math.sin(rot)) > 0.5;
      rims.push(boxM(along ? 0.6 : 2.4, 0.45, along ? 2.4 : 0.6).translate(x, y + 0.225, z).toNonIndexed());
      obstacle(x, z, along ? 0.6 : 2.4, along ? 2.4 : 0.6, y);
    }
    for (const [x, z] of C.lamps) {
      metal.push(new THREE.CylinderGeometry(0.06, 0.1, 4.2, 10).translate(x, y + 2.1, z), new THREE.CylinderGeometry(0.2, 0.08, 0.16, 8).translate(x, y + 4.28, z), new THREE.ConeGeometry(0.26, 0.22, 8).translate(x, y + 4.82, z));
      globes.push(new THREE.CylinderGeometry(0.17, 0.17, 0.44, 8, 1, true).translate(x, y + 4.5, z));
      obstacle(x, z, 0.3, 0.3, y);
    }
    const strip = (g) => { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g; };
    parent.add(new THREE.Mesh(mergeGeometries(rims.map(strip)), grey));
    parent.add(new THREE.Mesh(mergeGeometries(water), new THREE.MeshStandardMaterial({ color: '#4d6c76', roughness: 0.05, metalness: 0.35, emissive: '#1b2d33', envMapIntensity: 1.5 })));
    parent.add(new THREE.Mesh(mergeGeometries(metal), M.mullion));
    parent.add(new THREE.Mesh(mergeGeometries(globes), new THREE.MeshBasicMaterial({ color: '#f1ece2' })));
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.02, 0.07, 1, 8, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: '#f4f8fa', transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }), jets.length), o = new THREE.Object3D();
    parent.add(im);
    return (t) => {
      jets.forEach(([x, z, ph], i) => {
        o.position.set(x, y + 0.33, z);
        o.scale.set(1, 1.1 + 0.18 * Math.sin(t * 6 + ph), 1);
        o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
    };
  }

  return { stairs, platform, lift, pyramid, spiral, piston, desks, kiosk, hanging, details, court };
}

const gems = {};
const gemM = (c) => (gems[c] ??= new THREE.MeshStandardMaterial({ color: c, roughness: 0.04, metalness: 0.85, envMapIntensity: 3.5, flatShading: true }));
const giltJ = new THREE.MeshStandardMaterial({ color: '#e0bc72', metalness: 1, roughness: 0.22, envMapIntensity: 1.6, side: THREE.DoubleSide });
const velvet = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 });

function glyphs(seed) {
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = 1024;
  c.height = 512;
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  x.strokeStyle = x.fillStyle = 'rgba(38,22,18,0.92)';
  x.lineWidth = 4;
  for (const y of [8, 176, 344, 504]) x.fillRect(0, y - 3, 1024, 6);
  for (let band = 0; band < 3; band++) {
    const y0 = 8 + band * 168;
    for (let col = 0; col * 34 + 20 < 1024; col++) {
      const cx = 20 + col * 34;
      if (col % 9 === 4) {
        x.beginPath();
        x.arc(cx + 17, y0 + 26, 11, 0, Math.PI * 2);
        x.moveTo(cx + 6, y0 + 42);
        x.lineTo(cx + 28, y0 + 42);
        x.lineTo(cx + 24, y0 + 100);
        x.lineTo(cx + 32, y0 + 156);
        x.moveTo(cx + 10, y0 + 100);
        x.lineTo(cx + 2, y0 + 156);
        x.moveTo(cx + 28, y0 + 50);
        x.lineTo(cx + 46, y0 + 70);
        x.stroke();
        col++;
        continue;
      }
      x.beginPath();
      x.moveTo(cx - 2, y0 + 6);
      x.lineTo(cx - 2, y0 + 162);
      x.stroke();
      for (let y = y0 + 16; y < y0 + 150; y += 26) {
        const k = r();
        x.beginPath();
        if (k < 0.3) { x.ellipse(cx + 15, y + 9, 9, 5, -0.25, 0, Math.PI * 2); x.moveTo(cx + 23, y + 5); x.arc(cx + 23, y + 3, 3, 0, Math.PI * 2); x.moveTo(cx + 13, y + 13); x.lineTo(cx + 12, y + 19); x.moveTo(cx + 17, y + 13); x.lineTo(cx + 18, y + 19); x.moveTo(cx + 6, y + 10); x.lineTo(cx + 2, y + 14); }
        else if (k < 0.5) { x.moveTo(cx + 3, y + 8); x.quadraticCurveTo(cx + 15, y - 2, cx + 27, y + 8); x.quadraticCurveTo(cx + 15, y + 16, cx + 3, y + 8); x.moveTo(cx + 18, y + 8); x.arc(cx + 15, y + 8, 3, 0, Math.PI * 2); x.moveTo(cx + 12, y + 13); x.lineTo(cx + 9, y + 19); }
        else if (k < 0.68) { x.ellipse(cx + 15, y + 4, 4, 5, 0, 0, Math.PI * 2); x.moveTo(cx + 15, y + 9); x.lineTo(cx + 15, y + 20); x.moveTo(cx + 8, y + 10); x.lineTo(cx + 22, y + 10); }
        else if (k < 0.84) { x.moveTo(cx + 3, y + 8); for (let i = 1; i <= 6; i++) x.lineTo(cx + 3 + i * 4, y + (i % 2 ? 5 : 11)); }
        else { x.moveTo(cx + 10, y + 19); x.lineTo(cx + 10, y + 2); x.quadraticCurveTo(cx + 20, y + 4, cx + 16, y + 10); }
        x.stroke();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function jewel(kind, M = {}) {
  const g = new THREE.Group();
  const put = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const stand = (h) => { put(new THREE.CylinderGeometry(0.012, 0.03, h, 24), velvet('#15171c'), 0, h / 2, 0); put(new THREE.CylinderGeometry(0.018, 0.012, 0.006, 24), giltJ, 0, h, 0); return h + 0.003; };
  if (kind === 'krater') {
    const lathe = new THREE.LatheGeometry([[0, 0], [0.33, 0], [0.33, 0.07], [0.26, 0.11], [0.15, 0.17], [0.13, 0.26], [0.17, 0.3], [0.31, 0.35], [0.44, 0.44], [0.52, 0.56], [0.55, 0.66], [0.565, 0.7], [0.575, 0.75], [0.6, 1.36], [0.63, 1.4], [0.63, 1.45], [0.66, 1.56], [0.7, 1.7], [0.7, 1.75], [0.66, 1.75], [0.62, 1.68], [0, 1.6]].map(([r, y]) => new THREE.Vector2(r, y)), 96), p = lathe.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y < 0.34 || y > 0.68) continue;
      const k = 1 + 0.04 * Math.abs(Math.cos(8 * Math.atan2(p.getZ(i), p.getX(i)))) * Math.sin(((y - 0.34) / 0.34) * Math.PI);
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k);
    }
    lathe.computeVertexNormals();
    const handles = [-1, 1].map((s) => new THREE.TorusGeometry(0.13, 0.035, 10, 20, Math.PI).rotateZ((-s * Math.PI) / 2).translate(s * 0.54, 0.66, 0));
    put(mergeGeometries([lathe, ...handles]), M.marbleStatue ?? velvet('#d8d2c6'), 0, 0, 0);
    return g;
  }
  if (kind === 'sarcophagus') {
    const hw = 0.75, l = 3.05, H = 1.8, c = l / 2 - hw, t = 0.16, stone = M.graniteSoft ?? velvet('#9a6a5c');
    const off = (d) => { const w = hw + d, sh = new THREE.Shape(); sh.moveTo(-w, -l / 2 - d); sh.lineTo(w, -l / 2 - d); sh.lineTo(w, c); sh.absarc(0, c, w, 0, Math.PI, false); sh.lineTo(-w, -l / 2 - d); return sh; };
    const slab = (o, i, y, d) => { const sh = off(o); if (i !== null) sh.holes.push(off(i)); return new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 40 }).rotateX(-Math.PI / 2).translate(0, y, 0); };
    put(mergeGeometries([slab(0.05, null, 0, 0.12), slab(0, -t, 0.12, H - 0.2), slab(0.035, -t, H - 0.08, 0.08), slab(-t, null, 0.12, 0.3)]), stone, 0, 0, 0);
    const ink = (seed) => new THREE.MeshStandardMaterial({ map: glyphs(seed), transparent: true, opacity: 0.5, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
    const L = l / 2 + c - 0.2, zc = (l / 2 - c) / 2;
    for (const s of [-1, 1]) put(new THREE.PlaneGeometry(L, H - 0.5), ink(s > 0 ? 7 : 19), s * (hw + 0.001), 0.2 + (H - 0.5) / 2, zc).rotation.y = (s * Math.PI) / 2;
    put(new THREE.PlaneGeometry(2 * hw - 0.2, H - 0.5), ink(31), 0, 0.2 + (H - 0.5) / 2, l / 2 + 0.001);
    put(new THREE.CylinderGeometry(hw + 0.001, hw + 0.001, H - 0.5, 40, 1, true, Math.PI / 2 + 0.08, Math.PI - 0.16), ink(43), 0, 0.2 + (H - 0.5) / 2, -c);
    return g;
  }
  if (kind === 'helmet') {
    const gold = new THREE.MeshStandardMaterial({ color: '#b08a4a', metalness: 1, roughness: 0.32, envMapIntensity: 1.2, side: THREE.DoubleSide });
    put(new THREE.CylinderGeometry(0.035, 0.09, 0.2, 24), velvet('#15171c'), 0, 0.1, 0);
    const y0 = 0.16, R = 0.132;
    put(new THREE.LatheGeometry([[0.2, 0], [0.18, 0.015], [0.14, 0.05], [0.126, 0.085], [0.13, 0.11], [0.122, 0.17], [0.095, 0.23], [0.055, 0.27], [0.014, 0.29], [0, 0.29]].map(([r, y]) => new THREE.Vector2(r, y)), 48), gold, 0, y0, 0);
    put(new THREE.CylinderGeometry(R, R, 0.036, 48, 1, true), gold, 0, y0 + 0.105, 0);
    put(new THREE.TorusGeometry(R + 0.002, 0.004, 6, 48).rotateX(Math.PI / 2), gold, 0, y0 + 0.125, 0);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, cx = Math.cos(a) * R, cz = Math.sin(a) * R, y = y0 + 0.14;
      put(new THREE.ConeGeometry(0.007, 0.04, 6), gold, cx, y + 0.01, cz);
      for (const sd of [-1, 1]) put(new THREE.ConeGeometry(0.005, 0.026, 6), gold, cx - Math.sin(a) * sd * 0.008, y + 0.002, cz + Math.cos(a) * sd * 0.008).rotation.set(0, -a, sd * 0.7);
    }
    put(new THREE.ConeGeometry(0.009, 0.05, 6), gold, 0, y0 + 0.31, 0);
    return g;
  }
  if (kind === 'crown') {
    put(new THREE.BoxGeometry(0.3, 0.05, 0.3), velvet('#5a1420'), 0, 0.025, 0);
    const y0 = 0.05, R = 0.1, cols = ['#ffffff', '#c4122f', '#ffffff', '#0f7a43', '#ffffff', '#1b3fa8', '#ffffff', '#c4122f'];
    put(new THREE.CylinderGeometry(R, R, 0.05, 64, 1, true), giltJ, 0, y0 + 0.025, 0);
    put(new THREE.SphereGeometry(R * 0.96, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), velvet('#20265a'), 0, y0 + 0.04, 0).scale.y = 0.9;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      put(new THREE.OctahedronGeometry(i % 2 ? 0.011 : 0.014, 0), gemM(cols[i]), c * (R + 0.006), y0 + 0.025, s * (R + 0.006)).lookAt(c * 2, y0 + 0.025, s * 2);
      const b = (a + Math.PI / 8), pc = Math.cos(b), ps = Math.sin(b);
      put(new THREE.SphereGeometry(0.005, 8, 6), gemM('#f4efe4'), pc * (R + 0.003), y0 + 0.025, ps * (R + 0.003));
      const tall = i % 2 === 0, fh = tall ? 0.045 : 0.022;
      put(new THREE.ConeGeometry(0.012, fh, 6), giltJ, c * R, y0 + 0.05 + fh / 2, s * R);
      put(new THREE.OctahedronGeometry(tall ? 0.009 : 0.006, 0), gemM('#ffffff'), c * R, y0 + 0.05 + fh * 0.55, s * R);
      if (!tall) continue;
      const arch = put(new THREE.TorusGeometry(R, 0.006, 8, 32, Math.PI / 2), giltJ, 0, y0 + 0.05, 0);
      arch.rotation.y = -a;
      for (let k = 1; k < 6; k++) {
        const t = (k / 6) * (Math.PI / 2);
        put(new THREE.SphereGeometry(0.0045, 8, 6), gemM('#f4efe4'), Math.cos(t) * R * c, y0 + 0.05 + Math.sin(t) * R, Math.cos(t) * R * s);
      }
    }
    const top = y0 + 0.05 + R;
    put(new THREE.SphereGeometry(0.013, 16, 12), giltJ, 0, top + 0.01, 0);
    put(new THREE.ConeGeometry(0.014, 0.05, 6), giltJ, 0, top + 0.045, 0);
    for (const sx of [-1, 1]) put(new THREE.ConeGeometry(0.008, 0.03, 6), giltJ, sx * 0.014, top + 0.035, 0).rotation.z = -sx * 0.7;
    put(new THREE.OctahedronGeometry(0.011, 0), gemM('#fff6d8'), 0, top + 0.05, 0.01);
    return g;
  }
  const CASE = {
    canopic: ['Canopic jars', 'Egypt · lids of the four sons of Horus'],
    ushabtis: ['Ushabtis', 'Egypt · servant figurines for the afterlife'],
    vessels: ['Stone vessels', 'Egypt · travertine, gneiss and basalt'],
    seals: ['Cylinder seals', 'Mesopotamia · with modern impressions'],
    tablets: ['Clay tablets', 'Mesopotamia · cuneiform script'],
    thinite: ['Early jars and a figurine', 'Egypt · Naqada and Thinite periods'],
    flints: ['Flint tools', 'Egypt · Palaeolithic, Theban region'],
  };
  if (CASE[kind]) {
    const v2 = (pts) => pts.map(([r, y]) => new THREE.Vector2(r, y));
    const merged = (list, mat) => put(mergeGeometries(list.map(([geo, x, y, z, c]) => {
      const out = geo.clone().translate(x, y, z);
      if (c) { const col = new THREE.Color(c), a = new Float32Array(out.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) col.toArray(a, i); out.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
      return out;
    })), mat, 0, 0, 0);
    const inst = (geo, mat, list) => {
      const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D();
      list.forEach(([x, y, z, s = 1, ry = 0, c], i) => {
        o.position.set(x, y, z);
        o.rotation.set(0, ry, 0);
        o.scale.setScalar(s);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        if (c) m.setColorAt(i, new THREE.Color(c));
      });
      g.add(m);
      return m;
    };
    const base = velvet('#24201c'), W = { canopic: 0.66, ushabtis: 0.6, vessels: 0.92, seals: 0.56, tablets: 0.6, thinite: 0.56, flints: 0.56 }[kind], D = kind === 'vessels' ? 0.32 : 0.3;
    put(new THREE.BoxGeometry(W, 0.03, D), base, 0, 0.015, 0);
    put(new THREE.PlaneGeometry(0.2, 0.05).rotateX(-1.1), sign(CASE[kind], 512, 128), 0, 0.045, D / 2 - 0.03);
    if (kind === 'canopic') {
      const jar = new THREE.LatheGeometry(v2([[0, 0], [0.042, 0], [0.05, 0.012], [0.068, 0.08], [0.066, 0.14], [0.05, 0.19], [0.044, 0.2], [0, 0.2]]), 32);
      const head = new THREE.SphereGeometry(0.046, 24, 16).scale(0.92, 1.05, 0.95), neck = new THREE.CylinderGeometry(0.042, 0.05, 0.02, 24);
      const wig = new THREE.SphereGeometry(0.05, 20, 12).scale(1, 1.05, 0.9), ear = new THREE.ConeGeometry(0.012, 0.035, 8);
      const snout = new THREE.CylinderGeometry(0.02, 0.026, 0.04, 16).rotateX(Math.PI / 2), muzzle = new THREE.ConeGeometry(0.018, 0.075, 12).rotateX(Math.PI / 2), beak = new THREE.ConeGeometry(0.012, 0.03, 10).rotateX(Math.PI / 2 + 0.6);
      const parts = [];
      [-0.225, -0.075, 0.075, 0.225].forEach((x, i) => {
        const y = 0.275;
        parts.push([jar, x, 0.03, 0], [neck, x, 0.24, 0], [head, x, y, 0]);
        if (i === 0) parts.push([snout, x, y - 0.012, 0.045]);
        if (i === 1) parts.push([muzzle, x, y - 0.006, 0.065], [ear, x - 0.022, y + 0.052, -0.005], [ear, x + 0.022, y + 0.052, -0.005]);
        if (i >= 2) parts.push([wig, x, y - 0.004, -0.012]);
        if (i === 3) parts.push([beak, x, y - 0.012, 0.046]);
      });
      merged(parts, new THREE.MeshStandardMaterial({ color: '#e4d9c2', roughness: 0.32 }));
    } else if (kind === 'ushabtis') {
      const fig = new THREE.LatheGeometry(v2([[0, 0], [0.016, 0], [0.017, 0.012], [0.02, 0.06], [0.024, 0.1], [0.022, 0.115], [0.016, 0.12], [0.022, 0.128], [0.023, 0.14], [0.016, 0.15], [0, 0.152]]), 12);
      const cols = ['#3f9c93', '#4aa79b', '#2f8a8a', '#58ad9c'], list = [];
      for (let r = 0; r < 4; r++) for (let i = 0; i < 10; i++) list.push([(i - 4.5) * 0.052, 0.03 + r * 0.035, 0.07 - r * 0.065, 0.92 + ((i * 7 + r * 3) % 5) * 0.03, 0, cols[(i + r) % 4]]);
      merged([1, 2, 3].map((r) => [new THREE.BoxGeometry(W - 0.04, r * 0.035, 0.065), 0, 0.03 + (r * 0.035) / 2, 0.07 - r * 0.065]), base);
      inst(fig, new THREE.MeshStandardMaterial({ roughness: 0.25 }), list);
    } else if (kind === 'vessels') {
      const P = [
        [[0, 0], [0.05, 0], [0.052, 0.01], [0.048, 0.18], [0.056, 0.19], [0.056, 0.2], [0, 0.2]],
        [[0, 0], [0.03, 0], [0.06, 0.05], [0.075, 0.1], [0.06, 0.13], [0.035, 0.14], [0.038, 0.155], [0, 0.155]],
        [[0, 0], [0.06, 0], [0.1, 0.03], [0.11, 0.07], [0.1, 0.07], [0.09, 0.035], [0.05, 0.012], [0, 0.012]],
        [[0, 0], [0.03, 0], [0.042, 0.035], [0.03, 0.065], [0.028, 0.07], [0.034, 0.08], [0, 0.08]],
        [[0, 0], [0.045, 0], [0.065, 0.06], [0.06, 0.15], [0.035, 0.19], [0.03, 0.2], [0.045, 0.215], [0, 0.215]],
        [[0, 0], [0.03, 0], [0.07, 0.07], [0.072, 0.11], [0.05, 0.16], [0.04, 0.175], [0, 0.175]],
      ].map((p) => new THREE.LatheGeometry(v2(p), 32));
      const lug = new THREE.CylinderGeometry(0.01, 0.01, 0.03, 10).rotateZ(Math.PI / 2), cols = ['#e2d6bd', '#5a5d5c', '#2f2e2c', '#ddd0b4', '#a8665a', '#34332f'], xs = [-0.36, -0.22, -0.04, 0.12, 0.24, 0.36];
      merged([...P.map((geo, i) => [geo, xs[i], 0.03, i % 2 ? 0.03 : -0.05, cols[i]]), [lug, 0.285, 0.16, 0.03, cols[5]], [lug, 0.435, 0.16, 0.03, cols[5]]], new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }));
    } else if (kind === 'thinite') {
      const L = (p) => new THREE.LatheGeometry(v2(p), 40), lug = new THREE.TorusGeometry(0.007, 0.0025, 6, 14), lime = '#a08f73';
      const fig = L([[0, 0], [0.015, 0], [0.019, 0.03], [0.025, 0.062], [0.019, 0.095], [0.015, 0.112], [0.02, 0.13], [0.026, 0.146], [0.017, 0.156], [0.007, 0.161], [0, 0.161]]).scale(1, 1, 0.6);
      merged([
        [L([[0, 0], [0.018, 0], [0.027, 0.025], [0.03, 0.045], [0.026, 0.066], [0.021, 0.072], [0.024, 0.079], [0.018, 0.079], [0, 0.074]]), -0.19, 0.03, 0.02, lime],
        [lug, -0.224, 0.088, 0.02, lime], [lug, -0.156, 0.088, 0.02, lime],
        [L([[0, 0], [0.038, 0], [0.066, 0.025], [0.075, 0.048], [0.062, 0.076], [0.034, 0.086], [0.03, 0.096], [0.022, 0.096], [0, 0.09]]), -0.04, 0.03, -0.03, '#e6ddcf'],
        [new THREE.BoxGeometry(0.05, 0.012, 0.04), 0.19, 0.036, -0.02, '#1c1a18'],
        [fig, 0.19, 0.042, -0.02, '#b8936d'],
      ], new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
      const c = document.createElement('canvas'), x = c.getContext('2d');
      c.width = 256;
      c.height = 4;
      for (let u = 0, k = 0; u < 256; k++) { const w = 5 + ((k * 37) % 17); x.fillStyle = k % 2 ? '#a86f4c' : '#ece3d6'; x.fillRect(u, 0, w, 4); u += w; }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      put(L([[0, 0], [0.027, 0], [0.038, 0.02], [0.042, 0.042], [0.036, 0.068], [0.03, 0.076], [0.033, 0.085], [0.026, 0.085], [0, 0.08]]), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 }), 0.08, 0.03, 0.03);
    } else if (kind === 'flints') {
      const k = new THREE.Vector3(), rock = (l, w, t) => {
        const geo = new THREE.IcosahedronGeometry(0.5, 1), p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) { k.fromBufferAttribute(p, i); const h = Math.sin(k.x * 127.1 + k.y * 311.7 + k.z * 74.7) * 43758.5453, f = 0.8 + 0.2 * (h - Math.floor(h)); p.setXYZ(i, k.x * l * f, k.y * t * f, k.z * w * f); }
        geo.computeVertexNormals();
        return geo;
      };
      merged([[0.088, 0.044, 0.016, '#4a3a2d'], [0.08, 0.048, 0.014, '#7b5636'], [0.064, 0.044, 0.024, '#5e4733'], [0.06, 0.056, 0.034, '#3f3229'], [0.047, 0.031, 0.008, '#2f2621']].map(([l, w, t, c], i) => [rock(l, w, t).rotateY(0.5 - i * 0.3), -0.2 + i * 0.1, 0.03 + t * 0.4, i % 2 ? -0.04 : 0.03, c]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }));
    } else {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const x = c.getContext('2d');
      x.fillStyle = '#b49a78';
      x.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 14; r++) for (let k = 0; k < 22; k++) {
        if ((r * 31 + k * 17) % 9 < 2) continue;
        const px = 8 + k * 11 + (r % 3), py = 10 + r * 17;
        x.fillStyle = '#6e5843';
        x.beginPath();
        x.moveTo(px, py);
        x.lineTo(px + 7, py + ((r + k) % 2 ? 3 : -3));
        x.lineTo(px + 1, py + 6);
        x.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const clay = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
      if (kind === 'seals') {
        const list = [], strips = [], cols = ['#3b3436', '#2d4f96', '#b0502f', '#7d7a68', '#c8c0b0', '#1d1b20'];
        for (let i = 0; i < 10; i++) {
          const back = i >= 5, xx = ((i % 5) - 2) * 0.1, z = back ? -0.06 : 0.06, y = back ? 0.06 : 0.03, s = 0.85 + (i % 3) * 0.2;
          list.push([xx - 0.03, y + 0.018 * s, z, s, 0, cols[(i * 5) % 6]]);
          strips.push([xx + 0.02, y + 0.016, z, 1, 0]);
        }
        put(new THREE.BoxGeometry(W - 0.04, 0.03, 0.12), base, 0, 0.045, -0.06);
        inst(new THREE.CylinderGeometry(0.012, 0.012, 0.036, 20), new THREE.MeshStandardMaterial({ roughness: 0.22 }), list);
        inst(new THREE.BoxGeometry(0.06, 0.032, 0.006).rotateX(-0.3), clay, strips);
      } else {
        const tab = new THREE.BoxGeometry(1, 0.24, 0.72, 8, 1, 8), p = tab.attributes.position;
        for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (1 - 0.5 * (p.getX(i) ** 2 + (p.getZ(i) / 0.72) ** 2)));
        tab.computeVertexNormals();
        put(new THREE.BoxGeometry(W - 0.04, 0.03, 0.13), base, 0, 0.045, -0.065);
        inst(tab, clay, [[-0.2, 0.042, 0.05, 0.08, 0.1], [-0.07, 0.044, 0.05, 0.1, -0.06], [0.07, 0.042, 0.05, 0.075, 0.05], [0.2, 0.046, 0.05, 0.11, -0.08], [-0.17, 0.075, -0.075, 0.12, -0.04], [0, 0.074, -0.075, 0.11, 0.07], [0.17, 0.077, -0.075, 0.13, 0]]);
      }
    }
    return g;
  }
  const h = stand(0.035);
  if (kind === 'brilliant') {
    const r = 0.016;
    put(new THREE.CylinderGeometry(r * 0.6, r, r * 0.35, 8), gemM('#ffffff'), 0, h + r * 0.62, 0);
    put(new THREE.ConeGeometry(r, r * 0.45, 8).rotateX(Math.PI), gemM('#ffffff'), 0, h + r * 0.225, 0);
  } else if (kind === 'sancy') {
    put(new THREE.OctahedronGeometry(0.012, 0), gemM('#fff0b0'), 0, h + 0.017, 0).scale.set(1, 1.4, 0.55);
  } else if (kind === 'dragon') {
    put(new THREE.DodecahedronGeometry(0.02, 0), gemM('#a50d28'), 0, h + 0.02, 0).scale.set(1.3, 1, 0.6);
    put(new THREE.ConeGeometry(0.008, 0.035, 6).rotateZ(Math.PI / 2 + 0.4), gemM('#a50d28'), 0.03, h + 0.012, 0);
  }
  return g;
}
