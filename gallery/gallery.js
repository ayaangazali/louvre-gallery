import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROOMS, DOORS, START, EYE, RAMPS, PLATFORMS, LIFTS, DECOR, HALL, LEVELS, DETAILS, COURT } from './layout.js';
import { makeFeatures, sign, ESC_V, jewel, grow } from './features.js';
import * as T from './textures.js';

const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);
const touch = matchMedia('(pointer: coarse)').matches;
const $ = (s) => document.querySelector(s);
const clamp = THREE.MathUtils.clamp;
const ss = THREE.MathUtils.smoothstep;
const norm = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

THREE.ShaderChunk.normal_fragment_maps += `
#ifdef STANDARD
vec3 nDx = dFdx(normal), nDy = dFdy(normal);
roughnessFactor = sqrt(min(1.0, roughnessFactor * roughnessFactor + min(0.5 * (dot(nDx, nDx) + dot(nDy, nDy)), 0.18)));
#endif`;

const renderer = new THREE.WebGLRenderer({ antialias: touch, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = touch ? 1 : 0.92;
renderer.shadowMap.enabled = !touch;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.debug.checkShaderErrors = location.hostname === '127.0.0.1';
document.body.prepend(renderer.domElement);
const ANISO = renderer.capabilities.getMaxAnisotropy();
if (!touch) (await import('three/addons/lights/RectAreaLightUniformsLib.js')).RectAreaLightUniformsLib.init();

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0e0d0c');
scene.environmentIntensity = 0.45;
scene.add(new THREE.HemisphereLight(0xfff6ea, 0xa08c74, touch ? 1.1 : 0.55));

const camera = new THREE.PerspectiveCamera(touch ? 68 : 60, innerWidth / innerHeight, 0.03, 400);
let composer = null, aoPass = null;
const qual = { ao: renderer.getPixelRatio() >= 1.75 ? 0.5 : 1, tier: location.hash.includes('hq') ? 3 : 0, t: -2, n: 0, slow: 0, bad: 0 };
if (!touch) {
  const w = innerWidth * renderer.getPixelRatio(), h = innerHeight * renderer.getPixelRatio();
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(w, h) }));
  composer.addPass(new RenderPass(scene, camera));
  const ao = (aoPass = new GTAOPass(scene, camera, innerWidth, innerHeight));
  ao.setGBuffer(composer.readBuffer.depthTexture);
  ao.normalRenderTarget.dispose();
  const aoSize = ao.setSize.bind(ao);
  ao.setSize = (w, h) => aoSize(w * qual.ao, h * qual.ao);
  ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1, thickness: 2.5, scale: 1.2, samples: 16 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  ao.blendIntensity = 1;
  composer.addPass(ao);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.22, 0.55, 0.95));
  composer.addPass(new OutputPass());
  composer.setSize(innerWidth, innerHeight);
}
function degrade() {
  const pr = renderer.getPixelRatio(), floor = !touch && devicePixelRatio >= 2 ? 1.5 : 1;
  if (aoPass && qual.ao > 0.5) qual.ao = 0.5;
  else if (aoPass?.enabled && !qual.fade) qual.fade = true;
  else if (pr > floor) {
    renderer.setPixelRatio(Math.max(floor, pr - 0.25));
    composer?.setPixelRatio(renderer.getPixelRatio());
  }
  else qual.tier = 3;
  renderer.setSize(innerWidth, innerHeight);
  composer?.setSize(innerWidth, innerHeight);
}
const settle = () => Object.assign(qual, { t: -1, n: 0, slow: 0 });
document.addEventListener('visibilitychange', settle);
const tanHalf = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));

const texLoader = new THREE.TextureLoader();
const loadTex = (url) => new Promise((ok, fail) => texLoader.load(url, (t) => {
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = ANISO;
  ok(t);
}, undefined, fail));
const bmpLoader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
const loadHi = (url) => bmpLoader.loadAsync(url).then((b) => {
  const t = new THREE.Texture(b);
  Object.assign(t, { flipY: false, colorSpace: THREE.SRGBColorSpace, anisotropy: ANISO, needsUpdate: true });
  return t;
});
const BLANK = Object.assign(new THREE.DataTexture(new Uint8Array([58, 52, 46, 255]), 1, 1), { colorSpace: THREE.SRGBColorSpace, needsUpdate: true });
const loLoad = (a) => (a.ready ??= loadHi(`art/${a.slug}-1k.jpg`).then((t) => {
  a.lo = t;
  for (const it of items) if (it.a === a) { it.lo = t; if (!it.hi) it.mat.map = t; }
  cold.push(t);
}, () => {}));

const P = {};
const M = {};
const glowTex = T.glow();

async function loadSurfaces() {
  const [sets, env] = await Promise.all([fetch('pbr/pbr.json').then((r) => r.json()), fetch('env/env.json').then((r) => r.json())]);
  const sfx = touch ? '_1k' : '';
  const tex = (file, tile, srgb) => loadHi(`pbr/${file}`).then((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.setScalar(1 / tile);
    if (!srgb) t.colorSpace = THREE.NoColorSpace;
    return t;
  });
  P.env = new HDRLoader().loadAsync(env.files[env.default][touch ? '1k' : '2k']).then((hdr) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromEquirectangular(hdr).texture;
    hdr.dispose();
    pm.dispose();
  });
  await Promise.all([
    ...Object.entries(sets).filter(([k]) => !k.startsWith('_')).map(async ([k, s]) => {
      const [map, normalMap, arm] = await Promise.all([s.files[`color${sfx}`] && tex(s.files[`color${sfx}`], s.tile_m, true), tex(s.files[`normal${sfx}`], s.tile_m), tex(s.files[`arm${sfx}`], s.tile_m)]);
      P[k] = { map, normalMap, aoMap: arm, roughnessMap: arm, metalnessMap: arm };
    }),
  ]);
  const cof = T.coffer(touch ? 256 : 1024, ANISO), cofP = T.coffer(touch ? 256 : 1024, ANISO, true), med = T.medieval(touch ? 512 : 1024, ANISO);
  const rep = (t, x, y = x) => Object.assign(t.clone(), { repeat: new THREE.Vector2(1 / x, 1 / y) });
  const cofMat = (color, x, y, o = {}) => new THREE.MeshStandardMaterial({ map: rep(cof.map, x, y), normalMap: rep(cof.normalMap, x, y), color, roughness: 0.88, emissive: '#1a1814', ...o });
  const skyTex = T.skyPanel(ANISO), graniteTex = T.granite(touch ? 512 : 1024, ANISO);
  const pbr =(k, o = {}) => new THREE.MeshStandardMaterial({ ...P[k], roughness: 1, metalness: 1, ...o });
  Object.assign(M, {
    parquet: Object.assign(pbr('parquet', { color: '#e4dbd0', roughness: 1, metalness: 0 }), { onBeforeCompile: parquetShader }),
    marble: pbr('stone_floor', { color: '#f4f3f6', metalness: 0, roughness: 3, envMapIntensity: 0.5, normalScale: new THREE.Vector2(0.6, 0.6) }),
    lime: Object.assign(pbr('marble_white', { color: '#efe6d6', metalness: 0 }), { onBeforeCompile: slabShader }),
    steel: new THREE.MeshStandardMaterial({ color: '#8a8c8e', roughness: 0.32, metalness: 0.9 }),
    deskWood: new THREE.MeshStandardMaterial({ color: '#cfc3b0', roughness: 0.55 }),
    pyramidGlass: new THREE.MeshStandardMaterial({ color: '#d2dee6', transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0.85, envMapIntensity: 1.2, side: THREE.DoubleSide, depthWrite: false }),
    stone: Object.assign(pbr('ashlar', { color: new THREE.Color('#fff9f0').multiplyScalar(1.15), metalness: 0 }), { onBeforeCompile: breakTile }),
    trim: pbr('stucco', { color: '#f4eee4', metalness: 0, normalScale: new THREE.Vector2(0.6, 0.6) }),
    ceiling: pbr('stucco', { color: '#efe8dc', metalness: 0, emissive: '#2a2722', normalScale: new THREE.Vector2(0.6, 0.6) }),
    well: pbr('stucco', { color: '#b3ada2', metalness: 0, emissive: '#1c1a17', envMapIntensity: 0.6 }),
    vault: cofMat('#ece5d8', 1.6),
    vaultStone: cofMat('#f3e9d6', 1.6, 1.6, { emissive: '#4a4337' }),
    stucco: cofMat('#ebe4d8', 3.2, 2.83),
    panel: cofMat('#f0e7d6', 2.2),
    flatCeil: cofMat('#ece4d6', 1.5, 1.5, { emissive: '#6a6256' }),
    cove: new THREE.MeshStandardMaterial({ map: Object.assign(T.frieze(ANISO), { repeat: new THREE.Vector2(1 / 2.4, 1 / 3.3) }), roughness: 0.62, metalness: 0.12, emissive: '#1c140a' }),
    coves: Object.fromEntries(Object.keys(T.FRIEZE).map((k) => [k, new THREE.MeshStandardMaterial({ map: Object.assign(T.frieze(ANISO, k), { repeat: new THREE.Vector2(1 / T.FRIEZE[k].tile, 1 / 3.3) }), roughness: 0.75, metalness: 0, emissive: '#1c140a' })])),
    gold: pbr('gold', { color: '#fff1d6', envMapIntensity: 1.1, side: THREE.DoubleSide }),
    gilt: new THREE.MeshStandardMaterial({ color: '#d9b56b', metalness: 1, roughness: 0.34, envMapIntensity: 1.3 }),
    plinth: pbr('marble_white', { color: '#d9d3c9' }),
    column: pbr('marble_white', { color: '#eeeae2', roughness: 0.6 }),
    greyMarble: triplanar(new THREE.MeshPhysicalMaterial({ color: '#a8a49e', roughness: 0.4, clearcoat: 0.15, clearcoatRoughness: 0.35 }), P.marble_white.map, 0.9, 2.6),
    lartos: triplanar(new THREE.MeshPhysicalMaterial({ color: '#c9c6c1', roughness: 0.42, emissive: '#22211e' }), P.marble_white.map, 0.9),
    ashlarVault: pbr('ashlar', { color: '#fff9f0', metalness: 0, emissiveMap: P.ashlar.map, emissive: '#8f8676' }),
    redMarble: triplanar(new THREE.MeshPhysicalMaterial({ color: '#a2463a', roughness: 0.4, clearcoat: 0.2, clearcoatRoughness: 0.35 }), P.marble_white.map, 0.7, 3.2),
    window: new THREE.MeshBasicMaterial({ map: skyTex, color: '#e4e9ee' }),
    mullion: new THREE.MeshStandardMaterial({ color: '#4a4640', roughness: 0.5, metalness: 0.4 }),
    base: pbr('darkwood', { metalness: 0, roughness: 1.8 }),
    leather: new THREE.MeshPhysicalMaterial({ color: '#2c231e', roughness: 0.55, sheen: 0.6, sheenColor: '#8c7966', sheenRoughness: 0.55, clearcoat: 0.15, clearcoatRoughness: 0.6 }),
    contact: new THREE.MeshBasicMaterial({ map: glowTex, color: '#000000', transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    glass: new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.07, roughness: 0.02, metalness: 0.2, depthWrite: false }),
    caseGlass: new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.1, roughness: 0.02, metalness: 0.3, depthWrite: false, envMapIntensity: 2.5 }),
    paving: pbr('ashlar', { color: '#a39784', metalness: 0 }),
    rubble: Object.assign(new THREE.MeshStandardMaterial({ map: rep(med.map, 4), normalMap: rep(med.normalMap, 4), roughness: 0.92, normalScale: new THREE.Vector2(1.6, 1.6) }), { onBeforeCompile: breakTile }),
    earth: new THREE.MeshStandardMaterial({ color: '#cbc1ae', roughness: 0.8 }),
    deck: pbr('darkwood', { color: '#f0c896', metalness: 0, roughness: 1.3 }),
    peiStone: pbr('ashlar', { color: '#f3e2c2', metalness: 0, normalScale: new THREE.Vector2(0.9, 0.9) }),
    peiCeil: new THREE.MeshStandardMaterial({ map: rep(cofP.map, 1.5), normalMap: rep(cofP.normalMap, 1.5), color: '#e2d8c5', roughness: 0.9, emissive: '#5e574c' }),
    vaultGilt: cofMat('#c9a256', 1.6, 1.6, { metalness: 0.55, roughness: 0.4, emissive: '#2a1d0a' }),
    gildRelief: new THREE.MeshStandardMaterial({ ...T.gilding(touch ? 256 : 512, ANISO), color: '#e6c47c', metalness: 1, roughness: 0.42, envMapIntensity: 1.2, emissive: '#2a1d0a', normalScale: new THREE.Vector2(1.3, 1.3) }),
    alabaster: triplanar(new THREE.MeshPhysicalMaterial({ color: '#d3c9b6', roughness: 0.72 }), P.marble_white.map, 1.4),
    basalt: triplanar(new THREE.MeshPhysicalMaterial({ color: '#2b2a28', roughness: 0.45, clearcoat: 0.2 }), P.marble_white.map, 1.4),
    diorite: triplanar(new THREE.MeshPhysicalMaterial({ color: '#3b3c3d', roughness: 0.28, clearcoat: 0.4 }), P.marble_white.map, 1.4),
    painted: triplanar(new THREE.MeshPhysicalMaterial({ color: '#9c7658', roughness: 0.66 }), P.marble_white.map, 1.4),
    paintedVC: triplanar(new THREE.MeshPhysicalMaterial({ roughness: 0.62, vertexColors: true }), P.marble_white.map, 1.4),
    granite: triplanar(new THREE.MeshPhysicalMaterial({ roughness: 0.36, clearcoat: 0.15, clearcoatRoughness: 0.3 }), graniteTex, 1 / 1.1),
    graniteSoft: triplanar(new THREE.MeshPhysicalMaterial({ color: '#a2a2b0', roughness: 0.55, clearcoat: 0.08, clearcoatRoughness: 0.45 }), graniteTex, 1 / 1.1, 0.38),
    marbleStatue: triplanar(new THREE.MeshPhysicalMaterial({ color: '#cbc3b6', roughness: 0.48, sheen: 0.5, sheenColor: '#ffe9d2', sheenRoughness: 0.4 }), P.marble_white.map, 1.4),
    hidden: new THREE.MeshBasicMaterial(),
  });
  M.wall = (r, k = 1) => pbr(r.wallPbr ?? (r.gilt ? 'damask' : 'paint'), { color: new THREE.Color(r.wall).multiplyScalar(k), metalness: r.gilt && !r.wallPbr ? 0.12 : 0, ...(r.gilt || r.wallPbr ? {} : { map: null }) });
}

const GLSL_HASH = 'float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n';

function parquetShader(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL_HASH}`)
    .replace('#include <map_fragment>', `#include <map_fragment>
