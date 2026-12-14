import * as THREE from 'three';
import { createPlaqueTexture, MaterialPalette } from '../materials';

type Part = THREE.Group;
const turn = Math.PI / 4;
const V = THREE.Vector3;
const corner = (i: number, r: number, y: number) =>
  new V(Math.sin((i - .5) * turn) * r, y, Math.cos((i - .5) * turn) * r);

function add(g: Part, geo: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

function box(g: Part, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) {
  return add(g, new THREE.BoxGeometry(w, h, d), m, x, y, z);
}

function post(g: Part, m: THREE.Material, r: number, y0: number, y1: number, x = 0, z = 0, sides = 8) {
  const geo = new THREE.CylinderGeometry(r, r, y1 - y0, sides, 1, false, Math.PI / sides);
  return add(g, geo, m, x, (y0 + y1) / 2, z);
}

function trim(g: Part, m: THREE.Material, p: THREE.Vector3[], r: number) {
  const line = new THREE.CatmullRomCurve3(p);
  add(g, new THREE.TubeGeometry(line, p.length, r, 5, false), m);
}

function lathe(g: Part, m: THREE.Material, profile: number[][], segments = 14) {
  return add(g, new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y)), segments), m);
}

// Each of the eight facets has its own UV fan. The eave curls both along
// the hips and across the front lip, with a recessed, darker fascia below.
function roof(g: Part, m: MaterialPalette, y: number, radius: number, rise: number,
              inner: number, gold = false) {
  const cap = inner < .2;
  const tiles = gold ? m.goldRoof : m.tealRoof;
  const ribs = Math.round(radius * 6);
  const lift = radius * .077;
  const rows = 8, cols = 6;
  const xyz: number[] = [], uv: number[] = [], indices: number[] = [];
  for (let i = 0; i < 8; i++) {
    const hip: THREE.Vector3[] = [], edge: THREE.Vector3[] = [];
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const r = inner + t * (radius - inner);
      const h = y + rise * (1 - t) ** 1.75;
      const start = corner(i, r, h), end = corner(i + 1, r, h);
      for (let k = 0; k <= cols; k++) {
        const u = k / cols;
        const v = start.clone().lerp(end, u);
        v.y += lift * (2 * u - 1) ** 2 * t ** 3;
        // A slightly deeper rear apron keeps the finial above the back hips.
        // Start the extra fall beyond the column ring.
        const rear = Math.max(0, -v.z / (radius * Math.cos(turn / 2)));
        if (cap && !gold) v.y -= .34 * rear ** 2 * t;
        if (k === 0) hip.push(v.clone().add(new V(0, .024, 0)));
        if (j === rows) edge.push(v);
        const a = xyz.length / 3, b = a - cols - 1;
        if (k && j) indices.push(b - 1, a - 1, a, b - 1, a, b);
        xyz.push(...v.toArray());
        uv.push(u * ribs / 24, 1 - t);
      }
    }
    const end = hip[hip.length - 1];
    hip.push(corner(i, radius + .079, end.y + (end.z < 0 ? .014 : .036)));
    trim(g, m.goldTrim, hip, radius * .025);
    trim(g, m.goldPagodaWall, edge, .035);
    trim(g, m.darkRedWood, edge.map(p => p.clone().add(new V(0, -.055, 0))), .036);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  add(g, geo, tiles);
  // Inner soffit, inset from the gold lip.
  post(g, gold ? m.warmWood : m.darkRedWood, radius * (cap ? .68 : .82), y - .075, y - .01);
  if (!cap) return;
  lathe(g, m.goldTrim, [[.21,0],[.21,.065],[.13,.09],[.13,.18],[.1,.21],
    [.14,.24],[.13,.36],[.08,.42],[0,.45]], 10).position.y = y + rise - .025;
}

