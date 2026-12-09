export const EYE = 1.65;
export const START = { x: 0, y: -10, z: 11, yaw: 0 };

const L = { '-2': -10, '-1': -5, 0: 0, 1: 7.5, 2: 15 };
export const LEVELS = [
  { n: 2, y: L[2], name: 'Level 2 · Richelieu' },
  { n: 1, y: L[1], name: 'Level 1 · Denon' },
  { n: 0, y: L[0], name: 'Level 0 · Denon & Sully' },
  { n: -1, y: L['-1'], name: 'Level −1 · Denon Entrance' },
  { n: -2, y: L['-2'], name: 'Level −2 · Hall Napoléon · Medieval Louvre & Egypt' },
];

export const DOORS = [
  { x: 0, z: -15, y: L['-2'], w: 6, h: 5 },
  { x: 0, z: -40, y: L[0], w: 4, h: 5 },
  { x: 0, z: -64, y: L[0], w: 4.4, h: 5.5 },
  { x: -10, z: -70, y: L[0], w: 3.6, h: 4.5, wall: 'x' },
  { x: -28, z: -70, y: L[0], w: 3.6, h: 4.5, wall: 'x' },
  { x: 10, z: -70, y: L[0], w: 2.6, h: 3.2, wall: 'x' },
  { x: 0, z: -98, y: L[1], w: 4.4, h: 5.5 },
  { x: 10, z: -96, y: L[1], w: 2.6, h: 3.2, wall: 'x' },
  { x: 0, z: -112, y: L[1], w: 4.4, h: 5.5 },
  { x: -5, z: -136, y: L[1], w: 4, h: 5.5, wall: 'x' },
  { x: -27, z: -136, y: L[1], w: 4, h: 5.5, wall: 'x' },
  { x: -38, z: -126, y: L[1], w: 4, h: 5.5 },
  { x: -38, z: -146, y: L[1], w: 4, h: 5.5 },
  { x: 16, z: -80, y: L[2], w: 3, h: 4, wall: 'x' },
  { x: 26, z: -90, y: L[2], w: 3, h: 4 },
  { x: 15, z: 0, y: L['-2'], w: 4, h: 4.5, wall: 'x' },
  { x: 47, z: 2, y: L['-2'], w: 3.2, h: 3.6, wall: 'x' },
  { x: 56, z: 2, y: L['-2'], w: 3, h: 3.4, wall: 'x' },
  { x: 13, z: -66, y: L[1], w: 3.6, h: 5 },
  { x: 20.5, z: -60, y: L[1], w: 3, h: 4, wall: 'x' },
  { x: 16, z: -72, y: L[0], w: 3.6, h: 4.5, wall: 'x' },
  { x: 26, z: -90, y: L[0], w: 3.6, h: 4.5 },
  { x: 36, z: -78, y: L[0], w: 4.4, h: 6, wall: 'x' },
  { x: 45, z: -90, y: L[0], w: 3.6, h: 4.5 },
  { x: 36, z: -102, y: L[0], w: 3.6, h: 4.5, wall: 'x' },
];

const scribePaint = (u, x, z, nz, ny) => {
  if (u < 0.1) return 0x3a322b;
  if (u > 0.78) return nz > 0.2 && Math.abs(x + 0.05) < 0.22 && u < 0.94 ? 0x80432a : 0x1b1816;
  if (u > 0.2 && u < 0.385 && (u <= 0.29 || Math.abs(x) <= 0.2 || z < -0.2 || (ny > 0.6 && u < 0.33))) return 0xe8e2d4;
  return 0x80432a;
};

