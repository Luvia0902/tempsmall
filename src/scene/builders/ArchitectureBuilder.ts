import * as THREE from 'three';
import { createPlaqueTexture, MaterialPalette } from '../materials';

function setShadow(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

type M = THREE.Material;
type P = [number, number, number];
type G = THREE.Group;

function add(g: G, geo: THREE.BufferGeometry, mat: M, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  g.add(mesh);
  return mesh;
}

function box(g: G, mat: M, w: number, h: number, d: number, x: number, y: number, z: number) {
  return add(g, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
}

// An indexed strip with independent grain direction for each folded sheet.
// p increases from left to right, t from ridge to fascia.
function sheet(g: G, mat: M, sample: (p: number, t: number) => P, cols: number, rows: number,
  tileUV?: (v:P,t:number) => [number,number]) {
  const xyz: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const p = sample(i / cols, j / rows);
      xyz.push(...p);
      if (tileUV) uv.push(...tileUV(p,j/rows));
      else uv.push(i / cols, 1 - j / rows);
      if (i < cols && j < rows) {
        const a = j * (cols + 1) + i, b = a + cols + 1;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  add(g, geo, mat);
}

function beam(g: G, mat: M, path: (t: number) => P, radius: number, count = 8) {
  const points = Array.from({length: count + 1}, (_,i) => new THREE.Vector3(...path(i/count)));
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), count, radius, 5, false);
  return add(g, geo, mat);
}

// Cut-paper finial profiles: horn, muzzle, crest, whisker and curled tail.
function cutout(g: G, mat: M, points: number[][], side: number, x: number, y: number, z: number, s: number) {
  const shape = new THREE.Shape(points.map(([u,v]) => new THREE.Vector2(u*s*side,v*s)));
  const geo = new THREE.ExtrudeGeometry(shape, {depth: .06*s, bevelEnabled: false});
  add(g,geo,mat,x,y,z-.03*s);
}

const chiwen = [[-.17,0],[-.07,.13],[-.1,.26],[-.02,.23],[.02,.37],[.11,.29],[.1,.18],[.21,.23],[.18,.14],[.34,.27],[.26,.07],[.13,-.04]];
const swallow = [[-.09,-.01],[-.03,.09],[-.04,.18],[.05,.1],[.14,.13],[.23,.24],[.2,.1],[.07,-.03]];
const dragon = [[-.25,.04],[-.35,.1],[-.45,.06],[-.57,.15],[-.45,.17],[-.56,.23],[-.36,.26],[-.27,.32],[-.38,.48],[-.23,.4],[-.14,.3],[-.11,.51],[-.05,.4],[-.07,.31],[.04,.4],[.02,.28],[.12,.31],[-.06,.13],[.1,.19],[.23,.3],[.36,.35],[.42,.4],[.43,.34],[.55,.37],[.54,.29],[.7,.19],[.79,.2],[.83,.31],[.92,.45],[.91,.31],[1.06,.41],[1,.26],[1.15,.32],[.99,.12],[.84,.07],[.94,-.01],[1.04,.04],[.97,-.06],[.77,-.06],[.57,.13],[.43,.18],[.31,.14],[.12,-.03],[-.13,-.06],[-.24,.01],[-.29,.14],[-.27,.18],[-.39,.14]];

/** Upper gable and separate hip skirts meet above the clerestory. Each hip
 * has its own tile UVs, lifted corner, shadow board, paper edge and crest. */
function createCurvedRoof(
  width: number, depth: number, height: number, roof: M, gold: M,
  options: {hasDragons?: boolean; ridgeRatio?: number; eaveFlare?: number;
    mats?: MaterialPalette; skirt?: boolean; gate?: boolean; wing?: number} = {}
): G {
  const g = new THREE.Group(), {mats, skirt, gate} = options;
  const wood = mats?.darkRedWood ?? gold;
  const W = width/2, D = depth/2, R = W*(options.ridgeRatio ?? .64);
  const curl = options.eaveFlare ?? .31;
  const hipH = skirt ? height : height*.49, hipZ = D*(skirt ? .59 : .48);
  const radius = gate ? .041 : .061;
  const rolls = 2*Math.round(width/(width < 4 ? .29 : .36));
  const tileSize = width/rolls;
  const thickness = gate ? .065 : .092;
  // Use the same roll spacing at the seam, even where the hips fan out.
  const tileU = (x:number, t:number) => x*(1.045-.045*t)/(24*tileSize);
  const shoulder = skirt ? 1 : .49;
  // Side bays butt against the inner posts. Leave only the outside end flared.
  const span = (u:number,t:number) => {
    const ridge = options.wing && options.wing*u < 0 ? W-.012 : R;
    return u*(ridge+(W-ridge)*t);
  };
  const inset = (x:number,y:number,z:number):P => {
    // Fold the back wings in, so their corners sit below the main ridge.
    const rear = Math.max(0,-z/D);
    const outer = options.wing && options.wing*x < 0 ? 0 : Math.max(0,(Math.abs(x)-R)/(W-R));
    return [x*(1-.095*rear*outer),y-curl*.63*rear*outer,z*(1-.11*rear*outer)];
  };
  for (const face of [0,1,2,3]) {
    const transverse = face % 2 === 1;
    const sign = face < 2 ? 1 : -1;
    const cols = transverse ? 10 : 20;
    const surface = (p: number,t: number): P => {
      const a = p*2 - 1;
      const x = span(sign*(transverse ? 1 : a),t);
      const z = (hipZ+(D-hipZ)*t)*(transverse ? -a : 1);
      const y = hipH*(1-t)**1.32 + curl*t*t*Math.abs(a)**4;
      return inset(x,y,sign*z);
    };
    sheet(g,roof,surface,cols,5,([x,,z],t)=>[tileU(transverse ? z : x,t),shoulder*(1-t)]);
    sheet(g,wood,(p,t)=>{
      const [x,y,z] = surface(1-p,t);
      return [x,y-thickness,z];
    },cols,3);
    sheet(g,wood,(p,t)=>{
      const [x,y,z] = surface(p,1);
      return [x,y-thickness*t,z];
    },cols,1);
    beam(g,gold,t=>{
      const [x,y,z]=surface(1,t);
      return [x,y+.033,z];
    },radius,7);
    const [x,y,z] = surface(1,1);
    const innerWing = options.wing && options.wing*x < 0;
    if (!innerWing) cutout(g,gold,swallow,Math.sign(x),x,y,z,gate ? .55 : .92);
    for (let i=1;i<4;i++){
      const [u,v,w] = surface(1,.52+i*.11);
      if (!innerWing) cutout(g,gold,swallow,Math.sign(x),u,v+.038,w,gate ? .23 : .42);
    }
    if (!transverse) {
      for(let i=0;i<rolls;i++) {
        const [x,y,z] = surface((i+.5)/rolls,1);
        const cap = add(g,new THREE.CircleGeometry(tileSize*.29,6),roof,x,y-.019,z+sign*.008);
        if (sign < 0) cap.rotation.y = Math.PI;
      }
    }
  }
  if (skirt) return g;
  // Gable sides close the upper triangle; the bargeboards extend over the hips.
  const top = (p:number,t:number): P => {
    const u = p*2-1;
    return [u, hipH + (height-hipH)*(1-t)**1.08 + .052*u**4*(1-t), hipZ*t];
  };
  for (const s of [-1,1]) {
    const slope = (p:number,t:number): P => {
      const [x,y,z] = top(p,t);
      return [span(s*x,0),y,s*z];
    };
    sheet(g,roof,slope,12,5,([x],t)=>[tileU(x,0),1-t*(1-shoulder)]);
    sheet(g,wood,(p,t)=>{
      const [x,y,z] = slope(1,1-p);
      return [x,y*(1-t)+(hipH-.06)*t,z];
    },5,1);
    sheet(g,wood,(p,t)=>{
      const [x,y,z] = slope(0,p);
      return [x,y*(1-t)+(hipH-.06)*t,z];
    },5,1);
    for(const k of [0,1]) {
      beam(g,gold,t=>slope(k,t),radius*1.32,5);
      if (!gate && mats) {
        beam(g,gold,t=>{
          const u=.5*t;
          return [s*(k*2-1)*(R+.04*t),hipH*(1-u)**1.32+.03,s*(hipZ+(D-hipZ)*u)];
        },radius*1.32,4);
      }
    }
    if (!options.wing || options.wing===s)
      cutout(g,gold,options.hasDragons ? swallow : chiwen,s,s*R,height+.1,0,options.wing ? .52 : gate ? .72 : 1.14);
    if (options.hasDragons) {
      cutout(g,gold,dragon,s,s*.91,height+.19,0,.92);
      add(g,new THREE.CircleGeometry(.027,7),wood,s*.64,height+.39,.032);
    }
  }
  for(const [h,r,m] of [[.056,radius*1.8,mats?.tealBeam ?? gold],[.13,radius,gold],[-.02,radius,gold]] as const) {
    beam(g,m,t=>[span(2*t-1,0),height+h+.06*(t*2-1)**4,0],r);
  }
  if (options.hasDragons) {
    add(g,new THREE.SphereGeometry(.15,10,7),gold,0,height+.34,0);
    add(g,new THREE.CircleGeometry(.092,10),mats!.redPillar,0,height+.37,.144);
    cutout(g,gold,[[0,.01],[-.22,.24],[-.17,.49],[-.09,.37],[0,.65],[.08,.38],[.16,.52],[.21,.27]],1,0,height+.07,0,.9);
  }
  return g;
}


// Painted motifs repeat along the wooden beams and perforated window frames.
function ornament() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#286162'; c.fillRect(0,0,256,64);
  c.lineWidth=3; c.strokeStyle='#ddaf69';
  c.strokeRect(3,4,250,56);
  c.beginPath();
  for (const [x,y] of [[50,32],[72,13],[184,13],[206,32],[184,51],[72,51],[50,32]]) c.lineTo(x,y);
  c.stroke();
  for(const x of [27,229]) {
    for(let k=0;k<6;k++){
      c.beginPath();
      c.ellipse(x,32,8,19,k*Math.PI/6,0,Math.PI*2); c.stroke();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const painted = new THREE.MeshStandardMaterial({map,roughness:.91});
  const lattice = document.createElement('canvas');
  lattice.width=64; lattice.height=128;
  const l = lattice.getContext('2d')!;
  l.fillStyle='#47211b'; l.fillRect(0,0,64,128);
  l.strokeStyle='#cd9654'; l.lineWidth=3;
  l.strokeRect(2,2,60,124);
  for(let i=-128;i<192;i+=20) {
    l.beginPath(); l.moveTo(0,i); l.lineTo(64,i+84); l.moveTo(0,i); l.lineTo(64,i-84); l.stroke();
  }
  const grid = new THREE.CanvasTexture(lattice);
  grid.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.MeshStandardMaterial({map:grid,roughness:.95});
  return {painted,screen,shade:new THREE.MeshStandardMaterial({color:'#43261e',roughness:1})};
}

function signboard(g:G,m:MaterialPalette,label:string,w:number,h:number,y:number,z:number) {
  box(g,m.goldTrim,w+.045,h+.045,.1,0,y,z);
  const map = createPlaqueTexture(label,'#183032','#d2a259','#ffdf95');
  const panel = new THREE.MeshStandardMaterial({map,roughness:.92,emissiveMap:map,emissive:0x969696});
  add(g,new THREE.PlaneGeometry(w,h),panel,0,y,z+.052);
}

function bracket(g:G,m:MaterialPalette,x:number,y:number,z:number) {
  box(g,m.goldTrim,.17,.095,.19,x,y-.12,z);
  box(g,m.redPillar,.31,.1,.26,x,y-.046,z);
  box(g,m.tealTrim,.42,.078,.32,x,y+.03,z);
  for(const s of [-1,1]) box(g,m.goldTrim,.08,.11,.24,x+s*.118,y-.1,z).rotation.z=-s*.73;
}

function incense(g:G,m:MaterialPalette,y:number,z:number) {
  const profile = [[0,0],[.27,.04],[.36,.18],[.34,.33],[.4,.37],[.4,.43],[.34,.43],[.3,.32],[0,.32]];
  const bowl = new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),16);
  add(g,bowl,m.bronze,0,y+.09,z);
  add(g,new THREE.TorusGeometry(.36,.026,5,18),m.goldTrim,0,y+.46,z).rotation.x=Math.PI/2;
  for(const s of [-1,1]) {
    beam(g,m.bronze,t=>[s*(.3+.16*Math.sin(t*Math.PI)+.05*t),y+.23+.38*t,z],.034,7);
    for(const d of [-1,1]) add(g,new THREE.CylinderGeometry(.056,.07,.16,6),m.bronze,s*.21,y+.08,z+d*.12);
  }
  for(const i of [-1,0,1]) box(g,m.warmWood,.02,.44,.02,.095*i,y+.62,z).rotation.z=-i*.13;
}