vec2 pm = vMapUv * 3.4;
float wave = 0.5 + 0.25 * sin(pm.x * 0.53 + pm.y * 0.21) + 0.25 * sin(pm.y * 0.37 - pm.x * 0.19 + 1.7);
float wear = 0.0;
#ifdef USE_LIGHTMAP
vec2 lu = abs(vLightMapUv - 0.5);
wear = 1.0 - smoothstep(0.05, 0.28, min(lu.x, lu.y));
#endif
diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), diffuseColor.rgb, 0.68 - 0.12 * wear) * (0.93 + 0.12 * wave + 0.06 * wear);`)
    .replace('#include <roughnessmap_fragment>', THREE.ShaderChunk.roughnessmap_fragment
      .replace('roughnessFactor *= texelRoughness.g;', 'roughnessFactor = mix(0.45, 0.65, smoothstep(0.02, 0.3, texelRoughness.g)) + 0.08 * (1.0 - wave) + 0.1 * wear;'));
}

function slabShader(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL_HASH}`)
    .replace('#include <map_fragment>', `vec2 cell = floor(vec2(vMapUv.x / 1.6, vMapUv.y / 0.8 + floor(vMapUv.x / 1.6) * 0.5)), f = fract(vec2(vMapUv.x / 1.6, vMapUv.y / 0.8 + floor(vMapUv.x / 1.6) * 0.5));
float h1 = hh(cell), h2 = hh(cell + 9.1);
vec4 sampledDiffuseColor = textureGrad(map, f * vec2(1.6, 0.8) * 0.6 + vec2(h1, h2) * 7.0, dFdx(vMapUv) * 0.6, dFdy(vMapUv) * 0.6);
float edge = min(min(f.x, 1.0 - f.x) * 1.6, min(f.y, 1.0 - f.y) * 0.8);
float gw = fwidth(edge), grout = smoothstep(0.0035 - gw, 0.0035 + gw, edge);
diffuseColor.rgb *= mix(vec3(0.93, 0.9, 0.84), sampledDiffuseColor.rgb, 0.35) * (0.94 + 0.08 * h2) * mix(0.62, 1.0, grout);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.8, 0.42 + 0.1 * h1, grout);');
}

function breakTile(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nfloat btH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat btN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(btH(i), btH(i + vec2(1.0, 0.0)), f.x), mix(btH(i + vec2(0.0, 1.0)), btH(i + vec2(1.0)), f.x), f.y); }')
    .replace('#include <uv_pars_fragment>', '#include <uv_pars_fragment>\nvec2 btUv, btDx, btDy;\nvoid btInit() { float h = btH(vec2(floor(vMapUv.y), 5.3)); vec2 m = vec2(h > 0.5 ? -1.0 : 1.0, 1.0); btUv = vec2(m.x * vMapUv.x + h * 7.31, vMapUv.y); btDx = m * dFdx(vMapUv); btDy = m * dFdy(vMapUv); }\n#define vMapUv btUv\n#define vNormalMapUv btUv\n#define vAoMapUv btUv\n#define vRoughnessMapUv btUv\n#define vMetalnessMapUv btUv')
    .replace('void main() {', 'void main() {\nbtInit();')
    .replace('#include <normalmap_pars_fragment>', THREE.ShaderChunk.normalmap_pars_fragment.replace('dFdx( uv.st )', 'btDx').replace('dFdy( uv.st )', 'btDy'))
    .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )', 'textureGrad( normalMap, vNormalMapUv, btDx, btDy )'))
    .replace('#include <roughnessmap_fragment>', THREE.ShaderChunk.roughnessmap_fragment.replace('texture2D( roughnessMap, vRoughnessMapUv )', 'textureGrad( roughnessMap, vRoughnessMapUv, btDx, btDy )'))
    .replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'textureGrad( map, vMapUv, btDx, btDy )') + '\ndiffuseColor.rgb *= 0.9 + 0.2 * (0.6 * btN(vMapUv * 1.37) + 0.4 * btN(vMapUv * 3.71 + 7.3));');
}
function triplanar(mat, map, scale, k = 1) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { triMap: { value: map }, triS: { value: scale }, triK: { value: k } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTriP;\nvarying vec3 vTriN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTriP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTriN = mat3(modelMatrix) * normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D triMap;\nuniform float triS, triK;\nvarying vec3 vTriP;\nvarying vec3 vTriN;')
      .replace('#include <map_fragment>', `vec3 tw = pow(abs(normalize(vTriN)), vec3(2.0));
tw /= tw.x + tw.y + tw.z;
vec3 tp = vTriP * triS;
diffuseColor.rgb *= pow(texture2D(triMap, tp.zy).rgb * tw.x + texture2D(triMap, tp.xz).rgb * tw.y + texture2D(triMap, tp.xy).rgb * tw.z, vec3(triK));`);
  };
  return mat;
}

const pickables = [];
const obstacles = [];
const items = [];
const world = new THREE.Group();
scene.add(world);
let parent = world, curY = 0;
for (const o of [...ROOMS, ...DOORS]) o.y ??= 0;

function uvScale(geo, sx, sy) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
  return geo;
}

function boxM(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const s = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * s[i >> 2][0], uv.getY(i) * s[i >> 2][1]);
  return g;
}

function flip(g) {
  const ix = g.index.array, n = g.attributes.normal;
  for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

function add(geo, mat, x, y, z, rotY = 0, pick = false) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  m.receiveShadow = true;
  parent.add(m);
  if (pick) pickables.push(m);
  return m;
}

function band(rc, prof, mat) {
  const pos = [], uv = [], idx = [];
  const corner = (k, i) => [[rc.x0 + i, rc.z0 - i], [rc.x0 + i, rc.z1 + i], [rc.x1 - i, rc.z1 + i], [rc.x1 - i, rc.z0 - i]][k];
  for (let s = 0; s < 4; s++) {
    const base = pos.length / 3;
    let v = 0;
    prof.forEach(([i, y], j) => {
      if (j) v += Math.hypot(i - prof[j - 1][0], y - prof[j - 1][1]);
      const [ax, az] = corner(s, i), [bx, bz] = corner((s + 1) % 4, i);
      pos.push(ax, y, az, bx, y, bz);
      uv.push(0, v, Math.hypot(bx - ax, bz - az), v);
    });
    for (let j = 0; j < prof.length - 1; j++) {
      const a = base + j * 2, b = a + 1, c = a + 2, e = a + 3;
      idx.push(a, b, e, a, e, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return add(g, mat, 0, 0, 0);
}

const CORNICE = [[0, -0.95], [0.04, -0.93], [0.04, -0.8], [0.1, -0.76], [0.12, -0.62], [0.2, -0.58], [0.2, -0.48], [0.34, -0.3], [0.46, -0.24], [0.5, -0.16], [0.5, 0], [0.42, 0]];
const COFFER = [[-1.1, 0], [-1.1, -0.14], [-0.85, -0.22], [-0.25, -0.22], [-0.12, -0.34], [0, -0.34], [0, 0]];

const tint = (r) => {
  const c = new THREE.Color(r.wall);
  c.multiplyScalar(1 / Math.max(c.r, c.g, c.b, 0.01));
  return new THREE.Color(1, 0.96, 0.9).lerp(c, 0.3);
};
const LM = touch ? 1.5 : 0.9;
const WLM = touch ? 2.2 : 0.9;

function skylight(r, cx, cz, y) {
  const s = r.sky;
  const g = uvScale(new THREE.PlaneGeometry(s.w, s.l, 24, Math.ceil(s.l / 2)), s.w, s.l);
  const uv = g.attributes.uv, col = [];
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i) / s.w, v = uv.getY(i) / s.l;
    const k = 0.8 + 0.3 * ss(Math.min(u, 1 - u), 0, 0.4) * (0.85 + 0.15 * ss(Math.min(v, 1 - v), 0, 0.2));
    col.push(k * 0.98, k, k * 1.02);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const P = s.grid * Math.max(1, Math.round(6 / s.grid)), mh = r.plain ? 0.12 : 0.24, mt = r.plain ? 0.05 : 0.09;
  const mm = r.plain ? (M.laylight ??= new THREE.MeshStandardMaterial({ color: '#e9e6df', roughness: 0.6 })) : M.mullion, bars = [];
  add(g.rotateX(Math.PI / 2), new THREE.MeshBasicMaterial(r.plain ? { color: '#f3f2ee', vertexColors: true } : { map: T.skyGlass(s.w, P, s.grid, ANISO), vertexColors: true }), cx, y, cz);
  for (let z = cz + s.l / 2 - s.grid; z > cz - s.l / 2 + 0.2; z -= s.grid) bars.push(new THREE.BoxGeometry(s.w, mh, mt).translate(cx, y - mh / 2, z));
  for (let x = cx - s.w / 2 + s.grid; x < cx + s.w / 2 - 0.2; x += s.grid) bars.push(new THREE.BoxGeometry(mt, mh, s.l).translate(x, y - mh / 2, cz));
  add(mergeGeometries(bars), mm, 0, 0, 0);
  if (touch) return;
  const l = new THREE.RectAreaLight(0xfff8ee, (r.floor === 'lime' ? 0.8 : 4.2) * Math.min(1, 220 / (s.w * s.l)), s.w, s.l);
  l.position.set(cx, y - 0.1, cz);
  l.rotation.x = -Math.PI / 2;
  parent.add(l);
}

function vault(r, mat) {
  const w = r.x1 - r.x0, L = r.z0 - r.z1, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, rise = r.vault;
  const R = (w * w / 4 + rise * rise) / (2 * rise), cy = r.h + rise - R, oy = cy - r.h;
  const a0 = Math.asin(w / 2 / R), a1 = r.sky ? Math.asin(r.sky.w / 2 / R) : 0;
  const pieces = r.sky ? [[-a0, a0 - a1], [a1, a0 - a1]] : [[-a0, 2 * a0]], sl = r.sky ? Math.min(r.sky.l, L) : L, el = (L - sl) / 2;
  for (const [t0, tl] of pieces) add(flip(uvScale(new THREE.CylinderGeometry(R, R, L, 64, 1, true, t0, tl), R * tl, L).rotateX(-Math.PI / 2)), mat, cx, cy, cz);
  if (el > 0.01) for (const s of [-1, 1]) add(flip(uvScale(new THREE.CylinderGeometry(R, R, el, 24, 1, true, -a1, 2 * a1), R * 2 * a1, el).rotateX(-Math.PI / 2)), mat, cx, cy, cz + s * (sl + el) / 2);
  const lun = new THREE.Shape();
  lun.moveTo(-w / 2, 0);
  lun.absarc(0, oy, R, Math.PI / 2 + a0, Math.PI / 2 - a0, true);
  lun.lineTo(-w / 2, 0);
  for (const [z, ry] of [[r.z1, 0], [r.z0, Math.PI]]) add(new THREE.ShapeGeometry(lun, 32), r.stone ? M.stone : M.ceiling, cx, r.h, z, ry);
  const rib = new THREE.Shape();
  rib.absarc(0, oy, R, Math.PI / 2 + a0, Math.PI / 2 - a0, true);
  rib.absarc(0, oy, R - 0.32, Math.PI / 2 - a0, Math.PI / 2 + a0, false);
  const ribGeo = new THREE.ExtrudeGeometry(rib, { depth: 0.8, bevelEnabled: false, curveSegments: 48 }).translate(0, 0, -0.4);
  const ribMat = r.stone ? M.stone : r.gilt ? M.gilt : M.trim;
  for (const z of [r.z0 - 0.48, ...r.bays.filter((z) => sl >= L || Math.abs(z - cz) > sl / 2), r.z1 + 0.48]) add(ribGeo, ribMat, cx, r.h, z);
  if (!r.sky) return;
  const ye = cy + R * Math.cos(a1), lh = Math.max(0.9, R - R * Math.cos(a1) + 0.15), gr = (t) => Object.assign(t.clone(), { repeat: new THREE.Vector2(1 / 0.9, 1 / lh) }), wm = r.gilt ? Object.assign(M.gildRelief.clone(), { map: gr(M.gildRelief.map), normalMap: gr(M.gildRelief.normalMap) }) : M.well;
  for (const s of [-1, 1]) add(uvScale(new THREE.PlaneGeometry(sl, lh), sl, lh), wm, cx + s * r.sky.w / 2, ye + lh / 2, cz, -s * Math.PI / 2);
  for (const [z, ry] of [[cz - sl / 2, 0], [cz + sl / 2, Math.PI]]) add(uvScale(new THREE.PlaneGeometry(r.sky.w, lh + 0.5), r.sky.w, lh + 0.5), wm, cx, ye + lh / 2 - 0.2, z, ry);
  const a = r.sky.art && find(r.sky.art);
  if (!a) return skylight(r, cx, cz, ye + lh);
  a.used = true;
  painting(a, r, new V3(cx, ye + lh - 0.04, cz), new V3(0, -1, 0), 0);
}

function shell(r) {
  const w = r.x1 - r.x0, l = r.z0 - r.z1, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
  if (r.glass) r.sky = { w: w - 0.84, l: l - 0.84, grid: r.glass.grid };
  const fg = new THREE.PlaneGeometry(w, l);
  fg.setAttribute('uv1', fg.attributes.uv.clone());
  uvScale(fg, w, l).rotateX(-Math.PI / 2);
  const fx = r.sky ? r.sky.w / w / 2 : 0.5, fz = r.sky ? r.sky.l / l / 2 : 0.5;
  const floorLight = r.windows
    ? (u, v) => (0.55 + 0.45 * ss(Math.abs(u - 0.5), 0.05, 0.5)) * (0.75 + 0.25 * ss(Math.min(v, 1 - v), 0, 0.15))
    : (u, v) => (0.22 + 0.78 * (1 - ss(Math.abs(u - 0.5), fx - 0.05, fx + 0.34)) * (1 - ss(Math.abs(v - 0.5), fz - 0.05, fz + 0.24))) * (0.8 + 0.2 * ss(Math.min(u, 1 - u, v, 1 - v), 0, 0.08));
  const floor = M[r.floor].clone();
  Object.assign(floor, { lightMap: T.light(tint(r), floorLight, 0.06), lightMapIntensity: r.pyramid ? LM * 0.55 : LM });
  floor.onBeforeCompile = M[r.floor].onBeforeCompile;
  add(fg, floor, cx, 0, cz, 0, true).userData.floor = true;
  if (r.border) {
    const b = [], strip = (x, z, sw, sd) => b.push(boxM(sw, 0.004, sd).translate(x, 0.002, z));
    for (const [o, wd] of [[0.3, 0.35], [0.85, 0.08]]) {
      const m = o + wd / 2;
      for (const s of [-1, 1]) {
        strip(cx, s > 0 ? r.z0 - m : r.z1 + m, w - 2 * o, wd);
        strip(s > 0 ? r.x0 + m : r.x1 - m, cz, wd, l - 2 * o - 2 * wd);
      }
    }
    for (const z of r.bays ?? []) strip(cx, z, w - 1.3, 0.25);
    add(mergeGeometries(b), M[r.border], 0, 0, 0);
  }
  const top = (p) => p.map(([i, y]) => [i, r.h + y]);
  if (r.keep || r.modern) band(r, top([[0.006, r.modern ? -0.05 : -0.12], [0.006, 0]]), (M.gap ??= new THREE.MeshStandardMaterial({ color: '#1c1a18', roughness: 1 })));
  else band(r, top(CORNICE), r.frieze ? M.trim : r.gilt ? M.gilt : r.stone ? M.stone : M.trim);
  if (r.frieze) for (const [i, y] of [[0.135, -0.62], [0.35, -0.3], [0.515, -0.03]]) band(r, top([[i, y - 0.025], [i, y + 0.025]]), M.gilt);
  if (r.vault) return vault(r, r.vaultMat ? M[r.vaultMat] : r.stone ? M.vaultStone : M.vault);
  if (r.flat || r.pyramid) return flatCeiling(r);
  if (r.glass) return glassRoof(r, cx, cz);
  const rc = r.cove, yc = r.h + rc;
  const cove = [];
  for (let k = 0; k <= 10; k++) {
    const t = (k / 10) * Math.PI / 2;
    cove.push([0.42 + rc - rc * Math.cos(t), r.h + rc * Math.sin(t)]);
  }
  band(r, cove, r.gilt ? M.coves[r.frieze] ?? M.cove : r.plain ? M.trim : M.stucco);
  if (r.gilt) band({ x0: r.x0 + 0.42 + rc, x1: r.x1 - 0.42 - rc, z0: r.z0 - 0.42 - rc, z1: r.z1 + 0.42 + rc }, [[-0.3, yc], [-0.3, yc - 0.1], [0, yc - 0.1], [0, yc]], M.gilt);
  const s = r.sky, hx0 = cx - s.w / 2, hx1 = cx + s.w / 2, hz0 = cz + s.l / 2, hz1 = cz - s.l / 2;
  const ceil = (xa, xb, za, zb) => add(uvScale(new THREE.PlaneGeometry(xb - xa, za - zb), xb - xa, za - zb).rotateX(Math.PI / 2), r.plain ? M.trim : M.panel, (xa + xb) / 2, yc, (za + zb) / 2);
  ceil(r.x0, hx0, r.z0, r.z1);
  ceil(hx1, r.x1, r.z0, r.z1);
  ceil(hx0, hx1, r.z0, hz0);
  ceil(hx0, hx1, hz1, r.z1);
  const sr = { x0: hx0, x1: hx1, z0: hz0, z1: hz1 };
  if (!r.plain) band(sr, COFFER.map(([i, y]) => [i, yc + y]), r.gilt ? M.gilt : M.trim);
  band(sr, [[0, yc], [0, yc + 1.3]], r.plain ? M.trim : M.well);
  const a = s.art && find(s.art);
  if (!a) return skylight(r, cx, cz, yc + 1.3);
  a.used = true;
  painting(a, r, new V3(cx, yc + 1.26, cz), new V3(0, -1, 0), 0);
}

function glassRoof(r, cx, cz) {
  const s = r.sky, y = r.h + 0.6, beams = [], fins = [];
  band(r, [[0.42, r.h], [0.42, y]], M.well);
  skylight(r, cx, cz, y);
  for (let x = cx - s.w / 2 + 2.25; x < cx + s.w / 2 - 1; x += 4.5) beams.push(new THREE.BoxGeometry(0.25, 0.6, s.l).translate(x, y - 0.54, cz));
  for (const z of [cz - s.l / 2 + 0.12, cz + s.l / 2 - 0.12]) beams.push(new THREE.BoxGeometry(s.w, 0.5, 0.24).translate(cx, y - 0.49, z));
  add(mergeGeometries(beams), M.mullion, 0, 0, 0);
  if (!r.glass.louvres) return;
  for (let z = cz - s.l / 2 + 0.3; z < cz + s.l / 2 - 0.2; z += 0.6) fins.push(new THREE.BoxGeometry(s.w - 0.5, 0.3, 0.025).translate(cx, y - 1.0, z));
  add(mergeGeometries(fins), new THREE.MeshStandardMaterial({ color: '#d9dcdf', metalness: 0.35, roughness: 0.45 }), 0, 0, 0);
}

function lamps(pts, rad, y) {
  const disc = new THREE.CircleGeometry(rad, 20).rotateX(Math.PI / 2), o = new THREE.Object3D();
  for (const [geo, mat, dy] of [[disc, M.lamp ??= new THREE.MeshBasicMaterial({ color: '#fff1d8' }), 0.004], [new THREE.RingGeometry(rad, rad * 1.6, 20).rotateX(Math.PI / 2), M.mullion, 0.003]]) {
    const im = new THREE.InstancedMesh(geo, mat, pts.length);
    pts.forEach(([x, z], i) => { o.position.set(x, y - dy, z); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    parent.add(im);
  }
}

function flatCeiling(r) {
  const mat = r.pyramid ? M.peiCeil : r.ceil || r.modern ? new THREE.MeshStandardMaterial({ color: r.ceil ?? '#e8e3d9', roughness: 0.9, emissive: r.ceil ?? '#e8e3d9', emissiveIntensity: 0.35 }) : M.flatCeil;
  const spots = [];
  const ceil = (xa, xb, za, zb) => {
    if (r.pyramid) for (let i = 0; xa + 1.5 * i + 1.5 <= xb + 0.01; i++) for (let j = 0; zb + 1.5 * j + 1.5 <= za + 0.01; j++) if ((i + j) % 2 === 0) spots.push([xa + 0.75 + 1.5 * i, zb + 0.75 + 1.5 * j]);
    return add(uvScale(new THREE.PlaneGeometry(xb - xa, za - zb), xb - xa, za - zb).rotateX(Math.PI / 2), mat, (xa + xb) / 2, r.h, (za + zb) / 2);
  };
  for (const [xa, xb, z] of r.slots ?? []) add(new THREE.PlaneGeometry(xb - xa, 0.06).rotateX(Math.PI / 2), M.lamp ??= new THREE.MeshBasicMaterial({ color: '#fff1d8' }), (xa + xb) / 2, r.h - 0.005, z);
  if (r.cans) {
    for (let x = r.x0 + r.cans; x < r.x1 - r.cans / 2; x += r.cans) for (let z = r.z1 + r.cans; z < r.z0 - r.cans / 2; z += r.cans) spots.push([x, z]);
    lamps(spots, 0.06, r.h);
  }
  if (!r.pyramid) return ceil(r.x0, r.x1, r.z0, r.z1);
  const p = r.pyramid, hx0 = p.cx - p.size / 2, hx1 = p.cx + p.size / 2, hz0 = p.cz + p.size / 2, hz1 = p.cz - p.size / 2;
  ceil(r.x0, hx0, r.z0, r.z1);
  ceil(hx1, r.x1, r.z0, r.z1);
  ceil(hx0, hx1, r.z0, hz0);
  ceil(hx0, hx1, hz1, r.z1);
  const cb = (xa, xb, za, zb) => add(boxM(xb - xa, 0.6, za - zb), M.trim, (xa + xb) / 2, r.h + 0.303, (za + zb) / 2);
  cb(hx0 - 0.2, p.door?.x0 ?? hx1 + 0.2, hz0 + 0.2, hz0);
  if (p.door) cb(p.door.x1, hx1 + 0.2, hz0 + 0.2, hz0);
  cb(hx0 - 0.2, hx1 + 0.2, hz1, hz1 - 0.2);
  cb(hx0 - 0.2, hx0, hz0, hz1);
  cb(hx1, hx1 + 0.2, hz0, hz1);
  lamps(spots, 0.05, r.h);
  if (touch) return;
  const l2 = new THREE.RectAreaLight(0xf4f8ff, 1.2, p.size, p.size);
  l2.position.set(p.cx, r.h + 0.5, p.cz);
  l2.rotation.x = -Math.PI / 2;
  parent.add(l2);
}

function wallsOf(r) {
  return {
    W: { p0: new V3(r.x0, 0, r.z0), u: new V3(0, 0, -1), n: new V3(1, 0, 0), L: r.z0 - r.z1 },
    E: { p0: new V3(r.x1, 0, r.z0), u: new V3(0, 0, -1), n: new V3(-1, 0, 0), L: r.z0 - r.z1 },
    N: { p0: new V3(r.x0, 0, r.z0), u: new V3(1, 0, 0), n: new V3(0, 0, -1), L: r.x1 - r.x0 },
    S: { p0: new V3(r.x0, 0, r.z1), u: new V3(1, 0, 0), n: new V3(0, 0, 1), L: r.x1 - r.x0 },
  };
}

function doorsOn(r, wl) {
  return DOORS.filter((d) => d.y >= r.y - 0.01 && d.y < r.y + r.h - 1).map((d) => ({ d, rel: new V3(d.x, 0, d.z).sub(wl.p0) }))
    .filter(({ rel }) => Math.abs(rel.dot(wl.n)) < 0.01 && rel.dot(wl.u) > 0 && rel.dot(wl.u) < wl.L)
    .map(({ d, rel }) => ({ c: rel.dot(wl.u), w: d.w, h: d.h, dy: d.y - r.y }))
    .sort((a, b) => a.c - b.c);
}

function buildWall(r, wl, mat, dado, deco) {
  const rotY = Math.atan2(wl.n.x, wl.n.z);
  const at = (along, y, out = 0) => wl.p0.clone().addScaledVector(wl.u, along).addScaledVector(wl.n, out).setY(y);
  const slab = (arr, along, y, out, w, h, d) => { const q = at(along, y, out); arr.push(boxM(w, h, d).rotateY(rotY).translate(q.x, q.y, q.z)); };
  const piece = (a, b, y0, y1) => {
    if (b - a < 0.01 || y1 - y0 < 0.01) return;
    const p = at((a + b) / 2, (y0 + y1) / 2);
    const g = new THREE.PlaneGeometry(b - a, y1 - y0), uv = g.attributes.uv, uv1 = [];
    const s = Math.round(Math.cos(rotY) * wl.u.x - Math.sin(rotY) * wl.u.z);
    for (let i = 0; i < uv.count; i++) uv1.push((a + (s > 0 ? uv.getX(i) : 1 - uv.getX(i)) * (b - a)) / wl.L, (y0 + uv.getY(i) * (y1 - y0)) / r.h);
    g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2));
    add(uvScale(g, b - a, y1 - y0), mat, p.x, p.y, p.z, rotY, true);
    if (y0 === 0 && !r.keep) {
      const sh = r.modern ? 0.08 : 0.28, q = at((a + b) / 2, sh / 2, 0.03);
      add(boxM(b - a, sh, 0.04), r.stone ? M[r.wallMat] ?? M.stone : r.modern ? (r.skirt ??= M.wall(r, 0.6)) : M.base, q.x, q.y, q.z, rotY);
      if (dado) {
        const dq = at((a + b) / 2, DADO, 0.035);
        add(boxM(b - a, 0.07, 0.05), dado, dq.x, dq.y, dq.z, rotY);
      }
      if (deco) slab(deco.grey, (a + b) / 2, 0.5, 0.035, b - a, 1.0, 0.04);
    }
  };
  const doors = doorsOn(r, wl);
  if (deco) {
    slab(deco.grey, wl.L / 2, r.h - 1.25, 0.03, wl.L, 0.5, 0.03);
    const n = Math.round(wl.L / 4);
    for (let i = 0; i < n; i++) {
      const c = ((i + 0.5) * wl.L) / n;
      if (c < 0.6 || c > wl.L - 0.6 || doors.some((d) => Math.abs(d.c - c) < d.w / 2 + 0.9)) continue;
      slab(deco.red, c, (r.h - 1.0) / 2, 0.125, 0.7, r.h - 1.0, 0.22);
    }
  }
  let a = 0;
  for (const d of doors) {
    piece(a, d.c - d.w / 2, 0, r.h);
    piece(d.c - d.w / 2, d.c + d.w / 2, 0, d.dy);
    piece(d.c - d.w / 2, d.c + d.w / 2, d.dy + d.h, r.h);
    a = d.c + d.w / 2;
  }
  piece(a, wl.L, 0, r.h);
  if (!r.stone && !r.modern) {
    const q = at(wl.L / 2, r.h - 1.3, 0.035);
    add(boxM(wl.L, 0.05, 0.05), M.gilt, q.x, q.y, q.z, rotY);
  }
  const piers = wl.n.z === 0 ? (r.bays ?? []).map((z) => ({ c: wl.p0.z - z, w: 2.6 })) : [];
  const breaks = [...doors.filter((d) => d.dy < 3), ...piers].sort((x, y) => x.c - y.c);
  const spans = [];
  a = 0.9;
  for (const d of breaks) {
    spans.push([a, d.c - d.w / 2 - 0.9]);
    a = d.c + d.w / 2 + 0.9;
  }
  spans.push([a, wl.L - 0.9]);
  return spans.filter(([a, b]) => b > a + 0.5);
}

const lathe = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 32);
const CAPITAL = lathe([[0, 0], [0.27, 0], [0.27, 0.04], [0.31, 0.06], [0.28, 0.09], [0.3, 0.13], [0.36, 0.18], [0.41, 0.22], [0.42, 0.23], [0, 0.23]]);
const COLBASE = lathe([[0, 0], [0.38, 0], [0.38, 0.06], [0.36, 0.09], [0.34, 0.13], [0.3, 0.16], [0.31, 0.19], [0.3, 0.22], [0, 0.22]]);

function columns(r) {
  for (const z of r.bays) for (const s of [-1, 1]) {
    const xw = s < 0 ? r.x0 : r.x1, xc = xw - s * 0.75;
    if (DOORS.some((d) => d.wall === 'x' && Math.abs(d.x - xw) < 0.01 && Math.abs(d.z - z) < d.w / 2 + 0.6 && d.y >= r.y - 0.01 && d.y < r.y + r.h - 1)) continue;
    if (!r.columns) {
      add(boxM(0.36, r.h - 0.9, 1.1), r.gilt ? M.gilt : M.stone, xw - s * 0.195, (r.h - 0.9) / 2, z);
      if (r.gilt) add(boxM(0.5, 0.35, 1.3), M.gilt, xw - s * 0.265, r.h - 1.08, z);
      continue;
    }
    const shaft = r.h - 0.95 - 1.1;
    for (const dz of [-0.55, 0.55]) {
      add(boxM(0.8, 1.1, 0.8), M.stone, xc, 0.55, z + dz).castShadow = true;
      add(uvScale(new THREE.CylinderGeometry(0.26, 0.3, shaft, 32), 1.8, shaft), M.column, xc, 1.1 + shaft / 2, z + dz);
      add(CAPITAL, M.plinth, xc, r.h - 0.95, z + dz);
      add(boxM(0.86, 0.1, 0.86), M.plinth, xc, r.h - 0.67, z + dz);
      add(COLBASE, M.plinth, xc, 1.1, z + dz);
    }
    add(boxM(1.3, 0.62, 2.0), M.stone, xw - s * 0.665, r.h - 0.31, z);
    add(boxM(0.14, r.h - 1.1, 2.2), M.stone, xw - s * 0.085, 1.1 + (r.h - 1.1) / 2, z);
    obstacle(xc, z, 1.0, 2.0);
  }
}

function windows(r) {
  const arch = (w, h) => {
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2, 0);
    sh.lineTo(w / 2, 0);
    sh.lineTo(w / 2, h - w / 2);
    sh.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
    sh.lineTo(-w / 2, 0);
    return sh;
  };
  const edges = [r.z0, ...r.bays, r.z1];
  const surround = arch(3.2, 3.9);
  surround.holes.push(arch(2.6, 3.6));
  const sGeo = new THREE.ExtrudeGeometry(surround, { depth: 0.12, bevelEnabled: false, curveSegments: 24 });
  const gGeo = new THREE.ShapeGeometry(arch(2.6, 3.6), 24);
  for (let i = 0; i < edges.length - 1; i++) {
    const z = (edges[i] + edges[i + 1]) / 2;
    for (const [x, ry] of [[r.x0 + 0.01, Math.PI / 2], [r.x1 - 0.01, -Math.PI / 2]].slice(0, r.windows === 'W' ? 1 : 2)) {
      add(gGeo, M.window, x, 5.2, z, ry);
      add(sGeo, M.stone, x, 5.05, z, ry);
      const dx = Math.sign(-x) * 0.03;
      add(new THREE.BoxGeometry(0.05, 3.6, 0.06), M.mullion, x + dx, 7.0, z);
      for (const y of [6.3, 7.5]) add(new THREE.BoxGeometry(0.05, 0.05, 2.6), M.mullion, x + dx, y, z);
    }
  }
  if (touch) return;
  for (const [x, ry] of [[r.x0 + 0.6, -Math.PI / 2], [r.x1 - 0.6, Math.PI / 2]].slice(0, r.windows === 'W' ? 1 : 2)) {
    const l = new THREE.RectAreaLight(0xf3f6fa, 3.2, r.z0 - r.z1 - 2, 3.4);
    l.position.set(x, 6.9, (r.z0 + r.z1) / 2);
    l.rotation.y = ry;
    parent.add(l);
  }
}

function doorFrames() {
  for (const d of DOORS) {
    const ry = d.wall === 'x' ? Math.PI / 2 : 0, sx = d.wall === 'x' ? 0 : 1, sz = 1 - sx;
    for (const s of [-1, 1]) add(boxM(0.5, d.h, 0.9), M.stone, d.x + s * sx * (d.w / 2 + 0.1), d.y + d.h / 2, d.z + s * sz * (d.w / 2 + 0.1), ry);
    add(boxM(d.w + 1.1, 0.5, 0.9), M.stone, d.x, d.y + d.h + 0.25, d.z, ry);
    add(boxM(d.w + 1.6, 0.18, 1.1), M.stone, d.x, d.y + d.h + 0.59, d.z, ry);
  }
}

function obstacle(x, z, w, d, y = curY) {
  return obstacles[obstacles.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y }) - 1];
}

function bench(b) {
  add(new RoundedBoxGeometry(0.64, 0.14, 2.6, 3, 0.05), M.leather, b.x, 0.45, b.z).castShadow = true;
  add(boxM(0.54, 0.06, 2.44), M.base, b.x, 0.35, b.z);
  for (const sx of [-0.24, 0.24]) for (const sz of [-1.12, 1.12]) add(new THREE.BoxGeometry(0.05, 0.34, 0.05), M.mullion, b.x + sx, 0.17, b.z + sz);
  obstacle(b.x, b.z, 0.62, 2.6);
}

let pistonTick = null, courtTick = null;
const court = new THREE.Group();
function skyAndCourt(r) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(260, 32, 16), new THREE.MeshBasicMaterial({ map: T.cloudSky(), side: THREE.BackSide, toneMapped: false, depthWrite: false }));
  sky.position.y = r.y + r.h;
  world.add(sky);
  const pmr = new THREE.PMREMGenerator(renderer);
  M.pyramidGlass.envMap = pmr.fromEquirectangular(sky.material.map).texture;
  pmr.dispose();
  const ft = T.courtFacade(ANISO);
  const fm = new THREE.MeshBasicMaterial({ map: ft, color: '#d9d3c8' });
  const y = r.y + r.h, top = y + 24;
  for (const [x, z, w, d, y0] of [[-48.1, -20, 83.8, 5, y], [48.1, -20, 83.8, 5, y], [0, -20, 12.4, 5, 4.6], [0, 70, 180, 10, y], [80, 25, 10, 90, y], [-80, 25, 10, 90, y]]) {
    const tex = ft.clone();
    tex.repeat.set(Math.max(w, d) / 10, (top - y0) / 24);
    tex.offset.set(w > d ? (x - w / 2) / 10 : 0, 1 - tex.repeat.y);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, top - y0, d), Object.assign(fm.clone(), { map: tex }));
    m.position.set(x, (y0 + top) / 2, z);
    world.add(m);
  }
  world.add(court);
  const p = r.pyramid, h = p.size / 2, V = (x, z) => new THREE.Vector2(x, -z);
  const sh = new THREE.Shape([[-75, -17.5], [-6.2, -17.5], [-6.2, -15], [6.2, -15], [6.2, -17.5], [75, -17.5], [75, 65], [-75, 65]].map(([x, z]) => V(x, z)));
  sh.holes.push(new THREE.Path([[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, z]) => V(p.cx + x, p.cz + z))));
  const pg = new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2);
  pg.setAttribute('uv1', pg.attributes.uv.clone());
  const pave = Object.assign(M.lime.clone(), { color: new THREE.Color('#d3cfc7'), lightMap: T.light(new THREE.Color(1, 0.97, 0.92), () => 1), lightMapIntensity: 2.3, onBeforeCompile: M.lime.onBeforeCompile });
  const pm = new THREE.Mesh(pg, pave);
  pm.position.y = COURT.y + 0.01;
  pm.receiveShadow = pm.userData.floor = true;
  court.add(pm);
  pickables.push(pm);
  for (const [w, x, z, ry] of [[12.4, 0, -14.98, 0], [2.52, 6.2, -16.24, Math.PI / 2], [2.52, -6.2, -16.24, -Math.PI / 2]]) {
    const ct = ft.clone();
    ct.repeat.set(w / 10, 7 / 24);
    ct.offset.set(ry ? 0.43 : -0.62, 0);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 5.6), Object.assign(fm.clone(), { map: ct }));
    m.position.set(x, y + 2.8, z);
    m.rotation.y = ry;
    court.add(m);
  }
}

function buildExtras() {
  const F = makeFeatures({ add, M, boxM, obstacle, world, CAPITAL, COLBASE, group: () => parent });
  for (const s of RAMPS) { curY = Math.min(s.y0, s.y1); F.stairs(s); }
  DECOR.forEach(F.stairs);
  for (const p of PLATFORMS) { curY = p.base; F.platform(p); }
  curY = 0;
  for (const L of LIFTS) {
    F.lift(L);
    for (const b of L.btns) {
      b.userData.press = () => (b.userData.go === undefined || inRect(L, state.pos.x, state.pos.z)) && callLift(L, b.userData.go ?? b.userData.call, b.userData.go !== undefined);
      pickables.push(b);
    }
  }
  for (const r of ROOMS) {
    parent = r.group;
    curY = r.y;
    F.details(r, DETAILS.filter((d) => d.room === r.id), ROOMS, DOORS);
  }
  parent = world;
  curY = 0;
  const hall = ROOMS.find((r) => r.pyramid);
  if (!hall) return;
  curY = hall.y;
  F.pyramid(hall);
  skyAndCourt(hall);
  courtTick = F.court(COURT, court);
  F.spiral(HALL.spiral, hall.y);
  pistonTick = F.piston(HALL.spiral, hall.y, hall.y + HALL.spiral.rise);
  for (const p of HALL.info) {
    add(boxM(2.6, hall.h, 2.6), M[hall.wallMat] ?? M.stone, p.x, hall.y + hall.h / 2, p.z).castShadow = true;
    add(boxM(3.4, 1.05, 3.4), M.deskWood, p.x, hall.y + 0.525, p.z);
    add(boxM(3.5, 0.05, 3.5), M.plinth, p.x, hall.y + 1.075, p.z);
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.6), sign(['i  Information', 'Accueil · Help · Maps'], 760, 240, '#1d4e8f', '#ffffff'));
      const a = (k * Math.PI) / 2;
      m.position.set(p.x + Math.sin(a) * 1.31, hall.y + 3.2, p.z + Math.cos(a) * 1.31);
      m.rotation.y = a;
      world.add(m);
    }
    obstacle(p.x, p.z, 3.4, 3.4);
  }
  pickables.push(...F.desks(HALL.desks, hall.y));
  for (const k of HALL.kiosks) pickables.push(F.kiosk(k, hall.y).userData.hit);
  for (const sg of HALL.signs) F.hanging(sg, hall.y);
  const gt = HALL.gates;
  for (let i = 0; i < gt.n; i++) {
    const x = gt.x + (i - (gt.n - 1) / 2) * gt.step * 1.6;
    add(boxM(0.22, 1.0, 1.1), M.steel, x, hall.y + 0.5, gt.z);
    obstacle(x, gt.z, 0.22, 1.1, hall.y);
    const flap = add(new THREE.BoxGeometry(0.6, 0.7, 0.02).rotateY(Math.PI / 2), M.glass, x + 0.4, hall.y + 0.75, gt.z);
    flap.rotation.y = Math.PI / 2;
  }
  curY = 0;
}

let art = [];
const find = (k) => art.find((a) => !a.used && norm(`${a.title} ${a.artist}`).includes(k));

const PROFILE = [[0, 0], [0, 0.04], [0.1, 0.05], [0.28, 0.058], [0.34, 0.072], [0.42, 0.079], [0.5, 0.072], [0.58, 0.058], [0.68, 0.066], [0.78, 0.085], [0.88, 0.088], [0.96, 0.078], [1, 0.06], [1, 0]];

function frameGeo(w, h, f) {
  const dz = clamp(f * 0.75, 0.05, 0.16) / 0.088;
  const pos = [], uv = [], idx = [];
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let side = 0; side < 4; side++) {
    const [ax, ay] = corners[side], [bx, by] = corners[(side + 1) % 4];
    const base = pos.length / 3;
    for (const [o, d] of PROFILE) {
      const ox = w / 2 + o * f, oy = h / 2 + o * f;
      pos.push(ax * ox, ay * oy, d * dz, bx * ox, by * oy, d * dz);
      uv.push(0, o * f * 2, side % 2 ? 2 * oy : 2 * ox, o * f * 2);
    }
    for (let i = 0; i < PROFILE.length - 1; i++) {
      const a = base + i * 2, b = a + 1, c = a + 2, e = a + 3;
      idx.push(a, e, b, a, c, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function painting(a, room, pos, n, rotY, k = 1) {
  const w = a.w_m * k, h = a.h_m * k, f = room.bare || a.frame === false || a.kind === 'relief' ? 0 : clamp(0.05 + 0.03 * Math.max(w, h), 0.06, 0.32), own = room.steles?.some((s) => s.a === a);
  const g = new THREE.Group();
  g.position.copy(pos).addScaledVector(n, 0.01);
  g.rotation.set(n.y ? Math.PI / 2 : 0, rotY, 0);
  parent.add(g);
  const mat = new THREE.MeshBasicMaterial({ map: a.lo, color: '#f2f2f2', toneMapped: false });
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.2 * f, h + 0.2 * f), mat);
  canvas.position.z = 0.02;
  g.add(canvas);
  const frameMat = M.gold.clone();
  const frame = new THREE.Mesh(frameGeo(w, h, f), frameMat);
  frame.castShadow = true;
  if (f) g.add(frame);
  const ps = clamp(0.18 + 0.03 * Math.max(w, h), 0.2, 0.34);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(ps, ps * 0.39), new THREE.MeshStandardMaterial({ map: T.plaque(a, ANISO), roughness: 0.8 }));
  pl.position.set(w / 2 + f + 0.15 + ps / 2, Math.max(0.2 * ps - h / 2, Math.min(0, 1.4 - pos.y)), 0.012);
  if (!n.y) g.add(pl);
  if (a.mask) loadTex(`art/${a.slug}-mask.png`).then((t) => Object.assign(mat, { alphaMap: t, alphaTest: 0.5, alphaToCoverage: true, needsUpdate: true }));
  if ((room.slab || (a.kind === 'relief' && !room.masonry)) && !own && !n.y && Math.max(w, h) >= 0.8) {
    const sl = new THREE.Mesh(boxM(w + 0.06, h + 0.06, 0.28), (M.relief ??= Object.assign(M.trim.clone(), { color: new THREE.Color('#cdb994') })));
    sl.position.z = 0.14;
    sl.castShadow = sl.receiveShadow = true;
    canvas.position.z = 0.29;
    g.add(sl);
    if (pos.y - h / 2 < 0.3) {
      const base = new THREE.Mesh(boxM(w + 0.2, pos.y - h / 2 - 0.03, 0.4), M.paving);
      base.position.set(0, -(pos.y + h / 2 + 0.03) / 2, 0.2);
      base.castShadow = true;
      g.add(base);
    }
    const along = Math.abs(n.x) > 0.5;
    obstacle(pos.x + n.x * 0.2, pos.z + n.z * 0.2, along ? 0.4 : w + 0.2, along ? w + 0.2 : 0.4);
  }
  if (room.masonry && !n.y && Math.max(w, h) >= 0.8 && !own) {
    const br = new THREE.Mesh(boxM(w + 0.04, h + 0.04, 0.12), (M.brick ??= new THREE.MeshStandardMaterial({ color: '#b99a72', roughness: 0.9 })));
    br.position.z = 0.06;
    const base = new THREE.Mesh(boxM(w + 0.24, 0.27, 0.3), M.paving);
    base.position.set(0, -h / 2 - 0.155, 0.15);
    br.castShadow = base.castShadow = true;
    canvas.position.z = 0.125;
    g.add(br);
    if (pos.y - h / 2 < 0.35) g.add(base);
    const along = Math.abs(n.x) > 0.5;
    obstacle(pos.x + n.x * 0.15, pos.z + n.z * 0.15, along ? 0.3 : w + 0.24, along ? w + 0.24 : 0.3);
  }
  if ((room.bare || a.kind === 'relief') && !own && !n.y && Math.max(w, h) < 0.8) {
    const v = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, h + 0.44, 0.22), M.glass);
    v.position.z = 0.12;
    const sill = new THREE.Mesh(boxM(w + 0.3, 0.05, 0.28), M.base);
    sill.position.set(0, -h / 2 - 0.245, 0.14);
    g.add(v, sill);
    const along = Math.abs(n.x) > 0.5;
    obstacle(pos.x + n.x * 0.14, pos.z + n.z * 0.14, along ? 0.28 : w + 0.3, along ? w + 0.3 : 0.28);
  }
  const center = canvas.getWorldPosition(new V3());
  const item = { kind: 'painting', a, room, center, foot: curY, n: n.clone(), w, h, f, mat, frameMat, lo: a.lo, hi: null };
  for (const m of f ? [canvas, frame] : [canvas]) { m.userData.item = item; pickables.push(m); }
  items.push(item);
  return item;
}

function hangSpan(room, wl, span, list) {
  if (!list.length) return;
  const fr = (w, h) => clamp(0.05 + 0.03 * Math.max(w, h), 0.06, 0.32);
  const grow = room.bare || room.masonry ? 0 : 1, top = room.h - 1.45 - (room.cimaise ? 0.7 : 0), g0 = room.h >= 7 ? 0.6 : 0.35;
  const scale = (a, t, m) => {
    const s = 1 + t * (a.kind === 'relief' ? 0 : grow) * (g0 - (g0 - 0.1) * ss(Math.max(a.w_m, a.h_m), 0.8, 2.5));
    return Math.max(1, Math.min(s, ((top - DADO + 0.22) / m - 0.3 - 2 * fr(a.w_m * s, a.h_m * s)) / a.h_m));
  };
  const width = (a, k) => a.w_m * k + 2 * fr(a.w_m * k, a.h_m * k) + 0.9;
  let t = 1, ks, widths;
  while ((ks = list.map((c) => [c].flat().map((a, _, m) => scale(a, t, m.length))), widths = list.map((c, i) => Math.max(...[c].flat().map((a, j) => width(a, ks[i][j]))))), t > 0 && widths.reduce((s, w) => s + w, 0) + 0.45 * (list.length + 1) > span[1] - span[0]) t -= 0.125;
  const free = span[1] - span[0] - widths.reduce((s, w) => s + w, 0);
  const gap = clamp(free / (list.length + 1), 0.45, 1.05);
  let along = span[0] + Math.max(gap, (free - gap * (list.length - 1)) / 2);
  const rotY = Math.atan2(wl.n.x, wl.n.z);
  return list.flatMap((c, i) => {
    const mid = along + widths[i] / 2 - 0.45;
    along += widths[i] + gap;
    let below = 0;
    return [c].flat().map((a, j) => {
      const k = ks[i][j], w = a.w_m * k, h = a.h_m * k, f = fr(w, h);
      const y = j ? below + 0.3 + f + h / 2 : room.masonry && Math.max(w, h) >= 0.8 ? Math.max(w > h && h < 2 ? 1.6 : 0, 0.29 + h / 2) : a.kind === 'relief' && h > 2.5 ? 0.12 + h / 2 : Math.max(1.6, DADO + 0.08 + f + h / 2);
      below = y + h / 2 + f;
      const pos = wl.p0.clone().addScaledVector(wl.u, mid).setY(y);
      if (!room.cimaise) return painting(a, room, pos, wl.n, rotY, k);
      const q = pos.clone().addScaledVector(wl.n, 0.15);
      add(boxM(w + 2 * f + 1.2, h + 2 * f + 1.4, 0.06), (room.cimaiseMat ??= M.wall(room, 0.72)), q.x, y, q.z, rotY).castShadow = true;
      return painting(a, room, pos.addScaledVector(wl.n, 0.19), wl.n, rotY, k);
    });
  });
}

const DADO = 0.95;
const WLS = 0.4;

function wallLight(r, wl, hung) {
  const base = r.uplit ? (u, v) => 0.25 + 0.95 * (1 - v) ** 2.2 : r.windows
    ? (u, v) => (0.5 + 0.5 * v) * (0.7 + 0.3 * ss(Math.min(u, 1 - u), 0, 0.1)) * (0.8 + 0.2 * ss(v, 0, 0.08))
    : (u, v) => (0.2 + 0.8 * v ** 1.8) * (0.5 + 0.5 * ss(Math.min(u, 1 - u), 0, 0.15)) * (0.68 + 0.32 * ss(v, 0, 0.12)) * (v < DADO / r.h ? 0.8 : 1);
  const pools = hung.map((it) => ({
    u: it.center.clone().sub(wl.p0).dot(wl.u) / wl.L, v: (it.center.y - r.y + 0.12 * it.h + 0.08) / r.h,
    ru: ((it.w / 2 + it.f) * 1.45 + 0.25) / wl.L, rv: ((it.h / 2 + it.f) * 1.45 + 0.3) / r.h,
  }));
  const fn = (u, v) => base(u, v) + pools.reduce((s, p) => {
    const x = (u - p.u) / p.ru, y = (v - p.v) / p.rv;
    return s + 0.9 * (1 - ss(Math.hypot(x, y), 0.55, 1)) * (0.65 + 0.35 * clamp(y, -1, 1));
  }, 0);
  return T.light(tint(r), fn, 0.14, clamp(Math.round(wl.L * 7), 64, 512), clamp(Math.round(r.h * 12), 64, 144), WLS);
}

function buildRoom(r) {
  r.group = new THREE.Group();
  r.group.position.y = r.y;
  world.add(r.group);
  parent = r.group;
  curY = r.y;
  shell(r);
  if (r.bays) columns(r);
  if (r.windows) windows(r);
  const dado = r.stone || r.modern ? null : r.gilt ? M.gilt : M.wall(r, 0.7);
  const deco = r.marbleDeco && { grey: [], red: [] }, bois = { frame: [] };
  for (const [side, wl] of Object.entries(wallsOf(r))) {
    const sm = r.stone && M[r.wallMat ?? (r.keep ? 'rubble' : 'stone')], wallMat = sm ? Object.assign(sm.clone(), { onBeforeCompile: sm.onBeforeCompile }) : M.wall(r);
    const spans = buildWall(r, wl, wallMat, dado, deco);
    const bo = r.boiserie?.[side];
    if (bo) {
      const rotY = Math.atan2(wl.n.x, wl.n.z), put = (arr, g, c, y, o) => { const q = wl.p0.clone().addScaledVector(wl.u, c).addScaledVector(wl.n, o); arr.push(g.rotateY(rotY).translate(q.x, y, q.z)); };
      for (const [a, b] of spans) {
        if (b - a < 1) continue;
        const c = (a + b) / 2, w = b - a - 0.2, y0 = 1.15, hh = bo.top - y0;
        for (const y of [y0, bo.top]) put(bois.frame, boxM(w + 0.08, 0.08, 0.05), c, y, 0.035);
        for (const k of [-1, 1]) put(bois.frame, boxM(0.08, hh, 0.05), c + (k * w) / 2, y0 + hh / 2, 0.035);
      }
    }
    const pick = (k) => { const a = find(k); if (a) a.used = true; return a; };
    let rest = (r.hang?.[side] ?? []).map((k) => (Array.isArray(k) ? k.map(pick).filter(Boolean) : pick(k))).filter((c) => c && c.length !== 0);
    const hung = [];
    spans.forEach((sp, i) => {
      const left = spans.slice(i).reduce((s, q) => s + q[1] - q[0], 0);
      const n = i === spans.length - 1 ? rest.length : Math.round((rest.length * (sp[1] - sp[0])) / left);
      hung.push(...(hangSpan(r, wl, sp, rest.slice(0, n)) ?? []));
      rest = rest.slice(n);
    });
    Object.assign(wallMat, { lightMap: wallLight(r, wl, hung), lightMapIntensity: WLM / WLS });
  }
  if (bois.frame.length) add(mergeGeometries(bois.frame), M.gold, 0, 0, 0);
  if (deco) {
    add(mergeGeometries(deco.grey), M.greyMarble, 0, 0, 0);
    add(mergeGeometries(deco.red), M.redMarble, 0, 0, 0).castShadow = true;
  }
  for (const p of r.partitions ?? []) {
    const pg = boxM(p.w, p.h, p.d);
    pg.setAttribute('uv1', new THREE.BoxGeometry(p.w, p.h, p.d).attributes.uv);
    const pm = Object.assign(M.wall(r), { lightMap: T.light(tint(r), (u, v) => 0.5 + 0.45 * v, 0.1, 8, 64), lightMapIntensity: WLM });
    add(pg, pm, p.cx, p.h / 2, p.cz, 0, true).castShadow = true;
    add(boxM(p.w + 0.04, 0.28, p.d + 0.04), M.base, p.cx, 0.14, p.cz);
    add(boxM(p.w + 0.1, 0.12, p.d + 0.1), dado ?? M.trim, p.cx, p.h + 0.06, p.cz);
    if (dado) add(boxM(p.w + 0.05, 0.07, p.d + 0.05), dado, p.cx, DADO, p.cz);
    obstacle(p.cx, p.cz, p.w, p.d);
    for (const k of p.hang) {
      const a = find(k);
      if (!a) continue;
      a.used = true;
      painting(a, r, new V3(p.cx, Math.max(1.6, 0.85 + a.h_m / 2), p.cz + p.d / 2), new V3(0, 0, 1), 0);
      const rz = p.cz + p.d / 2 + 2.4;
      add(boxM(4.4, 0.07, 0.07), M.gold, p.cx, 0.95, rz);
      for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.03, 0.04, 0.95), M.gold, p.cx + s * 2.2, 0.475, rz);
      obstacle(p.cx, (p.cz + rz) / 2, p.w + 1, rz - p.cz + 0.2);
    }
  }
  for (const s of r.steles ?? []) {
    const a = find(s.k);
    if (!a) continue;
    a.used = true;
    s.a = a;
    const n = new V3(Math.sin(s.rot), 0, Math.cos(s.rot)), side = new V3(n.z, 0, -n.x), t = s.t ?? 0.25, b = s.b ?? 0.15, w = a.w_m, h = a.h_m;
    painting(a, r, new V3(s.x, b + h / 2 + 0.01, s.z).addScaledVector(n, t / 2 + 0.01), n, s.rot);
    const shape = new THREE.Shape((s.outline ?? [[0, 0], [1, 0], [1, 1], [0, 1]]).map(([u, v]) => new THREE.Vector2((u - 0.5) * w * 0.98, v * h * 0.99)));
    add(new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 }).translate(0, 0, -t / 2), (M[`stele${s.color ?? ''}`] ??= triplanar(new THREE.MeshStandardMaterial({ color: s.color ?? '#a8806b', roughness: 0.9 }), P.stucco.map, 1.3)), s.x, b + 0.01, s.z, s.rot).castShadow = true;
    add(boxM(w + 0.3, b, t + 0.3), M.basalt, s.x, b / 2, s.z, s.rot);
    if (s.glass) add(boxM(w + 0.24, h + 0.3, t + 0.24), M.caseGlass, s.x, b + (h + 0.3) / 2, s.z, s.rot);
    const ps = clamp(0.18 + 0.03 * Math.max(w, h), 0.2, 0.34), q = new V3(s.x, 0, s.z).addScaledVector(side, w / 2 + 0.15 + ps / 2).addScaledVector(n, 0.12);
    add(boxM(0.05, b + h / 2 - 0.04, 0.05), M.steel, q.x, (b + h / 2 - 0.04) / 2, q.z, s.rot);
    add(boxM(0.3, 0.02, 0.3), M.steel, q.x, 0.01, q.z, s.rot);
    obstacle(s.x, s.z, Math.abs(n.x) > 0.5 ? t + 0.3 : w + 0.3, Math.abs(n.x) > 0.5 ? w + 0.3 : t + 0.3);
    obstacle(q.x, q.z, 0.3, 0.3);
    const sp = new THREE.SpotLight(0xfff0da, 140, 0, 0.32, 0.6, 2);
    sp.position.set(s.x, r.h - 0.4, s.z).addScaledVector(n, 2.6).addScaledVector(side, -2.2);
    sp.target.position.set(s.x, b + h * 0.55, s.z);
    if (s.spot !== 0) parent.add(sp, sp.target);
  }
  for (const o of r.overhead ?? []) {
    const a = find(o.k);
    if (!a) continue;
    a.used = true;
    painting(a, r, new V3(o.x, o.y, o.z), new V3(0, -1, 0), 0);
    add(boxM(a.w_m + 0.16, 0.3, a.h_m + 0.16), (M[`stele${o.color}`] ??= new THREE.MeshStandardMaterial({ color: o.color, roughness: 0.9 })), o.x, o.y + 0.16, o.z);
  }
  for (const b of r.benches ?? []) bench(b);
  for (const c of r.cases ?? []) {
    add(boxM(c.w, 0.84, c.d), M.base, c.x, 0.42, c.z).castShadow = true;
    add(boxM(c.w + 0.08, 0.06, c.d + 0.08), M.gilt, c.x, 0.87, c.z);
    add(boxM(c.w, 0.8, c.d), M.glass, c.x, 1.3, c.z);
    add(boxM(c.w + 0.04, 0.04, c.d + 0.04), M.gilt, c.x, 1.72, c.z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(boxM(0.025, 0.8, 0.025), M.gilt, c.x + (sx * c.w) / 2, 1.3, c.z + (sz * c.d) / 2);
    obstacle(c.x, c.z, c.w, c.d);
  }
  if (r.keep) {
    const k = r.keep, R = k.r + (k.talus ?? 0.6);
    add(uvScale(new THREE.CylinderGeometry(k.r, k.r + 0.6, r.h, 64, 1, true, -Math.PI / 2, Math.PI), Math.PI * k.r, r.h), M.rubble, k.cx, r.h / 2, k.cz).castShadow = true;
    if (k.talus) add(uvScale(new THREE.CylinderGeometry(k.r + 0.44, R, 2.2, 64, 1, true, -Math.PI / 2, Math.PI), Math.PI * R, 2.2), M.rubble, k.cx, 1.1, k.cz).castShadow = true;
    for (let i = -3; i <= 3; i++) { const dx = (i * R) / 3.5, e = Math.max(0, Math.abs(dx) - R / 7), d = Math.sqrt(R * R - e * e); obstacle(k.cx + dx, k.cz + d / 2, R / 3.5, d); }
    const o = k.outer;
    if (o) {
      const ta = Math.asin((o.x0 - k.cx) / o.r), tb = Math.asin((o.x1 - k.cx) / o.r), lit = Object.assign(M.rubble.clone(), { onBeforeCompile: breakTile, lightMap: T.light(tint(r), (u, v) => 0.25 + 0.95 * (1 - v) ** 2.2, 0.14, 256, 96, WLS), lightMapIntensity: WLM / WLS });
      for (const [r0, r1, hh] of [[o.r, o.r, r.h], [o.r, o.r - 0.5, 2]]) {
        const g = new THREE.CylinderGeometry(r0, r1, hh, 64, 1, true, ta, tb - ta);
        g.setAttribute('uv1', g.attributes.uv.clone());
        if (hh < r.h) g.attributes.uv1.array.forEach((v, i, a) => { if (i % 2) a[i] = (v * hh) / r.h; });
        add(flip(uvScale(g, o.r * (tb - ta), hh)), lit, k.cx, hh / 2, k.cz);
      }
      for (const x of [o.x0, o.x1]) {
        const ze = k.cz + Math.sqrt(o.r * o.r - (x - k.cx) ** 2);
        add(boxM(0.8, r.h, r.z0 - ze), M.rubble, x, r.h / 2, (ze + r.z0) / 2);
        obstacle(x, (ze + r.z0) / 2, 0.8, r.z0 - ze);
      }
      for (let x = o.x0; x < o.x1; x += 1) {
        const za = k.cz + Math.sqrt(o.r * o.r - Math.max((x - k.cx) ** 2, (x + 1 - k.cx) ** 2));
        obstacle(x + 0.5, (za + r.z0) / 2 + 0.1, 1, r.z0 - za);
      }
    }
  }
  parent = world;
  curY = 0;
}

const roomOf = (p) => ROOMS.find((r) => p.x >= r.x0 && p.x <= r.x1 && p.z <= r.z0 && p.z >= r.z1 && p.y - EYE > r.y - 1 && p.y - EYE < r.y + r.h - 1);
const inRect = (s, x, z, m = 0) => x > s.x0 + m && x < s.x1 - m && z < s.z0 - m && z > s.z1 + m;
const SURF = [...RAMPS, ...PLATFORMS, ...LIFTS];
const surfH = (s, x, z) => s.y0 + (s.y1 - s.y0) * (s.axis === 'x' ? (x - s.x0) / (s.x1 - s.x0) : (s.z0 - z) / (s.z0 - s.z1));
const HALLR = ROOMS.find((r) => r.pyramid), SP = HALL.spiral, SPT = SP.turns * 2 * Math.PI, SPN = Math.round(SP.rise / 0.17);
function spiralAt(x, z) {
  const r = Math.hypot(x - SP.cx, z - SP.cz);
  if (r > SP.r1 + 0.6) return undefined;
  const th = (Math.atan2(z - SP.cz, x - SP.cx) + 2 * Math.PI) % (2 * Math.PI), hs = [];
  for (let A = th - 2 * Math.PI; A <= SPT + 0.06; A += 2 * Math.PI) {
    if (A < 0) { if (A > -0.9 && r > SP.r0 + 0.2 && (A < -0.12 || r < SP.r1 - 0.2)) hs.push(HALLR.y); }
    else if (r > SP.r0 + 0.2 && r < SP.r1 - 0.2) hs.push(HALLR.y + Math.min(SP.rise, SP.rise * (A / SPT + 0.5 / SPN)));
  }
  return hs;
}
const BASINS = COURT.basins.map((t) => grow(t, 0.8));
const inTri = (t, x, z) => { const s = (p, q) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]), d = [s(t[0], t[1]), s(t[1], t[2]), s(t[2], t[0])]; return d.every((v) => v >= 0) || d.every((v) => v <= 0); };
function inCourt(x, z) {
  const P = HALLR.pyramid, h = P.size / 2 + 0.45;
  return inRect(COURT, x, z, 0.45) && (Math.abs(x - P.cx) > h || Math.abs(z - P.cz) > h || (z > P.cz + P.size / 2 && x > P.door.x0 + 0.45 && x < P.door.x1 - 0.45)) && !BASINS.some((t) => inTri(t, x, z));
}

const OG = new Map();
let OGn = -1;
function obsNear(x, z) {
  if (OGn !== obstacles.length) {
    OG.clear();
    OGn = obstacles.length;
    for (const o of obstacles) {
      const c = (v) => Math.floor(v / 4);
      for (let i = c(Math.min(o.x0, o.x1) - 0.5); i <= c(Math.max(o.x0, o.x1) + 0.5); i++) for (let j = c(Math.min(o.z0, o.z1) - 0.5); j <= c(Math.max(o.z0, o.z1) + 0.5); j++) {
        const k = i * 1000 + j;
        if (!OG.has(k)) OG.set(k, []);
        OG.get(k).push(o);
      }
    }
  }
  return OG.get(Math.floor(x / 4) * 1000 + Math.floor(z / 4)) ?? [];
}

function heightAt(x, z, foot) {
  const m = 0.45;
  let best = null;
  const take = (h) => { if (Math.abs(h - foot) < 0.75 && (best === null || Math.abs(h - foot) < Math.abs(best - foot))) best = h; };
  const surf = SURF.filter((s) => inRect(s, x, z) && (s.stops || (foot > (s.base ?? Math.min(s.y0, s.y1)) - 0.75 && foot < Math.max(s.y0, s.y1) + 0.75))), sp = spiralAt(x, z), out = inCourt(x, z);
  for (const s of surf) take(surfH(s, x, z));
  sp?.forEach(take);
  if (!surf.length && !sp) for (const r of ROOMS) if (inRect(r, x, z, m)) take(r.y);
  if (out) take(COURT.y);
  const inDoor = (d) => (d.wall === 'x' ? Math.abs(z - d.z) < d.w / 2 - 0.5 && Math.abs(x - d.x) < m + 0.05 : Math.abs(x - d.x) < d.w / 2 - 0.5 && Math.abs(z - d.z) < m + 0.05);
  for (const d of DOORS) if (inDoor(d)) take(d.y);
  if (best === null) return null;
  const inside = sp?.includes(best) || (out && best === COURT.y) || surf.some((s) => s.open && surfH(s, x, z) === best) || DOORS.some((d) => inDoor(d) && Math.abs(d.y - best) < 0.1) || ROOMS.some((r) => inRect(r, x, z, m) && best >= r.y - 0.01 && best < r.y + r.h - 1);
  if (!inside || obsNear(x, z).some((o) => Math.abs(o.y - best) < 1.6 && x > o.x0 - m && x < o.x1 + m && z > o.z0 - m && z < o.z1 + m)) return null;
  return best;
}
const walkable = (x, z, foot = state.pos.y - EYE) => heightAt(x, z, foot) !== null;

function tryMove(dx, dz) {
  const h = heightAt(state.pos.x + dx, state.pos.z + dz, state.pos.y - EYE);
  if (h === null) return false;
  state.pos.set(state.pos.x + dx, h + EYE, state.pos.z + dz);
  return true;
}

function nearestWalkable(p, room) {
  const c = new V3((room.x0 + room.x1) / 2, p.y, (room.z0 + room.z1) / 2);
  const q = p.clone();
  for (let i = 0; i < 40 && !walkable(q.x, q.z, q.y - EYE); i++) q.lerp(c, 0.12);
  return q;
}

const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

function weld(a, idx) {
  const n = idx ? idx.length : a.length / 3, size = 1 << Math.ceil(Math.log2(n * 2 + 2)), table = new Int32Array(size).fill(-1);
  const q = new Int32Array(n * 3), pos = new Float32Array(n * 3), index = new Uint32Array(n);
  let m = 0;
  for (let k = 0; k < n; k++) {
    const i = idx ? idx[k] : k, x = Math.round(a[i * 3] * 1e4), y = Math.round(a[i * 3 + 1] * 1e4), z = Math.round(a[i * 3 + 2] * 1e4);
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1);
    for (;;) {
      const j = table[h];
      if (j < 0) {
        table[h] = m;
        q[m * 3] = x; q[m * 3 + 1] = y; q[m * 3 + 2] = z;
        pos[m * 3] = a[i * 3]; pos[m * 3 + 1] = a[i * 3 + 1]; pos[m * 3 + 2] = a[i * 3 + 2];
        index[k] = m++;
        break;
      }
      if (q[j * 3] === x && q[j * 3 + 1] === y && q[j * 3 + 2] === z) { index[k] = j; break; }
      h = (h + 1) & (size - 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, m * 3), 3));
  g.setIndex(new THREE.BufferAttribute(m < 65536 ? new Uint16Array(index) : index, 1));
  return g;
}

let shadowSpots = 0;
function placeStatue({ s, spec, room, obj }) {
  parent = room.group;
  curY = room.y + (spec.y ?? 0);
  obj.rotation.y = spec.rot;
  if (spec.mirror) obj.scale.x = -1;
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new V3());
  obj.traverse((m) => {
    if (!m.isMesh) return;
    m.castShadow = !touch;
    if (spec.keep) return;
    const src = m.geometry, p = src.attributes.position, a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { a[i * 3] = p.getX(i); a[i * 3 + 1] = p.getY(i); a[i * 3 + 2] = p.getZ(i); }
    m.geometry = weld(a, src.index?.array);
    src.dispose();
    m.geometry.computeVertexNormals();
    const nn = m.geometry.attributes.normal;
    for (let i = 0; i < nn.count; i++) if (!nn.getX(i) && !nn.getY(i) && !nn.getZ(i)) nn.setXYZ(i, 0, 1, 0);
    m.material = M[spec.mat] ?? M.marbleStatue;
    m.receiveShadow = true;
  });
  const plinthH = spec.plinth ?? 0.8;
  const pad = spec.pad ?? 0.5, px = size.x + pad, pz = size.z + pad;
  let top = spec.y ?? 0;
  for (let i = spec.steps ?? 0; i > 0; i--) {
    add(boxM(px + i, 0.3, pz + i), M.plinth, spec.x, top + 0.15, spec.z).castShadow = true;
    top += 0.3;
  }
  if (plinthH && spec.pedestal) {
    add(boxM(px + 0.2, 0.25, pz + 0.2), M.stone, spec.x, top + 0.125, spec.z).castShadow = true;
    add(boxM(px, plinthH - 0.4, pz), M.stone, spec.x, top + 0.25 + (plinthH - 0.4) / 2, spec.z).castShadow = true;
    add(boxM(px + 0.16, 0.15, pz + 0.16), M.stone, spec.x, top + plinthH - 0.075, spec.z).castShadow = true;
  } else if (plinthH) add(boxM(px, plinthH, pz), M[spec.plinthMat] ?? (spec.glass ? M.base : M.plinth), spec.x, top + plinthH / 2, spec.z).castShadow = true;
  top += plinthH;
  if (spec.glass) {
    const gh = spec.gh ?? size.y + 0.25, fm = M[spec.frame ?? 'gilt'], t = spec.frame ? 0.015 : 0.012;
    add(boxM(px + 0.03, 0.02, pz + 0.03), fm, spec.x, top - 0.01, spec.z);
    add(boxM(px, gh, pz), M.caseGlass, spec.x, top + gh / 2, spec.z);
    add(boxM(px + 0.02, 0.02, pz + 0.02), fm, spec.x, top + gh, spec.z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(boxM(t, gh, t), fm, spec.x + (sx * px) / 2, top + gh / 2, spec.z + (sz * pz) / 2);
  }
  const blob = add(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), M.contact, spec.x, top + 0.004, spec.z);
  blob.scale.set(Math.min(px, size.x * 1.15), 1, Math.min(pz, size.z * 1.15));
  obj.position.set(spec.x, top - box.min.y - (spec.sink ?? 0), spec.z);
  parent.add(obj);
  if (spec.paint) paint(obj, spec.paint);
  const st = spec.steps ?? 0;
  obstacle(spec.x, spec.z, px + st, pz + st);
  if (spec.back) { const bw = Math.max(size.x, size.z) - 0.2, bx = spec.x - (Math.sin(spec.rot) * spec.back) / 2, bz = spec.z - (Math.cos(spec.rot) * spec.back) / 2, along = Math.abs(Math.sin(spec.rot)) < 0.5; obstacle(bx, bz, along ? bw : spec.back, along ? spec.back : bw); }
  const proxy = add(new THREE.BoxGeometry(px, top + size.y, pz), M.hidden, spec.x, (top + size.y) / 2, spec.z, 0, true);
  proxy.visible = false;
  const front = new V3(Math.sin(spec.rot), 0, Math.cos(spec.rot));
  if (spec.back) add(boxM(Math.max(size.x, size.z) - 0.2, size.y, spec.back), M[spec.mat], spec.x - (front.x * spec.back) / 2, top + size.y / 2, spec.z - (front.z * spec.back) / 2, spec.rot).castShadow = true;
  const spot = new THREE.SpotLight(0xfff0da, spec.spot ?? 200, 0, 0.42, 0.65, 2);
  spot.position.set(spec.x, room.h - 0.5, spec.z).addScaledVector(front, 3.5).add(new V3(1.2, 0, 0));
  spot.target.position.set(spec.x, top + size.y * 0.55, spec.z);
  spot.castShadow = shadowSpots++ < 7 && !touch && !s.proc;
  spot.shadow.mapSize.setScalar(touch ? 1024 : 2048);
  spot.shadow.bias = -0.0004;
  spot.shadow.normalBias = 0.02;
  if (spec.spot !== 0) parent.add(spot, spot.target);
  renderer.shadowMap.needsUpdate = true;
  const item = { kind: 'statue', a: s, room, foot: room.y + (spec.foot ?? spec.y ?? 0), target: new V3(spec.x, room.y + top + size.y * 0.55, spec.z), height: size.y, width: Math.max(size.x, size.z), rot: spec.rot, base: room.y + top };
  parent = world;
  curY = 0;
  proxy.userData.item = spec.mirror ? items.find((x) => x.a === s) ?? item : item;
  return item;
}

function paint(obj, fn) {
  obj.updateMatrixWorld(true);
  const inv = obj.matrixWorld.clone().invert(), v = new V3(), n = new V3(), lo = new V3(Infinity, Infinity, Infinity), hi = lo.clone().negate(), c = new THREE.Color(), meshes = [];
  obj.traverse((m) => m.isMesh && meshes.push(m));
  const local = (m, i) => v.fromBufferAttribute(m.geometry.attributes.position, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
  for (const m of meshes) for (let i = 0; i < m.geometry.attributes.position.count; i++) { local(m, i); lo.min(v); hi.max(v); }
  for (const m of meshes) {
    const { position: p, normal: nn } = m.geometry.attributes, cols = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      local(m, i);
      n.fromBufferAttribute(nn, i).transformDirection(m.matrixWorld).transformDirection(inv);
      c.set(fn((v.y - lo.y) / (hi.y - lo.y), (2 * (v.x - lo.x)) / (hi.x - lo.x) - 1, (2 * (v.z - lo.z)) / (hi.z - lo.z) - 1, n.z, n.y)).toArray(cols, i * 3);
    }
    m.geometry.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }
}

const state = { mode: 'walk', pos: new V3(START.x, (START.y ?? 0) + EYE, START.z), yaw: START.yaw, pitch: -0.02 };
let glide = null;
let focus = null;
let tour = null;

function setPose(p) {
  state.pos.copy(p.pos);
  state.yaw = p.yaw;
  state.pitch = p.pitch;
}

let occluded = 0, sideOcc = 0;
function fitDist(w, h, margin) {
  const t = tanHalf(), share = (innerHeight - occluded) / innerHeight;
  return Math.max((h * margin) / 2 / t / share, (w * margin) / 2 / (t * camera.aspect) / (1 - sideOcc / innerWidth));
}

function setOcclusion() {
  const open = !$('#card').hidden, bottom = innerWidth <= 640;
  occluded = open && bottom ? $('#card').offsetHeight + 60 : 0;
  sideOcc = open && !bottom ? $('#card').getBoundingClientRect().right : 0;
  if (occluded) camera.setViewOffset(innerWidth, innerHeight, 0, (occluded - 60) / 2 - 30, innerWidth, innerHeight);
  else if (sideOcc) camera.setViewOffset(innerWidth, innerHeight, -sideOcc / 2, 0, innerWidth, innerHeight);
  else camera.clearViewOffset();
  if (focus) {
    const atFit = focus.tdist >= focus.dFit * 0.98;
    ({ dFit: focus.dFit, sweep: focus.sweep } = makeFocus(focus.item));
    focus.tdist = atFit ? focus.dFit : Math.min(focus.tdist, focus.dFit);
  }
}

function roomDepth(it, c, dir) {
  const free = (d) => {
    const x = c.x + dir.x * d, z = c.z + dir.z * d;
    return inRect(it.room, x, z, 0.3) && c.y + dir.y * d > it.foot + 0.6 && !(it.room.partitions ?? []).some((p) => Math.abs(x - p.cx) < p.w / 2 + 0.3 && Math.abs(z - p.cz) < p.d / 2 + 0.3)
      && (it.kind !== 'statue' || !obsNear(x, z).some((o) => Math.abs(o.y - it.foot) < 1.6 && x > o.x0 - 0.3 && x < o.x1 + 0.3 && z > o.z0 - 0.3 && z < o.z1 + 0.3));
  };
  let d = 0.5;
  while (d < 8 && !free(d)) d += 0.25;
  while (d < 30 && free(d)) d += 0.25;
  return d - 0.3;
}

function makeFocus(item) {
  if (item.kind === 'painting') {
    const fw = item.w + 2 * item.f, fh = item.h + 2 * item.f;
    const dFit = Math.min(fitDist(fw, fh, touch ? 1.12 : 1.22), roomDepth(item, item.center, item.n));
    const pxPerM = 4096 / Math.max(item.w, item.h);
    const dMin = Math.max(0.1, renderer.domElement.height / (pxPerM * 1.6) / (2 * tanHalf()));
    return { item, dist: dFit, tdist: dFit, dFit, dMin, pan: new THREE.Vector2(), tpan: new THREE.Vector2() };
  }
  const phi = item.height < item.width * 0.6 ? 0.4 : 0.06, dir = (t) => new V3(Math.sin(t) * Math.cos(phi), Math.sin(phi), Math.cos(t) * Math.cos(phi));
  const reach = (a) => Math.min(roomDepth(item, item.target, dir(item.rot + a)), roomDepth(item, item.target, dir(item.rot - a)));
  const dFit = Math.min(fitDist(item.width * (touch && item.height > item.width ? 1.15 : 1.6), item.height, 1.35), reach(0));
  return { item, dist: dFit, tdist: dFit, dFit, dMax: Math.max(dFit, Math.min(dFit * 1.5, reach(0))), dMin: Math.min(1.0, dFit * 0.6), theta: item.rot, ttheta: item.rot, phi, tphi: phi, sweep: [0.7, 0.35].find((a) => reach(a) >= dFit) ?? 0 };
}

function poseOf(f) {
  const it = f.item;
  if (it.kind === 'painting') {
    const up = it.n.y ? new V3(0, 0, 1) : UP, right = up.clone().cross(it.n);
    const pos = it.center.clone().addScaledVector(it.n, f.dist).addScaledVector(right, f.pan.x).addScaledVector(up, f.pan.y);
    return { pos, yaw: Math.atan2(it.n.x, it.n.z), pitch: Math.asin(-it.n.y) * 0.999 };
  }
  const c = Math.cos(f.phi);
  const pos = it.target.clone().add(new V3(Math.sin(f.theta) * c, Math.sin(f.phi), Math.cos(f.theta) * c).multiplyScalar(f.dist));
  return { pos, ...lookAngles(pos, it.target) };
}

function lookAngles(from, to) {
  const d = to.clone().sub(from);
  return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) };
}

function clampPan(f) {
  if (f.item.kind !== 'painting') return;
  const visH = 2 * f.tdist * tanHalf(), visW = visH * camera.aspect;
  const mx = Math.max(0, f.item.w / 2 + f.item.f - visW / 2 + 0.05 * visW);
  const my = Math.max(0, f.item.h / 2 + f.item.f - visH / 2 + 0.05 * visH);
  f.tpan.x = clamp(f.tpan.x, -mx, mx);
  f.tpan.y = clamp(f.tpan.y, -my, my);
}

function zoomAt(factor, mx = innerWidth / 2, my = innerHeight / 2) {
  const f = focus;
  if (!f || state.mode !== 'focus') return;
  const old = f.tdist;
  f.tdist = clamp(old * factor, f.dMin, f.dMax ?? f.dFit * 1.15);
  if (f.item.kind === 'painting') {
    const visH = 2 * old * tanHalf(), visW = visH * camera.aspect, s = 1 - f.tdist / old;
    f.tpan.x += ((mx - sideOcc / 2) / innerWidth - 0.5) * visW * s;
    f.tpan.y -= (my / innerHeight - 0.5) * visH * s;
  }
  clampPan(f);
}

function glideTo(pose, then, dur) {
  const from = { pos: state.pos.clone(), yaw: state.yaw, pitch: state.pitch };
  const dist = from.pos.distanceTo(pose.pos);
  let dy = pose.yaw - from.yaw;
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  glide = { from, to: { ...pose, yaw: from.yaw + dy }, t: 0, dur: dur ?? clamp(0.5 + dist / 7, 0.6, 2.6), then };
  state.mode = 'glide';
}

async function teleport(apply, to) {
  const from = roomOf(state.pos), lv = to && from && to.y !== from.y && LEVELS.find((l) => l.n === to.level);
  $('#fadeLv').textContent = lv ? `${to.y > from.y ? 'Up' : 'Down'} to ${lv.name.replace(/ ·.*/, '')}` : '';
  $('#fadeRoom').textContent = to && to !== from ? to.name : '';
  $('#fade').classList.add('on');
  await sleep(lv ? 1500 : $('#fadeRoom').textContent ? 900 : 380);
  apply();
  const r = roomOf(state.pos);
  if (r) await Promise.all(items.filter((it) => it.kind === 'painting' && nearOf(r).has(it.room)).map((it) => loLoad(it.a)));
  for (const rm of ROOMS) delete rm.glow;
  hiTick = 1;
  await sleep(80);
  $('#fade').classList.remove('on');
}

function goTo(item, fromTour = false) {
  if (!fromTour) stopTour();
  const prev = focus?.item, foot = prev?.foot ?? state.pos.y - EYE;
  focus = null;
  showCard(item);
  const f = makeFocus(item);
  const pose = poseOf(f);
  focus = f;
  wantHi(item, false);
  const here = roomOf(state.pos), d = state.pos.distanceTo(pose.pos), n = Math.ceil(d / 0.4);
  const blocked = Array.from({ length: n }, (_, i) => new V3().lerpVectors(state.pos, pose.pos, (i + 0.5) / n))
    .some((q) => q.distanceTo(state.pos) > 1.2 && q.distanceTo(pose.pos) > 1.2 && !walkable(q.x, q.z, item.foot));
  if (fromTour && tour && here && (here !== item.room || d > 24 || blocked) && !item.walked) {
    item.walked = true;
    const t = tour;
    walkTour(item, t, foot, prev).then((ok) => { if (!ok && tour === t) { item.walked = 'fade'; goTo(item, true); } item.walked = false; });
    return;
  }
  const arrived = item.walked === true && here === item.room && d < 8;
  item.walked = false;
  if (!arrived && (here !== item.room || d > 24 || blocked)) {
    glide = null;
    state.mode = 'glide';
    teleport(() => {
      setPose(pose);
      state.mode = 'focus';
      if (!focus) { focus = f; exitFocus(); }
    }, item.room);
  } else glideTo(pose, 'focus');
}

function exitFocus() {
  stopTour();
  if (!focus) return;
  const it = focus.item;
  let p, look;
  if (it.kind === 'painting') {
    p = it.center.clone().addScaledVector(it.n, clamp(focus.dist, 2, 5)).setY(it.foot + EYE);
    look = it.center;
  } else {
    p = it.target.clone().add(new V3(Math.sin(focus.theta), 0, Math.cos(focus.theta)).multiplyScalar(Math.max(focus.dist, 3))).setY(it.foot + EYE);
    look = it.target;
  }
  p = nearestWalkable(p, it.room);
  focus = null;
  hideCard();
  glideTo({ pos: p, ...lookAngles(p, look) }, 'walk', 0.9);
}

function walkTo(p) {
  const from = state.pos.clone();
  const target = new V3(p.x, p.y + EYE, p.z);
  if (!walkable(target.x, target.z, p.y)) {
    const r = roomOf(target);
    if (!r) return;
    target.copy(nearestWalkable(target, r));
    if (!walkable(target.x, target.z, p.y)) return;
  }
  const start = spotNear(from, from.y - EYE), pts = start && route(start, target.clone().setY(target.y - EYE)), ls = pts && legs(pts);
  if (ls?.length === 1) follow(ls[0].walk);
}

const liftAt = (x, z, m = 0) => LIFTS.find((l) => inRect(l, x, z, m));
const ESC = [...RAMPS, ...DECOR].filter((e) => e.kind === 'escalator');
function footAt(x, z, foot) {
  const E = DECOR.find((d) => d.kind === 'escalator' && inRect(d, x, z));
  if (E) { const y = surfH(E, x, z); return Math.abs(y - foot) < 0.75 ? y : null; }
  const L = liftAt(x, z);
  if (!L) return heightAt(x, z, foot);
  const s = L.stops.find((s) => Math.abs(s.y - foot) < 0.75);
  return s ? s.y : null;
}

function route(from, goal) {
  const G = 0.5, O = 0.25, kx = (x) => Math.round((x - O) / G), at = (i) => i * G + O, lv = (y) => Math.round((y + 16) * 4);
  const key = (ix, iz, y) => ((ix + 400) * 1000 + iz + 500) * 200 + lv(y);
  const doors = LIFTS.flatMap((l) => l.stops.map((s) => [s.ob, s.ob.y]));
  for (const [o] of doors) o.y = 1e4;
  const heap = [], g = new Map(), prev = new Map(), node = new Map();
  const h = (ix, iz, y) => 1.3 * Math.hypot(at(ix) - goal.x, at(iz) - goal.z, (y - goal.y) * 3);
  const push = (n) => {
    heap.push(n);
    for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (heap[p].f <= heap[i].f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l].f < heap[m].f) m = l;
        if (r < heap.length && heap[r].f < heap[m].f) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  let sx = kx(from.x), sz = kx(from.z), sd = Infinity;
  const cx = sx, cz = sz;
  if (footAt(at(cx), at(cz), from.y) === null) for (const i of [cx - 1, cx, cx + 1]) for (const j of [cz - 1, cz, cz + 1]) {
    const d = Math.hypot(at(i) - from.x, at(j) - from.z);
    if (d < sd && footAt(at(i), at(j), from.y) !== null) { sd = d; sx = i; sz = j; }
  }
  const sk = key(sx, sz, from.y);
  g.set(sk, 0);
  node.set(sk, { ix: sx, iz: sz, y: from.y });
  push({ k: sk, f: h(sx, sz, from.y) });
  let end = null, n = 0;
  while (heap.length && n++ < 400000) {
    const { k, f } = pop(), c = node.get(k), gc = g.get(k);
    if (f - h(c.ix, c.iz, c.y) > gc + 1e-6) continue;
    if (Math.hypot(at(c.ix) - goal.x, at(c.iz) - goal.z) < 0.8 && Math.abs(c.y - goal.y) < 0.3) { end = k; break; }
    const nb = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue;
      const y = footAt(at(c.ix + dx), at(c.iz + dz), c.y);
      if (y !== null && (!(dx && dz) || (footAt(at(c.ix + dx), at(c.iz), c.y) !== null && footAt(at(c.ix), at(c.iz + dz), c.y) !== null))) {
        const e = ESC.find((e) => inRect(e, at(c.ix + dx), at(c.iz + dz))), wrong = e && Math.sign(y - c.y) === -(e.dir ?? 1) * Math.sign(e.y1 - e.y0);
        nb.push([c.ix + dx, c.iz + dz, y, Math.hypot(dx * G, dz * G, y - c.y) * (wrong ? 10 : 1)]);
      }
    }
    const L = liftAt(at(c.ix), at(c.iz), 0.3);
    if (L) for (const s of L.stops) if (Math.abs(s.y - c.y) > 0.1) nb.push([c.ix, c.iz, s.y, 6 + Math.abs(s.y - c.y)]);
    for (const [ix, iz, y, cost] of nb) {
      const nk = key(ix, iz, y), ng = gc + cost;
      if (ng >= (g.get(nk) ?? Infinity)) continue;
      g.set(nk, ng);
      prev.set(nk, k);
      node.set(nk, { ix, iz, y });
      push({ k: nk, f: ng + h(ix, iz, y) });
    }
  }
  for (const [o, y] of doors) o.y = y;
  if (end === null) return null;
  const pts = [];
  for (let k = end; k !== undefined; k = prev.get(k)) { const c = node.get(k); pts.unshift(new V3(at(c.ix), c.y, at(c.iz))); }
  pts[0].set(from.x, from.y, from.z);
  return pts;
}

function clearLine(a, b) {
  const n = Math.ceil(a.distanceTo(b) / 0.25);
  let y = a.y;
  for (let i = 1; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n;
    if (liftAt(x, z, -0.3) || (y = footAt(x, z, y)) === null) return false;
  }
  return Math.abs(y - b.y) < 0.1;
}

function legs(pts) {
  const out = [];
  let walk = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i], L = liftAt(p.x, p.z);
    if (!L) { walk.push(p); continue; }
    let j = i;
    while (j + 1 < pts.length && liftAt(pts[j + 1].x, pts[j + 1].z)) j++;
    out.push({ walk }, { L, to: pts[j].y });
    walk = [new V3((L.x0 + L.x1) / 2, pts[j].y, (L.z0 + L.z1) / 2)];
    i = j;
  }
  out.push({ walk });
  for (const leg of out) {
    if (!leg.walk) continue;
    const w = leg.walk, s = [w[0]];
    for (let i = 0; i < w.length - 1;) {
      let j = Math.min(w.length - 1, i + 60);
      while (j > i + 1 && !clearLine(w[i], w[j])) j--;
      s.push(w[j]);
      i = j;
    }
    leg.walk = s;
  }
  return out;
}

function spotNear(p, y, room) {
  for (let r = 0; r < 9; r += 0.5) for (let a = 0; a < 6.3; a += 0.5 / Math.max(r, 0.5)) {
    const x = p.x + r * Math.sin(a), z = p.z + r * Math.cos(a), h = footAt(x, z, y);
    if (h !== null && Math.abs(h - y) < 0.05 && (!room || roomOf(new V3(x, y + EYE, z)) === room)) return new V3(x, h, z);
  }
  return null;
}
const standAt = (item) => spotNear(poseOf(makeFocus(item)).pos, item.foot, item.room);

let trip = null;
const follow = (pts) => new Promise((res) => { trip = { pts, i: 1, v: 0, res }; state.mode = 'travel'; });
const until = (ok, t) => new Promise((res) => { const tick = () => (tour !== t || ok() ? res() : requestAnimationFrame(tick)); tick(); });

async function walkTour(item, t, foot, prev) {
  focus = null;
  hideCard();
  const goal = standAt(item), start = spotNear(state.pos, foot), back = prev && standAt(prev);
  const pts = goal && ((start && route(start, goal)) || (back && route(back, goal)));
  if (!pts) return false;
  for (const leg of legs(pts)) {
    if (tour !== t) break;
    if (leg.walk) { await follow(leg.walk); continue; }
    const { L, to } = leg, here = state.pos.y - EYE;
    if (Math.abs(L.y0 - here) > 0.05) { callLift(L, here, false, true); await until(() => !ride, t); }
    await until(() => L.door > 0.9, t);
    if (tour === t) await follow([state.pos.clone().setY(here), new V3((L.x0 + L.x1) / 2, here, (L.z0 + L.z1) / 2)]);
    if (tour === t) callLift(L, to, true, true);
    await until(() => !ride && L.door > 0.9, t);
  }
  if (tour !== t) { trip?.res(); trip = null; if (state.mode === 'travel') state.mode = 'walk'; return true; }
  goTo(item, true);
  return true;
}

function step(i) {
  if (!items.length) return;
  const cur = focus ? items.indexOf(focus.item) : nearestIndex();
  goTo(items[(cur + i + items.length) % items.length]);
}

function nearestIndex() {
  let best = 0, bd = Infinity;
  items.forEach((it, i) => {
    const d = (it.center ?? it.target).distanceTo(state.pos);
    if (it.room === roomNow && d < bd) { bd = d; best = i; }
  });
  return best;
}

function startTour(from) {
  const i = from ?? (focus ? items.indexOf(focus.item) : nearestIndex());
  tour = { i, hold: 0 };
  $('#tourBtn').classList.add('on');
  $('#tourBtn span').textContent = 'Pause tour';
  $('#tourBtn path').setAttribute('d', 'M8 5v14M16 5v14');
  goTo(items[i], true);
}

function stopTour() {
  if (trip) { const r = trip.res; trip = null; state.mode = 'walk'; r(); }
  if (!tour) return;
  tour = null;
  $('#tourBtn').classList.remove('on');
  $('#tourBtn span').textContent = 'Guided tour';
  $('#tourBtn path').setAttribute('d', 'M8 5l11 7-11 7z');
}

const HI_MAX = touch ? 3 : 8;
const hiList = [], hiq = [], cold = [];
function wantHi(item, full) {
  if (item.kind !== 'painting' || item.loading) return;
  const sfx = full && !touch ? '' : '-2k';
  if (item.hi && (item.sfx === sfx || item.sfx === '')) return;
  item.loading = true;
  loadHi(`art/${item.a.slug}${sfx}.jpg`).catch(() => loadHi(`art/${item.a.slug}.jpg`)).then(async ({ image: b }) => {
    const sh = Math.ceil(524288 / b.width), parts = await Promise.all(Array.from({ length: Math.ceil(b.height / sh) }, (_, i) => createImageBitmap(b, 0, i * sh, b.width, Math.min(sh, b.height - i * sh))));
    const t = Object.assign(new THREE.DataTexture(null, b.width, b.height), { colorSpace: THREE.SRGBColorSpace, anisotropy: ANISO, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, needsUpdate: true });
    t.source.dataReady = false;
    b.close();
    hiq.push({ item, t, sfx, parts, sh, k: -1 });
  }).catch(() => { item.loading = false; });
}
function hiStep(q) {
  if (q.k < 0) renderer.initTexture(q.t);
  else {
    const gl = renderer.getContext();
    renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(q.t).__webglTexture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, q.k * q.sh, gl.RGBA, gl.UNSIGNED_BYTE, q.parts[q.k]);
    if (q.k === q.parts.length - 1) gl.generateMipmap(gl.TEXTURE_2D);
    q.parts[q.k].close();
  }
  if (++q.k < q.parts.length) return;
  hiq.shift();
  hiApply(q);
}
function hiApply({ item, t, sfx }) {
  item.loading = false;
  settle();
  item.mat.map = t;
  if (item.hi) {
    item.hi.dispose();
    item.hi.image.close?.();
  } else hiList.push(item);
  item.hi = t;
  item.sfx = sfx;
  const far = (x) => (x === focus?.item || x === tour?.pre ? -1 : x.center.distanceTo(state.pos));
  while (hiList.length > HI_MAX) {
    const old = hiList.reduce((a, b) => (far(b) > far(a) ? b : a));
    hiList.splice(hiList.indexOf(old), 1);
    old.mat.map = old.lo;
    old.hi.dispose();
    old.hi.image.close?.();
    old.hi = null;
  }
}

function showCard(item) {
  const a = item.a;
  $('#cTitle').textContent = a.title;
  $('#cMeta').textContent = [a.artist, a.date].filter(Boolean).join(' · ');
  $('#cBlurb').textContent = a.blurb ?? '';
  $('#cFacts').replaceChildren(...(a.facts ?? []).map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  $('#cCount').textContent = `${items.indexOf(item) + 1} / ${items.length} · ${item.room.name}`;
  $('#cZoom').textContent = item.kind === 'painting'
    ? (touch ? 'Pinch or double-tap to zoom · drag to pan' : 'Scroll or double-click to zoom · drag to pan')
    : (touch ? 'Drag to walk around · pinch to zoom' : 'Drag to walk around · scroll to zoom');
  $('#cFactsH').hidden = !a.facts?.length;
  $('#cCredit').textContent = [a.license, item.kind === 'statue' && a.author].filter(Boolean).join(' · ');
  $('#card').hidden = false;
  setOcclusion();
  history.replaceState(null, '', `#art=${a.slug}`);
  if (listening) speak(a);
}

