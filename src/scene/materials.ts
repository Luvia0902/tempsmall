import * as THREE from 'three';

/**
 * Procedural handcrafted paper-cut material & texture library.
 * Produces tactile matte cardstock surfaces, fine paper fibers, roof tiles,
 * flagstone textures, and traditional gold-on-dark-slate plaques.
 */

function createPaperNoiseTexture(
  baseHex: string,
  variation = 10,
  size = 256,
  repeatX = 2,
  repeatY = 2
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Canvas stores sRGB bytes. THREE.Color stores linear components internally.
  const base = new THREE.Color(baseHex).convertLinearToSRGB();
  const br = Math.round(base.r * 255);
  const bg = Math.round(base.g * 255);
  const bb = Math.round(base.b * 255);

  const img = ctx.createImageData(size, size);
  let seed = (br * 73856093) ^ (bg * 19349663) ^ (bb * 83492791);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rand() - 0.5) * 2 * variation;
    img.data[i] = Math.min(255, Math.max(0, br + n));
    img.data[i + 1] = Math.min(255, Math.max(0, bg + n));
    img.data[i + 2] = Math.min(255, Math.max(0, bb + n));
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  // Subtle horizontal/vertical paper fibers
  ctx.globalAlpha = 0.034;
  for (let i = 0; i < 160; i++) {
    ctx.strokeStyle = rand() > 0.5 ? '#ffffff' : '#6b533b';
    ctx.lineWidth = 0.8;
    const x = rand() * size;
    const y = rand() * size;
    const len = 6 + rand() * 18;
    const ang = rand() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function createRoofTileTexture(
  primaryHex: string,
  grooveHex: string,
  highlightHex: string,
  cols = 18,
  rows = 10
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, w, h);

  const colW = w / cols;
  const rowH = h / rows;

  // Vertical bamboo-style ceramic roof ribs
  for (let c = 0; c < cols; c++) {
    const x = c * colW;
    const grad = ctx.createLinearGradient(x, 0, x + colW, 0);
    grad.addColorStop(0.0, grooveHex);
    grad.addColorStop(0.22, primaryHex);
    grad.addColorStop(0.43, highlightHex);
    grad.addColorStop(0.71, primaryHex);
    grad.addColorStop(1.0, grooveHex);
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, colW, h);
  }

  // Horizontal overlapping tile courses
  ctx.strokeStyle = grooveHex;
  ctx.globalAlpha = 0.17;
  ctx.lineWidth = 1.6;
  for (let r = 1; r < rows; r++) {
    const y = r * rowH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Bottom eave end-cap dots
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = highlightHex;
  for (let c = 0; c < cols; c++) {
    ctx.beginPath();
    ctx.arc(c * colW + colW * 0.5, h - 5, colW * 0.33, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createPlaqueTexture(
  text: string,
  bgHex = '#2b241d',
  borderHex = '#dfb15b',
  textHex = '#f7d88b'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 192);

  // Outer & inner ornate gold border
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 492, 172);
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 464, 144);

  // Gold calligraphy text
  ctx.fillStyle = textHex;
  ctx.font = 'bold 88px "Noto Serif TC", "DFKai-SB", "PMingLiU", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 100, 448);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPaperMaterial(
  hex: string,
  options: {
    roughness?: number;
    metalness?: number;
    variation?: number;
    repeat?: number;
    side?: THREE.Side;
  } = {}
): THREE.MeshStandardMaterial {
  const tex = createPaperNoiseTexture(
    hex,
    options.variation ?? 8,
    128,
    options.repeat ?? 2,
    options.repeat ?? 2
  );
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: options.roughness ?? 0.88,
    metalness: options.metalness ?? 0.02,
    side: options.side ?? THREE.FrontSide,
  });
}

export interface MaterialPalette {
  paperPage: THREE.MeshStandardMaterial;
  paperCourt: THREE.MeshStandardMaterial;
  paperEdge: THREE.MeshStandardMaterial;
  bookCover: THREE.MeshStandardMaterial;
  bookSpine: THREE.MeshStandardMaterial;

  goldRoof: THREE.MeshStandardMaterial;
  goldTrim: THREE.MeshStandardMaterial;
  goldPagodaWall: THREE.MeshStandardMaterial;

  tealRoof: THREE.MeshStandardMaterial;
  tealTrim: THREE.MeshStandardMaterial;
  tealBeam: THREE.MeshStandardMaterial;

  redPillar: THREE.MeshStandardMaterial;
  darkRedWood: THREE.MeshStandardMaterial;
  warmWood: THREE.MeshStandardMaterial;

  stoneLight: THREE.MeshStandardMaterial;
  stoneMid: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  wallCream: THREE.MeshStandardMaterial;

  bronze: THREE.MeshStandardMaterial;
  whiteJade: THREE.MeshStandardMaterial;
  jadeRobe: THREE.MeshStandardMaterial;
  cloudWhite: THREE.MeshStandardMaterial;
  haloCream: THREE.MeshStandardMaterial;

  mapleRed: THREE.MeshStandardMaterial;
  autumnOrange: THREE.MeshStandardMaterial;
  ginkgoYellow: THREE.MeshStandardMaterial;
  pineGreen: THREE.MeshStandardMaterial;
  pineDark: THREE.MeshStandardMaterial;
  cypressGreen: THREE.MeshStandardMaterial;
  barkBrown: THREE.MeshStandardMaterial;