function stairs(g: Part, m: MaterialPalette, angle: number, radius: number, width: number) {
  const steps = new THREE.Group();
  steps.rotation.y = angle;
  g.add(steps);
  for (let i = 0; i < 3; i++) {
    const h = .1 * (i + 1);
    box(steps, m.stoneLight, width, h, .115, 0, h / 2, radius + .247 - .112 * i);
  }
  for (const s of [-1,1]) {
    box(steps, m.stoneMid, .09, .11, .446, s * width / 2, .185, radius + .14).rotation.x = .664;
  }
}

function columns(g: Part, m: MaterialPalette, r: number, y: number, rails = false) {
  for (let i = 0; i < 8; i++) {
    const {x,z} = corner(i, r, 0);
    post(g, m.stoneLight, .12, .32, .45, x, z);
    post(g, m.redPillar, .083, .45, y, x, z);
    post(g, m.darkRedWood, .118, y - .22, y - .12, x, z);
    post(g, m.goldTrim, .125, y - .14, y - .105, x, z);
    if (!rails || i === 1) continue;
    const face = new THREE.Group();
    g.add(face);
    face.rotation.y = i * turn;
    const a = r * Math.cos(turn / 2), w = 2 * r * Math.sin(turn / 2);
    for (const level of [.44,.77]) box(face, m.redPillar, w,.074,.08,0,level,a);
    for (let j = 1; j < 7; j++) box(face, m.redPillar,.04,.29,.055,(j/7-.5)*w,.61,a);
  }
}

export function buildBellDrumPavilion(m: MaterialPalette, type: 'drum' | 'bell'): Part {
  const g = new THREE.Group();
  g.name = type === 'drum' ? 'DrumPavilion' : 'BellPavilion';
  post(g, m.stoneMid, 1.2, 0, .25);
  post(g, m.stoneLight, 1.22, .25, .34);
  stairs(g, m, 0, 1.077, .78);
  columns(g, m, 1.035, 1.98);
  const instrument = new THREE.Group();
  g.add(instrument);
  if (type === 'bell') {
    instrument.position.set(-.035,-.06,.24);
    lathe(instrument, m.bronze, [[.02,.48],[.05,.55],[.05,.66],[.31,.66],[.35,.69],
      [.32,.74],[.295,.78],[.265,1.19],[.25,1.25],[.19,1.34],[.065,1.39],[0,1.39]], 20);
    for (const h of [.735,.82,1.16]) post(instrument,m.goldPagodaWall,h > 1 ? .273 : .317,h,h+.025,0,0,18);
    post(instrument, m.darkRedWood, .035, 1.35, 2.02);
    add(instrument, new THREE.TorusGeometry(.09, .025, 5, 10), m.goldTrim,0,1.43);
  } else {
    instrument.position.set(.02,0,.21);
    for (const s of [-1,1]) {
      box(instrument,m.barkBrown,.067,.54,.11,s*.285,.60,.12).rotation.z = s*.24;
      box(instrument,m.barkBrown,.105,.075,.5,s*.34,.38,.12);
    }
    box(instrument,m.barkBrown,.68,.07,.29,0,.56,.12);
    const drum = post(instrument,m.darkRedWood,.365,.645,1.185,0,.1,24);
    drum.rotation.x = Math.PI / 2;
    const skin = m.paperPage.clone();
    skin.emissive.set('#83653f');
    post(instrument,skin,.313,.635,1.195,0,.1,24).rotation.x = Math.PI / 2;
    for (const z of [-.125,.325])
      add(instrument,new THREE.TorusGeometry(.36,.017,4,24),m.goldTrim,0,.915,z);
  }
  roof(g,m,1.98,type === 'drum' ? 1.46 : 1.38,.39,.73);
  post(g,m.darkRedWood,.765,2.25,2.91);
  post(g,m.goldTrim,.78,2.33,2.37);
  for (let i=0;i<8;i++) {
    const p = corner(i,.755,0);
    post(g,m.redPillar,.043,2.34,2.88,p.x,p.z);
    const wall = new THREE.Group();
    g.add(wall);
    wall.rotation.y = turn * i;
    box(wall,m.xianguHair,.4,.27,.045,0,2.565,.705);
    box(wall,m.goldPagodaWall,.145,.145,.032,0,2.565,.734).rotation.z = turn;
  }
  roof(g,m,2.905,1.145,.385,.11);
  return g;
}