export function buildGrandPalace(
  m: MaterialPalette,
  config: {name:string; plaqueText:string; isGoldRoof:boolean; width:number;
    depth:number; baseHeight:number; bodyHeight:number}
): G {
  const g=new THREE.Group();
  g.name=config.name;
  const {width:w,depth:d,baseHeight:b,bodyHeight:h,isGoldRoof:gold} = config;
  const {painted,screen,shade} = ornament();
  const roof=gold ? m.goldRoof : m.tealRoof;
  const W=w+.95,D=d+1.05, stair=gold ? 2.04 : 2.25;
  box(g,m.stoneLight,W,b,D,0,b*.5,0);
  box(g,m.stoneMid,W+.05,.06,D+.04,0,.045,0);
  box(g,m.stoneMid,W+.09,.12,D+.09,0,b-.085,0);
  box(g,m.stoneLight,W+.13,.085,D+.13,0,b-.03,0);
  for(let i=0;i<6;i++) {
    const sh=b*(1-i/6);
    box(g,m.stoneLight,stair,sh,.187,0,sh*.5,D/2+i*.16);
  }
  const inclination=Math.atan2(b,.99);
  for(const s of [-1,1]) {
    const x=s*(W+stair)/4, length=(W-stair)/2;
    box(g,m.stoneLight,.145,.2,Math.hypot(b,.99),s*(stair/2+.055),b*.58,D/2+.42).rotation.x=inclination;
    for(const f of [.065,.31]) {
      box(g,m.stoneLight,length,.085,.11,x,b+f,D/2);
      box(g,m.stoneLight,.1,.085,D,s*W/2,b+f,0);
    }
    for(let i=0;i<=6;i++) {
      const X=s*(stair/2+.06+(length-.11)*i/6), post=i%2===0;
      const size=post ? .123 : .079;
      box(g,post?m.stoneLight:m.stoneMid,size,post?.535:.31,size,X,b+(post?.265:.155),D/2);
      if(post) box(g,m.paperPage,.137,.05,.137,X,b+.54,D/2);
      box(g,m.stoneLight,.11,.43,.11,s*W/2,b+.215,D*(i/6-.5));
    }
  }
  if(gold) box(g,m.stoneMid,.6,.1,Math.hypot(b,.98),0,b*.65,D/2+.44).rotation.x=inclination;

  // Recessed door bays with real side aisles in front of the cream walls.
  const front=d*.38, colZ=d*.53, arch=b+h-.01;
  box(g,m.wallCream,w*.87,h,d*.69,0,b+h/2,-d*.04);
  box(g,shade,w*.822,h,.19,0,b+h/2,front-.1);
  for(const f of [-1,0,1]) {
    const mid=f*w*.276;
    for(const s of [-1,1]) {
      const x=mid+s*w*.099;
      box(g,m.redPillar,w*.074,h,.15,x,b+h/2,front+.055);
      box(g,screen,w*.057,h*.445,.04,x,b+h*.622,front+.14);
      box(g,m.darkRedWood,w*.054,h*.25,.035,x,b+h*.218,front+.14);
      box(g,m.warmWood,.035,h*.86,.055,mid+s*w*.06,b+h*.43,front+.135);
    }
  }
  const columns = [-.5,-.36,-.159,.159,.36,.5];
  for (const f of columns) {
    for (const s of [-1,1]) {
      const x = w*f;
      add(g,new THREE.CylinderGeometry(.103,.119,h,10),m.redPillar,x,b+h/2,s*colZ);
      add(g,new THREE.CylinderGeometry(.135,.155,.135,8),m.stoneLight,x,b+.068,s*colZ);
      bracket(g,m,x,arch-.135,s*colZ);
      if(gold && Math.abs(f)<.2) {
        beam(g,m.goldTrim,t=>[x+.116*Math.sin(t*18),b+.14+t*(h-.62),s*colZ+.116*Math.cos(t*18)],.025,30);
      }
    }
  }
  box(g,m.darkRedWood,w+.39,.27,d+.5,0,arch,0);
  for(let i=0;i<5;i++) {
    const X=w*(columns[i]+columns[i+1])/2;
    box(g,painted,(columns[i+1]-columns[i])*w-.095,.25,.063,X,arch-.015,d/2+.274);
  }
  const lowerY = 2.575, upperY=3.79;
  const lower = createCurvedRoof(w+1.32,3.78,.61,roof,m.goldTrim,{mats:m,skirt:true,ridgeRatio:.71,eaveFlare:.36});
  lower.position.y=lowerY;
  g.add(lower);
  box(g,m.darkRedWood,w*.877,.7,2.29,0,3.412,0);
  box(g,m.warmWood,w*.893,.085,2.34,0,3.185,0);
  for(let i=-3;i<=3;i++) {
    box(g,gold?painted:screen,w*.105,.325,.06,i*w*.123,3.434,1.168);
    box(g,m.redPillar,.083,.47,.14,(i-.5)*w*.123,3.455,1.16);
  }
  box(g,m.redPillar,.083,.47,.14,w*.4305,3.455,1.16);
  signboard(g,m,config.plaqueText,gold ? 1.43:1.105,.48,3.44,1.28);
  const upper = createCurvedRoof(w+.87,2.68,gold ? 1.195 : 1.09,roof,m.goldTrim,{
    mats:m,hasDragons:gold,ridgeRatio:.596,eaveFlare:.27,
  });
  upper.position.y=upperY;
  g.add(upper);
  incense(g,m,b,D/2-.194);
  setShadow(g);
  return g;
}