const tts = window.speechSynthesis;
let listening = false;
function pickVoice() {
  const vs = tts.getVoices().filter((v) => v.lang.startsWith('en'));
  const named = ['Microsoft Aria', 'Microsoft Guy', 'Google UK English Female', 'Google UK English Male', 'Google US English', 'Samantha', 'Daniel', 'Karen', 'Moira'];
  return vs.find((v) => /natural|premium|enhanced/i.test(v.name)) ?? named.map((n) => vs.find((v) => v.name.startsWith(n))).find(Boolean) ?? vs.find((v) => v.default && v.localService) ?? vs[0];
}
let guide = null;
async function getGuide() {
  guide ??= import('./guide.js').then((m) => m.createGuide($('#guide'), innerWidth <= 640 ? [60, 78] : [96, 124])).catch((e) => { console.warn('guide failed', e); return null; });
  return guide;
}
async function speak(a) {
  tts.cancel();
  const text = a.narration ?? [a.blurb, ...(a.facts ?? [])].filter(Boolean).join(' ');
  const voice = pickVoice();
  const parts = text.match(/[^.!?]+[.!?]+["”’]?|[^.!?]+$/g) ?? [];
  const gd = await getGuide();
  if (!listening) return;
  if (gd && $('#guide').hidden) { gd.show(); setOcclusion(); }
  parts.forEach((part, i) => {
    const u = new SpeechSynthesisUtterance(part.trim());
    Object.assign(u, { voice, lang: voice?.lang ?? 'en-GB', rate: 0.96 });
    u.onboundary = () => gd?.word();
    if (i === 0) u.onstart = () => gd?.start();
    if (i === parts.length - 1) u.onend = () => gd?.end();
    tts.speak(u);
  });
}
function setListening(on) {
  listening = on;
  $('#cListen').classList.toggle('on', on);
  $('#cListen .lbl').textContent = on ? 'Stop' : 'Listen';
  if (!on) { tts.cancel(); guide?.then((g) => { g?.hide(); setOcclusion(); }); }
  else {
    tts.speak(new SpeechSynthesisUtterance(''));
    if (focus) speak(focus.item.a);
  }
}
if (tts) {
  $('#cListen').hidden = false;
  $('#cListen').onclick = () => setListening(!listening);
  tts.getVoices();
}

function hideCard() {
  tts?.cancel();
  guide?.then((g) => g?.hide());
  $('#card').hidden = true;
  setOcclusion();
  history.replaceState(null, '', location.pathname);
}

const keys = new Set();
let fly = false;
function toggleFly() {
  if (fly) {
    for (let foot = state.pos.y - EYE + 0.5; foot > -12; foot -= 0.25) {
      const h = heightAt(state.pos.x, state.pos.z, foot);
      if (h === null) continue;
      state.pos.y = h + EYE;
      fly = false;
      break;
    }
  } else fly = true;
  const toast = $('#toast');
  toast.textContent = fly ? 'Fly mode · W/S/A/D, R up, C down, F to land' : 'Walking';
  toast.classList.remove('show');
  void toast.offsetWidth;
  toast.classList.add('show');
}
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.26, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false }));
ring.visible = false;
scene.add(ring);