export const ROOMS = [
  {
    id: 'etats', name: 'Salle des États', room: '711', level: 1, x0: -27, x1: -5, z0: -126, z1: -146, y: L[1], h: 11,
    wall: '#2a3550', floor: 'parquet', sky: { w: 12, l: 12, grid: 1 }, cove: 1.8, feature: 'mona lisa',
    hang: { N: ['cana'], W: ['pastoral', 'glove'], E: ['entombment', 'tintoretto'] },
    partitions: [{ cx: -16, cz: -140, w: 7, h: 6, d: 0.7, hang: ['mona lisa'] }],
    benches: [{ x: -24.6, z: -128.6 }, { x: -7.4, z: -128.6 }, { x: -24.6, z: -143.4 }, { x: -7.4, z: -143.4 }],
  },
  {
    id: 'galerie', name: 'Grande Galerie', room: '710–716', level: 1, x0: -5, x1: 5, z0: -112, z1: -164, y: L[1], h: 9,
    wall: '#d2c7b4', floor: 'parquet', sky: { w: 4, l: 52, grid: 1.75 }, vault: 3, bays: [-125, -140, -152], columns: true,
    hang: {
      W: ['sebastian', 'condottiero', 'rocks', 'john the baptist', 'saint anne', 'ferronni', 'fortune', 'fishing'],
      E: ['michael', 'jardini', 'castiglione', 'grandson', 'death of the virgin', 'helen'],
    },
    benches: [{ x: 0, z: -132.5 }, { x: 0, z: -146 }],
  },
  {
    id: 'salon', name: 'Salon Carré', room: '708', level: 1, x0: -8, x1: 8, z0: -98, z1: -112, y: L[1], h: 10,
    wall: '#7d2a24', floor: 'parquet', sky: { w: 8, l: 6, grid: 1 }, cove: 1.6, gilt: true, frieze: 'carre', cimaise: true,
    hang: { W: ['maesta'], E: ['san romano'], N: ['stigmata', 'coronation of the virgin'] },
  },
  {
    id: 'apollon', name: 'Galerie d’Apollon', room: '705', level: 1, x0: 10, x1: 20.5, z0: -23, z1: -66, y: L[1], h: 9.5,
    wall: '#6b4f2e', floor: 'parquet', gilt: true, vault: 3, vaultMat: 'vaultGilt', sky: { w: 7.5, l: 8, grid: 1, art: 'apollo slays' },
    windows: 'W', bays: [-33.75, -44.5, -55.25],
    boiserie: { E: { top: 6.2 }, W: { top: 4.6 } },
    statues: [
      { k: 'crown of louis xv', x: 15.25, z: -30, rot: Math.PI / 2, plinth: 1.2, keep: true, glass: true, spot: 90 },
      { k: 'regent diamond', x: 15.25, z: -38, rot: Math.PI / 2, plinth: 1.25, keep: true, glass: true, spot: 60 },
      { k: 'sancy', x: 15.25, z: -51, rot: Math.PI / 2, plinth: 1.25, keep: true, glass: true, spot: 0 },
      { k: 'bretagne', x: 15.25, z: -59, rot: Math.PI / 2, plinth: 1.25, keep: true, glass: true, spot: 0 },
    ],
    benches: [{ x: 12.2, z: -44.5 }],
  },
  {
    id: 'daru-room', name: 'Salle Daru', room: '702', level: 1, x0: -49, x1: -27, z0: -104, z1: -126, y: L[1], h: 11,
    wall: '#8a2a23', floor: 'parquet', sky: { w: 10, l: 12, grid: 1.6 }, cove: 2, gilt: true, frieze: 'daru',
    hang: { N: ['coronation'], W: ['horatii', 'recamier'], E: ['sabine', 'odalisque'] },
    benches: [{ x: -38, z: -116 }],
  },
  {
    id: 'denon-room', name: 'Salle Denon', room: '701', level: 1, x0: -49, x1: -27, z0: -126, z1: -146, y: L[1], h: 11,
    wall: '#8a2a23', floor: 'parquet', sky: { w: 10, l: 10, grid: 1.6 }, cove: 2, gilt: true, frieze: 'denon',
    hang: { W: ['jaffa'] },
    benches: [{ x: -38, z: -136 }],
  },
  {
    id: 'mollien', name: 'Salle Mollien', room: '700', level: 1, x0: -49, x1: -27, z0: -146, z1: -168, y: L[1], h: 11,
    wall: '#8a2a23', floor: 'parquet', sky: { w: 10, l: 12, grid: 1.6 }, cove: 2, gilt: true, frieze: 'mollien',
    hang: { S: ['medusa'], W: ['liberty'], E: ['sardanapal', 'algiers'] },
    benches: [{ x: -38, z: -154 }],
  },
  {
    id: 'scribe', name: 'Egypt · The Old Kingdom', room: '634–635', level: 1, x0: 20.5, x1: 34.5, z0: -48, z1: -66, y: L[1], h: 6.5,
    wall: '#c9bda6', floor: 'lime', flat: true, modern: true, bare: true, slab: true, cans: 2.4,
    hang: { E: ['serpent king'] },
    statues: [{ k: 'seated scribe', x: 27.5, z: -57, rot: -Math.PI / 2, plinth: 1.0, mat: 'paintedVC', paint: scribePaint, glass: true, frame: 'steel', plinthMat: 'lartos' }],
  },
  {
    id: 'north1', name: 'Dutch Paintings', room: '837–844', level: 2, x0: 16, x1: 36, z0: -66, z1: -90, y: L[2], h: 8,
    wall: '#5d6467', floor: 'parquet', sky: { w: 8, l: 14, grid: 1.4 }, cove: 1.2, plain: true,
    hang: { N: ['lacemaker', 'astronomer'], E: ['bathsheba', 'emmaus', 'easel'], W: ['gypsy', 'bohemienne', 'hals'] },
    benches: [{ x: 26, z: -78 }],
  },
  {
    id: 'north2', name: 'Flemish & German Paintings', room: '800–818', level: 2, x0: 16, x1: 36, z0: -90, z1: -114, y: L[2], h: 8,
    wall: '#5d6467', floor: 'parquet', sky: { w: 8, l: 14, grid: 1.4 }, cove: 1.2, plain: true,
    hang: { S: ['rubens', 'helena', 'marie'], W: ['rolin', 'moneylender', 'money changer'], E: ['thistle', 'erasmus', 'cleves', 'ship of fools'] },
    benches: [{ x: 26, z: -102 }],
  },
  {
    id: 'michelange', name: 'Galerie Michel-Ange', room: '403', level: 0, x0: -7, x1: 7, z0: -40, z1: -64, y: L[0], h: 9.5,
    wall: '#e8dcc6', floor: 'lime', stone: true, vault: 3, bays: [-48, -56], windows: true, border: 'greyMarble',
    statues: [
      { k: 'psyche', x: 0, z: -46, rot: 0 },
      { k: 'dying slave', x: 0, z: -58, rot: 0 },
    ],
  },
  {
    id: 'daru', name: 'Daru Staircase', room: '703', level: 0, x0: -10, x1: 10, z0: -64, z1: -98, y: L[0], h: 18,
    wall: '#e8dcc6', floor: 'lime', stone: true, vault: 4, vaultMat: 'ashlarVault', bays: [-75, -87], sky: { w: 6, l: 34, grid: 2 },
    statues: [{ k: 'victory', x: 0, z: -81.3, y: 6.41, foot: 3.75, rot: 0, plinth: 0 }],
  },
  {
    id: 'venus', name: 'Salle de la Vénus de Milo', room: '346', level: 0, x0: -28, x1: -10, z0: -62, z1: -78, y: L[0], h: 8,
    wall: '#e8dcc6', floor: 'lime', stone: true, vault: 2.6, bays: [], marbleDeco: true, border: 'redMarble',
    statues: [{ k: 'venus de milo', x: -21, z: -70, rot: Math.PI / 2, plinth: 1.0 }],
  },
  {
    id: 'caryatides', name: 'Salle des Caryatides', room: '348', level: 0, x0: -46, x1: -28, z0: -58, z1: -104, y: L[0], h: 9,
    wall: '#e8dcc6', floor: 'lime', stone: true, vault: 3.4, bays: [-70, -81, -92], border: 'greyMarble',
    statues: [
      { k: 'diana', x: -37, z: -64, rot: 0 },
      { k: 'gladiator', x: -37, z: -76, rot: Math.PI / 2 },
      { k: 'hermaphrod', x: -37, z: -88, rot: Math.PI / 2 },
    ],
  },
  {
    id: 'khorsabad', name: 'Cour Khorsabad', room: '229', level: 0, x0: 16, x1: 36, z0: -66, z1: -90, y: L[0], h: 9,
    wall: '#d6cdbd', floor: 'lime', stone: true, glass: { grid: 1.8 },
    statues: [
      { k: 'lamassu', x: 33, z: -74.7, rot: Math.PI, plinth: 0.12, mat: 'alabaster', back: 0.85 },
      { k: 'lamassu', x: 33, z: -81.3, rot: 0, plinth: 0.12, mat: 'alabaster', mirror: true, back: 0.85 },
    ],
  },
  {
    id: 'hammurabi', name: 'Mesopotamia · Code of Hammurabi', room: '227–228', level: 0, x0: 16, x1: 36, z0: -90, z1: -114, y: L[0], h: 7,
    wall: '#d9ccb4', floor: 'lime', stone: true, flat: true, bare: true, masonry: true, ceil: '#cfc8bb',
    hang: { S: ['passing lion'] },
    steles: [{ k: 'naram', x: 17.6, z: -100, rot: Math.PI / 2, outline: [[0.2, 0.03], [0.05, 0.1], [0, 0.2], [0, 0.4], [0.05, 0.5], [0.15, 0.575], [0.25, 0.675], [0.3, 0.75], [0.3, 0.85], [0.4, 0.925], [0.55, 1], [0.65, 1], [0.75, 0.925], [0.8, 0.85], [0.85, 0.75], [0.9, 0.675], [0.95, 0.575], [0.95, 0.5], [1, 0.2], [0.95, 0.1], [0.9, 0.03]] }],
    statues: [
      { k: 'hammurabi', x: 26, z: -102, rot: 0, plinth: 0.2, mat: 'basalt' },
      { k: 'gudea', x: 31.5, z: -95.5, rot: -Math.PI / 2, plinth: 1.1, mat: 'diorite', glass: true, frame: 'steel', plinthMat: 'basalt' },
    ],
  },
  {
    id: 'susa', name: 'Palace of Darius at Susa', room: '307', level: 0, x0: 36, x1: 54, z0: -66, z1: -90, y: L[0], h: 8,
    wall: '#5c574f', floor: 'lime', flat: true, modern: true, bare: true, masonry: true, ceil: '#d8d0c2',
    hang: { E: ['archers'] },
    benches: [{ x: 49.6, z: -78 }],
  },
  {
    id: 'marly', name: 'Cour Marly', room: '102', level: 0, x0: 36, x1: 54, z0: -90, z1: -114, y: L[0], h: 14,
    wall: '#e3dccf', floor: 'lime', stone: true, glass: { grid: 1.8, louvres: true },
    statues: [
      { k: 'marly', x: 39.25, z: -110.7, y: 2.4, rot: 0, plinth: 1.2, pedestal: true },
      { k: 'marly', x: 50.75, z: -110.7, y: 2.4, rot: 0, plinth: 1.2, pedestal: true, mirror: true, spot: 0 },
    ],
  },
  { id: 'lift0', name: 'Rotonde · Lifts', level: 0, x0: 10, x1: 16, z0: -66, z1: -98, y: L[0], h: 7, wall: '#d8cdb9', floor: 'lime', flat: true, benches: [{ x: 11.5, z: -78 }] },
  { id: 'lift1', name: 'Rotonde d’Apollon · Lifts', level: 1, x0: 10, x1: 16, z0: -66, z1: -98, y: L[1], h: 7, wall: '#d8cdb9', floor: 'lime', flat: true },
  { id: 'lift2', name: 'Richelieu · Lifts', level: 2, x0: 10, x1: 16, z0: -66, z1: -98, y: L[2], h: 6, wall: '#d8cdb9', floor: 'lime', flat: true },
  {
    id: 'denon-entry', name: 'Denon Entrance', room: 'Escalators', level: -1, x0: -6, x1: 6, z0: -15, z1: -40, y: L['-2'], h: 14.5,
    wall: '#d9ccb4', floor: 'lime', stone: true, flat: true,
  },
  {
    id: 'moat', name: 'Medieval Louvre · Moat', room: '133', level: -2, x0: 15, x1: 47, z0: 6, z1: -10, y: L['-2'], h: 8,
    wall: '#b9a888', floor: 'earth', stone: true, flat: true, ceil: '#34312d', uplit: true,
    keep: { cx: 31, cz: -10, r: 7.8, talus: 1.5, outer: { r: 15.5, x0: 20, x1: 42 } },
    slots: [[23, 39, -0.6], [23, 39, 2.2]],
  },
  {
    id: 'sphinx', name: 'Crypt of the Sphinx', room: '338', level: -2, x0: 47, x1: 56, z0: 6, z1: -14, y: L['-2'], h: 4.4,
    wall: '#cdbf9f', floor: 'lime', stone: true, vault: 2, vaultMat: 'ashlarVault', bays: [-4],
    statues: [{ k: 'sphinx of tanis', x: 51.5, z: -4, rot: Math.PI, plinth: 0.35, mat: 'granite' }],
  },
  {
    id: 'funerary', name: 'Egypt · Funerary Rites', room: '319 · 183', level: -2, x0: 56, x1: 66, z0: 6, z1: -8, y: L['-2'], h: 5,
    wall: '#5e5246', floor: 'lime', flat: true, modern: true, bare: true, slab: true, cans: 2.4, ceil: '#5a5048',
    hang: { N: ['nebqed'], E: ['europeenne', 'bearded man'], W: ['seti i'] },
  },
  {
    id: 'hall', name: 'Hall Napoléon', room: 'Under the Pyramid', level: -2, x0: -15, x1: 15, z0: 15, z1: -15, y: L['-2'], h: 9,
    wall: '#d9ccb4', floor: 'lime', stone: true, wallMat: 'peiStone', pyramid: { size: 22, height: 13.5, cx: 0, cz: 0 },
  },
];

