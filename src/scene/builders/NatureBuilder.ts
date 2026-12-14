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

export { buildAutumnPaperTree, buildCypressTree, buildBonsaiPine } from './FoliageBuilder';
export { buildLotusPond, buildWoodenBridge } from './PondBuilder';
export { buildFallenLeaves } from './GardenDetails';

/**
 * Builds the Grand Heavenly Lord Incense Burner (天公爐) with incense sticks & paper smoke.
 */
export function buildTiangongCenser(mats: MaterialPalette): THREE.Group {
  const group = new THREE.Group();
  group.name = 'TiangongCenser';

  // Three curved bronze tripod legs
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 0.42, 8), mats.bronze);
    leg.position.set(Math.cos(a) * 0.32, 0.21, Math.sin(a) * 0.32);
    leg.rotation.z = -Math.cos(a) * 0.2;
    leg.rotation.x = Math.sin(a) * 0.2;
    group.add(leg);
  }

  // Round bronze cauldron belly
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 14), mats.bronze);
  belly.scale.set(1.08, 0.85, 1.08);
  belly.position.y = 0.65;
  group.add(belly);

  // Flared rim
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 18), mats.goldTrim);
  rim.rotation.x = Math.PI * 0.5;
  rim.position.y = 0.96;
  group.add(rim);

  // Two side dragon-ear handles
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 6, 12, Math.PI * 1.25), mats.goldTrim);
    ear.position.set(side * 0.52, 0.96, 0);
    ear.rotation.z = side * -0.5;
    group.add(ear);
  }

  // "天公爐" front plaque label
  const labelTex = createPlaqueTexture('天公爐', '#8c6936', '#d8a64d', '#f9e3a2');
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(0.64, 0.255),
    new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.6 })
  );
  label.position.set(0, 0.66, 0.54);
  label.rotation.x = -0.26;
  group.add(label);

  // Fluted lip, ash, belly bands and feet on the tripod.
  const ash = new THREE.Mesh(new THREE.CylinderGeometry(.395, .39, .045, 28), mats.stoneMid);
  ash.position.y = .935;
  group.add(ash);
  for (const [r, h] of [[.40, .89], [.486, .78], [.36, .345]]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(r, .018, 5, 28), mats.goldTrim);
    band.rotation.x = Math.PI/2;
    band.position.y = h;
    group.add(band);
  }
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.SphereGeometry(.061, 8, 6), mats.bronze);
    tip.position.set(side * .6, 1.13, 0);
    group.add(tip);
  }

  // 3 Red Incense Sticks + Delicate White Paper-Cut Smoke Wisps
  for (const sx of [-0.1, 0, 0.1]) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.55, 6), mats.lanternRed);
    stick.position.set(sx, 1.2, 0);
    stick.rotation.z = sx * 0.35;
    group.add(stick);
  }

  const smokeMat = new THREE.MeshBasicMaterial({ color: '#fffaf2', transparent: true,
    opacity: .46, depthWrite: false, side: THREE.DoubleSide });
  for (const side of [-1,1]) {
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(.11 * side,1.46,0), new THREE.Vector3(.12 * side,1.7,0),
      new THREE.Vector3(.28 * side,1.93,.01), new THREE.Vector3(.24 * side,2.1,0),
      new THREE.Vector3(.37 * side,2.31,-.02),
    ]);
    const mesh = new THREE.PlaneGeometry(1, 1, 1, 16);
    const p = mesh.attributes.position;
    for(let i=0;i<=16;i++) {
      const t = i / 16, point = path.getPoint(t);
      for(let j=0;j<2;j++) p.setXYZ(i*2+j, point.x + (j-.5)*.094*Math.sin(Math.PI*t),
        1.46+(point.y-1.46)*(side<0?.63:1), point.z);
    }
    group.add(new THREE.Mesh(mesh, smokeMat));
  }

  setShadow(group, true, true);
  return group;
}

/**
 * Builds a traditional paper-cut Stone Courtyard Lantern (石燈籠).
 */
export function buildStoneLantern(mats: MaterialPalette, scale = 1.0): THREE.Group {
  const group = new THREE.Group();
  const tier = (r: number, lower: number, h: number, y: number, mat: THREE.Material, n = 4) => {
    const part = new THREE.Mesh(new THREE.CylinderGeometry(r, lower, h, n), mat);
    part.position.y = y;
    part.rotation.y = Math.PI / n;
    group.add(part);
  };
  tier(.287,.30,.105,.053,mats.stoneMid);
  tier(.205,.275,.072,.141,mats.stoneLight);
  tier(.13,.174,.425,.378,mats.stoneMid, 8);
  tier(.24,.137,.074,.594,mats.stoneLight);
  tier(.25,.25,.039,.648,mats.stoneMid);
  tier(.132,.132,.209,.765,mats.barkBrown);
  for(const sx of [-1,1]) for(const sz of [-1,1]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(.05,.22,.05),mats.stoneLight);
    col.position.set(sx*.115,.766,sz*.115);
    group.add(col);
  }
  tier(.265,.267,.05,.884,mats.stoneMid);
  tier(.14,.34,.112,.958,mats.stoneLight,6);
  tier(.069,.148,.067,1.044,mats.stoneMid,6);
  tier(.08,.072,.056,1.098,mats.stoneLight,8);
  tier(.014,.079,.084,1.168,mats.stoneLight,8);
  group.scale.setScalar(scale*.96);
  setShadow(group, true, true);
  return group;
}

/**
 * Robe bindings and joints stay in local coordinates. The root
 * remains at the sole plane, with no animation or controller in the book.
 */
