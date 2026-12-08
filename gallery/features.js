import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V3 = THREE.Vector3;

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
    g.font = `${i ? 400 : 600} ${Math.round(lh * (i ? 0.5 : 0.62))}px Inter, system-ui, sans-serif`;
    g.fillStyle = i ? '#c9bfae' : fg;
    g.fillText(l, w * 0.05, lh * (i + 0.8), w * 0.9);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
}

export const ESC_V = 0.9;

export function makeFeatures(ctx) {
  const { add, M, boxM, obstacle } = ctx;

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
      const im = new THREE.InstancedMesh(s.axis === 'x' ? boxM(run, rh + 0.06, across - 0.04) : boxM(across - 0.04, rh + 0.06, run), mat, n);
      im.castShadow = im.receiveShadow = true;
      ctx.world.add(im);
      const m4 = new THREE.Matrix4();
      s.tick = (t) => {
        for (let i = 0; i < n; i++) {
          const u = (((i + 0.5) / n + ((s.dir ?? 1) * t * ESC_V) / along) % 1 + 1) % 1, [x, z] = at(u * along);
          im.setMatrixAt(i, m4.makeTranslation(x, s.y0 + dy * u - rh / 2 + 0.03, z));
        }
        im.instanceMatrix.needsUpdate = true;
      };
      s.tick(0);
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
      const off = side * (across / 2 + 0.12), [cx, cz] = at(along / 2);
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
      } else add(g, M.stone, px, mid, pz);
    }
  }

  function platform(p) {
    const w = p.x1 - p.x0, d = p.z0 - p.z1, hgt = p.y0 - p.base - 0.12;
    add(boxM(w, hgt, d), M.stone, (p.x0 + p.x1) / 2, p.base + hgt / 2, (p.z0 + p.z1) / 2).castShadow = true;
    add(boxM(w, 0.12, d), M.plinth, (p.x0 + p.x1) / 2, p.y0 - 0.06, (p.z0 + p.z1) / 2);
    const caps = [];
    for (const [ax, az, bx, bz] of p.rails ?? []) {
      const len = Math.hypot(bx - ax, bz - az), alongX = Math.abs(bx - ax) > 0.01, alongZ = Math.abs(bz - az) > 0.01;
      add(boxM(alongX ? len : 0.24, 1.0, alongZ ? len : 0.24), M.stone, (ax + bx) / 2, p.y0 + 0.5, (az + bz) / 2);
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
    box(stone, W + 0.58, top - bot, 0.2, -0.03, (top + bot) / 2, D / 2 + 0.16);
    box(stone, W + 0.58, top - bot, 0.2, -0.03, (top + bot) / 2, -D / 2 - 0.16);
    box(stone, 0.2, top - bot, D + 0.52, W / 2 + 0.16, (top + bot) / 2, 0);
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

  function pyramid(r) {
    const { size: S, height: H, cx, cz } = r.pyramid, y = r.y + r.h;
    const A = new V3(cx, y + H, cz), half = S / 2;
    const B = [new V3(cx - half, y, cz + half), new V3(cx + half, y, cz + half), new V3(cx + half, y, cz - half), new V3(cx - half, y, cz - half)];
    const glass = [], steel = [];
    const N = 18, nodes = [];
    for (let f = 0; f < 4; f++) {
      const b0 = B[f], b1 = B[(f + 1) % 4];
      const tri = new THREE.BufferGeometry().setFromPoints([b0, b1, A]);
      tri.computeVertexNormals();
      glass.push(tri);
      for (let i = 1; i < N; i++) {
        const t = i / N;
        steel.push(beam(b0.clone().lerp(b1, t), b0.clone().lerp(A, t), 0.045), beam(b0.clone().lerp(b1, t), b1.clone().lerp(A, 1 - t), 0.045));
        for (let j = i + 1; j < N; j++) nodes.push(b0.clone().addScaledVector(b1.clone().sub(b0), t).addScaledVector(A.clone().sub(b0), (j - i) / N));
      }
      steel.push(beam(b0, A, 0.18));
    }
    ctx.world.add(new THREE.Mesh(mergeGeometries(glass), M.pyramidGlass));
    ctx.world.add(new THREE.Mesh(mergeGeometries(steel), M.steel));
    const knots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 6), M.steel, nodes.length), o = new THREE.Object3D();
    nodes.forEach((p, i) => { o.position.copy(p); o.updateMatrix(); knots.setMatrixAt(i, o.matrix); });
    ctx.world.add(knots);
  }

  function spiral(sp, y0) {
    const { cx, cz, r0, r1, rise, turns } = sp, n = Math.round(rise / 0.17), geos = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * turns * Math.PI * 2, top = y0 + ((i + 1) / n) * rise;
      const g = new THREE.BoxGeometry(r1 - r0, 0.17, ((r0 + r1) / 2) * (turns * Math.PI * 2) / n + 0.02).translate((r0 + r1) / 2, top - 0.085, 0), p = g.attributes.position;
      for (let j = 0; j < p.count; j++) p.setZ(j, (p.getZ(j) * p.getX(j) * 2) / (r0 + r1));
      geos.push(g.rotateY(-a).translate(cx, 0, cz));
    }
    add(mergeGeometries(geos), M.plinth, 0, 0, 0).castShadow = true;
    const band = (R, h0, h1, R1 = R) => {
      const seg = 160, pos = [], idx = [];
      for (let i = 0; i <= seg; i++) {
        const t = i / seg, a = t * turns * Math.PI * 2, yy = y0 + t * rise;
        for (const [rr, hh] of [[R, h0], [R1, h1]]) pos.push(cx + Math.cos(a) * rr, yy + hh, cz + Math.sin(a) * rr);
        if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const outer = add(band(r1, -0.6, 1.0), M.trim, 0, 0, 0);
    outer.material = M.trim.clone();
    outer.material.side = THREE.DoubleSide;
    add(band(r0, -0.35, 1.0), outer.material, 0, 0, 0);
    add(band(r1 + 0.14, -0.6, 1.0), outer.material, 0, 0, 0);
    add(band(r0 - 0.12, -0.35, 1.0), outer.material, 0, 0, 0);
    add(band(r1, 1.0, 1.0, r1 + 0.14), outer.material, 0, 0, 0);
    add(band(r0 - 0.12, 1.0, 1.0, r0), outer.material, 0, 0, 0);
    add(band(r0 - 0.12, -0.35, -0.6, r1 + 0.14), Object.assign(outer.material.clone(), { emissive: new THREE.Color('#6b6257') }), 0, 0, 0);
    const helix = (R, h) => new THREE.CatmullRomCurve3(Array.from({ length: 81 }, (_, i) => new V3(cx + Math.cos((i / 80) * turns * Math.PI * 2) * R, y0 + (i / 80) * rise + h, cz + Math.sin((i / 80) * turns * Math.PI * 2) * R)));
    for (const R of [r0 + 0.05, r1 - 0.05]) add(new THREE.TubeGeometry(helix(R, 0.92), 240, 0.022, 8), M.steel, 0, 0, 0);
    obstacle(cx, cz, r1 * 2, r1 * 2);
  }

  function piston(sp, y0, y1) {
    const R = 1.4, gap = 0.9, chrome = new THREE.MeshStandardMaterial({ color: '#e4e6e8', roughness: 0.07, metalness: 1 });
    const brushed = new THREE.MeshStandardMaterial({ color: '#c2c4c6', roughness: 0.34, metalness: 1, side: THREE.DoubleSide });
    add(new THREE.CircleGeometry(R + 0.02, 64).rotateX(-Math.PI / 2), M.base, sp.cx, y0 + 0.003, sp.cz);
    add(new THREE.RingGeometry(R + 0.02, R + 0.1, 64).rotateX(-Math.PI / 2), M.steel, sp.cx, y0 + 0.004, sp.cz);
    const ram = add(new THREE.CylinderGeometry(0.28, 0.28, 1, 40, 1, true).translate(0, 0.5, 0), chrome, sp.cx, y0, sp.cz);
    const plat = new THREE.Group();
    plat.add(new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.14, 64).translate(0, -0.07, 0), M.steel));
    plat.add(new THREE.Mesh(new THREE.CylinderGeometry(R - 0.1, 0.34, 0.45, 48, 1, true).translate(0, -0.365, 0), M.mullion));
    plat.add(new THREE.Mesh(new THREE.CylinderGeometry(R, R, 1.1, 64, 1, true, Math.PI / 2 + gap / 2, Math.PI * 2 - gap).translate(0, 0.55, 0), brushed));
    plat.add(new THREE.Mesh(new THREE.RingGeometry(R - 0.03, R + 0.03, 64, 1, gap / 2, Math.PI * 2 - gap).rotateX(-Math.PI / 2).translate(0, 1.1, 0), chrome));
    plat.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 0.1).translate(-R + 0.2, 0.5, 0), brushed));
    plat.position.set(sp.cx, y0 + 0.01, sp.cz);
    ctx.world.add(plat);
    return (t) => {
      const c = (t % 48) / 12, k = c < 1 ? 0 : c < 2 ? c - 1 : c < 3 ? 1 : 4 - c, e = k * k * k * (k * (k * 6 - 15) + 10);
      plat.position.y = y0 + 0.01 + (y1 - y0) * e;
      ram.scale.y = Math.max(0.001, plat.position.y - 0.59 - y0);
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
  const figure = (h, k = 1) => new THREE.LatheGeometry(FIG.map(([r, y]) => new THREE.Vector2(r * k, y * h)), 20).scale(1, 1, 0.72);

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
    const s = d.s, m = [], p = [], o = d.w / 2 + 0.75, hp = d.h + 0.5;
    for (const k of [-1, 1]) {
      const x = d.x + k * o;
      put(m, 0.7, hp, 0.6, x, hp / 2, d.z + s * 0.3);
      put(m, 0.9, 0.45, 0.7, x, 0.225, d.z + s * 0.35);
      put(m, 0.9, 0.25, 0.7, x, hp + 0.125, d.z + s * 0.35);
      put(p, 0.44, hp - 1.1, 0.04, x, hp / 2 + 0.2, d.z + s * 0.62);
      put(p, 0.3, hp - 1.4, 0.03, x, hp / 2 + 0.2, d.z + s * 0.645);
      p.push(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 40).rotateX(Math.PI / 2).translate(x, hp + 0.6, d.z + s * 0.69));
      obstacle(x, d.z + s * 0.35, 0.9, 0.7);
    }
    put(m, d.w + 2.6, 0.7, 0.66, d.x, hp + 0.6, d.z + s * 0.33);
    put(m, d.w + 2.9, 0.12, 0.78, d.x, hp + 1.01, d.z + s * 0.39);
    put(p, d.w + 2.4, 0.06, 0.04, d.x, hp + 0.3, d.z + s * 0.68);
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
    tex.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.42 });
    const lw = d.w / 2 - 0.2;
    for (const k of [-1, 1]) {
      const z = d.z + d.s * (0.45 + lw / 2);
      add(new THREE.PlaneGeometry(lw, d.h - 0.1), mat, d.x + k * (d.w / 2 - 0.2), (d.h - 0.1) / 2, z, Math.PI / 2);
      obstacle(d.x + k * (d.w / 2 - 0.2), z, 0.1, lw);
    }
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
        put(g, 0.2, 0.002, 0.56, gx, 0.001, z);
      }
    }
    merged(g, M.mullion);
  }

  function plaques(r, rooms, doors) {
    const has = (o, y) => o.y <= y + 0.01 && y < o.y + o.h - 1;
    const inside = (o, x, z) => x > o.x0 && x < o.x1 && z < o.z0 && z > o.z1;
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
    }
  }

  function details(r, list, rooms, doors) {
    for (const d of list) ({ monaCase, barrier, lanes, portal, tribune, lunette, fireplace, chair, gate })[d.kind](d);
    if (r.floor === 'parquet') grilles(r, doors);
    plaques(r, rooms, doors);
  }

  return { stairs, platform, lift, pyramid, spiral, piston, desks, kiosk, hanging, details };
}

const gems = {};
const gemM = (c) => (gems[c] ??= new THREE.MeshStandardMaterial({ color: c, roughness: 0.04, metalness: 0.85, envMapIntensity: 3.5, flatShading: true }));
const giltJ = new THREE.MeshStandardMaterial({ color: '#e0bc72', metalness: 1, roughness: 0.22, envMapIntensity: 1.6, side: THREE.DoubleSide });
const velvet = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 });

export function jewel(kind) {
  const g = new THREE.Group();
  const put = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const stand = (h) => { put(new THREE.CylinderGeometry(0.012, 0.03, h, 24), velvet('#15171c'), 0, h / 2, 0); put(new THREE.CylinderGeometry(0.018, 0.012, 0.006, 24), giltJ, 0, h, 0); return h + 0.003; };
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
