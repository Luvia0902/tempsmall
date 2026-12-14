import * as THREE from 'three';
import type { MaterialPalette } from '../materials';

const tau = Math.PI * 2;
const waterLevel = .088;

// The short inlet between the two landings passes under the centre of the arch.
// Pond-space coordinates are scaled by BookScene along with the entire group.
const rim = [
  [-2.78,-.25],[-2.91,-.63],[-2.92,-1.12],[-2.56,-1.59],[-2.07,-1.81],
  [-1.62,-1.61],[-1.32,-1.34],[-.72,-1.54],[.03,-1.83],[.95,-1.96],
  [1.73,-1.81],[2.29,-1.48],[2.88,-1.02],[3.18,-.32],[3.14,.36],
  [2.43,1.08],[1.58,1.54],[.68,1.75],[-.19,1.87],[-.92,1.79],
  [-1.57,1.63],[-2.4,1.5],[-2.97,1.18],[-3.11,.68],[-3.04,.23],
];
const bank = new THREE.CatmullRomCurve3(rim.map(([x,z])=>new THREE.Vector3(x,0,z)),true);

// x, z, radius, split angle, height over the water, shade
const leaves = [
  [-1.72,.61,.46,1.23,.035,0],[-1.19,.95,.29,.31,.03,1],[-.83,.4,.235,2.42,.049,1],
  [-.45,.72,.37,-.48,.023,2],[-.12,.2,.25,-.97,.03,0],[.37,.96,.47,1.9,.036,1],
  [.83,.54,.42,.71,.07,0],[1.49,.83,.29,.13,.025,2],[1.4,.2,.4,2.05,.026,1],
  [1.91,-.33,.48,-1.07,.048,0],[2.22,.23,.32,2.21,.03,1],[.96,-.74,.36,2.41,.023,2],
  [.37,-.53,.4,-2.1,.069,1],[-.25,-.97,.216,1.69,.031,2],[-.54,-.2,.17,.15,.04,0],
  [1.53,-1.01,.235,-.14,.026,1],[-2.24,.91,.18,.6,.036,1],
];

function mesh(g:THREE.Group,geo:THREE.BufferGeometry,m:THREE.Material,x=0,y=0,z=0) {
  const obj = new THREE.Mesh(geo,m);
  obj.position.set(x,y,z);
  obj.castShadow = true;
  obj.receiveShadow = true;
  g.add(obj);
  return obj;
}

function paper(size:number,draw:(c:CanvasRenderingContext2D)=>void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({map,roughness:.91});
}

function waterSurface(group:THREE.Group) {
  const surface = paper(512,c=>{
    c.scale(512/7,512/4.6);
    c.translate(3.5,2.3);
    const gradient = c.createLinearGradient(0,-1.8,.42,1.8);
    gradient.addColorStop(0,'#407f81');
    gradient.addColorStop(.52,'#65acb2');
    gradient.addColorStop(1,'#4a989f');
    c.fillStyle = gradient; c.fillRect(-3.5,-2.3,7,4.6);
    // Narrow nested highlights follow the actual shoreline.
    function arc(start:number,end:number,inset:number,color:string,width:number) {
      c.beginPath();
      for(let i=0;i<=52;i++) {
        const p=bank.getPoint((start+(end-start)*i/52)/rim.length);
        c.lineTo(p.x*(1-inset),p.z*(1-inset*1.53));
      }
      c.strokeStyle=color; c.lineWidth=width; c.lineCap='round'; c.stroke();
    }
    arc(0,rim.length,.021,'#1e585990',.28);
    arc(0,rim.length,.063,'#38666544',.23);
    for(const [a,b] of [[7.2,9.2],[10.55,12.88],[13.34,14.78],[16.73,18.58],[19.72,20.7],[21,24.8]]) {
      arc(a,b,.121,'#defbf4c4',.043);
      arc(a+.25,b-.23,.151,'#dff4e594',.024);
    }
    for(const [x,z] of [[-1.03,.03],[.42,-.86],[1.22,-.9],[-1.59,.64],[.83,.5]]) {
      for(const r of [.17,.29,.41]) {
        c.beginPath(); c.ellipse(x,z,r,r*.65,0,.15,2.9);
        c.lineWidth=.022; c.strokeStyle='#f1fff2cd'; c.stroke();
      }
    }
    // Feathered contact colour under the floating paper.
    for(const [x,z,r] of leaves) {
      const shadow = c.createRadialGradient(x+.025,z+.011,0,x+.025,z+.011,r*1.05);
      shadow.addColorStop(0,'#173e3b90'); shadow.addColorStop(.73,'#173e3b59');
      shadow.addColorStop(1,'#173e3b00');
      c.fillStyle=shadow; c.fillRect(x-1.4*r,z-1.4*r,2.9*r,2.9*r);
    }
    // Keep reflected pond colour under the timber arch without doubling
    // the cast shadow. Floating pads retain their smaller contact shadows.
    const bridgeShade=c.createRadialGradient(-2.23,-1.12,0,-2.23,-1.12,1.02);
    bridgeShade.addColorStop(0,'#285a603f');
    bridgeShade.addColorStop(.55,'#285a602c');
    bridgeShade.addColorStop(1,'#285a6000');
    c.fillStyle=bridgeShade; c.fillRect(-3.3,-2.18,2.16,2.12);
  });
  const shape = new THREE.Shape(bank.getPoints(104).slice(0,-1).map(p=>new THREE.Vector2(p.x,-p.z)));
  const geo = new THREE.ExtrudeGeometry(shape,{depth:waterLevel,bevelEnabled:false});
  geo.rotateX(-Math.PI/2);
  const {position,uv} = geo.attributes;
  for(let i=0;i<position.count;i++) {
    uv.setXY(i,position.getX(i)/7+.5,.5-position.getZ(i)/4.6);
  }
  mesh(group,geo,surface).castShadow=false;
}