/** Three unobstructed openings, with a taller decorated central lintel. */
export function buildEntrancePaifang(m: MaterialPalette): G {
  const g = new THREE.Group();
  g.name = 'EntrancePaifang';
  const {painted, screen}=ornament();
  for(const s of [-1,1]) {
    for(const inner of [true,false]) {
      const x = s*(inner ? 1.075:2.18), height=inner ? 3 : 2.22;
      box(g,m.stoneMid,.395,.125,.504,x,.0625,0);
      box(g,m.stoneLight,.334,.115,.46,x,.176,0);
      box(g,m.redPillar,.254,height-.18,.28,x,height/2+.09,0);
      if(inner){
        box(g,m.goldTrim,.17,1.11,.026,x,1.366,.146);
        box(g,m.darkRedWood,.138,1.05,.03,x,1.366,.155);
      }
      for (const k of [-1,1]) box(g,m.stoneLight,.16,.42,.105,x,.396,k*.187);
      bracket(g,m,x,height-.075,0);
    }
    const wing=createCurvedRoof(1.47,.76,.514,m.tealRoof,m.goldTrim,{mats:m,gate:true,wing:s,ridgeRatio:.48,eaveFlare:.155});
    wing.position.set(s*1.903,2.305,0);
    g.add(wing);
  }
  for (const k of [-1,0,1]) {
    const y=k===0 ? 2.45 : 1.87, w=k===0 ? 2.22 : 1.12, x=k*1.63;
    box(g,m.darkRedWood,w,.484,.24,x,y,0);
    for(const sign of [-1,1]){
      box(g,painted,w*.851,k===0?.22:.16,.066,x,y+sign*(k===0?.268:.163),.145);
      box(g,screen,w*.146,.16,.075,x+sign*w*.37,y,.172).rotation.z=Math.PI/2;
      cutout(g,m.goldTrim,[[0,0],[.45,0],[.37,-.1],[.26,-.1],[.21,-.18],[.1,-.19],[0,-.26]],
        -sign,x+sign*(w*.5-.078),y-(k===0?.37:.24),.057,k===0 ? .91:.52);
    }
    const count=k===0?6:3;
    for(let i=0;i<count;i++){
      const px=x+w*((i+.5)/count-.5);
      box(g,m.redPillar,.148,.145,.283,px,y+(k===0?.451:.31),0);
      box(g,m.darkRedWood,.281,.068,.376,px,y+(k===0?.49:.347),0);
    }
  }
  signboard(g,m,'玉皇宮',.985,.423,2.468,.246);
  const roof=createCurvedRoof(3.32,1.01,.594,m.tealRoof,m.goldTrim,{mats:m,gate:true,ridgeRatio:.586,eaveFlare:.178});
  roof.position.y=2.998;
  g.add(roof);
  setShadow(g);
  return g;
}


