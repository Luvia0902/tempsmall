import * as THREE from 'three';
import type { MaterialPalette } from '../materials';
import { UPPER_TERRACE_Y } from './BookBaseBuilder';

type Point = [number, number];
type Paper = THREE.MeshStandardMaterial;

/** Small cuts in the garden and on the exposed pages, registered to the
 * reference from the standard view. All positions stay fixed when orbiting. */
export function buildFallenLeaves(mats: MaterialPalette): THREE.Group {
  const group = new THREE.Group();
  group.name = 'GardenDetails';
  const [red, orange, yellow, green, rust, ochre] = [
    '#bf5236', '#db8039', '#e7ad44', '#99904a', '#963629', '#c59543'
  ].map(hex => {
    const mat = mats.paperPage.clone();
    mat.color.set(hex);
    mat.vertexColors = true;
    return mat;
  });
  const ground = (z:number) => z < -4.08 ? UPPER_TERRACE_Y : z > 12.2 ? .01 : .034;

  function cut(outline:Point[], depth:number) {
    const shape = new THREE.Shape(outline.map(([x,y]) => new THREE.Vector2(x,y)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled:false });
    const p = geo.attributes.position;
    const shade = [];
    for(let i=0; i<p.count; i++){
      const v = .78 + p.getY(i)*.32 + .14*Math.sin(32*p.getX(i)+2*p.getY(i));
      shade.push(v,v,v);
    }
    geo.setAttribute('color',new THREE.Float32BufferAttribute(shade,3));
    return geo;
  }
  function put(geometry:THREE.BufferGeometry, material:Paper, x:number, z:number, y=ground(z)) {
    const mesh = new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  // Each low shrub consists of two offset sheets. Vary the shoulder and lobe
  // positions independently so the clusters don't repeat a circular rosette.
  function foliage(seed:number) {
    const outline:Point[] = [[-.5,0]];
    const count = 5 + seed % 3;
    const crest = (i:number) => Math.sin(Math.PI * i / count) *
      (.53 + .11 * Math.sin(seed + i * 2.7));
    for (let i=0; i<count; i++) {
      const l = i / count - .5;
      const peak = (crest(i) + crest(i+1))/2 + .14 + .16*Math.cos(seed + 1.9*i)**2;
      for (let k=1; k<=6; k++) {
        const t=k/6, a=Math.PI*t;
        outline.push([l+(.5-.5*Math.cos(a))/count,
          Math.sin(a)*peak+(1-Math.sin(a))*(crest(i)*(1-t)+crest(i+1)*t)]);
      }
    }
    return cut(outline,.027);
  }
  const shapes = Array.from({length:7},(_,i)=>foliage(i));
  const clumps:[number,number,number,number,Paper,Paper][] = [
    [-12.58,11.73,1.93,.83,orange,ochre],[-11.70,12.67,2.32,1.05,ochre,yellow],
    [-10.30,13.19,1.95,.57,green,green],[-8.47,12.64,2.31,.95,rust,red],
    [8.54,12.70,1.64,.77,green,green],[10.37,13.14,2.39,1.08,orange,ochre],
    [12.07,12.62,1.65,.75,rust,rust],[12.62,11.81,1.82,.82,ochre,orange],
    [-11.42,2.94,1.98,.92,orange,rust],[-8.60,6.11,1.44,.95,orange,green],
    [-4.63,-3.92,2.16,1.81,orange,red],[4.23,-3.14,2.03,.91,orange,ochre],
    [11.29,3.14,1.93,.93,rust,orange],[4.17,9.64,1.59,.88,orange,ochre],
    [-8.13,-6.73,1.81,1.27,orange,ochre],[-5.31,-8.91,3.01,1.03,rust,orange],
    [6.81,-9.75,3.76,2.32,ochre,orange],
  ];
  clumps.forEach(([x,z,w,h,back,front],i)=>{
    const side = i%2 ? 1 : -1;
    const sheet = put(shapes[i%7],back,x,z);
    sheet.scale.set(w,h,1);
    sheet.rotation.y = side*.074;
    const layer = put(shapes[(i+2)%7],front,x+side*.12*w,z+.083);
    layer.scale.set(w*.69,h*.64,1);
    layer.rotation.y = -side*.048;
  });

  const blades = cut([[-.23,0],[-.34,.37],[-.55,.72],[-.23,.53],[-.10,.30],
    [-.20,.78],[-.28,.98],[-.03,.76],[.04,.46],[.17,1],[.22,.67],
    [.15,.31],[.34,.66],[.52,.73],[.31,.34],[.23,0]],.021);
  const tufts = [[-4.85,12.36,.74,.68],[7.64,12.37,.66,.55],[-11.46,6.70,.69,.67],
    [-11.04,3.51,.52,.4],[-8.37,7.25,.47,.46],[-6.22,7.70,.46,.36],
    [-4.82,5.76,.81,.82],[3.93,7.13,.94,.85],[9.85,3.04,.82,.80],
    [11.36,3.74,.89,.77],[12.07,3.97,.69,.67],[-3.88,-3.25,.58,.56]];
  tufts.forEach(([x,z,w,h],i)=>{
    const tuft = put(blades, i%4===2 ? green : ochre,x,z);
    tuft.scale.set(w*.86,h*.77,1);
    tuft.rotation.y = Math.sin(i*2.3)*.56;
  });

  // A paper ridge along the petiole changes the lighting on the two halves.
  function folded(half:Point[]) {
    const outline:Point[] = [[0,.53], ...half, [.023,-.57],[-.023,-.57]];
    for (const [x,y] of [...half].reverse()) outline.push([-x,y]);
    const geo = cut(outline,.015);
    const p = geo.attributes.position;
    for (let i=0;i<p.count;i++) {
      const fold = .085 * (1-Math.abs(p.getX(i))*2);
      p.setZ(i,p.getZ(i)+fold);
    }
    geo.computeVertexNormals();
    return geo;
  }
  const maple = folded([[.11,.24],[.18,.30],[.14,.09],[.40,.30],[.34,.09],
    [.5,.12],[.28,-.10],[.44,-.20],[.19,-.22],[.20,-.31],[.023,-.20]]);
  const ginkgo = folded([[.06,.49],[.19,.53],[.31,.47],[.45,.38],[.50,.22],
    [.44,.08],[.28,.04],[.10,-.12],[.023,-.28]]);
  const leaves:[number,number,number,number,Paper][] = [
    [-6.30,12.88,.71,-.97,orange],[-2.07,13.02,.42,.9,yellow],[2.08,13.17,.57,1.09,rust],
    [-8.59,12.81,.4,-1.1,orange],[-8.06,7.37,.4,.84,red],[-3.41,5.35,.79,-1.88,rust],
    [-3.8,2.91,.73,-2.32,ochre],[-2.8,4.26,.45,1.47,yellow],[2.96,3.90,.72,.53,red],
    [4.06,1.82,.71,-.78,yellow],[6.83,1.37,.51,.86,orange],[7.62,2.54,.4,2.3,red],
    [-4.20,-2.42,.42,-1.5,red],[-7.43,-5.74,.70,-2.09,orange],[7.27,-5.29,.75,.91,red],
    [5.51,-8.13,.46,-1.2,red],[4.18,-9.48,.45,1.52,rust],[7.02,-6.36,.4,1.38,yellow],
  ];
  for (const [x,z,size,angle,paper] of leaves) {
    const leaf = put(paper===yellow ? ginkgo : maple,paper,x,z,ground(z)+.012);
    leaf.scale.setScalar(size);
    leaf.rotation.set(-Math.PI/2,angle,0,'YXZ');
  }
  const curled = put(maple,orange,5.31,12.39,.44);
  curled.scale.setScalar(.78);
  curled.rotation.set(-.68,.29,-.75);
  put(maple,red,10.48,13.31,.26).rotation.set(-.89,-.11,.98);
  const drifting = put(maple,orange,7.65,-10.48,4.10);
  drifting.scale.setScalar(.76);
  drifting.rotation.set(-.25,.28,2.36);
  return group;
}