  pondWater: THREE.MeshStandardMaterial;
  lilyPad: THREE.MeshStandardMaterial;
  lotusPink: THREE.MeshStandardMaterial;
  lotusLight: THREE.MeshStandardMaterial;
  lanternRed: THREE.MeshStandardMaterial;
  lanternGold: THREE.MeshStandardMaterial;

  monkSkin: THREE.MeshStandardMaterial;
  monkRobe: THREE.MeshStandardMaterial;
  xianguHair: THREE.MeshStandardMaterial;
  xianguRobe: THREE.MeshStandardMaterial;
}

export function createMaterialPalette(): MaterialPalette {
  const goldRoofTex = createRoofTileTexture('#d5963d', '#7d3f15', '#ffd882', 24, 8);
  const tealRoofTex = createRoofTileTexture('#427c80', '#143239', '#73a8a3', 24, 8);

  return {
    paperPage: createPaperMaterial('#f3e8d2', { roughness: 0.92, variation: 7, repeat: 4 }),
    paperCourt: createPaperMaterial('#ede0c4', { roughness: 0.92, variation: 8, repeat: 5 }),
    paperEdge: createPaperMaterial('#d8c5a3', { roughness: 0.95, variation: 10, repeat: 3 }),
    bookCover: createPaperMaterial('#b8864c', { roughness: 0.85, variation: 9, repeat: 3 }),
    bookSpine: createPaperMaterial('#8d6032', { roughness: 0.86, variation: 8, repeat: 2 }),

    goldRoof: new THREE.MeshStandardMaterial({
      map: goldRoofTex,
      roughness: 0.66,
      metalness: 0.12,
    }),
    goldTrim: createPaperMaterial('#dda452', { roughness: 0.62, metalness: 0.15, variation: 5 }),
    goldPagodaWall: createPaperMaterial('#dbb062', { roughness: 0.82, metalness: 0.08, variation: 7 }),

    tealRoof: new THREE.MeshStandardMaterial({
      map: tealRoofTex,
      roughness: 0.7,
      metalness: 0.05,
    }),
    tealTrim: createPaperMaterial('#376e6e', { roughness: 0.78, variation: 6 }),
    tealBeam: createPaperMaterial('#325f5c', { roughness: 0.82, variation: 6 }),

    redPillar: createPaperMaterial('#b04032', { roughness: 0.8, variation: 6 }),
    darkRedWood: createPaperMaterial('#7a2c22', { roughness: 0.84, variation: 6 }),
    warmWood: createPaperMaterial('#99623a', { roughness: 0.86, variation: 8 }),

    stoneLight: createPaperMaterial('#dfd8cc', { roughness: 0.9, variation: 8 }),
    stoneMid: createPaperMaterial('#c7c0b3', { roughness: 0.9, variation: 9 }),
    stoneDark: createPaperMaterial('#a7a095', { roughness: 0.92, variation: 9 }),
    wallCream: createPaperMaterial('#ede3ce', { roughness: 0.9, variation: 7 }),

    bronze: createPaperMaterial('#a68046', { roughness: 0.58, metalness: 0.28, variation: 6 }),
    whiteJade: createPaperMaterial('#f5f1e6', { roughness: 0.62, metalness: 0.04, variation: 4 }),
    jadeRobe: createPaperMaterial('#dce5d6', { roughness: 0.74, metalness: 0.02, variation: 5 }),
    cloudWhite: createPaperMaterial('#f6f0e4', { roughness: 0.88, variation: 5 }),
    haloCream: createPaperMaterial('#e8dcc4', { roughness: 0.9, variation: 4, side: THREE.DoubleSide }),

    mapleRed: createPaperMaterial('#d24c30', { roughness: 0.88, variation: 12 }),
    autumnOrange: createPaperMaterial('#e7853b', { roughness: 0.88, variation: 12 }),
    ginkgoYellow: createPaperMaterial('#f0c254', { roughness: 0.88, variation: 11 }),
    pineGreen: createPaperMaterial('#55895f', { roughness: 0.88, variation: 10 }),
    pineDark: createPaperMaterial('#3f6e4c', { roughness: 0.9, variation: 10 }),
    cypressGreen: createPaperMaterial('#4d8364', { roughness: 0.88, variation: 10 }),
    barkBrown: createPaperMaterial('#6d4930', { roughness: 0.92, variation: 9 }),

    pondWater: createPaperMaterial('#84c0b8', { roughness: 0.45, metalness: 0.04, variation: 6 }),
    lilyPad: createPaperMaterial('#7ca869', { roughness: 0.84, variation: 8 }),
    lotusPink: createPaperMaterial('#e793a1', { roughness: 0.82, variation: 6 }),
    lotusLight: createPaperMaterial('#f8d5da', { roughness: 0.82, variation: 5 }),
    lanternRed: createPaperMaterial('#d23626', { roughness: 0.75, variation: 5 }),
    lanternGold: createPaperMaterial('#e8a346', { roughness: 0.75, variation: 6 }),

    monkSkin: createPaperMaterial('#f5cfb0', { roughness: 0.84, variation: 4 }),
    monkRobe: createPaperMaterial('#cc893b', { roughness: 0.88, variation: 7 }),
    xianguHair: createPaperMaterial('#2a2220', { roughness: 0.82, variation: 4 }),
    xianguRobe: createPaperMaterial('#e8a5aa', { roughness: 0.84, variation: 5 }),
  };
}