function pick(x, y) {
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(pickables, false)[0];
  return hit ? { item: hit.object.userData.item, floor: hit.object.userData.floor, ticket: hit.object.userData.ticket, press: hit.object.userData.press, point: hit.point } : null;
}

function onTap(x, y, double) {
  if (state.mode === 'focus' && double) {
    if (focus.tdist <= focus.dMin * 1.3) zoomAt(focus.dFit / focus.tdist);
    else zoomAt(0.4, x, y);
    return;
  }
  const hit = pick(x, y);
  if (!hit) return;
  if (hit.ticket) { $('#tickets').hidden = false; return; }
  if (hit.press) return hit.press();
  if (hit.item && hit.item !== focus?.item) return goTo(hit.item);
  if (state.mode === 'walk' && hit.floor) walkTo(hit.point);
}

const ptrs = new Map();
let downAt = null, lastTap = 0, pinch = 0, hoverAt = null;
const el = renderer.domElement;

el.addEventListener('pointerdown', (e) => {
  el.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 1) downAt = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
  else downAt = null;
  stopTour();
  $('#hint').classList.add('gone');
});

el.addEventListener('pointermove', (e) => {
  hoverAt = { x: e.clientX, y: e.clientY };
  const prev = ptrs.get(e.pointerId);
  if (!prev) return;
  const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
  prev.x = e.clientX;
  prev.y = e.clientY;
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch && state.mode === 'focus') zoomAt(pinch / d, (a.x + b.x) / 2, (a.y + b.y) / 2);
    pinch = d;
    return;
  }
  if (downAt) downAt.moved += Math.abs(dx) + Math.abs(dy);
  if (state.mode === 'walk') {
    const k = touch ? 0.0045 : 0.0032;
    state.yaw += dx * k;
    state.pitch = clamp(state.pitch + dy * k, -1.2, 1.2);
  } else if (state.mode === 'focus') {
    if (focus.item.kind === 'painting') {
      const per = (2 * focus.dist * tanHalf()) / innerHeight;
      focus.tpan.x -= dx * per;
      focus.tpan.y += dy * per;
      clampPan(focus);
    } else {
      focus.ttheta -= dx * 0.006;
      focus.tphi = clamp(focus.tphi + dy * 0.004, -0.2, 0.9);
    }
  }
});