export function buildGoldenPagoda(m: MaterialPalette): Part {
  const g = new THREE.Group();
  g.name = 'GoldenOctagonalPagoda';
  post(g,m.warmWood,1.23,0,.065);
  post(g,m.goldPagodaWall,1.19,.065,.49);
  post(g,m.goldTrim,1.215,.44,.55);
  post(g,m.goldPagodaWall,1.04,.55,1.98);
  post(g,m.goldPagodaWall,.77,2.21,3.03);
  for (let i=0;i<8;i++) {
    const wall = new THREE.Group();
    wall.rotation.y = turn*i;
    g.add(wall);
    const p = corner(i,1.028,0);
    post(g,m.goldTrim,.05,.55,1.855,p.x,p.z);
    box(wall,m.warmWood,.755,.27,.045,0,.262,1.094);
    box(wall,m.goldPagodaWall,.685,.208,.044,0,.262,1.103);
    const h = i===0 ? .51 : .32;
    for (const [r,mat,z] of [[.256,m.goldTrim,.965],[.198,m.barkBrown,.98],[.166,m.xianguHair,.99]] as const) {
      const arch = new THREE.Shape();
      arch.moveTo(-r,0);
      arch.lineTo(-r,h);
      arch.absarc(0,h,r,Math.PI,0,true);
      arch.lineTo(r,0);
      arch.closePath();
      add(wall,new THREE.ShapeGeometry(arch,5),mat,0,i===0 ? .55 : .75,z);
    }
    add(wall,new THREE.CircleGeometry(.136,12),m.barkBrown,0,2.57,.715);
    add(wall,new THREE.CircleGeometry(.103,12),m.xianguHair,0,2.57,.718);
  }
  roof(g,m,1.96,1.34,.415,.69,true);
  roof(g,m,3.015,1.08,.92,.1,true);
  return g;
}

// A hand-drawn, two-sided paper figure at the desk. The original topknot,
// side locks, crossed rose collar and turned head are kept at the book scale.
function seatedTeacher(g: Part) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 576;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(8,8);
  ctx.lineJoin = ctx.lineCap = 'round';
  const ink = '#482a25', hair = '#322829', pink = '#e4969a', skin = '#ffdfb0';
  function draw(d: string, fill: string, width = .88, outline = ink) {
    const p = new Path2D(d);
    if (fill) { ctx.fillStyle = fill; ctx.fill(p); }
    ctx.strokeStyle = outline;
    ctx.lineWidth = width;
    ctx.stroke(p);
  }
  function dot(x: number, y: number, r: number, color: string) {
    ctx.beginPath(); ctx.arc(x,y,r,0,2*Math.PI);
    ctx.fillStyle = color; ctx.fill();
  }
  draw('M12 22 Q2 28 9 14 C1 10 9 0 15 5 C20 -3 29 6 24 12 Q45 16 36 32 C28 43 23 64 5 61 Q1 52 9 38 Q12 32 12 22Z',hair);
  draw('M11 30 C10 45 -1 48 7 59 Q7 51 16 43',hair);
  draw('M20 34 L29 32 Q31 40 40 42 L44 49 32 50 Q29 58 37 66 L3 68 Q3 62 11 59 L15 41 Z',pink);
  draw('M17 36 L27 48 30 37 26 34Z','#fff3df');
  draw('M29 39 L20 53 L18 60 L26 60 L32 42 M28 50 L30 57','',1.5,'#a5485c');
  draw('M15 40 C10 46 9 62 13 64 L20 60 L27 50 L20 45 L18 51Z','#f3afb0');
  draw('M20 46 Q20 41 24 39 Q27 39 27 45 L25 49 Z M38 44 Q42 40 46 46 L43 48 39 48Z',skin);
  draw('M13 24 Q13 17 25 16 Q37 14 37 27 Q36 38 26 38 Q15 37 13 24Z',skin);
  draw('M12 29 C10 14 21 7 30 13 Q38 16 38 24 L31 18 Q20 28 16 27 L16 31Z',hair);
  draw('M11 11 Q19 6 24 13 M18 23 Q25 20 28 16 M12 40 Q7 48 8 53','',.75,'#83655c');
  dot(12,14,2.5,'#d85867'); dot(10,12,1.35,'#efa5a3'); dot(13,13,.85,'#ffdd84');
  for (const x of [24,34]) {
    dot(x,29,1.02,ink); dot(x+.25,28.6,.31,'white');
    dot(x-1,31.5,1.5,'#f7ad8d');
  }
  draw('M22 26 Q23 25 25 25 M32 25 L34 25.5 M28 33 Q29 34 30 33','',.65);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({map:tex, side:THREE.DoubleSide, alphaTest:.35, toneMapped:false});
  const teacher = add(g,new THREE.PlaneGeometry(.69,1.025),mat,-.088,.81,.65);
  teacher.name = 'TianxinXiangu';
  teacher.rotation.set(-.49,.09,0);
  teacher.receiveShadow = false;
}

