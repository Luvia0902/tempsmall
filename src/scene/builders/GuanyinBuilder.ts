import * as THREE from 'three';
import { MaterialPalette } from '../materials';
import { loadArtwork } from '../artwork';

// The original book artwork is taller and its dragon faces the opposite side
// from the freestanding GLB. Preserve the five cut shapes, including whiskers,
// at their native aspect ratio. Only the paper relief turns toward the camera.
export function buildAscendingDragonGuanyin(mats: MaterialPalette): THREE.Group {
  const group = new THREE.Group();
  group.name = 'AscendingDragonGuanyin';
  const relief = new THREE.Group();
  relief.name = 'JadePaperRelief';
  relief.userData.movable = true;
  group.add(relief);

  const atlas = loadArtwork(new URL('../../assets/dragon-relief.webp', import.meta.url).href);
  const ink = new THREE.MeshBasicMaterial({
    map: atlas, transparent: true, depthWrite: false, alphaTest: .05, toneMapped: false,
  });
  const unit = 1 / 54.11;
  // Each panel samples only the nonempty portion of its own atlas cell.
  function layer(id: number, name: string, l: number, t: number, r: number, b: number, z: number) {
    const geometry = new THREE.PlaneGeometry((r-l)*unit, (b-t)*unit);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const x = 4 + (id%3)*296 + (uv.getX(i) ? r : l);
      const y = 4 + Math.floor(id/3)*400 + (uv.getY(i) ? t : b);
      uv.setXY(i, x/888, 1-y/800);
    }
    const mesh = new THREE.Mesh(geometry, ink);
    mesh.name = name;
    mesh.renderOrder = id + 3;
    mesh.position.set(((l+r)/2 - 141)*unit, (384-(b+t)/2)*unit, z);
    relief.add(mesh);
  }
  const gradient = document.createElement('canvas');
  gradient.width = gradient.height = 160;
  const ctx = gradient.getContext('2d')!;
  const gold = ctx.createRadialGradient(72,73,8,80,80,80);
  gold.addColorStop(0, '#fffbe1'); gold.addColorStop(.88, '#e1c790'); gold.addColorStop(1, '#cfb887');
  ctx.fillStyle = gold; ctx.fillRect(0,0,160,160);
  const map = new THREE.CanvasTexture(gradient);
  map.colorSpace = THREE.SRGBColorSpace;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(47.5*unit,64),
    new THREE.MeshBasicMaterial({map, toneMapped:false, side:THREE.DoubleSide}));
  disc.position.set(-5*unit,334*unit,-.158);
  relief.add(disc);
  layer(0,'AuspiciousClouds',3,52,270,222,-.086);
  layer(1,'DragonTail',51,210,118,306,-.035);
  layer(2,'WhiteJadeGuanyin',88,19,194,309,0);
  layer(3,'AscendingDragon',75,191,281,365,.033);
  layer(4,'CloudScroll',44,286,272,386,.06);

  // Real carved lotus and layered cloud bank. Front edge stays on the page
  // while the cutouts rotate about their bottom center.
  const seat = new THREE.Group();
  group.add(seat);
  const base = new THREE.Mesh(new THREE.LatheGeometry(
    [[0,0],[1.48,0],[1.61,.11],[1.52,.2],[1.27,.25],[1.27,.37],[1.02,.46],[0,.46]]
      .map(([r,y]) => new THREE.Vector2(r,y)),32), mats.haloCream);
  base.scale.set(1,.74,.65);
  seat.add(base);
  for(let i=0;i<16;i++){
    const a = i*Math.PI/8;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(1,8,5),i%2?mats.whiteJade:mats.cloudWhite);
    petal.position.set(1.24*Math.sin(a),.3,.71*Math.cos(a));
    petal.scale.set(.365,.21,.175);
    petal.rotation.set(.48,a,0,'YXZ');
    seat.add(petal);
  }
  for (const [x,y,z,r] of [[-1.28,.295,-.15,.64],[1.22,.29,-.25,.63],[.96,.18,.42,.63],
    [-.94,.175,.42,.74],[-.3,.23,.5,.78],[.66,.24,.57,.56],[.06,.26,-.51,.91]]) {
    const cloud = new THREE.Mesh(new THREE.SphereGeometry(r,14,7),mats.cloudWhite);
    cloud.scale.set(1,.43,.59);
    cloud.position.set(x,y,z);
    seat.add(cloud);
  }
  seat.traverse(o=>{if(o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;});
  return group;
}