export function buildChibiMonk(mats: MaterialPalette): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ChibiMonk';
  group.userData.movable = true;

  function joint(parent: THREE.Group, name: string, x: number, y: number, z: number) {
    const part = new THREE.Group();
    part.name = name;
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  }
  function piece(parent: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material,
                 x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  function turn(profile: number[][], segments = 14) {
    return new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y)), segments);
  }
  const ochre = mats.monkRobe.clone();
  ochre.emissive.set('#704016');
  const binding = mats.barkBrown;
  const linen = mats.paperEdge;
  const torso = joint(group, 'Torso', 0, 0, 0);
  torso.rotation.y = -.54;

  // Flared lower robe, bound hem and wrapped tunic.
  const robe = turn([[0,.135],[.207,.135],[.212,.16],[.178,.25],[.135,.39],
    [.149,.504],[.14,.58],[.092,.63],[.045,.65],[0,.65]], 16);
  piece(torso, robe, ochre).scale.z = .85;
  piece(torso, turn([[.208,.135],[.216,.145],[.214,.164]],16), binding).scale.z = .85;
  piece(torso, turn([[.148,.363],[.15,.408],[.134,.425]],16), mats.darkRedWood).scale.z = .88;
  function fold(points: number[][], radius: number, mat: THREE.Material) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x,y,z]) => new THREE.Vector3(x,y,z)));
    piece(torso, new THREE.TubeGeometry(curve, 7, radius, 5), mat);
  }
  fold([[-.073,.627,.047],[-.025,.563,.122],[.047,.514,.126]], .014, binding);
  fold([[.073,.632,.049],[.045,.547,.124],[-.046,.454,.129],[-.102,.398,.085]], .023, binding);
  fold([[.068,.63,.052],[.042,.547,.146],[-.05,.454,.15],[-.11,.398,.097]], .011, linen);
  fold([[-.106,.399,.095],[-.106,.336,.117],[-.148,.264,.112]], .028, mats.darkRedWood);

  const sleeve = turn([[.06,-.3],[.08,-.298],[.086,-.274],[.072,-.12],
    [.068,-.028],[.049,.018],[0,.034]],10);
  const cuff = turn([[.046,-.299],[.083,-.299],[.087,-.276]],10);
  const hand = new THREE.SphereGeometry(.048,9,6);
  const shin = new THREE.CylinderGeometry(.055,.047,.223,8);
  const shoe = new THREE.SphereGeometry(1,10,7);
  for (const side of [-1,1]) {
    const label = side === 1 ? 'Left' : 'Right';
    const arm = joint(torso, label + 'Shoulder', side * .117,.57,0);
    arm.rotation.set(side * .225,0,side === 1 ? .413 : -.357);
    piece(arm, sleeve, ochre);
    piece(arm, cuff, binding);
    piece(arm, hand, mats.monkSkin, 0,-.318,.004).scale.y = 1.12;
    const leg = joint(group, label + 'Hip', side * .095,.258,0);
    leg.rotation.x = -.476 * side;
    piece(leg, shin, linen, 0,-.111,0);
    const foot = joint(leg, label + 'Ankle',0,-.227,0);
    foot.rotation.x = -leg.rotation.x;
    const slipper = piece(foot, shoe, binding, 0,-.007,.015);
    slipper.scale.set(.067,.048,.09);
  }

  // Paint the face directly in the head's spherical UVs. +Z lies at u = .25.
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffdab4';
  ctx.fillRect(0,0,512,256);
  ctx.lineCap = 'round';
  ctx.translate(128,128);
  for (const side of [-1,1]) {
    const x = side * 31;
    const blush = ctx.createRadialGradient(x * 1.42,23,2,x * 1.42,23,22);
    blush.addColorStop(0,'#f39879');
    blush.addColorStop(1,'#f5a58600');
    ctx.fillStyle = blush;
    ctx.fillRect(x * 1.42 - 22,1,44,44);
    ctx.strokeStyle = '#79402f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 11,-4);
    ctx.quadraticCurveTo(x,-11,x + 10,-5);
    ctx.stroke();
    ctx.fillStyle = '#311d1b';
    ctx.beginPath();
    ctx.ellipse(x,12,6.7,8.7,0,0,Math.PI*2);
    ctx.fill();
    ctx.fillStyle = '#fff4d3';
    ctx.beginPath();
    ctx.arc(x - 2,9,1.9,0,Math.PI*2);
    ctx.fill();
  }
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#8c3a29';
  ctx.beginPath();
  ctx.moveTo(-9,31);
  ctx.quadraticCurveTo(0,41,9,31);
  ctx.stroke();
  const face = new THREE.CanvasTexture(canvas);
  face.colorSpace = THREE.SRGBColorSpace;
  const skin = new THREE.MeshStandardMaterial({ map: face, roughness: .95,
    emissive: '#633926', emissiveMap: face });
  piece(torso, new THREE.CylinderGeometry(.062,.069,.104,10), mats.monkSkin,.014,.656,.01);
  const head = joint(torso, 'Head',.024,.854,.014);
  head.rotation.set(-.34,.11,.047,'YXZ');
  const skull = new THREE.SphereGeometry(.178,22,16);
  piece(head, skull, skin).scale.y = 1.035;
  const edge = new THREE.MeshBasicMaterial({color:'#714127',side:THREE.BackSide});
  const outline = piece(head, skull, edge);
  outline.scale.set(1.047,1.082,1.047);
  const ear = new THREE.SphereGeometry(1,9,6);
  for (const side of [-1,1]) {
    piece(head, ear, mats.monkSkin,side*.172,-.024,-.002).scale.set(.028,.043,.04);
  }
  setShadow(group);
  outline.castShadow = false;
  return group;
}