export function buildXianguPavilion(m: MaterialPalette): Part {
  const g = new THREE.Group();
  g.name = 'TianxinXianguPavilion';
  post(g,m.stoneDark,1.685,0,.075);
  post(g,m.stoneMid,1.675,.075,.295);
  post(g,m.stoneLight,1.715,.295,.37);
  stairs(g,m,turn,1.57,.89);
  columns(g,m,1.43,2.378,true);
  roof(g,m,2.38,1.99,.875,.14);
  // Leave the front-right bay clear for the three entrance steps.
  for (const i of [-1,0,1,2]) {
    const {x,z} = corner(i,1.865,0);
    post(g,m.barkBrown,.015,2.07,2.52,x,z);
    const lamp = add(g,new THREE.SphereGeometry(.165,10,7),m.lanternRed,x,2.04,z);
    lamp.scale.y = 1.36;
    for (const y of [1.825,2.255]) post(g,m.goldPagodaWall,.095,y-.024,y+.024,x,z);
    post(g,m.lanternGold,.025,1.62,1.82,x,z);
  }
  const sign = createPlaqueTexture('天心仙姑問事亭','#f3dbab','#813d27','#42231c');
  const plaque = new THREE.MeshBasicMaterial({map:sign,toneMapped:false});
  box(g,m.darkRedWood,1.045,.244,.07,0,1.996,1.42);
  add(g,new THREE.PlaneGeometry(.992,.22),plaque,0,1.996,1.462);

  const table = new THREE.Group();
  g.add(table);
  table.rotation.y = .52;
  table.position.set(.475,.365,1.025);
  for (const x of [-.365,.365]) for (const z of [-.16,.16]) {
    box(table,m.barkBrown,.065,.348,.065,x,.174,z);
  }
  box(table,m.warmWood,.91,.063,.485,0,.347,0);
  box(table,m.paperEdge,.82,.016,.428,0,.39,0);
  for (let j=-4;j<=4;j++) box(table,m.warmWood,.009,.008,.36,j*.093,.401,0);
  for (let j=-2;j<=2;j++) box(table,m.warmWood,.746,.008,.009,0,.402,j*.089);
  for (let j=0;j<8;j++) post(table,j%2?m.redPillar:m.barkBrown,.029,.402,.421,
    (j-4)*.093,((j*3)%5-2)*.089,8);
  post(g,m.warmWood,.237,.395,.455,-.088,.83);
  post(g,m.barkBrown,.09,.36,.417,-.088,.83);
  seatedTeacher(g);
  return g;
}
