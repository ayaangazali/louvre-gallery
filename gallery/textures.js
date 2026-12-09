import * as THREE from 'three';

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function tex(c, aniso, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso;
  return t;
}

const mottle = (u, v) => 0.55 * Math.sin(u * 13.1 + v * 4.7 + 1.3) * Math.sin(v * 9.3 - u * 3.1 + 0.7) + 0.3 * Math.sin(u * 37.7 + 2.1) * Math.sin(v * 29.9 + 0.4) + 0.15 * Math.sin(u * 71.3 - v * 53.1);

export function light(tint, fn, grain = 0, W = 64, H = W, scale = 1) {
  const [c, g] = canvas(W, H);
  const img = g.createImageData(W, H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = i / (W - 1), w = 1 - j / (H - 1), v = scale * fn(u, w) * (1 + grain * mottle(u, w)), k = (j * W + i) * 4;
    img.data[k] = 255 * Math.min(1, v * tint.r);
    img.data[k + 1] = 255 * Math.min(1, v * tint.g);
    img.data[k + 2] = 255 * Math.min(1, v * tint.b);
    img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.channel = 1;
  return t;
}

export function skyPanel(aniso) {
  const S = 256;
  const [c, g] = canvas(S);
  g.fillStyle = '#d9dfe4';
  g.fillRect(0, 0, S, S);
  const r = g.createRadialGradient(S / 2, S / 2, S * 0.05, S / 2, S / 2, S * 0.75);
  r.addColorStop(0, 'rgba(255,255,253,0.9)');
  r.addColorStop(0.6, 'rgba(244,246,247,0.45)');
  r.addColorStop(1, 'rgba(190,198,206,0.3)');
  g.fillStyle = r;
  g.fillRect(0, 0, S, S);
  const img = g.getImageData(0, 0, S, S);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 7 + 3 * Math.sin((i >> 2) % S * 0.9);
    for (let k = 0; k < 3; k++) img.data[i + k] = Math.max(0, Math.min(255, img.data[i + k] + n));
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = 'rgba(120,128,136,0.35)';
  g.lineWidth = 3;
  g.strokeRect(6, 6, S - 12, S - 12);
  return tex(c, aniso);
}

export function skyGlass(w, P, grid, aniso) {
  const ppm = 80, W = Math.round(w * ppm), H = Math.round(P * ppm);
  const [c, g] = canvas(W, H);
  g.fillStyle = '#d4dbe1';
  g.fillRect(0, 0, W, H);
  for (let x = 0, i = 0; x < w; x += grid, i++) for (let y = 0, j = 0; y < P - 0.01; y += grid, j++) {
    const k = hash(i * 1.3, j * 7.7), x0 = x * ppm, y0 = y * ppm, pw = Math.min(grid, w - x) * ppm, ph = grid * ppm;
    const r = g.createRadialGradient(x0 + pw / 2, y0 + ph / 2, 0, x0 + pw / 2, y0 + ph / 2, Math.max(pw, ph) * 0.7);
    const b = 236 + 14 * k, t = (hash(i, j * 3.1) - 0.5) * 8;
    r.addColorStop(0, `rgb(${b + t},${b + 2},${b + 4 - t})`);
    r.addColorStop(1, `rgb(${b - 22 + t},${b - 19},${b - 15 - t})`);
    g.fillStyle = r;
    g.fillRect(x0, y0, pw, ph);
  }
  const soft = (draw, alpha, widths) => {
    for (const lw of widths) {
      g.strokeStyle = `rgba(70,72,78,${alpha})`;
      g.lineWidth = lw * ppm;
      g.beginPath();
      draw();
      g.stroke();
    }
  };
  const truss = (y) => soft(() => { g.moveTo(0, y); g.lineTo(W, y); }, 0.07, [0.9, 0.6, 0.35, 0.18]);
  truss(H / 2);
  for (const yy of [0, H]) truss(yy);
  for (const fx of [0.22, 0.5, 0.78]) soft(() => { g.moveTo(W * fx, 0); g.lineTo(W * fx, H); }, 0.035, [0.6, 0.35, 0.16]);
  soft(() => { g.moveTo(0, H / 2); g.lineTo(W / 2, 0); g.lineTo(W, H / 2); g.moveTo(0, H / 2); g.lineTo(W / 2, H); g.lineTo(W, H / 2); }, 0.025, [0.4, 0.2]);
  const img = g.getImageData(0, 0, W, H);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (hash(i, 0.37) - 0.5) * 6;
    for (let k = 0; k < 3; k++) img.data[i + k] = Math.max(0, Math.min(255, img.data[i + k] + n));
  }
  g.putImageData(img, 0, 0);
  const tx = tex(c, aniso);
  tx.wrapS = THREE.ClampToEdgeWrapping;
  tx.repeat.set(1 / w, 1 / P);
  return tx;
}

const hash = (x, y) => {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
};

