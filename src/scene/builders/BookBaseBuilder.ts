import * as THREE from 'three';
import { MaterialPalette } from '../materials';

export const BOOK_WIDTH = 28.6;
export const BOOK_DEPTH = 26.68;
export const UPPER_TERRACE_Y = 1.35;

function setShadow(mesh: THREE.Object3D, cast = true, receive = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
}

/** Procedural soft rounded-rect studio drop shadow beneath the open hardcover book */
function createBookTableShadowTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Outer soft ambient penumbra
  ctx.save();
  ctx.filter = 'blur(18px)';
  ctx.fillStyle = 'rgba(78, 60, 40, 0.36)';
  ctx.fillRect(46, 52, w - 92, h - 98);
  ctx.restore();

  // Tighter dark contact rim under the hardcover edges
  ctx.save();
  ctx.filter = 'blur(6px)';
  ctx.fillStyle = 'rgba(62, 46, 28, 0.44)';
  ctx.fillRect(58, 62, w - 116, h - 118);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Smooth horizontal gradient for the open-book central spine gutter shadow */
function createSpineGutterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0.0, 'rgba(92, 72, 48, 0.0)');
  grad.addColorStop(0.32, 'rgba(92, 72, 48, 0.08)');
  grad.addColorStop(0.5, 'rgba(72, 54, 34, 0.34)');
  grad.addColorStop(0.68, 'rgba(92, 72, 48, 0.08)');
  grad.addColorStop(1.0, 'rgba(92, 72, 48, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 16);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the open pop-up book base (hardcover, spine crease, layered pages),
 * the courtyard perimeter wall with teal coping, the raised upper rear terrace
 * with side stairs, and the 3D irregular flagstone walking path.
 */
export function buildBookBase(mats: MaterialPalette): THREE.Group {
  const group = new THREE.Group();
  group.name = 'BookBase';

  // 0. Soft studio tabletop drop shadow directly beneath the hardcover (excluded from bounds)
  const tableShadowMat = new THREE.MeshBasicMaterial({
    map: createBookTableShadowTexture(),
    transparent: true,
    depthWrite: false,
  });
  const tableShadow = new THREE.Mesh(
    new THREE.PlaneGeometry((BOOK_WIDTH + 1.2) * 1.18, (BOOK_DEPTH + 0.6) * 1.18),
    tableShadowMat
  );
  tableShadow.rotation.x = -Math.PI * 0.5;
  tableShadow.position.set(0.32, -0.66, 0.45);
  tableShadow.userData.ignoreBounds = true;
  group.add(tableShadow);

  // 1. Hardcover boards (left & right halves meeting at a slight spine dip)
  const coverThickness = 0.24;
  const coverHalfW = BOOK_WIDTH * 0.5 + 0.45;
  const coverDepth = BOOK_DEPTH + 0.42;
  const coverZ = 0.21;

  group.userData.corners = [[-14.87, -0.4, -13.34], [14.87, -0.4, -13.34],
    [14.87, -0.64, 13.76], [-14.87, -0.64, 13.76]];

  const leftCover = new THREE.Mesh(
    new THREE.BoxGeometry(coverHalfW, coverThickness, coverDepth),
    mats.bookCover
  );
  leftCover.position.set(-coverHalfW * 0.5 - 0.12, -0.52, coverZ);
  setShadow(leftCover, true, true);
  group.add(leftCover);

  const rightCover = new THREE.Mesh(
    new THREE.BoxGeometry(coverHalfW, coverThickness, coverDepth),
    mats.bookCover
  );
  rightCover.position.set(coverHalfW * 0.5 + 0.12, -0.52, coverZ);
  setShadow(rightCover, true, true);
  group.add(rightCover);

  // Center spine cradle
  const spine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, coverDepth, 16, 1, false, Math.PI * 0.5, Math.PI),
    mats.bookSpine
  );
  spine.rotation.x = Math.PI * 0.5;
  spine.scale.set(1.2, 1, 0.55);
  spine.position.set(0, -0.52, coverZ);
  setShadow(spine, true, true);
  group.add(spine);

  // 2. Layered stacked book pages (5 stepped ivory layers for visible page thickness)
  const numPageLayers = 5;
  for (let i = 0; i < numPageLayers; i++) {
    const t = i / (numPageLayers - 1);
    const layerH = 0.075;
    const y = -0.36 + i * layerH;
    const inset = (1 - t) * 0.14;
    const w = BOOK_WIDTH + 0.15 - inset * 2;
    const d = BOOK_DEPTH + 0.15 - inset * 2;
    const mat = i === numPageLayers - 1 ? mats.paperPage : i % 2 === 0 ? mats.paperEdge : mats.paperPage;

    const pageLayer = new THREE.Mesh(new THREE.BoxGeometry(w, layerH, d), mat);
    pageLayer.position.set(0, y, 0);
    setShadow(pageLayer, i === numPageLayers - 1, true);
    group.add(pageLayer);
  }

  // Center spine fold indentation strip + soft gutter shadow gradient along x = 0
  const crease = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.02, BOOK_DEPTH + 0.1),
    mats.paperEdge
  );
  crease.position.set(0, 0.005, 0);
  crease.receiveShadow = true;
  group.add(crease);

  const spineGutter = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, BOOK_DEPTH + 0.1),
    new THREE.MeshBasicMaterial({
      map: createSpineGutterTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  spineGutter.rotation.x = -Math.PI * 0.5;
  spineGutter.position.set(0, 0.017, 0);
  spineGutter.userData.ignoreBounds = true;
  group.add(spineGutter);

  // 3. Courtyard interior ground mat (slightly warmer cream paper layer)
  const courtGround = new THREE.Mesh(
    new THREE.BoxGeometry(25.5, 0.04, 24.6),
    mats.paperCourt
  );
  courtGround.position.set(0, 0.01, -0.1);
  courtGround.receiveShadow = true;
  group.add(courtGround);

  // 4. Raised Upper Rear Terrace (for Lingxiao Palace, Golden Pagoda, Guanyin, Upper Rack)
  const terraceW = 25.65;
  const terraceD = 8.4;
  const terrace = new THREE.Mesh(
    new THREE.BoxGeometry(terraceW, UPPER_TERRACE_Y, terraceD),
    mats.paperCourt
  );
  terrace.position.set(0, UPPER_TERRACE_Y * 0.5, -8.28);
  setShadow(terrace, true, true);
  group.add(terrace);

  // Stone retaining wall trim along front of upper terrace
  const terraceTrim = new THREE.Mesh(
    new THREE.BoxGeometry(terraceW + 0.08, 0.16, 0.24),
    mats.stoneLight
  );
  terraceTrim.position.set(0, UPPER_TERRACE_Y - 0.06, -4.08);
  setShadow(terraceTrim, true, true);
  group.add(terraceTrim);

  // Side staircases connecting main courtyard to upper terrace
  const buildTerraceStairs = (x: number, rotY: number) => {
    const stairGroup = new THREE.Group();
    const steps = 6;
    const stepW = 1.45;
    for (let s = 0; s < steps; s++) {
      const h = UPPER_TERRACE_Y * ((steps - s) / steps);
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(stepW, h, 0.3),
        s % 2 === 0 ? mats.stoneLight : mats.stoneMid
      );
      step.position.set(0, h * 0.5, s * 0.27);
      setShadow(step, true, true);
      stairGroup.add(step);
    }
    // Side stone curbs
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, .24, Math.hypot(UPPER_TERRACE_Y,1.62)),
        mats.stoneMid
      );
      curb.position.set(side * (stepW * 0.5 + 0.07), UPPER_TERRACE_Y * 0.58, 0.68);
      curb.rotation.x = Math.atan2(UPPER_TERRACE_Y,1.62);
      setShadow(curb, true, true);
      stairGroup.add(curb);
    }
    stairGroup.position.set(x, 0, -4.06);
    stairGroup.rotation.y = rotY;
    group.add(stairGroup);
  };
  buildTerraceStairs(-7.22, -0.2);
  buildTerraceStairs(7.22, 0.2);

  // 5. Courtyard Perimeter Wall (with teal tiled coping)
  const buildWallSegment = (length: number, x: number, z: number, rotY = 0) => {
    const seg = new THREE.Group();
    const wallH = 1.41;
    const wallT = 0.34;

    // Base plinth
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(length, 0.16, wallT + 0.14),
      mats.stoneMid
    );
    plinth.position.y = 0.08;
    setShadow(plinth, true, true);
    seg.add(plinth);

    // Cream stucco wall body
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(length, wallH - 0.16, wallT),
      mats.wallCream
    );
    body.position.y = 0.16 + (wallH - 0.16) * 0.5;
    setShadow(body, true, true);
    seg.add(body);

    // Teal tiled sloped coping (pitched roof cap)
    const copingW = wallT + 0.28;
    const copingLeft = new THREE.Mesh(
      new THREE.BoxGeometry(length + 0.08, 0.12, copingW * 0.58),
      mats.tealRoof
    );
    copingLeft.position.set(0, wallH + 0.06, -copingW * 0.2);
    copingLeft.rotation.x = -0.32;
    setShadow(copingLeft, true, true);
    seg.add(copingLeft);

    const copingRight = new THREE.Mesh(
      new THREE.BoxGeometry(length + 0.08, 0.12, copingW * 0.58),
      mats.tealRoof
    );
    copingRight.position.set(0, wallH + 0.06, copingW * 0.2);
    copingRight.rotation.x = 0.32;
    setShadow(copingRight, true, true);
    seg.add(copingRight);

    // Ridge bar on wall coping
    const ridge = new THREE.Mesh(
      new THREE.BoxGeometry(length + 0.1, 0.07, 0.09),
      mats.tealTrim
    );
    ridge.position.y = wallH + 0.13;
    seg.add(ridge);

    seg.position.set(x, 0, z);
    seg.rotation.y = rotY;
    group.add(seg);
  };

  // Front wall (left and right of Entrance Paifang)
  for (const sign of [-1, 1]) {
    buildWallSegment(7.64, sign * 6.85, 12.05);
    buildWallSegment(2.75, sign * 11.75, 11.22, sign * 0.655);
    buildWallSegment(20.2, sign * 12.84, 0.29, Math.PI * 0.5);
  }

  group.add(buildFlagstones(mats));
  return group;
}