export { buildBellDrumPavilion, buildXianguPavilion, buildGoldenPagoda } from './PavilionBuilder';

/**
 * Builds the Prayer / Wishing Plaque Display Racks (祈願展示區) on the right side.
 */
export function buildPrayerRack(
  mats: MaterialPalette,
  width: number,
  height: number,
  hasTealRoof: boolean
): THREE.Group {
  const group = new THREE.Group();
  group.name = hasTealRoof ? 'PrayerDisplayRack' : 'PrayerLanternRack';

  // Two vertical dark wooden posts
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, height, 0.14), mats.warmWood);
    post.position.set(side * (width * 0.5 - 0.1), height * 0.5, 0);
    group.add(post);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.44), mats.warmWood);
    foot.position.set(side * (width * 0.5 - 0.1), 0.06, 0);
    group.add(foot);
  }

  // Horizontal crossbars
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.12, 0.14), mats.warmWood);
  topBar.position.y = height - 0.1;
  group.add(topBar);

  if (hasTealRoof) {
    const roof = createCurvedRoof(width + .5, .72, .26, mats.tealRoof, mats.tealTrim,
      {ridgeRatio: .87, eaveFlare: .12, mats, gate: true});
    roof.position.y = height - .02;
    group.add(roof);
    const cols = width > 2.8 ? 9 : 8;
    const railY = height * .74;
    box(group, mats.barkBrown, width - .13, .064, .07, 0, railY, 0);
    box(group, mats.warmWood, width - .13, .06, .07, 0, railY - .43, 0);
    for (let c = 0; c < cols; c++) {
      const x = width * .78 * (c/(cols-1) - .5);
      for (let row = 0; row < 2; row++) {
        const y = railY - row*.43 - .15;
        const red = cols === 9 ? row === 0 || c%3===1 : (row+c)%4===2;
        box(group,mats.warmWood,.019,.19,.019,x,y+.192,.063);
        box(group,red ? mats.redPillar : mats.lanternGold,.214,.335,.057,x,y,.073);
        box(group,mats.goldTrim,.075,.075,.022,x,y+.02,.11).rotation.z = .785;
        box(group,mats.bronze,.026,.092,.012,x,y+.02,.127);
      }
    }
  } else {
    for (let i = 0; i < 7; i++) {
      const x = width * .79 * (i/6 - .5);
      box(group,mats.barkBrown,.024,height*.74,.023,x,height*.56,0);
      for(const level of [.411,.706]) {
        const y = height * level;
        const round = new THREE.LatheGeometry([[0,-.172],[.089,-.157],[.118,-.106],[.118,.106],[.089,.157],[0,.172]]
          .map(([u,v])=>new THREE.Vector2(u,v)),8);
        add(group,round,mats.lanternGold,x,y,0);
        for(const sign of [-1,1]) {
          add(group,new THREE.CylinderGeometry(.084,.084,.048,8),mats.darkRedWood,x,y+sign*.171,0);
          box(group,mats.redPillar,.015,.24,.017,x+sign*.073,y,.09);
        }
      }
      box(group,mats.redPillar,.049,.093,.032,x,height*.235,0);
    }
  }
  setShadow(group, true, true);
  return group;
}