function relief(S, height, strength, shade, aniso) {
  const H = new Float32Array(S * S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) H[j * S + i] = height((i + 0.5) / S, 1 - (j + 0.5) / S);
  const [cn, gn] = canvas(S), [cc, gc] = canvas(S);
  const N = gn.createImageData(S, S), C = gc.createImageData(S, S);
  const at = (i, j) => H[((j + S) % S) * S + ((i + S) % S)];
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dx = (at(i + 1, j) - at(i - 1, j)) * strength, dy = (at(i, j - 1) - at(i, j + 1)) * strength;
    const l = Math.hypot(dx, dy, 1), k = (j * S + i) * 4;
    N.data[k] = 127.5 * (1 - dx / l);
    N.data[k + 1] = 127.5 * (1 - dy / l);
    N.data[k + 2] = 255 / l;
    N.data[k + 3] = 255;
    const f = Math.min(1, shade(H[j * S + i], 1 / l) * (0.97 + 0.03 * mottle(i / S * 4, j / S * 4)) + 0.02 * (hash(i, j) - 0.5));
    C.data[k] = C.data[k + 1] = C.data[k + 2] = 255 * f;
    C.data[k + 3] = 255;
  }
  gn.putImageData(N, 0, 0);
  gc.putImageData(C, 0, 0);
  return { map: tex(cc, aniso), normalMap: tex(cn, aniso, false) };
}

export function coffer(S, aniso, plain = false) {
  const step = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  return relief(S, (u, v) => {
    const d = 2 * Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)), r = Math.hypot(u - 0.5, v - 0.5);
    const h = d > 0.86 ? 1 : d > 0.74 ? 0.55 + 0.45 * step(0.74, 0.86, d) : d > 0.68 ? 0.55 : d > 0.62 ? 0.15 + 0.4 * step(0.62, 0.68, d) : 0.15;
    const petals = 0.5 + 0.5 * Math.cos(8 * Math.atan2(v - 0.5, u - 0.5));
    return h + (r < 0.16 && !plain ? 0.35 * Math.cos(r / 0.16 * Math.PI / 2) * (0.6 + 0.4 * petals) : 0);
  }, S / 9, (h, flat) => 0.72 + 0.26 * h * flat + 0.06 * (1 - flat), aniso);
}

export const FRIEZE = {
  daru: { tile: 2.4, ground: ['#ddcba5', '#cdb68b'], field: '#7b2a1f', fill: '#8e2a22', shape: 'oval' },
  denon: { tile: 2.4, ground: ['#d8c6a0', '#c9b287'], field: '#6e2620', fill: '#8b7658', shape: 'lunette' },
  mollien: { tile: 2.4, ground: ['#e0cfab', '#d0bb92'], field: '#7f2c22', fill: '#8a2b23', shape: 'lozenge' },
  carre: { tile: 19.2, ground: ['#ded1b3', '#cdbd9a'], field: '#2d4a78', fill: '#2d4a78', words: ['ARCHITECTURE', 'PEINTURE', 'SCULPTURE', 'GRAVURE'], names: ['POUSSIN', 'LE SUEUR', 'LE BRUN', 'PUGET'] },
};

