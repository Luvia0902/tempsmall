import * as THREE from 'three';
import type { MaterialPalette } from '../materials';

type Deciduous = 'maple' | 'orange' | 'ginkgo';
type Leaf = Deciduous | 'pine' | 'shrub';
const V = THREE.Vector3;
const tau = 2 * Math.PI;

function seeded(seed: number) {
  let value = Math.imul(16127, seed);
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function place(g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material) {
  const mesh = new THREE.Mesh(geo,mat);
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

// The taper follows the curved trunk's local cross sections, including roots.
function branch(g: THREE.Group, m: MaterialPalette, path: number[][], start: number, end: number) {
  const curve = new THREE.CatmullRomCurve3(path.map(([x,y,z]) => new V(x,y,z)));
  const n = path.length + 2;
  const tube = new THREE.TubeGeometry(curve,n,1,6);
  const pos = tube.attributes.position, point = new V();
  for (let i = 0; i <= n; i++) {
    const t = i/n, center = curve.getPointAt(t);
    const radius = end + (start-end) * (1-t) ** 1.35;
    for (let j = 0; j <= 6; j++) {
      const k = i*7+j;
      point.fromBufferAttribute(pos,k).sub(center).multiplyScalar(radius).add(center);
      pos.setXYZ(k,point.x,point.y,point.z);
    }
  }
  tube.computeVertexNormals();
  place(g,tube,m.barkBrown);
}

// An atlas holds four tonal values per species. Leaf veins, shaded margins
// and the raised center crease are drawn here, while the fold itself is in 3D.
const sheets = new WeakMap<MaterialPalette, THREE.Material>();
function leafPaper(m: MaterialPalette) {
  const cached = sheets.get(m);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const c = canvas.getContext('2d')!;
  const palette = {
    maple: ['#8a2920','#a83624','#c74e2c','#dc7832'],
    orange:['#af4e24','#c76227','#dc8435','#f2a349'],
    ginkgo:['#a96d20','#d18f24','#e8b13d','#f3c659'],
    pine:  ['#234634','#2d523a','#3d5f41','#537246'],
    shrub: ['#89291c','#b35020','#cc852d','#8a8a3f'],
  };
  const outline = {
    maple: 'M62 99 L29 111 L36 99 Q18 95 5 98 L19 79 L7 57 L36 60 L24 24 L50 41 L64 6 L79 40 L103 25 L94 58 L122 52 L109 78 L121 97 L93 96 L101 111 L66 99Z',
    orange:'M62 113 C43 117 39 102 39 96 C15 108 4 80 21 69 C5 50 23 33 40 42 C29 14 52 5 66 22 C75 0 101 13 97 36 C121 27 127 64 108 68 C126 81 110 101 93 96 Q86 119 62 113Z',
    ginkgo:'M63 113 Q39 82 7 79 Q3 60 14 58 Q6 42 24 38 Q23 20 41 24 Q51 10 60 19 L65 42 L69 21 Q78 8 90 20 Q108 20 106 36 Q122 38 118 57 Q127 64 119 76 Q87 81 63 113Z',
    pine:  'M11 102 Q-5 57 25 50 Q25 22 48 29 Q66 -3 91 39 Q118 28 118 67 Q134 101 109 107 Q73 121 11 102Z',
    shrub: 'M5 115 Q4 72 28 79 Q20 28 43 39 Q59 -7 76 28 Q94 7 98 68 Q124 44 123 113Z',
  };
  for (const [row,key] of (Object.keys(palette) as Leaf[]).entries()) {
    for (let col=0; col<4; col++) {
      c.save();
      c.translate(128*col,128*row);
      // Bleed the paper color under the alpha cutoff so filtered edges keep
      // their hue at distance instead of sampling transparent black.
      c.fillStyle = palette[key][col]+'26';
      c.fillRect(0,0,128,128);
      c.lineCap = c.lineJoin = 'round';
      if (row < 3) {
        c.strokeStyle = '#996332';
        c.lineWidth = 3;
        c.beginPath(); c.moveTo(62,123); c.lineTo(66,86); c.stroke();
      }
      const shape = new Path2D(outline[key]);
      c.fillStyle = '#853b2140'; c.translate(1,2); c.fill(shape); c.translate(-1,-2);
      c.fillStyle = palette[key][col]; c.fill(shape);
      c.clip(shape);
      c.fillStyle = '#fff4cd0c';
      c.fill(new Path2D('M0 0 H65 L61 118 H0Z'));
      c.fillStyle = '#53241016';
      c.fill(new Path2D('M62 107 L128 78 V128 H0 L0 89Z'));
      c.lineWidth = key === 'pine' ? 2.5 : 1.6;
      c.strokeStyle = key === 'pine' ? '#dcc98764' : '#ffd29c2a';
      const n = key === 'pine' ? 3 : 2;
      for (let i=-n;i<=n;i++) {
        c.beginPath(); c.moveTo(64,104);
        c.quadraticCurveTo(63+17*i/n,70,64+51*i/n,14+Math.abs(i/n)*53);
        c.stroke();
      }
      c.restore();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshLambertMaterial({map:tex,side:THREE.DoubleSide,alphaTest:.43,
    emissive:'#1c1714',emissiveMap:tex});
  sheets.set(m,mat);
  return mat;
}

// Eight triangles per bent cutout. Orientation remains fixed in model space
// so orbiting the book reveals parallax between tiers and side branches.
function spray(g: THREE.Group, m: MaterialPalette) {
  const vertices: number[] = [], uv: number[] = [], indices: number[] = [];
  const rows = {maple:0,orange:1,ginkgo:2,pine:3,shrub:4};
  function leaf(kind: Leaf, tone: number, x: number,y: number,z: number,
                w: number,h: number,angle: number,yaw: number,tilt: number) {
    const rot = new THREE.Euler(tilt,yaw,angle,'YXZ');
    for (let j=0;j<3;j++) for (let i=0;i<3;i++) {
      const a = vertices.length/3;
      const p = new V((i-1)*w*.5,(j-1)*h*.5,
        ((i===1 ? .058 : 0) - (j===1 ? 0 : .027))*h).applyEuler(rot);
      vertices.push(x+p.x,y+p.y,z+p.z);
      uv.push((tone+.015+i*.485)/4,1-(rows[kind]+.985-j*.485)/5);
      if (j && i) indices.push(a-4,a-3,a,a-4,a,a-1);
    }
  }
  function finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    place(g,geo,leafPaper(m));
  }
  return {leaf,finish};
}

function rooted(m: MaterialPalette, scale: number) {
  const root = new THREE.Group(), g = new THREE.Group();
  root.add(g);
  g.scale.setScalar(scale);
  for (const side of [-1,1]) {
    branch(g,m,[[0,.26,0],[side*.13,.09,.04],[side*.34,.016,.12]],.104,.012);
  }
  return {root,g};
}

export function buildAutumnPaperTree(m: MaterialPalette, kind: Deciduous, scale = 1, seed = 1) {
  const {root,g} = rooted(m,scale);
  const random = seeded(seed);
  const {leaf,finish} = spray(g,m);
  const lean = (random()-.48)*.29;
  const trunk = [lean,.965,0];
  branch(g,m,[[0,0,0],[-lean*.75,.42,.033],trunk,[lean+.09,1.62,-.07],
    [lean+.03,2.29,-.115]],.19,.047);
  const canopy = {
    maple: [[-.9,1.54,.09],[.84,1.68,.03],[-.54,2.12,-.22],[.47,2.12,-.26],
      [-.07,2.49,-.03],[-.32,1.83,.35],[.48,1.96,.33]],
    orange:[[-.89,1.64,.18],[.82,1.56,.1],[-.63,2.23,-.14],[.44,2.26,-.18],
      [.02,2.62,-.04],[-.18,1.96,.39],[.54,1.83,.44]],
    ginkgo:[[-.89,1.68,.07],[.9,1.77,.02],[-.59,2.32,-.23],[.61,2.26,-.14],
      [.05,2.65,-.04],[-.39,2.08,.35],[.44,1.87,.37]],
  }[kind];
  canopy.forEach(([cx,cy,cz],i) => {
    const x = cx + (random()-.5)*.175;
    const y = cy + (random()-.5)*.148 + (kind === 'maple' && seed > 4 ? .085 : 0);
    const z = cz + (random()-.5)*.11;
    const fork = i<2 ? trunk : [lean+.08,1.53,-.065];
    branch(g,m,[fork,[(x+fork[0])*.5,fork[1]+(y-fork[1])*.61,z*.48],[x,y,z]],i<2?.097:.073,.023);
    const count = kind === 'maple' ? 13 : 12;
    for (let j=0;j<count;j++) {
      const phase = j*2.39996 + i;
      const r = .314*Math.sqrt((j+.7)/count);
      const dx = r*Math.cos(phase), dy = r*Math.sin(phase);
      const size = (kind === 'ginkgo' ? .628 : .565) * (.82+random()*.36);
      const tone = Math.min(3,Math.max(0,Math.floor(random()*2.6+dy*2+(kind==='maple' ? .12 : .6))));
      const angle = kind === 'ginkgo' ? -x*.83-dx*4.6 : -dx*2.9;
      leaf(kind,tone,x+dx,y+dy*.86,z+random()*.36-.17-r*.23,
        size,size*(.83+random()*.26),angle+random()*.98-.49,
        (random()-.5)*1.24,-.44+(random()-.5)*.92);
    }
  });
  // Short shrubs at the roots, on either side of the trunk.
  for (const side of [-1,1]) for (let j=0;j<6;j++) {
    const x = (.14+j*.149)*side;
    leaf('shrub',(seed+(side<0?2:0))%4,x,.13,.09+random()*.28,.54,
      (.29+random()*.36)*(1-Math.abs(x)*.31),0,random()*.42-.21,-.11);
  }
  finish();
  return root;
}

export function buildCypressTree(m: MaterialPalette, scale = 1) {
  const {root,g} = rooted(m,scale);
  branch(g,m,[[0,.01,0],[0,1.28,0],[.03,2.36,0]],.126,.04);
  // Staggered folded sprays with individually lifted pointed tips.
  const random = seeded(1531);
  for (let layer=0;layer<4;layer++) {
    const y = .51+layer*.663;
    const r = .963-layer*.143, h = 1.39-layer*.146;
    const xyz:number[]=[], uv:number[]=[], indices:number[]=[];
    const n = 13;
    for (let i=0;i<n;i++) {
      const angle = i*tau/n+layer*.35;
      const length = r*(.86+random()*.2);
      const tip = random()*.12;
      for (let j=0;j<=3;j++) for (let k=0;k<=2;k++) {
        const a = xyz.length/3;
        const t = j/3;
        const vein = k===1;
        const theta = angle + k*.5*tau/n;
        const radius = .005 + (vein ? length : r*.795)*t**1.65;
        xyz.push(radius*Math.cos(theta),
          y+h*(1-t)+((vein ? tip : .12)-.03)*t**3,radius*Math.sin(theta));
        uv.push(k*.5,1-t);
        if (j&&k) indices.push(a-4,a-3,a,a-4,a,a-1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    place(g,geo,layer%2===0 ? m.pineDark : m.cypressGreen);
  }
  return root;
}

export function buildBonsaiPine(m: MaterialPalette, scale = 1) {
  const {root,g} = rooted(m,scale);
  const {leaf,finish} = spray(g,m);
  const random = seeded(133);
  branch(g,m,[[0,0,0],[-.09,.37,0],[-.42,.85,.05],[-.345,1.21,.025],
    [-.148,1.59,0],[-.285,1.98,-.04],[-.09,2.37,-.08]],.22,.048);
  const pads = [
    [-1.245,1.47,.11,.63,1.15],[.91,1.44,.07,.735,1.26],
    [.475,.965,.052,.41,1.125],[-.705,2.075,.036,.58,1.61],
    [.485,1.945,.164,.59,1.59],[-.215,2.38,-.128,.64,1.95],
  ];
  for (const [x,y,z,w,fork] of pads) {
    const start = fork<1.4 ? -.35 : -.207;
    const mid = (start+x)*.5;
    const rise = Math.min(fork+.095,y-.17);
    branch(g,m,[[start,fork,0],[mid,rise,z*.45],[x,y-.13,z],[x,y,z]],.079,.026);
    for (const side of [-1,1]) {
      branch(g,m,[[mid,rise,z*.45],[x+side*w*.43,y-.12,z],[x+side*w*.56,y,z]],.037,.012);
    }
    for (let i=0;i<6;i++) {
      const u = i/5-.5;
      leaf('pine',Math.floor(random()*2)+(i%2),x+u*w*1.51,
        y+(.12-Math.abs(u)*.37+random()*.08)*w,z+(i%2)*.126,
        w*.89,w*(.53+random()*.14),-u*.91+random()*.4-.2,random()*.36-.18,-.43);
    }
  }
  finish();
  return root;
}