function rockBorder(group:THREE.Group,m:MaterialPalette) {
  // Use arc length rather than angular increments to keep the cut faces adjacent.
  const points = Array.from({length:180},(_,i)=>bank.getPoint((6.29+18.49*i/179)/rim.length));
  const path = new THREE.CatmullRomCurve3(points);
  const count = 34;
  const weights = Array.from({length:count},(_,i)=>.98+.19*Math.sin(i*8.63)+.13*Math.sin(i*1.3));
  const total = weights.reduce((a,b)=>a+b,0);
  let last=0;
  const stone = [m.stoneMid,m.stoneDark,m.stoneDark,m.stoneMid,m.stoneDark];
  for(let i=0;i<count;i++) {
    const end = Math.min(1,last+weights[i]/total);
    const a=path.getPointAt(last), b=path.getPointAt(end);
    const t=path.getPointAt((last+end)/2);
    const h=.168+.06*Math.sin(i*1.82)+(t.z<0?.052:0);
    const geo = new THREE.CylinderGeometry(.422,.557,h,7);
    const pos = geo.attributes.position;
    for(let j=0;j<pos.count;j++) {
      const x=pos.getX(j),z=pos.getZ(j);
      const wobble = 1+.093*Math.cos(4*Math.atan2(z,x)+i);
      pos.setXYZ(j,x*wobble,pos.getY(j)+(pos.getY(j)>0? .057*Math.sin(i)*x:0),z*wobble);
    }
    geo.scale(a.distanceTo(b)*1.185,1,.461+.064*Math.cos(i*4.1));
    geo.computeVertexNormals();
    const rock = mesh(group,geo,stone[i%stone.length],t.x,h/2,t.z);
    rock.rotation.y = -Math.atan2(b.z-a.z,b.x-a.x);
    last=end;
  }
}

function addLeaves(group:THREE.Group) {
  const material = paper(128,c=>{
    const depth=c.createRadialGradient(62,63,2,62,63,66);
    depth.addColorStop(0,'#769465'); depth.addColorStop(.8,'#a1b77a'); depth.addColorStop(1,'#839a59');
    c.fillStyle=depth; c.fillRect(0,0,128,128);
    for(let i=0;i<15;i++) {
      c.save(); c.translate(64,64); c.rotate(tau*i/15);
      c.beginPath(); c.moveTo(0,0); c.quadraticCurveTo(30,4,61,0);
      c.strokeStyle='#596f3a9a'; c.lineWidth=1.35; c.stroke();
      c.restore();
    }
  });
  const variants = ['#bddebe','#f7f5d9','#def0ac'].map(color=>{
    const copy=material.clone(); copy.color.set(color);
    return copy;
  });
  const shape = new THREE.Shape();
  shape.moveTo(0,0);
  for(let i=0;i<=27;i++) {
    const a=.155+(tau-.31)*i/27;
    const r=1+.032*Math.cos(a*6);
    shape.lineTo(Math.cos(a)*r,Math.sin(a)*r);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape,{depth:.078,bevelEnabled:false});
  const {position:p,uv} = geo.attributes;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i);
    uv.setXY(i,x*.48+.5,y*.48+.5);
    p.setZ(i,p.getZ(i)+.094*(x*x+y*y)+.044*x*y);
  }
  geo.rotateX(-Math.PI/2); geo.computeVertexNormals();
  for (const [x,z,r,angle,h,k] of leaves) {
    const pad = mesh(group,geo,variants[k],x,waterLevel+h,z);
    pad.scale.set(r,r,r*.738); pad.rotation.y=angle;
    pad.castShadow=false;
  }
}

