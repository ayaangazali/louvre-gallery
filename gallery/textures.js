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
  const rows = split(0.26, 0.55), courses = rows.map((y1, i) => ({ y0: i ? rows[i - 1] : 0, y1, cuts: split(0.35, 1.2, tile + 1) }));
  const H = new Float32Array(S * S), C = new Float32Array(S * S * 3);
  for (const [ci, cr] of courses.entries()) {
    const shift = rnd() * S, tone = cr.cuts.map(() => [0.93 + rnd() * 0.14, rnd()]);
    for (let y = Math.floor(cr.y0); y < Math.min(S, cr.y1); y++) {
      const dy = Math.min(y - cr.y0, cr.y1 - y);
      for (let x = 0; x < S; x++) {
        const xs = (x + shift) % S;
        let b = 0;
        while (cr.cuts[b] <= xs) b++;
        const dx = Math.min(xs - (b ? cr.cuts[b - 1] : 0), cr.cuts[b] - xs);
        const u = x / S, v = y / S, ero = 3 + 4 * (0.5 + 0.5 * Math.sin(u * Math.PI * 12 + v * Math.PI * 6 + ci));
        const e = Math.min(1, Math.max(0, (Math.min(dx, dy) - 1.5) / ero));
        const i = y * S + x, [tv, th] = tone[b];
        H[i] = e * e * (3 - 2 * e) * (0.9 + 0.2 * vnoise(x / 16, y / 16, S / 16) + 0.08 * vnoise(x / 4, y / 4, S / 4));
        const soot = Math.max(0, vnoise(x / 128 + ci, y / 128, S / 128)) * 0.35;
        const k = tv * (0.7 + 0.3 * H[i]) * (1 - soot) * (0.94 + 0.12 * vnoise(x / 8, y / 8, S / 8));
        C[i * 3] = 168 * k * (1 + 0.03 * (th - 0.5));
        C[i * 3 + 1] = 154 * k;
        C[i * 3 + 2] = 128 * k * (1 - 0.04 * (th - 0.5));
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