const up = (e) => {
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2) pinch = 0;
  if (downAt && ptrs.size === 0 && downAt.moved < 8 && performance.now() - downAt.t < 450) {
    const now = performance.now();
    const double = now - lastTap < 320;
    lastTap = double ? 0 : now;
    onTap(e.clientX, e.clientY, double);
  }
  if (ptrs.size === 0) downAt = null;
};
el.addEventListener('pointerup', up);
el.addEventListener('pointercancel', up);
el.addEventListener('pointerleave', () => { hoverAt = null; ring.visible = false; });

el.addEventListener('wheel', (e) => {
  e.preventDefault();
  stopTour();
  const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  if (state.mode === 'focus') zoomAt(Math.exp(dy * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY);
  else if (state.mode === 'walk') {
    const s = clamp(-dy * 0.004, -2, 2), n = Math.ceil(Math.abs(s) / 0.2);
    for (let i = 0; i < n && tryMove((-Math.sin(state.yaw) * s) / n, (-Math.cos(state.yaw) * s) / n); i++);
  }
}, { passive: false });

addEventListener('keydown', (e) => {
  if (e.target.closest?.('button, input') || !$('#welcome').hidden) return;
  keys.add(e.code);
  $('#hint').classList.add('gone');
  if (e.code === 'Space') { e.preventDefault(); tour ? stopTour() : startTour(); return; }
  if (e.code !== 'Space' && !e.repeat) stopTour();
  if (e.code === 'KeyF' && !e.repeat && state.mode === 'walk' && new URLSearchParams(location.hash.slice(1)).has('fly')) toggleFly();
  if (state.mode === 'focus') {
    if (e.code === 'Escape') exitFocus();
    else if (e.code === 'ArrowRight') step(1);
    else if (e.code === 'ArrowLeft') step(-1);
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') zoomAt(0.7);
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') zoomAt(1.4);
  }
  if (e.code === 'Escape') closeMenu();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  composer?.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  setOcclusion();
});

$('#cClose').onclick = exitFocus;
$('#cPrev').onclick = () => step(-1);
$('#cNext').onclick = () => step(1);
$('#tourBtn').onclick = () => (tour ? stopTour() : startTour());
$('#fsBtn').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}));
$('#menuBtn').onclick = () => ($('#menu').hidden ? openMenu() : closeMenu());
$('#cMore').onclick = () => { $('#card').classList.toggle('open'); setOcclusion(); };