export const RAMPS = [
  { kind: 'escalator', x0: -1, x1: 1, z0: -16.5, z1: -25.5, y0: L['-2'], y1: L['-1'], axis: 'z' },
  { x0: -6, x1: 6, z0: -29, z1: -38, y0: L['-1'], y1: L[0], axis: 'z', base: L['-2'] },
  { x0: -3, x1: 3, z0: -66, z1: -78, y0: 0, y1: 3.75, axis: 'z', base: 0 },
  { x0: -7, x1: -4, z0: -85, z1: -94, y0: 3.75, y1: 7.5, axis: 'z', base: 0 },
  { x0: 4, x1: 7, z0: -85, z1: -94, y0: 3.75, y1: 7.5, axis: 'z', base: 0 },
  { x0: 42.5, x1: 47.5, z0: -101.6, z1: -104.6, y0: 0, y1: 1.2, axis: 'z', base: 0 },
  { x0: 42.5, x1: 47.5, z0: -107.4, z1: -110.4, y0: 1.2, y1: 2.4, axis: 'z', base: 0 },
];

export const DECOR = [
  { kind: 'escalator', dir: -1, x0: 2.2, x1: 3.8, z0: -16.5, z1: -25.5, y0: L['-2'], y1: L['-1'], axis: 'z' },
];