type Waypoint = [number, number, number]; // X, Z, full path width

/** Both edges of every row share the same arc-length samples. The path is
 * continuous even at tight bends, with a narrow channel between the inlays. */
function buildFlagstones(m: MaterialPalette) {
  const group = new THREE.Group();
  group.name = 'StoneFlagstonePath';
  let seed = 149;
  const random = () => ((seed = Math.imul(1664525, seed)+1013904223 >>> 0) / 4294967296);
  const limestone = ['#b4b1a8','#c2bfb5','#d5cdbf','#c1bbb1','#cbc7bf'].map(color => {
    const stone = m.stoneLight.clone();
    stone.color.set(color).multiplyScalar(1/.7);
    return stone;
  });
  const trim = m.stoneMid.clone();
  trim.color.set('#c6baa5');
  const light = m.paperCourt.clone();
  light.color.set('#f7f5ee');

  function pave(way: Waypoint[], main = false, y = .036) {
    const curve = new THREE.CatmullRomCurve3(way.map(([x,z]) => new THREE.Vector3(x,0,z)));
    const rows = Math.ceil(curve.getLength() / (main ? .498 : .655));
    const section = (u: number) => {
      const t = curve.getUtoTmapping(u,0);
      const center = curve.getPoint(t);
      const tangent = curve.getTangent(t);
      const scaled = t*(way.length-1);
      const i = Math.min(way.length-2,Math.floor(scaled));
      const w = THREE.MathUtils.lerp(way[i][2],way[i+1][2],scaled-i);
      return (a: number) => new THREE.Vector2(center.x+tangent.z*w*a, center.z-tangent.x*w*a);
    };
    const bands = (lo: number, hi: number, depth: number, mat: THREE.Material) => {
      const xyz: number[] = [], uv: number[] = [], idx: number[] = [];
      for(let i=0;i<=rows*2;i++) {
        const pos = section(i/(2*rows));
        for(const f of [lo,hi]){
          const p = pos(f);
          xyz.push(p.x,y+depth,p.y);
          uv.push(f,i/15);
        }
        const k=i*2;
        if(i)idx.push(k-2,k,k-1,k-1,k,k+1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const strip = new THREE.Mesh(g,mat);
      strip.receiveShadow=true;
      group.add(strip);
    };
    bands(-.5,.5,0,main ? m.stoneLight : light);
    if(main) for(const sign of [-1,1]){
      bands(sign*.493-.009,sign*.493+.009,.002,trim);
      bands(sign*.445-.006,sign*.445+.006,.002,m.stoneMid);
    }
    for(let i=0;i<rows;i++){
      const a = section(i/rows), b = section((i+1)/rows);
      const count = !main ? 2 : (i < 13 || i%6===0 ? 3 : 2);
      const row = () => Array.from({length:count+1},(_,j)=>
        (j/count-.5)*.87 + (j===0 || j===count ? 0 : (random()-.5)*.124));
      const left = row(), right = row();
      for(let j=0;j<count;j++){
        const corners = [a(left[j]),b(right[j]),b(right[j+1]),a(left[j+1])];
        const mid = corners.reduce((v,p)=>v.add(p),new THREE.Vector2()).multiplyScalar(.25);
        const contour: THREE.Vector2[] = [];
        corners.forEach((p,k)=>{
          const v = p.clone().lerp(mid,main?.105:.06);
          for(const step of [3,1]) contour.push(v.clone().lerp(corners[(k+step)%4],.11+random()*.13));
        });
        const shape = new THREE.Shape(contour);
        const geo = new THREE.ExtrudeGeometry(shape,{
          depth:main?.024:.017,bevelEnabled:false,
        });
        geo.rotateX(Math.PI/2);
        const stone = new THREE.Mesh(geo,main ? limestone[Math.floor(random()*limestone.length)] : m.paperCourt);
        stone.position.y=y+(main?.029:.012)+random()*.003;
        stone.receiveShadow=true;
        group.add(stone);
      }
    }
  }

  // Unbroken main run under the gate, in front of the pavilion and up to the west stairs.
  pave([[0,13.37,2.82],[0,12.23,2.1],[-.09,10.68,2.03],[-.59,9.64,1.91],
    [-1.59,9.01,1.69],[-4.42,8.9,1.48],[-7.06,8.92,1.53],[-8.67,8.33,1.49],
    [-9.97,6.87,1.39],[-10.23,5.32,1.32],[-9.55,2.38,1.29],[-9.78,.42,1.3],
    [-9.46,-.48,1.37],[-8.46,-1.53,1.48],[-7.53,-2.63,1.42]],true);
  // Quieter paving through the cream courtyard forks around the censer.
  pave([[-.27,9.66,1.37],[-.11,7.74,1.32],[1.34,5.93,1.23],
    [1.35,3.84,1.16],[.05,1.95,1.66]]);
  pave([[1.5,5.95,1.15],[2.69,5.95,1.14],[4.01,5.21,1.09]],false,.038);
  pave([[-4.52,8.31,1.06],[-4.91,7.8,1.04],[-5.42,7.11,1.04]]);
  pave([[6.54,3.52,1.12],[7.17,2.29,1.14],[7.6,.48,1.24],[7.54,-2.62,1.37]]);
  pave([[-7.26,-4.27,1.27],[-6.91,-5.1,1.24],[-4.31,-6.54,1.28],[0,-7.16,1.55],
    [4.33,-6.11,1.27],[7.14,-4.28,1.32]],false,UPPER_TERRACE_Y+.006);
  return group;
}