function openMenu() {
  const list = $('#menuList');
  list.replaceChildren();
  const entry = (title, sub, fn) => {
    const b = document.createElement('button');
    b.innerHTML = '<b></b><span></span>';
    b.querySelector('b').textContent = title;
    b.querySelector('span').textContent = sub;
    b.onclick = () => { closeMenu(); fn(); };
    list.append(b);
    return b;
  };
  list.append(Object.assign(document.createElement('h2'), { textContent: 'Places' }));
  entry('Cour Napoléon', 'Outside the Pyramid · fountains', () => jumpTo({ x: 0, z: 24, y: COURT.y, yaw: 0 }));
  entry('Hall Napoléon', 'Entrance under the Pyramid · tickets', () => jumpTo(START));
  const lift = LIFTS[0];
  if (lift) entry('Lifts', 'Levels 0, 1 and 2', () => jumpTo({ x: (lift.x0 + lift.x1) / 2 - 3.2, z: (lift.z0 + lift.z1) / 2, y: lift.stops.reduce((a, s) => (Math.abs(s.y - state.pos.y + EYE) < Math.abs(a.y - state.pos.y + EYE) ? s : a)).y, yaw: -Math.PI / 2 }));
  entry('Medieval Louvre', 'Moat · Crypt of the Sphinx', () => jumpTo({ x: 20, z: -2, y: -10, yaw: -Math.PI / 2 }));
  let head = '';
  for (const r of ROOMS.filter((x) => items.some((it) => it.room === x)).sort((a, b) => b.level - a.level || (WING[a.id] ?? 'Denon').localeCompare(WING[b.id] ?? 'Denon') || rank(a) - rank(b))) {
    const h = `Level ${r.level < 0 ? '−' : ''}${Math.abs(r.level)} · ${WING[r.id] ?? 'Denon'}`;
    if (h !== head) list.append(Object.assign(document.createElement('h2'), { textContent: (head = h) }));
    list.append(Object.assign(document.createElement('h3'), { textContent: r.room ? `${r.name} · ${r.room}` : r.name }));
    for (const it of items.filter((x) => x.room === r)) entry(it.a.title, it.a.artist ?? '', () => goTo(it)).classList.toggle('on', it === focus?.item);
  }
  $('#menu').hidden = false;
  $('#menu button.on')?.scrollIntoView({ block: 'center' });
}
function jumpTo(p) {
  stopTour();
  focus = null;
  hideCard();
  state.mode = 'glide';
  teleport(() => { setPose({ pos: new V3(p.x, (p.y ?? 0) + EYE, p.z), yaw: p.yaw ?? 0, pitch: 0 }); state.mode = 'walk'; });
}
function closeMenu() { $('#menu').hidden = true; }