export const PLATFORMS = [
  { x0: -6, x1: 6, z0: -25.5, z1: -29, y0: L['-1'], y1: L['-1'], base: L['-2'], rails: [[-6, -25.5, -1.2, -25.5], [1.2, -25.5, 2, -25.5], [4, -25.5, 6, -25.5]] },
  { x0: -6, x1: 6, z0: -38, z1: -40, y0: L[0], y1: L[0], base: L['-2'] },
  { x0: -7, x1: 7, z0: -78, z1: -85, y0: 3.75, y1: 3.75, base: 0, rails: [[-7, -78, -3, -78], [3, -78, 7, -78], [-7, -78, -7, -85], [7, -78, 7, -85]] },
  { x0: -4, x1: 4, z0: -85, z1: -94, y0: 7.5, y1: 7.5, base: 0, rails: [[-4, -85, 4, -85], [-4, -85, -4, -94], [4, -85, 4, -94]] },
  { x0: -9.99, x1: 9.99, z0: -94, z1: -98, y0: 7.5, y1: 7.5, base: 0, rails: [[-9.99, -94, -7, -94], [7, -94, 9.99, -94]] },
  { x0: 36, x1: 54, z0: -104.6, z1: -107.4, y0: 1.2, y1: 1.2, base: 0, rails: [[36, -104.6, 42.37, -104.6], [47.63, -104.6, 54, -104.6]] },
  { x0: 36, x1: 42.5, z0: -107.4, z1: -114, y0: 2.4, y1: 2.4, base: 0, rails: [[36, -107.4, 42.37, -107.4]] },
  { x0: 47.5, x1: 54, z0: -107.4, z1: -114, y0: 2.4, y1: 2.4, base: 0, rails: [[47.63, -107.4, 54, -107.4]] },
  { x0: 42.5, x1: 47.5, z0: -110.4, z1: -114, y0: 2.4, y1: 2.4, base: 0 },
];

