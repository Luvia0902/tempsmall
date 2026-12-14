import * as THREE from 'three';

// Builders request small local cutouts synchronously during construction. The
// scene waits for their decodes before caching its one static shadow map.
const pending: Promise<void>[] = [];

export function loadArtwork(url: string): THREE.Texture {
  const texture = new THREE.Texture();
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const image = new Image();
  image.src = url;
  pending.push(image.decode().then(() => {
    texture.image = image;
    texture.needsUpdate = true;
  }));
  return texture;
}

export function artworkReady(): Promise<void[]> {
  return Promise.all(pending.splice(0));
}
