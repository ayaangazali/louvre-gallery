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

export function coffer(S, aniso) {
  const step = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  return relief(S, (u, v) => {
    const d = 2 * Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)), r = Math.hypot(u - 0.5, v - 0.5);
    const h = d > 0.86 ? 1 : d > 0.74 ? 0.55 + 0.45 * step(0.74, 0.86, d) : d > 0.68 ? 0.55 : d > 0.62 ? 0.15 + 0.4 * step(0.62, 0.68, d) : 0.15;
    const petals = 0.5 + 0.5 * Math.cos(8 * Math.atan2(v - 0.5, u - 0.5));
    return h + (r < 0.16 ? 0.35 * Math.cos(r / 0.16 * Math.PI / 2) * (0.6 + 0.4 * petals) : 0);
  }, S / 9, (h, flat) => 0.55 + 0.4 * h * flat + 0.08 * (1 - flat), aniso);
}

export function frieze(aniso) {
  const W = 512, H = 1024;
  const [c, g] = canvas(W, H);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#b99a66');
  bg.addColorStop(1, '#a8834e');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const gold = (y0, y1) => {
    const gr = g.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, '#f3d98f');
    gr.addColorStop(0.5, '#b98a3a');
    gr.addColorStop(1, '#6e4f1d');
    return gr;
  };
  const bandAt = (y, h) => {
    g.fillStyle = gold(y, y + h);
    g.fillRect(0, y, W, h);
    g.fillStyle = 'rgba(40,24,10,0.45)';
    g.fillRect(0, y + h, W, 3);
  };
  bandAt(H - 70, 56);
  bandAt(40, 26);
  g.fillStyle = '#7b2a1f';
  g.fillRect(0, H - 150, W, 70);
  for (let x = 0; x < W; x += 64) {
    g.fillStyle = gold(H - 145, H - 85);
    g.beginPath();
    g.moveTo(x + 32, H - 145);
    g.quadraticCurveTo(x + 58, H - 110, x + 32, H - 85);
    g.quadraticCurveTo(x + 6, H - 110, x + 32, H - 145);
    g.fill();
  }
  const cy = H * 0.5;
  g.lineWidth = 14;
  for (const s of [-1, 1]) {
    g.strokeStyle = 'rgba(50,30,12,0.4)';
    g.beginPath();
    g.ellipse(W / 2 + 4, cy + 4, 120, 170, 0, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = gold(cy - 170, cy + 170);
    g.beginPath();
    g.ellipse(W / 2, cy, 120, 170, 0, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(W / 2 + s * 140, cy);
    g.bezierCurveTo(W / 2 + s * 200, cy - 160, W / 2 + s * 250, cy + 60, W / 2 + s * 256, cy - 40);
    g.stroke();
    g.beginPath();
    g.moveTo(W / 2 + s * 140, cy + 60);
    g.bezierCurveTo(W / 2 + s * 190, cy + 200, W / 2 + s * 240, cy + 60, W / 2 + s * 256, cy + 140);
    g.stroke();
  }
  g.fillStyle = '#8e2a22';
  g.beginPath();
  g.ellipse(W / 2, cy, 104, 154, 0, 0, Math.PI * 2);
  g.fill();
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