export const LIFTS = [
  {
    x0: 13.1, x1: 15.5, z0: -88.9, z1: -91.1, face: 'W', y0: L[0], y1: L[0],
    stops: [{ y: L[0], label: 'Level 0' }, { y: L[1], label: 'Level 1' }, { y: L[2], label: 'Level 2' }],
  },
];

export const DETAILS = [
  { kind: 'monaCase', room: 'etats', x: -16, z: -139.65, y: 1.6 },
  { kind: 'barrier', room: 'etats', x: -16, z: -139.65, r: 3.6 },
  { kind: 'lanes', room: 'etats', xs: [-17.6, -16, -14.4], z0: -135.4, z1: -128, step: 2.45 },
  { kind: 'chair', room: 'etats', x: -5.6, z: -132.4, rot: -Math.PI / 2 },
  { kind: 'portal', room: 'michelange', x: 0, z: -64, w: 4.4, h: 5.5, s: 1 },
  { kind: 'tribune', room: 'caryatides', x0: -42, x1: -32, z: -58, d: 2.6, top: 4.4, s: -1, cary: [-40.6, -38.2, -35.8, -33.4] },
  { kind: 'lunette', room: 'caryatides', x: -37, z: -58, y: 5.75, r: 2.05, s: -1 },
  { kind: 'fireplace', room: 'caryatides', x: -37, z: -104, s: 1 },
  { kind: 'screen', room: 'caryatides', z: -97, x0: -46, x1: -28, xs: [-42.5, -39.8, -34.2, -31.5], shaft: 5.6 },
  { kind: 'prow', room: 'daru', x: 0, z: -82, y: 3.75 },
  { kind: 'vitrine', room: 'daru', x: -7, z: -81.5, y: 4.81, w: 0.8, h: 0.55, d: 0.24, rot: Math.PI / 2, hand: true },
  { kind: 'wallSign', room: 'galerie', x: -4.97, z: -132.6, y: 3.4, rot: Math.PI / 2, w: 1.3, h: 0.75, lines: ['La Joconde  →', 'Mona Lisa · Salle des États 711'] },
  { kind: 'wallSign', room: 'salon', x: 3.6, z: -111.97, y: 3.0, rot: 0, w: 1.3, h: 0.75, lines: ['La Joconde  ↑', 'Mona Lisa · via Grande Galerie'] },
  { kind: 'chair', room: 'galerie', x: 3.9, z: -112.6, rot: Math.PI },
  { kind: 'chair', room: 'salon', x: 7.2, z: -98.6, rot: Math.PI },
  { kind: 'chair', room: 'daru-room', x: -35.2, z: -125.4, rot: 0 },
  { kind: 'chair', room: 'mollien', x: -35.2, z: -146.6, rot: Math.PI },
  { kind: 'chair', room: 'north1', x: 16.6, z: -83.2, rot: Math.PI / 2 },
  { kind: 'chair', room: 'north2', x: 28.8, z: -90.6, rot: Math.PI },
  { kind: 'gate', room: 'apollon', x: 13, z: -66, w: 3.6, h: 5, s: 1 },
  { kind: 'chair', room: 'apollon', x: 19.9, z: -64.6, rot: -Math.PI / 2 },
  { kind: 'chair', room: 'susa', x: 53.4, z: -68.4, rot: -Math.PI / 2 },
  { kind: 'capital', room: 'susa', x: 44.5, z: -78, rot: 0 },
  { kind: 'chair', room: 'khorsabad', x: 16.6, z: -68.4, rot: Math.PI / 2 },
  { kind: 'chair', room: 'hammurabi', x: 35.4, z: -112.6, rot: -Math.PI / 2 },
  { kind: 'chair', room: 'marly', x: 36.6, z: -92.4, rot: Math.PI / 2 },
  ...[['genie', 21.8, 2.35, 3.3], ['cedar1', 24.225, 2.3, 2.9], ['cedar2', 27.255, 3.56, 2.9], ['blessing', 30.255, 2.24, 3.3]].map(([src, x, w, h]) => ({ kind: 'relief', room: 'khorsabad', src, x, z: -66.16, w, h, rot: Math.PI })),
  ...[['servants', -76.9, 3.21, 2.5], ['warrior', -80.6, 1.32, 3.3], ['civil', -84.6, 2.44, 3.3]].map(([src, z, w, h]) => ({ kind: 'relief', room: 'khorsabad', src, x: 16.16, z, w, h, rot: Math.PI / 2 })),
  ...[[-70.2, false], [-85.8, true]].map(([z, flip]) => ({ kind: 'relief', room: 'khorsabad', src: 'hero', x: 35.79, z, w: 2.18, h: 5.5, t: 0.4, rot: -Math.PI / 2, flip })),
  { kind: 'facade', room: 'marly', bay: 5, arch: [3.2, 5], win: [7, 1.6, 3], string: 6.5 },
  { kind: 'tracks', room: 'hammurabi', xs: [22, 30], z0: -91.5, z1: -112.5, cans: [[26, -102], [31.5, -95.5], [17.6, -100], [26, -113]] },
  { kind: 'cabinet', room: 'north1', x0: 22.5, x1: 29.5, z0: -66, z1: -72, h: 4.5, open: 3 },
  ...['lift0', 'lift1', 'lift2'].map((room) => ({ kind: 'pilasters', room, xs: [10, 16], zs: [-69, -75, -81, -87, -93], w: 0.6, d: 0.12 })),
  ...[['lift0', 'Niveau 0 · Richelieu', 'Antiquités orientales · Cour Khorsabad'], ['lift1', 'Niveau 1 · Denon', 'Galerie d’Apollon · Peintures italiennes'], ['lift2', 'Niveau 2 · Richelieu', 'Peintures : Europe du Nord']].map(([room, a, b]) => ({ kind: 'plan', room, x: 10.03, z: -84, y: 1.6, rot: Math.PI / 2, w: 1.2, h: 1.8, lines: [a, b] })),
  { kind: 'medallion', room: 'lift1', src: 'icarus', x: 13, z: -69.5, r: 1.9 },
  { kind: 'chair', room: 'funerary', x: 65.4, z: 5.2, rot: -Math.PI / 2 },
  { kind: 'tub', room: 'funerary', x: 61, z: -1.5, w: 1.5, l: 3.05, h: 1.8, top: 4.6, rot: 0 },
  { kind: 'archWindow', room: 'apollon', x: 15.25, z: -23, y: 1.0, w: 2.4, h: 4.6, rot: Math.PI },
  ...[-28.5, -39.1, -49.9].map((z) => ({ kind: 'showcase', room: 'apollon', x: 20.175, z, rot: -Math.PI / 2, w: 2, d: 0.65, h: 2.3, base: 0.6, back: true, shelves: [1.0, 1.45, 1.9], fill: ['lapis', 'agate', 'jade', 'sardonyx'], size: 0.26 })),
  ...[[20.75, -52.5, Math.PI / 2], [20.75, -64.3, Math.PI / 2], [25, -48.25, Math.PI]].map(([x, z, rot]) => ({ kind: 'showcase', room: 'scribe', x, z, rot, w: 3, d: 0.5, h: 2.2, base: 0.5, back: true, frame: 'steel', shelves: [0.5, 1.15], per: 4, fill: ['clay', 'lime', 'ochre'], size: 0.24 })),
  ...[[24, -52], [31, -62]].map(([x, z]) => ({ kind: 'showcase', room: 'scribe', x, z, rot: 0, w: 0.8, d: 0.8, h: 2.0, base: 0.9, frame: 'steel', per: 2, fill: ['ochre', 'lime'], size: 0.62, figures: true })),
  { kind: 'deck', room: 'moat', w: 2.2, path: [[15.1, 0], [19.5, -0.7], [21.7, -1.2], [23.54, -1.11], [25.2, 0.05], [27.03, 0.9], [28.99, 1.42], [31, 1.6], [33.01, 1.42], [34.97, 0.9], [36.8, 0.05], [38.46, -1.11], [40.4, -1.2], [42.5, -0.8], [46.95, 1.8]] },
];