// Fold each petal lengthwise. Curvature and rotation control both open blooms and buds.
function flowers(group:THREE.Group,m:MaterialPalette) {
  const inner = m.lotusLight.clone(), outer=m.lotusPink.clone();
  inner.side=outer.side=THREE.DoubleSide;
  const petal = new THREE.PlaneGeometry(1,1,4,6);
  const p=petal.attributes.position;
  for(let i=0;i<p.count;i++){
    const t=p.getY(i)+.5, a=2*p.getX(i), width=.04+Math.sin(t*Math.PI)**.72;
    p.setXYZ(i,.315*width*a,.167*a*a*width+.225*t*t,t);
  }
  petal.computeVertexNormals();
  const bloom = (x:number,z:number,y:number,r:number,bud=false)=>{
    const stem = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x+.038,waterLevel,z),new THREE.Vector3(x-.015,y*.65,z+.013),new THREE.Vector3(x,y+.023,z),
    ]);
    mesh(group,new THREE.TubeGeometry(stem,6,.029,6,false),m.lilyPad);
    const flower=new THREE.Group();
    group.add(flower);
    flower.position.set(x,y,z);
    flower.scale.set(r,r,r*.806);
    for(const [layer,n] of (bud ? [6,5] : [9,7,5]).entries()) {
      for(let i=0;i<n;i++){
        const angle=i*tau/n+layer*.385;
        const radius=bud ? .156 : .05;
        const piece=mesh(flower,petal,layer===1||i%5===3?inner:outer,Math.sin(angle)*radius,.026*layer,Math.cos(angle)*radius);
        piece.rotation.order='YXZ';
        piece.rotation.y=angle;
        piece.rotation.x=bud ? -1.48-.08*layer : -.092-.415*layer-.13*Math.cos(4*i);
        piece.scale.set(bud ? .645 : .863-layer*.085,1,bud ? .964 : 1-layer*.063);
      }
    }
    if(!bud){
      const pod=mesh(flower,new THREE.SphereGeometry(.244,12,7),m.lanternGold,0,.31,0);
      pod.scale.y=.62;
      for(let i=0;i<9;i++) mesh(flower,new THREE.CylinderGeometry(.051,.023,.22,6),m.ginkgoYellow,
        .241*Math.sin(i*tau/9),.34,.241*Math.cos(i*tau/9));
    }
  };
  bloom(-1.69,.62,.244,.467);
  bloom(.835,.545,.261,.458);
  bloom(1.287,-.93,.427,.407);
  bloom(-1.026,.035,.568,.399,true);
  bloom(.404,-.888,.687,.347,true);
}

export function buildLotusPond(mats: MaterialPalette): THREE.Group {
  const group=new THREE.Group();
  group.name='LotusPond';
  waterSurface(group);
  rockBorder(group,mats);
  addLeaves(group);
  flowers(group,mats);
  return group;
}

export function buildWoodenBridge(mats: MaterialPalette): THREE.Group {
  const group=new THREE.Group();
  group.name='WoodenArchBridge';
  const halfSpan=1.305, width=1.039, panels=16;
  const surface=(x:number)=>.051+.486*(1-(x/halfSpan)**2);
  const cedar=mats.warmWood.clone();
  cedar.color.set('#cbc7c1');
  const oak=mats.warmWood.clone();
  oak.color.set('#ae998e');
  const plank=mats.stoneLight.clone();
  plank.color.set('#d39e7a');
  const grain=mats.stoneLight.clone();
  grain.color.set('#c39577');
  function timber(x:number,y:number,z:number,l:number,h:number,d:number,m:THREE.Material) {
    return mesh(group,new THREE.BoxGeometry(l,h,d),m,x+.04,y,z-.062);
  }
  // Each board meets the two endpoints of its chord. Spandrels and rails
  // follow the same sequence so the deck remains continuous at both abutments.
  for(let i=0;i<panels;i++) {
    const a=(i/panels*2-1)*halfSpan, b=((i+1)/panels*2-1)*halfSpan;
    const x=(a+b)/2, y=(surface(a)+surface(b))/2;
    const angle=Math.atan2(surface(b)-surface(a),b-a);
    const length=Math.hypot(b-a,surface(b)-surface(a));
    timber(x,y-.036,0,length+.002,.07,width,i%3===0?grain:plank).rotation.z=angle;
    timber(a,surface(a),0,.012,.004,width-.09,cedar).rotation.z=angle;
    timber(x,y-.093,0,length+.009,.068,width-.03,oak).rotation.z=angle;
    for(const side of [-1,1]) {
      const z=side*(width/2-.045);
      for(const [h,d] of [[-.066,.148],[.216,.045],[.39,.069]]) {
        timber(x,y+h,z,length+.009,d,.088,h===.39?cedar:oak).rotation.z=angle;
      }
    }
  }
  for(const side of [-1,1]) {
    for(let i=0;i<=4;i++) {
      const x=(i*.5-1)*halfSpan,z=side*(width/2-.045),y=surface(x);
      const foot=i===1||i===3?0:y-.034;
      timber(x,(y+.5+foot)/2,z,.088,y+.5-foot,.092,cedar);
      timber(x,y+.493,z,.099,.036,.105,mats.warmWood);
    }
  }
  return group;
}