const clock = new THREE.Clock();
let ride = null, liftKey = '', actx;
function ding(n) {
  for (let i = 0; i < n; i++) {
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * 0.35;
    o.frequency.value = 1046.5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.1, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    o.connect(g).connect(actx.destination);
    o.start(t);
    o.stop(t + 1.25);
  }
}
function liftUI() {
  const foot = state.pos.y - EYE, el = $('#lift');
  const L = (ride?.rider && ride.L) || LIFTS.find((l) => state.pos.x > l.x0 - 3 && state.pos.x < l.x1 + 3 && state.pos.z < l.z0 + 3 && state.pos.z > l.z1 - 3 && l.stops.some((s) => Math.abs(s.y - foot) < 0.3));
  if (!L || state.mode === 'focus') { el.hidden = true; liftKey = ''; return; }
  const inside = inRect(L, state.pos.x, state.pos.z) && Math.abs(L.y0 - foot) < 0.3;
  const here = L.stops.find((s) => Math.abs(s.y - foot) < 0.3);
  const key = `${inside}|${Math.abs(L.y0 - foot) < 0.3}|${!!ride}|${here?.y}`;
  el.hidden = false;
  if (key === liftKey) return;
  liftKey = key;
  const btns = $('#liftBtns');
  btns.replaceChildren();
  const btn = (label, sub, fn, on) => {
    const b = document.createElement('button');
    b.className = `pill${on ? ' on' : ''}`;
    b.innerHTML = '<b></b><span></span>';
    b.querySelector('b').textContent = label;
    b.querySelector('span').textContent = sub;
    b.onclick = fn;
    btns.append(b);
  };
  if (ride) { $('#liftMsg').textContent = 'Lift moving…'; return; }
  if (!inside) {
    if (Math.abs(L.y0 - foot) < 0.3) $('#liftMsg').textContent = 'The lift is here. Step inside to choose a floor.';
    else { $('#liftMsg').textContent = 'Lifts to every floor'; btn('Call lift', '', () => callLift(L, here.y, false)); }
    return;
  }
  $('#liftMsg').textContent = 'Choose a floor';
  for (const st of [...L.stops].reverse()) {
    const lv = LEVELS.find((l) => Math.abs(l.y - st.y) < 0.1);
    btn(st.label, lv?.name.split('· ')[1] ?? '', () => callLift(L, st.y, true), st === here);
  }
}
function callLift(L, y, rider, keep) {
  if (ride || Math.abs(L.y0 - y) < 0.05) return;
  if (!keep) stopTour();
  actx ??= new AudioContext();
  const face = { N: 0, W: Math.PI / 2, S: Math.PI, E: -Math.PI / 2 }[L.face] ?? state.yaw;
  ride = { L, from: L.y0, to: y, t: 0, dur: 2.5 + Math.abs(y - L.y0) / 3.5, rider, yaw0: state.yaw, turn: Math.atan2(Math.sin(face - state.yaw), Math.cos(face - state.yaw)) };
  if (rider) state.mode = 'lift';
  liftKey = '';
  liftUI();
}
let roomNow = null, hiTick = 1;
const onEdge = (d, r) => d.y > r.y - 0.01 && d.y < r.y + r.h - 1 && (d.wall === 'x'
  ? (Math.abs(d.x - r.x0) < 0.01 || Math.abs(d.x - r.x1) < 0.01) && d.z < r.z0 && d.z > r.z1
  : (Math.abs(d.z - r.z0) < 0.01 || Math.abs(d.z - r.z1) < 0.01) && d.x > r.x0 && d.x < r.x1);