export const HALL = {
  spiral: { cx: 4, cz: 3, r0: 1.7, r1: 3.6, rise: 9, turns: 1.25 },
  info: [{ x: -4, z: 4 }, { x: 4, z: -5 }],
  desks: { x: -12.6, z: 2, rot: Math.PI / 2, n: 5, step: 2.4, label: 'Tickets', board: ['Billetterie · Tickets', 'Timed-entry tickets · audio guides'] },
  kiosks: [{ x: -10, z: 10, rot: Math.PI / 2 }, { x: -10, z: 11.5, rot: Math.PI / 2 }, { x: -10, z: -8, rot: Math.PI / 2 }, { x: -10, z: -9.5, rot: Math.PI / 2 }],
  gates: { x: 0, z: -13.6, n: 5, step: 1.1 },
  signs: [
    { x: 0, z: -12.5, h: 4.4, w: 5, rot: 0, lines: ['DENON  ↑', 'Mona Lisa · Winged Victory · Italian paintings'] },
    { x: 12.5, z: 0, h: 4.4, w: 5, rot: -Math.PI / 2, lines: ['SULLY  →', 'Medieval Louvre · Sphinx · Egypt'] },
    { x: 0, z: 12.5, h: 4.4, w: 5, rot: Math.PI, lines: ['RICHELIEU', 'Northern paintings · via lifts, Level 2'] },
  ],
};