export function frieze(aniso, key) {
  const p = FRIEZE[key] ?? { ground: ['#b99a66', '#a8834e'], field: '#7b2a1f', fill: '#8e2a22', shape: 'oval' };
  const cells = p.words ? p.words.length * 2 : 1, W = 512, H = 1024, k = p.words ? 0.5 : 1;
  const [c, g] = canvas(W * cells * k, H * k);
  g.scale(k, k);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, p.ground[0]);
  bg.addColorStop(1, p.ground[1]);
  g.fillStyle = bg;
  g.fillRect(0, 0, W * cells, H);
  const gold = (y0, y1) => {
    const gr = g.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, '#f3d98f');
    gr.addColorStop(0.5, '#b98a3a');
    gr.addColorStop(1, '#6e4f1d');
    return gr;
  };
  const bandAt = (y, h) => {
    g.fillStyle = gold(y, y + h);
    g.fillRect(0, y, W * cells, h);
    g.fillStyle = 'rgba(40,24,10,0.45)';
    g.fillRect(0, y + h, W * cells, 3);
  };
  bandAt(H - 70, 56);
  bandAt(40, 26);
  g.fillStyle = p.field;
  g.fillRect(0, H - 150, W * cells, 70);
  for (let x = 0; x < W * cells; x += 64) {
    g.fillStyle = gold(H - 145, H - 85);
    g.beginPath();
    g.moveTo(x + 32, H - 145);
    g.quadraticCurveTo(x + 58, H - 110, x + 32, H - 85);
    g.quadraticCurveTo(x + 6, H - 110, x + 32, H - 145);
    g.fill();
  }
  const cy = H * 0.5;
  for (let i = 0; i < cells; i++) {
    const cx = W * i + W / 2, big = p.words && i % 2 === 0;
    const path = (grow) => {
      g.beginPath();
      if (big) g.roundRect(cx - 190 - grow, cy - 250 - grow, 380 + 2 * grow, 500 + 2 * grow, 40 + grow);
      else if (p.shape === 'lozenge') { g.moveTo(cx, cy - 175 - grow); g.lineTo(cx + 125 + grow, cy); g.lineTo(cx, cy + 175 + grow); g.lineTo(cx - 125 - grow, cy); g.closePath(); }
      else if (p.shape === 'lunette') { g.moveTo(cx - 130 - grow, cy + 110 + grow); g.arc(cx, cy + 110, 130 + grow, Math.PI, 0); g.closePath(); }
      else g.ellipse(cx, cy, 120 + grow, 170 + grow, 0, 0, Math.PI * 2);
    };
    g.lineWidth = 14;
    g.save();
    g.translate(4, 4);
    g.strokeStyle = 'rgba(50,30,12,0.4)';
    path(0);
    g.stroke();
    g.restore();
    g.strokeStyle = gold(cy - 250, cy + 250);
    path(0);
    g.stroke();
    g.lineWidth = 10;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx + s * 140, cy);
      g.bezierCurveTo(cx + s * 200, cy - 160, cx + s * 250, cy + 60, cx + s * 256, cy - 40);
      g.stroke();
      g.beginPath();
      g.moveTo(cx + s * 140, cy + 60);
      g.bezierCurveTo(cx + s * 190, cy + 200, cx + s * 240, cy + 60, cx + s * 256, cy + 140);
      g.stroke();
    }
    g.fillStyle = p.fill;
    path(-16);
    g.fill();
    if (p.shape === 'lunette') {
      g.fillStyle = 'rgba(236,222,190,0.55)';
      for (const [dx, h] of [[-60, 120], [0, 150], [60, 110]]) {
        g.beginPath();
        g.ellipse(cx + dx, cy + 110 - h / 2, 18, h / 2, 0, 0, Math.PI * 2);
        g.arc(cx + dx, cy + 110 - h - 14, 15, 0, Math.PI * 2);
        g.fill();
      }
    }
    if (!p.words) continue;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const label = big ? p.words[i / 2] : p.names[(i - 1) / 2];
    if (big) {
      g.fillStyle = '#d9ccad';
      g.beginPath();
      g.ellipse(cx, cy - 40, 120, 150, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = gold(cy - 190, cy + 110);
      g.lineWidth = 8;
      g.stroke();
      for (const s of [-1, 1]) for (let a = 0.35; a < 2.6; a += 0.22) {
        const x = cx + s * 92 * Math.sin(a), y = cy - 40 + 112 * Math.cos(a);
        g.fillStyle = a % 0.44 < 0.22 ? '#d6b46a' : '#a8843f';
        g.beginPath();
        g.ellipse(x, y, 9, 22, s * (Math.PI - a) + Math.PI / 2, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = gold(cy - 110, cy + 30);
      g.font = '600 150px "Cormorant Garamond", Georgia, serif';
      g.fillText(label[0], cx, cy - 34);
      g.fillStyle = gold(cy + 170, cy + 230);
      g.font = '600 50px "Cormorant Garamond", Georgia, serif';
      g.fillText(label, cx, cy + 205, 340);
    } else {
      g.fillStyle = gold(cy - 30, cy + 30);
      g.font = '600 44px "Cormorant Garamond", Georgia, serif';
      g.fillText(label, cx, cy, 200);
    }
  }
  const t = tex(c, aniso);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function gilding(S, aniso) {
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  return relief(S, (u, v) => {
    const ex = (((u * 6) % 1) - 0.5) * 1.5, ey = (v - 0.56) / 0.28, r = Math.hypot(ex / 0.62, ey);
    const egg = r < 1 ? Math.sqrt(1 - r * r) : 0, shell = ey < 0.5 ? 1 - sm(0, 0.12, Math.abs(Math.hypot(ex / 0.74, ey * 0.9) - 1)) : 0;
    const dart = Math.max(0, 1 - Math.abs(Math.abs(ex) - 0.75) / 0.06) * sm(0.15, 0.45, v) * (1 - sm(0.6, 0.8, v));
    const bx = (((u * 18) % 1) - 0.5) * 2.4, by = (v - 0.13) / 0.08, br = Math.hypot(bx, by), bead = br < 1 ? Math.sqrt(1 - br * br) : 0;
    return 0.62 * egg + 0.4 * shell + 0.35 * dart + 0.5 * bead + 0.32 * sm(0.86, 0.9, v) + 0.2 * sm(0.24, 0.27, v) * (1 - sm(0.3, 0.33, v));
  }, S / 5, (h, flat) => 0.58 + 0.42 * Math.min(1, 0.35 + h) * flat, aniso);
}

export function nameplates(names, aniso) {
  const W = 512, H = 112, [c, g] = canvas(W * 2, H * Math.ceil(names.length / 2));
  names.forEach((n, i) => {
    const x = (i % 2) * W, y = Math.floor(i / 2) * H, gr = g.createLinearGradient(x, y, x + W, y + H);
    gr.addColorStop(0, '#4a3a36');
    gr.addColorStop(0.45, '#5b4740');
    gr.addColorStop(1, '#3a2d2a');
    g.fillStyle = gr;
    g.fillRect(x, y, W, H);
    for (let k = 0; k < 900; k++) {
      const u = hash(i, k) * W, v = hash(k, i + 7) * H;
      g.fillStyle = `rgba(${mottle(u / 90, v / 40) > 0 ? '210,190,170' : '20,14,12'},${0.05 + 0.05 * hash(k, k + i)})`;
      g.fillRect(x + u, y + v, 3 + 9 * hash(k + 3, i), 2);
    }
    g.fillStyle = '#efe2c4';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let fs = 46;
    do g.font = `600 ${fs--}px "Cormorant Garamond", Georgia, serif`; while (g.measureText(n).width > W - 60);
    g.fillText(n, x + W / 2, y + H / 2 + 2);
  });
  const t = tex(c, aniso);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function glow() {
  const S = 256;
  const [c, g] = canvas(S);
  const r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  r.addColorStop(0.75, 'rgba(255,255,255,0.12)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function wrap(g, text, x, y, maxW, lh, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) {
      if (++lines === maxLines) return g.fillText(`${line}…`, x, y), y + lh;
      g.fillText(line, x, y);
      y += lh;
      line = w;
    } else line = test;
  }
  g.fillText(line, x, y);
  return y + lh;
}

export function plaque(a, aniso) {
  const [c, g] = canvas(640, 250);
  g.fillStyle = '#f3efe6';
  g.fillRect(0, 0, 640, 250);
  g.fillStyle = '#1d1a16';
  g.textBaseline = 'top';
  g.font = '600 52px "Cormorant Garamond", Georgia, serif';
  let y = wrap(g, a.title, 34, 28, 572, 56, 2) + 12;
  g.font = '500 34px Inter, system-ui, sans-serif';
  y = wrap(g, a.artist, 34, y, 572, 42, 1) + 6;
  g.fillStyle = '#6b645a';
  g.font = '400 30px Inter, system-ui, sans-serif';
  g.fillText(a.date ?? '', 34, y);
  return tex(c, aniso);
}

const vnoise = (x, y, p = 0) => {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const w = (n) => (p ? ((n % p) + p) % p : n), i1 = w(i + 1), j1 = w(j + 1), i0 = w(i), j0 = w(j);
  const a = hash(i0, j0), b = hash(i1, j0), c = hash(i0, j1), d = hash(i1, j1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy - 0.5;
};

const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function granite(S, aniso) {
  const [c, g] = canvas(S), rnd = rng(7), k = S / 1024;
  g.fillStyle = '#b98e7c';
  g.fillRect(0, 0, S, S);
  const dots = (n, col, r0, r1, a) => {
    g.fillStyle = col;
    g.globalAlpha = a;
    for (let i = 0; i < n; i++) {
      const x = rnd() * S, y = rnd() * S, r = (r0 + rnd() * (r1 - r0)) * k, e = 0.45 + rnd() * 0.55, rot = rnd() * 3;
      for (const dx of x < r * 2 ? [0, S] : x > S - r * 2 ? [0, -S] : [0]) for (const dy of y < r * 2 ? [0, S] : y > S - r * 2 ? [0, -S] : [0]) {
        g.beginPath();
        g.ellipse(x + dx, y + dy, r, r * e, rot, 0, Math.PI * 2);
        g.fill();
      }
    }
  };
  dots(900, '#c98d78', 6, 14, 0.85);
  dots(500, '#d79c86', 4, 9, 0.6);
  dots(2200, '#8f8a86', 2, 6, 0.55);
  dots(4000, '#e9dfd6', 1.5, 4.5, 0.8);
  dots(11000, '#2b2624', 1, 4, 0.9);
  g.globalAlpha = 1;
  const img = g.getImageData(0, 0, S, S);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (hash(i, 0.71) - 0.5) * 14;
    for (let j = 0; j < 3; j++) img.data[i + j] = Math.max(0, Math.min(255, img.data[i + j] + n));
  }
  g.putImageData(img, 0, 0);
  return tex(c, aniso);
}

export function medieval(S, aniso, tile = 4) {
  const rnd = rng(11), ppm = S / tile;
  const split = (lo, hi, end = tile) => {
    const out = [];
    let t = 0;
    while (t < tile) { const h = lo + rnd() * (hi - lo); out.push(h); t += h; }
    const f = tile / t;
    let a = 0;
    return out.map((h, i) => (i === out.length - 1 ? end : (a += h * f)) * ppm);
  };
  const rows = split(0.24, 0.42), courses = rows.map((y1, i) => ({ y0: i ? rows[i - 1] : 0, y1, cuts: split(0.3, 0.95, tile + 1) }));
  const H = new Float32Array(S * S), C = new Float32Array(S * S * 3), J = ppm * 0.011;
  for (const cr of courses) {
    const shift = rnd() * S, blk = cr.cuts.map(() => ({ tone: 0.9 + rnd() * 0.14, warm: rnd() ** 2, tx: (rnd() - 0.5) * 0.6, ty: (rnd() - 0.5) * 0.6, lift: rnd() * 0.3, s: Math.floor(rnd() * 97) }));
    for (let y = Math.floor(cr.y0); y < Math.min(S, cr.y1); y++) {
      const dy = Math.min(y - cr.y0, cr.y1 - y);
      for (let x = 0; x < S; x++) {
        const xs = (x + shift) % S;
        let b = 0;
        while (cr.cuts[b] <= xs) b++;
        const x0 = b ? cr.cuts[b - 1] : 0, dx = Math.min(xs - x0, cr.cuts[b] - xs), B = blk[b], i = y * S + x;
        const ero = J * (1.5 + 1.5 * (0.5 + vnoise(x / 8 + B.s, y / 8, S / 8))) + 6 * Math.max(0, vnoise(x / 4 + B.s, y / 4, S / 4)) * (ppm / 256);
        const e = Math.min(1, Math.max(0, (Math.min(dx, dy) - J) / ero)), sp = vnoise(x / 32 + B.s, y / 32 + B.s, S / 32) + 0.5;
        const face = 0.55 + B.lift + (B.tx * (xs - (x0 + cr.cuts[b]) / 2) + B.ty * (y - (cr.y0 + cr.y1) / 2)) / ppm;
        H[i] = e > 0 ? Math.sqrt(e) * face + 0.1 * vnoise(x / 8, y / 8, S / 8) + 0.05 * vnoise(x / 2, y / 2, S / 2) - Math.max(0, sp - 0.8) * 1.6 : 0.12 + 0.04 * vnoise(x / 2, y / 2, S / 2);
        const stain = Math.max(0, vnoise(x / 128, y / 128, S / 128)) * 0.22, w = B.warm * 0.45 + stain;
        const k = e > 0 ? B.tone * (0.82 + 0.18 * Math.sqrt(e)) * (0.96 + 0.08 * vnoise(x / 4, y / 4, S / 4)) * (1 - 0.18 * Math.max(0, sp - 0.8) * 5 * (1 - e)) : 0.74;
        C[i * 3] = k * (228 - 14 * w);
        C[i * 3 + 1] = k * (220 - 32 * w);
        C[i * 3 + 2] = k * (198 - 58 * w);
      }
    }
  }
  const [cn, gn] = canvas(S), [cc, gc] = canvas(S);
  const N = gn.createImageData(S, S), D = gc.createImageData(S, S);
  const at = (i, j) => H[((j + S) % S) * S + ((i + S) % S)];
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dx = (at(i + 1, j) - at(i - 1, j)) * 3, dy = (at(i, j - 1) - at(i, j + 1)) * 3, l = Math.hypot(dx, dy, 1), q = j * S + i, k = q * 4;
    N.data[k] = 127.5 * (1 - dx / l);
    N.data[k + 1] = 127.5 * (1 - dy / l);
    N.data[k + 2] = 255 / l;
    N.data[k + 3] = 255;
    D.data[k] = C[q * 3];
    D.data[k + 1] = C[q * 3 + 1];
    D.data[k + 2] = C[q * 3 + 2];
    D.data[k + 3] = 255;
  }
  gn.putImageData(N, 0, 0);
  gc.putImageData(D, 0, 0);
  return { map: tex(cc, aniso), normalMap: tex(cn, aniso, false) };
}

export function seine(aniso) {
  const W = 512, H = 1024, [c, g] = canvas(W, H);
  const sky = g.createLinearGradient(0, 0, 0, H * 0.55);
  sky.addColorStop(0, '#8fb2d4');
  sky.addColorStop(1, '#e8eef0');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  const hz = H * 0.56;
  g.fillStyle = '#b8ab94';
  g.fillRect(0, hz - 70, W, 70);
  for (let x = 0; x < W; x += 22) { g.fillStyle = '#8f8471'; g.fillRect(x + 6, hz - 58, 8, 16); g.fillRect(x + 6, hz - 32, 8, 16); }
  g.fillStyle = '#7d8a90';
  g.fillRect(0, hz - 86, W, 16);
  g.fillStyle = '#c9bea8';
  g.fillRect(W * 0.38, hz - 150, W * 0.24, 80);
  g.beginPath();
  g.ellipse(W * 0.5, hz - 150, W * 0.1, 62, 0, Math.PI, 0);
  g.fillStyle = '#6f7f86';
  g.fill();
  g.fillRect(W * 0.49, hz - 232, W * 0.02, 22);
  const river = g.createLinearGradient(0, hz, 0, H);
  river.addColorStop(0, '#6d7f82');
  river.addColorStop(1, '#4d5a58');
  g.fillStyle = river;
  g.fillRect(0, hz, W, H - hz);
  g.fillStyle = 'rgba(230,235,235,0.25)';
  for (let i = 0; i < 60; i++) g.fillRect(hash(i, 1) * W, hz + 10 + hash(i, 2) * (H - hz - 300), 20 + hash(i, 3) * 40, 2);
  g.fillStyle = '#3c3a36';
  g.fillRect(0, hz + 40, W, 10);
  for (let x = 30; x < W; x += 90) g.fillRect(x, hz + 50, 6, 22);
  g.strokeStyle = '#1b1a18';
  g.lineWidth = 7;
  g.strokeRect(10, H - 300, W - 20, 230);
  g.lineWidth = 5;
  for (let x = 40; x < W - 20; x += 34) { g.beginPath(); g.moveTo(x, H - 300); g.lineTo(x, H - 70); g.stroke(); }
  for (const cx of [W * 0.25, W * 0.75]) { g.beginPath(); g.arc(cx, H - 185, 50, 0, Math.PI * 2); g.stroke(); }
  return tex(c, aniso);
}

export function photoRelief(url, aniso, strength = 3) {
  const map = new THREE.Texture(), normalMap = new THREE.Texture();
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = normalMap.anisotropy = aniso;
  new THREE.ImageLoader().load(url, (img) => {
    map.image = img;
    map.needsUpdate = true;
    const W = Math.min(512, img.width), H = Math.round((img.height * W) / img.width), [c, g] = canvas(W, H);
    g.filter = 'blur(1px)';
    g.drawImage(img, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, L = new Float32Array(W * H), out = g.createImageData(W, H);
    for (let i = 0; i < W * H; i++) L[i] = (0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / 255;
    const at = (i, j) => L[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const dx = (at(i + 1, j) - at(i - 1, j)) * strength, dy = (at(i, j - 1) - at(i, j + 1)) * strength, l = Math.hypot(dx, dy, 1), k = (j * W + i) * 4;
      out.data[k] = 127.5 * (1 - dx / l);
      out.data[k + 1] = 127.5 * (1 - dy / l);
      out.data[k + 2] = 255 / l;
      out.data[k + 3] = 255;
    }
    g.putImageData(out, 0, 0);
    normalMap.image = c;
    normalMap.needsUpdate = true;
  });
  return { map, normalMap };
}

export function courtFacade(aniso) {
  const W = 1024, H = 2048, sx = W / 10, sy = H / 24, [c, g] = canvas(W, H);
  const X = (m) => m * sx, Y = (m) => H - m * sy;
  const rect = (col, x0, y0, x1, y1) => { g.fillStyle = col; g.fillRect(X(x0), Y(y1), X(x1) - X(x0), Y(y0) - Y(y1)); };
  const vgrad = (y1, y0, a, b, x0 = 0, x1 = 10) => { const gr = g.createLinearGradient(0, Y(y1), 0, Y(y0)); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(X(x0), Y(y1), X(x1) - X(x0), Y(y0) - Y(y1)); };
  const shade = (y, d, a, x0 = 0, x1 = 10) => vgrad(y, y - d, `rgba(48,38,26,${a})`, 'rgba(48,38,26,0)', x0, x1);
  const lit = (y, a, x0 = 0, x1 = 10) => rect(`rgba(255,248,232,${a})`, x0, y - 0.03, x1, y);
  const axes = [2.5, 7.5], piers = [0, 5, 10];
  rect('#d5c7ac', 0, 0, 10, 24);
  rect('#c2b398', 0, 0, 10, 0.8);
  lit(0.8, 0.5);
  for (let y = 1.3; y < 7; y += 0.5) { rect('rgba(92,76,56,0.55)', 0, y - 0.035, 10, y); lit(y - 0.035, 0.3); }
  for (const a of axes) {
    g.beginPath();
    g.moveTo(X(a - 1.75), Y(0.8)); g.lineTo(X(a - 1.75), Y(4.6)); g.arc(X(a), Y(4.6), 1.75 * sx, Math.PI, 0); g.lineTo(X(a + 1.75), Y(0.8)); g.closePath();
    g.fillStyle = '#ddd1ba'; g.fill();
    g.strokeStyle = 'rgba(92,76,56,0.6)'; g.lineWidth = 2;
    for (let k = 0; k <= 12; k++) { const t = Math.PI + (k / 12) * Math.PI, ca = Math.cos(t), sa = Math.sin(t); g.beginPath(); g.moveTo(X(a) + ca * 1.3 * sx, Y(4.6) + sa * 1.3 * sx); g.lineTo(X(a) + ca * 1.75 * sx, Y(4.6) + sa * 1.75 * sx); g.stroke(); }
    rect('#e6dcc8', a - 0.25, 5.75, a + 0.25, 6.45);
    g.beginPath(); g.moveTo(X(a - 1.3), Y(0.8)); g.lineTo(X(a - 1.3), Y(4.6)); g.arc(X(a), Y(4.6), 1.3 * sx, Math.PI, 0); g.lineTo(X(a + 1.3), Y(0.8)); g.closePath();
    const gl = g.createLinearGradient(0, Y(5.9), 0, Y(0.8)); gl.addColorStop(0, '#4a5a68'); gl.addColorStop(0.45, '#2b3742'); gl.addColorStop(1, '#1b232b');
    g.fillStyle = gl; g.fill();
    g.save(); g.clip();
    g.strokeStyle = '#7d7566'; g.lineWidth = 0.08 * sx;
    for (const xx of [a - 1.18, a, a + 1.18]) { g.beginPath(); g.moveTo(X(xx), Y(0.8)); g.lineTo(X(xx), Y(6)); g.stroke(); }
    g.lineWidth = 0.06 * sx;
    for (const yy of [2.2, 3.4, 4.6]) { g.beginPath(); g.moveTo(X(a - 1.3), Y(yy)); g.lineTo(X(a + 1.3), Y(yy)); g.stroke(); }
    for (let k = 1; k < 6; k++) { const t = Math.PI + (k / 6) * Math.PI; g.beginPath(); g.moveTo(X(a), Y(4.6)); g.lineTo(X(a) + Math.cos(t) * 1.3 * sx, Y(4.6) + Math.sin(t) * 1.3 * sx); g.stroke(); }
    g.beginPath(); g.arc(X(a), Y(4.6), 0.45 * sx, Math.PI, 0); g.stroke();
    g.restore();
    shade(4.6 + 1.3, 0.6, 0.35, a - 1.3, a + 1.3);
  }
  rect('#e2d7c1', 0, 7, 10, 7.9);
  rect('#cfc1a6', 0, 7.25, 10, 7.55);
  lit(7.9, 0.6);
  shade(7, 0.45, 0.45);
  for (let x = 0.1; x < 10; x += 0.32) rect('rgba(70,58,42,0.45)', x, 7.62, x + 0.1, 7.78);
  for (const cx of piers) for (const o of [-0.42, 0.42]) {
    const p = cx + o;
    rect('#d0c2a7', p - 0.34, 7.9, p + 0.34, 8.35);
    rect('#ded3bd', p - 0.26, 8.35, p + 0.26, 13.7);
    rect('rgba(255,248,232,0.35)', p - 0.26, 8.35, p - 0.21, 13.7);
    rect('rgba(60,48,34,0.35)', p + 0.2, 8.35, p + 0.26, 13.7);
    for (let k = -2; k <= 2; k++) rect('rgba(90,76,56,0.4)', p + k * 0.085 - 0.012, 8.5, p + k * 0.085 + 0.012, 13.55);
    vgrad(14.5, 13.7, '#e6dcc8', '#cdbfa3', p - 0.36, p + 0.36);
    g.fillStyle = 'rgba(80,66,46,0.5)';
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) { g.beginPath(); g.ellipse(X(p + s * 0.18), Y(13.85 + k * 0.22), 0.08 * sx, 0.1 * sy, 0, 0, Math.PI * 2); g.fill(); }
  }
  for (const [i, a] of axes.entries()) {
    rect('#e4dac6', a - 1.15, 8.7, a + 1.15, 13.1);
    rect('rgba(60,48,34,0.5)', a - 0.92, 12.85, a + 0.92, 12.98);
    const gw = g.createLinearGradient(0, Y(12.95), 0, Y(8.85)); gw.addColorStop(0, '#506273'); gw.addColorStop(0.3, '#33424f'); gw.addColorStop(1, '#202a33');
    g.fillStyle = gw; g.fillRect(X(a - 0.9), Y(12.85), X(1.8), Y(8.85) - Y(12.85));
    rect('rgba(200,215,228,0.16)', a - 0.9, 10.6, a - 0.1, 12.85);
    for (const xx of [a - 0.9, a - 0.04, a + 0.82]) rect('#857c6c', xx, 8.85, xx + 0.08, 12.85);
    for (const yy of [9.8, 10.8, 11.8]) rect('#857c6c', a - 0.9, yy, a + 0.9, yy + 0.06);
    rect('#857c6c', a - 0.9, 12.2, a + 0.9, 12.28);
    shade(12.85, 0.35, 0.35, a - 0.9, a + 0.9);
    rect('#ddd1ba', a - 1.15, 7.95, a + 1.15, 8.7);
    rect('#e8dfcd', a - 1.2, 8.55, a + 1.2, 8.7);
    for (let x = a - 1.05; x < a + 1.05; x += 0.2) {
      rect('rgba(50,40,28,0.55)', x, 8.05, x + 0.06, 8.55);
      g.fillStyle = 'rgba(255,248,232,0.25)'; g.beginPath(); g.ellipse(X(x + 0.13), Y(8.25), 0.05 * sx, 0.12 * sy, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#e6dcc8';
    g.beginPath();
    if (i) { g.moveTo(X(a - 1.3), Y(13.2)); g.lineTo(X(a), Y(13.95)); g.lineTo(X(a + 1.3), Y(13.2)); }
    else { g.moveTo(X(a - 1.3), Y(13.2)); g.quadraticCurveTo(X(a), Y(14.15), X(a + 1.3), Y(13.2)); }
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(70,58,42,0.55)'; g.lineWidth = 3; g.stroke();
    rect('#e9e0ce', a - 1.3, 13.1, a + 1.3, 13.22);
    shade(13.1, 0.3, 0.4, a - 1.15, a + 1.15);
  }
  rect('#d9cdb5', 0, 14.5, 10, 15.5);
  rect('#e3d9c4', 0, 14.5, 10, 14.78);
  rect('#e6dcc8', 0, 15.2, 10, 15.5);
  lit(15.5, 0.6);
  shade(15.2, 0.12, 0.4);
  g.strokeStyle = 'rgba(96,80,58,0.55)'; g.lineWidth = 3;
  for (let x = 0; x < 10; x += 1.25) { g.beginPath(); g.moveTo(X(x + 0.1), Y(15.12)); g.quadraticCurveTo(X(x + 0.625), Y(14.72), X(x + 1.15), Y(15.12)); g.stroke(); }
  shade(14.5, 0.4, 0.4);
  for (const cx of piers) for (const o of [-0.42, 0.42]) {
    rect('#ddd2bc', cx + o - 0.26, 15.5, cx + o + 0.26, 19.2);
    rect('rgba(60,48,34,0.3)', cx + o + 0.2, 15.5, cx + o + 0.26, 19.2);
  }
  for (const a of axes) {
    rect('#e4dac6', a - 0.95, 16, a + 0.95, 18.4);
    rect('#2a3540', a - 0.75, 16.2, a + 0.75, 18.2);
    rect('rgba(200,215,228,0.14)', a - 0.75, 17.3, a, 18.2);
    rect('#857c6c', a - 0.04, 16.2, a + 0.04, 18.2);
    rect('#857c6c', a - 0.75, 17.2, a + 0.75, 17.26);
    shade(18.2, 0.25, 0.35, a - 0.75, a + 0.75);
    for (const s of [-1.55, 1.55]) { rect('rgba(70,58,42,0.35)', a + s - 0.35, 16.3, a + s + 0.35, 18.1); rect('#d7cbb2', a + s - 0.3, 16.35, a + s + 0.3, 18.05); }
  }
  rect('#e6dcc8', 0, 19.2, 10, 20.2);
  rect('#cbbd9f', 0, 19.2, 10, 19.32);
  for (let x = 0.05; x < 10; x += 0.25) rect('rgba(58,46,32,0.6)', x, 19.36, x + 0.1, 19.56);
  rect('#efe7d6', 0, 19.95, 10, 20.2);
  lit(20.2, 0.7);
  shade(19.2, 0.8, 0.5);
  vgrad(24, 21.05, '#7f8b95', '#56626c');
  for (let x = 0.2; x < 10; x += 0.42) rect('rgba(160,172,182,0.35)', x, 21.05, x + 0.04, 24);
  rect('#ddd1ba', 0, 20.2, 10, 21.05);
  rect('#e8dfcd', 0, 20.9, 10, 21.05);
  for (let x = 0.08; x < 10; x += 0.2) { rect('rgba(80,90,98,0.9)', x, 20.3, x + 0.07, 20.88); }
  for (const cx of piers) rect('#e0d5bf', cx - 0.7, 20.2, cx + 0.7, 21.15);
  for (const a of axes) {
    rect('#d3c6ab', a - 0.75, 21.05, a + 0.75, 22.9);
    g.fillStyle = '#e6dcc8'; g.beginPath(); g.moveTo(X(a - 0.9), Y(22.9)); g.lineTo(X(a), Y(23.6)); g.lineTo(X(a + 0.9), Y(22.9)); g.closePath(); g.fill();
    g.fillStyle = '#26303a'; g.beginPath(); g.ellipse(X(a), Y(22), 0.42 * sx, 0.5 * sy, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#857c6c'; g.lineWidth = 4; g.beginPath(); g.moveTo(X(a), Y(21.5)); g.lineTo(X(a), Y(22.5)); g.moveTo(X(a - 0.42), Y(22)); g.lineTo(X(a + 0.42), Y(22)); g.stroke();
    shade(22.9, 0.3, 0.35, a - 0.75, a + 0.75);
  }
  for (const a of axes) for (const [y0, y1, w] of [[8.7, 0.8, 1.1], [16, 15.5, 0.9]]) vgrad(y0, y1, 'rgba(70,60,46,0.16)', 'rgba(70,60,46,0)', a - w, a + w);
  vgrad(3, 0, 'rgba(90,80,64,0)', 'rgba(90,80,64,0.25)');
  const img = g.getImageData(0, 0, W, H), d = img.data;
  let s = 7;
  for (let i = 0; i < d.length; i += 4) {
    s = (s * 16807) % 2147483647;
    const n = ((s / 2147483647) - 0.5) * 12;
    d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.9;
  }
  g.putImageData(img, 0, 0);
  const t = tex(c, aniso);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function cloudSky() {
  const W = 1024, H = 256, [c, g] = canvas(W, H);
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#5a8bc2');
  gr.addColorStop(0.42, '#a6c3e0');
  gr.addColorStop(0.5, '#e4ebf0');
  gr.addColorStop(1, '#e4ebf0');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  let s = 11;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 70; k++) {
    const x = r() * W, y = 40 + r() * 80, w = 30 + r() * 90, h = w * (0.18 + r() * 0.12), a = 0.25 + r() * 0.35;
    for (const ox of [-W, 0, W]) {
      const rg = g.createRadialGradient(x + ox, y, 0, x + ox, y, w);
      rg.addColorStop(0, `rgba(255,255,255,${a})`);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg;
      g.save(); g.translate(x + ox, y); g.scale(1, h / w); g.translate(-(x + ox), -y);
      g.fillRect(x + ox - w, y - w, 2 * w, 2 * w);
      g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