const spare = { spots: [], n: 0 };
function pad(n = spare.n) {
  let c = 0;
  for (const rm of ROOMS) for (const l of rm.lights) if (l.visible && l.isSpotLight) c++;
  while (spare.spots.length < n - c) scene.add(spare.spots[spare.spots.push(new THREE.SpotLight(0, 0)) - 1]);
  spare.spots.forEach((l, i) => (l.visible = i < n - c));
}
const nearOf = (r) => (r.near ??= new Set([r, ...ROOMS.filter((o) => DOORS.some((d) => onEdge(d, r) && onEdge(d, o)))]));
const cull = (foot, here = roomNow, boxed = ride?.rider && !ride.L.door) => {
  const far = here && (here.far ??= new Set([...nearOf(here)].flatMap((r) => [...nearOf(r)])));
  for (const rm of ROOMS) {
    const level = rm.y < foot + 4 && rm.y + rm.h > foot - 1;
    rm.group.visible = !boxed && (here === COURT || (here === HALLR && foot > -2.5) ? nearOf(HALLR).has(rm) : (level && rm.y > foot - 4) || (far ? far.has(rm) : rm.y < foot + 10.5 && rm.y + rm.h > foot - 8));
    if (!rm.lights) { rm.lights = []; rm.group.traverse((o) => o.isLight && rm.lights.push(o)); }
    rm.lit = here ? nearOf(here).has(rm) : level;
  }
  court.visible = !boxed && (here === COURT || here === HALLR || (foot > -2.5 && foot < -0.5));
};
COURT.near = new Set([COURT, HALLR]);
const fwd = new V3(), right = new V3(), vel = new V3(), want = new V3();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let camY = null, camVy = 0, stride = 0;

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const k = 1 - Math.exp(-dt * 9);
  pistonTick?.(clock.elapsedTime);
  if (court.visible) courtTick?.(clock.elapsedTime);
  for (const e of ESC) e.tick?.(clock.elapsedTime);
  for (const L of LIFTS) {
    const foot = state.pos.y - EYE, dx = L.face === 'W' ? L.x0 : L.face === 'E' ? L.x1 : (L.x0 + L.x1) / 2, dz = L.face === 'N' ? L.z0 : L.face === 'S' ? L.z1 : (L.z0 + L.z1) / 2;
    const near = Math.abs(L.y0 - foot) < 0.3 && (inRect(L, state.pos.x, state.pos.z) || Math.hypot(state.pos.x - dx, state.pos.z - dz) < 2.6);
    L.door = clamp(L.door + (ride?.L !== L && near ? 1 : -1) * dt / 1.1, 0, 1);
    let v = 0;
    if (ride?.L === L && !L.door) {
      if (!ride.t) hiTick = 1;
      const t = (ride.t = Math.min(1, ride.t + dt / ride.dur)), e = t * t * t * (t * (t * 6 - 15) + 10);
      v = 16 * t * t * (1 - t) * (1 - t);
      L.y0 = L.y1 = ride.from + (ride.to - ride.from) * e;
      if (ride.rider) { state.pos.y = L.y0 + EYE + 0.003 * Math.sin(clock.elapsedTime * 13) * v; state.yaw = ride.yaw0 + ride.turn * Math.min(1, t * 2.5); }
      if (t >= 1) { ding(ride.to > ride.from ? 1 : 2); if (ride.rider) state.mode = 'walk'; ride = null; hiTick = 1; liftUI(); }
    }
    L.rider = !!ride?.rider;
    L.draw(ride?.to, ride && L.door === 0 ? Math.sign(ride.to - ride.from) : 0, v, clock.elapsedTime);
  }
  if (state.mode === 'glide' && glide) {
    glide.t += dt / glide.dur;
    const t = Math.min(glide.t, 1), e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    state.pos.lerpVectors(glide.from.pos, glide.to.pos, e);
    state.yaw = glide.from.yaw + (glide.to.yaw - glide.from.yaw) * e;
    state.pitch = glide.from.pitch + (glide.to.pitch - glide.from.pitch) * e;
    if (t >= 1) { state.mode = glide.then; glide = null; }
  } else if (state.mode === 'walk') {
    const run = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 9 : 4.3) * (fly ? 2 : 1);
    let f = 0, s = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyD')) s += 1;
    if (keys.has('KeyA')) s -= 1;
    if (keys.has('ArrowLeft') || keys.has('KeyQ')) state.yaw += dt * 1.6;
    if (keys.has('ArrowRight') || keys.has('KeyE')) state.yaw -= dt * 1.6;
    want.set(0, 0, 0);
    if (f || s) {
      const c = fly ? Math.cos(state.pitch) : 1;
      fwd.set(-Math.sin(state.yaw) * c, fly ? Math.sin(state.pitch) : 0, -Math.cos(state.yaw) * c);
      right.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
      want.copy(fwd.multiplyScalar(f).addScaledVector(right, s).normalize().multiplyScalar(run));
    }
    if (fly) want.y += ((keys.has('KeyR') ? 1 : 0) - (keys.has('KeyC') ? 1 : 0)) * run;
    vel.lerp(want, 1 - Math.exp(-dt * (f || s ? 7 : 10)));
    const mx = vel.x * dt, mz = vel.z * dt;
    if (fly) state.pos.addScaledVector(vel, dt);
    else if (vel.lengthSq() > 1e-4 && !tryMove(mx, mz)) {
      if (tryMove(mx, 0)) vel.z = 0;
      else if (tryMove(0, mz)) vel.x = 0;
      else vel.set(0, 0, 0);
    }
    if (!fly) stride += vel.length() * dt;
  } else if (state.mode === 'travel' && trip) {
    const foot = state.pos.y - EYE, esc = RAMPS.find((r) => inRect(r, state.pos.x, state.pos.z)), last = trip.pts.at(-1);
    const left = Math.hypot(last.x - state.pos.x, last.z - state.pos.z) + trip.pts.slice(trip.i).reduce((a, p, j, arr) => a + (j ? Math.hypot(p.x - arr[j - 1].x, p.z - arr[j - 1].z) : 0), 0);
    const esc2 = esc ?? DECOR.find((d) => inRect(d, state.pos.x, state.pos.z)) ?? (spiralAt(state.pos.x, state.pos.z)?.length ? HALL.spiral : undefined), top = esc2 ? (esc2.kind === 'escalator' ? ESC_V : 1.8) : clamp(left / 6, 4.2, 7);
    trip.v = Math.min(top, trip.v + dt * 3, 0.5 + 2 * Math.sqrt(left));
    let go = trip.v * dt;
    const x0 = state.pos.x, z0 = state.pos.z;
    while (go > 0 && trip.i < trip.pts.length) {
      const p = trip.pts[trip.i], dx = p.x - state.pos.x, dz = p.z - state.pos.z, d = Math.hypot(dx, dz);
      if (d <= go) { state.pos.x = p.x; state.pos.z = p.z; go -= d; trip.i++; } else { state.pos.x += (dx / d) * go; state.pos.z += (dz / d) * go; go = 0; }
    }
    const fy = (footAt(state.pos.x, state.pos.z, foot) ?? footAt(state.pos.x, state.pos.z, trip.pts[trip.i - 1].y) ?? foot) + EYE;
    state.pos.y += Math.abs(fy - state.pos.y) > 0.3 ? (fy - state.pos.y) * (1 - Math.exp(-dt * 4)) : fy - state.pos.y;
    vel.set((state.pos.x - x0) / dt, 0, (state.pos.z - z0) / dt);
    stride += esc2?.kind === 'escalator' ? 0 : vel.length() * dt;
    let ahead = trip.pts[Math.min(trip.i, trip.pts.length - 1)];
    for (let j = trip.i; j < trip.pts.length && Math.hypot(ahead.x - state.pos.x, ahead.z - state.pos.z) < 2.5; j++) ahead = trip.pts[j];
    let far = ahead;
    for (let j = trip.i; j < trip.pts.length && Math.hypot(far.x - state.pos.x, far.z - state.pos.z) < 7; j++) far = trip.pts[j];
    const ax = ahead.x - state.pos.x, az = ahead.z - state.pos.z, slope = Math.atan2(far.y - foot, Math.max(1, Math.hypot(far.x - state.pos.x, far.z - state.pos.z)));
    if (Math.hypot(ax, az) > 0.3) {
      const dy = Math.atan2(-ax, -az) - state.yaw;
      state.yaw += Math.atan2(Math.sin(dy), Math.cos(dy)) * (1 - Math.exp(-dt * 3.5));
      state.pitch += (clamp(slope * (slope > 0 ? 0.9 : 0.35), -0.2, 0.4) - 0.03 - state.pitch) * (1 - Math.exp(-dt * 2.5));
    }
    if (esc2?.kind === 'escalator') vel.set(0, 0, 0);
    if (trip.i >= trip.pts.length) { const r = trip.res; trip = null; state.mode = 'walk'; r(); }
  } else if (state.mode === 'focus' && focus) {
    if (tour) {
      tour.hold += dt;
      const nx = items[(tour.i + 1) % items.length];
      if (tour.hold > 1.5 && tour.pre !== nx) wantHi((tour.pre = nx), false);
      if (focus.item.kind === 'statue') focus.ttheta = focus.item.rot + focus.sweep * Math.sin(tour.hold * 0.3);
      else focus.tdist = Math.max(focus.dFit * (touch ? 0.97 : 0.9), focus.tdist * (1 - dt * 0.012));
      if (tour.hold > (focus.item.kind === 'statue' ? 15 : 9) && !(listening && tts.speaking)) {
        tour.i = (tour.i + 1) % items.length;
        tour.hold = 0;
        goTo(items[tour.i], true);
      }
    }
    if (focus && state.mode === 'focus') {
      focus.dist += (focus.tdist - focus.dist) * k;
      if (focus.pan) focus.pan.lerp(focus.tpan, k);
      else {
        focus.theta += (focus.ttheta - focus.theta) * k;
        focus.phi += (focus.tphi - focus.phi) * k;
      }
      setPose(poseOf(focus));
    }
  }
  const moving = state.mode === 'walk' || state.mode === 'travel';
  if (!moving) vel.set(0, 0, 0);
  if (camY === null || !moving || Math.abs(state.pos.y - camY) > 1.5) { camY = state.pos.y; camVy = 0; }
  else { camVy += (196 * (state.pos.y - camY) - 28 * camVy) * dt; camY += camVy * dt; }
  const sp = calm ? 0 : Math.min(1, vel.length() / 3.6), ph = (stride * Math.PI) / 0.75, sway = 0.012 * sp * Math.sin(ph);
  camera.position.set(state.pos.x + Math.cos(state.yaw) * sway, camY + 0.02 * sp * Math.sin(2 * ph), state.pos.z - Math.sin(state.yaw) * sway);
  camera.rotation.set(state.pitch, state.yaw, 0, 'YXZ');

  ring.visible = false;
  el.style.cursor = '';
  if (!touch && hoverAt && !ptrs.size && state.mode !== 'glide') {
    const hit = vel.lengthSq() < 0.01 && pick(hoverAt.x, hoverAt.y);
    for (const it of items) if (it.frameMat) it.frameMat.emissive.setHex(0);
    if (hit?.item && hit.item !== focus?.item) {
      el.style.cursor = 'pointer';
      hit.item.frameMat?.emissive.setHex(0x2a1e08);
    } else if (hit?.floor && state.mode === 'walk' && walkable(hit.point.x, hit.point.z, hit.point.y)) {
      ring.position.set(hit.point.x, hit.point.y + 0.012, hit.point.z);
      ring.visible = true;
    }
  }

  if (hiq.length) hiStep(hiq[0]);
  for (const t0 = performance.now(); cold.length && performance.now() - t0 < 4;) renderer.initTexture(cold.pop());
  if ((hiTick += dt) > 0.4) {
    hiTick = 0;
    const px = renderer.domElement.height / (2 * tanHalf());
    for (const it of items) {
      if (it.kind !== 'painting') continue;
      const d = it.center.distanceTo(state.pos), need = (Math.max(it.w, it.h) * px) / d;
      if (need > 1024 || d < 3.5) wantHi(it, need > 2048);
    }
    liftUI();
    cull(state.pos.y - EYE);
    const r = roomOf(state.pos) ?? (Math.abs(state.pos.y - EYE - COURT.y) < 0.3 ? (inCourt(state.pos.x, state.pos.z) ? COURT : inRect(HALLR, state.pos.x, state.pos.z) ? HALLR : null) : null);
    if (r && r !== roomNow && !ride) {
      roomNow = r;
      $('#roomName').textContent = `Level ${r.level < 0 ? '−' : ''}${Math.abs(r.level)} · ${r.name}`;
      const toast = $('#toast');
      toast.textContent = r.name;
      toast.classList.remove('show');
      void toast.offsetWidth;
      if ($('#welcome').hidden && !focus) toast.classList.add('show');
    }
  }
  for (const rm of ROOMS) {
    rm.glow = clamp((rm.glow ?? +rm.lit) + (rm.lit ? dt : -dt) / 0.6, 0, 1);
    for (const l of rm.lights) {
      l.userData.i0 ??= l.intensity;
      l.intensity = l.userData.i0 * rm.glow;
      l.visible = rm.glow > 0;
    }
  }
  pad();
  if (qual.tier < 3 && !cold.length && !hiq.length && (qual.t += dt) > 0) {
    qual.n++;
    qual.min = Math.min(qual.min ?? 1, dt);
    if (dt > Math.max(0.022, qual.min * 1.4)) qual.slow++;
    if (qual.t > 2) {
      qual.bad = qual.slow > qual.n * 0.6 ? qual.bad + 1 : 0;
      if (qual.bad > 1) {
        degrade();
        qual.bad = 0;
      }
      qual.t = qual.n = qual.slow = 0;
    }
  }
  if (qual.fade) {
    aoPass.blendIntensity = Math.max(0, aoPass.blendIntensity - dt);
    if (!aoPass.blendIntensity) aoPass.enabled = qual.fade = false;
  }
  if (composer) composer.render(dt);
  else renderer.render(scene, camera);
}

const TOUR = ['michelange', 'venus', 'caryatides', 'daru', 'salon', 'galerie', 'etats', 'denon-room', 'mollien', 'daru-room', 'apollon', 'scribe', 'north1', 'north2', 'medicis', 'rembrandt', 'latour', 'rococo', 'khorsabad', 'susa', 'marly', 'hammurabi', 'moat', 'sphinx', 'funerary'];
const rank = (r) => TOUR.indexOf(r.id) + 1 || 99;
const WING = { moat: 'Sully', sphinx: 'Sully', funerary: 'Sully', venus: 'Sully', caryatides: 'Sully', susa: 'Sully', scribe: 'Sully', khorsabad: 'Richelieu', hammurabi: 'Richelieu', marly: 'Richelieu', north1: 'Richelieu', north2: 'Richelieu', medicis: 'Richelieu', rembrandt: 'Richelieu', latour: 'Sully', rococo: 'Sully' };

async function main() {
  const bar = $('#loader i');
  const surfaces = loadSurfaces();
  const statues = surfaces.then(fetchStatues);
  art = (await (await fetch('art/art.json')).json()).filter((a) => a.w_m && a.h_m);
  art.forEach((a) => (a.lo = BLANK));
  await Promise.all([surfaces, document.fonts?.ready]);
  ROOMS.forEach(buildRoom);
  doorFrames();
  buildExtras();
  const featured = (it) => (it.room.feature && norm(it.a.title).includes(it.room.feature) ? 1 : 0);
  items.sort((a, b) => rank(a.room) - rank(b.room) || featured(b) - featured(a) || b.center.z - a.center.z);
  for (const st of (await statues).filter(Boolean)) {
    try {
      const it = placeStatue(st);
      if (st.spec.mirror) continue;
      const idx = items.findIndex((x) => rank(x.room) > rank(st.room));
      items.splice(idx < 0 ? items.length : idx, 0, it);
    } catch (err) {
      console.warn('statue failed', st.s.slug, err);
    }
  }
  camera.position.copy(state.pos);
  const q = new URLSearchParams(location.hash.slice(1)), view = q.get('view')?.split(',').map(Number);
  const deep = q.get('art') && items.find((it) => it.a.slug === q.get('art'));
  const home = deep ? deep.room : view ? roomOf(new V3(view[0], (view[4] ?? 0) + EYE, view[1])) : HALLR;
  const hung = new Map(items.filter((it) => it.kind === 'painting').map((it) => [it.a, it.center]));
  if (home) cull(home.y, home);
  const first = [...hung.keys()].filter((a) => !home || items.some((it) => it.a === a && home.far.has(it.room)));
  let done = 0;
  await Promise.all([P.env, ...first.map((a) => loLoad(a).then(() => (bar.style.width = `${(++done / first.length) * 100}%`)))]);
  const texs = new Set(), all = new Set(), grab = (set) => (o) => {
    for (const m of [o.material].flat()) for (const v of Object.values(m ?? {})) if (v?.isTexture) set.add(v);
  };
  const away = home ? ROOMS.filter((r) => !nearOf(home).has(r)) : [];
  away.forEach((r) => (r.group.visible = false));
  scene.traverseVisible(grab(texs));
  away.forEach((r) => (r.group.visible = true));
  scene.traverse(grab(all));
  texs.forEach((t) => renderer.initTexture(t));
  cold.push(...[...all].filter((t) => !texs.has(t)));
  renderer.setRenderTarget(composer?.readBuffer ?? null);
  const sets = DOORS.flatMap((d) => ROOMS.filter((o) => onEdge(d, o)).flatMap((r, i, pair) => {
    cull(d.y, r);
    const on = new Set(ROOMS.filter((o) => o.lit).flatMap((o) => o.lights));
    return [[d.y, r, on], ...(i ? [[d.y, r, new Set([...on, ...[pair[0], ...pair[0].near].flatMap((o) => o.lights)])]] : [])];
  }));
  const litAt = (y, r) => { cull(y, r); return new Set(ROOMS.filter((o) => o.lit).flatMap((o) => o.lights)); };
  for (const L of LIFTS) for (const a of L.stops) for (const b of L.stops) {
    const at = (s) => roomOf(new V3((L.x0 + L.x1) / 2, s.y + EYE, (L.z0 + L.z1) / 2)), ra = at(a), rb = at(b);
    if (a === b || !ra || !rb) continue;
    const onA = litAt(b.y, ra), onB = litAt(b.y, rb);
    sets.push([b.y, ra, onA, true], [b.y, ra, onA], [b.y, rb, new Set([...onA, ...onB])], [b.y, rb, onB]);
  }
  for (const [, , set] of sets) spare.n = Math.max(spare.n, [...set].filter((l) => l.isSpotLight).length);
  const keys = new Map();
  for (const [y, r, set, boxed = false] of sets) {
    cull(y, r, boxed);
    const live = ROOMS.filter((rm) => rm.group.visible).flatMap((rm) => rm.lights.filter((l) => set.has(l)));
    const spots = spare.n - [...set].filter((l) => l.isSpotLight).length + live.filter((l) => l.isSpotLight).length;
    keys.set([spots, ...live.filter((l) => !l.isSpotLight || l.castShadow).map((l) => l.type + l.castShadow)].sort().join(), [new Set(live), spots]);
  }
  for (const rm of ROOMS) rm.group.visible = true;
  court.visible = true;
  for (const [live, spots] of keys.values()) {
    for (const rm of ROOMS) for (const l of rm.lights) l.visible = live.has(l);
    pad(spots);
    await renderer.compileAsync(scene, camera);
  }
  cull(0, null, true);
  await renderer.compileAsync(scene, camera);
  for (const rm of ROOMS) rm.group.visible = true;
  await renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  renderer.shadowMap.needsUpdate = true;
  renderer.setAnimationLoop(frame);
  requestAnimationFrame(() => requestAnimationFrame(() => $('#loader').classList.add('done')));
  $('#welcome').hidden = false;
  $('#hint').textContent = touch
    ? 'Drag to look · tap the floor to walk · tap a painting to view it'
    : 'Drag to look · WASD or click the floor to walk · click a painting to view it';
  if (deep) { $('#welcome').hidden = true; goTo(deep); }
  const cost = (a) => { const p = hung.get(a); return Math.hypot(p.x - state.pos.x, p.z - state.pos.z) + 12 * Math.abs(p.y - state.pos.y); };
  const rest = [...hung.keys()].filter((a) => !a.ready);
  const pump = async () => { while (rest.length) await loLoad(rest.splice(rest.reduce((b, a, j) => (cost(a) < cost(rest[b]) ? j : b), 0), 1)[0]); };
  if (view) { $('#welcome').hidden = true; setPose({ pos: new V3(view[0], (view[4] ?? 0) + EYE, view[1]), yaw: view[2], pitch: view[3] ?? 0 }); }
  for (let i = 0; i < (touch ? 2 : 4); i++) pump();
}

async function fetchStatues() {
  const list = await fetch('statues/statues.json').then((r) => (r.ok ? r.json() : [])).catch(() => []);
  return Promise.all(ROOMS.flatMap((room) => (room.statues ?? []).map((spec) => ({ room, spec }))).map(({ room, spec }) => {
    const hit = (x) => norm(x.title).includes(spec.k);
    const s = list.find((x) => !x.used && hit(x)) ?? (spec.mirror && list.find(hit));
    if (!s) return null;
    s.used = true;
    if (s.proc) return { s, spec, room, get obj() { return jewel(s.proc, M); } };
    return gltf.loadAsync(`statues/${s.slug}.glb`).then((g) => ({ s, spec, room, obj: g.scene }), (err) => {
      console.warn('statue failed', s.slug, err);
      return null;
    });
  }));
}

$('#tClose').onclick = () => { $('#tickets').hidden = true; };
$('#wTour').onclick = () => { $('#welcome').hidden = true; if (tts) setListening(true); startTour(0); };
$('#wFree').onclick = () => { $('#welcome').hidden = true; $('#hint').classList.remove('gone'); setTimeout(() => $('#hint').classList.add('gone'), 7000); };

main().catch((e) => {
  console.error(e);
  $('#loader p').textContent = 'Could not load the gallery. Refresh to try again.';
});
