import * as THREE from 'three';

// Keep each landmark's origin, name and transform. Combine only compatible
// static solids in its local space. No scene-wide flattening or vertex welding.
export function batchLandmark(root: THREE.Group) {
  if (root.userData.movable) return;
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const bins = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]>();
  function collect(node: THREE.Object3D) {
    if (node.userData.movable || !node.visible) return;
    if (node instanceof THREE.Mesh && !(node instanceof THREE.InstancedMesh) && !Array.isArray(node.material)
        && !node.material.transparent && !node.userData.ignoreBounds) {
      const g = node.geometry as THREE.BufferGeometry;
      if (g.attributes.normal && g.attributes.uv && Object.keys(g.attributes).length === 3
          && node.matrixWorld.determinant() > 0) {
        const key = [node.material.id, node.castShadow, node.receiveShadow, node.renderOrder].join('/');
        if (!bins.has(key)) bins.set(key, []);
        bins.get(key)!.push(node);
      }
    }
    node.children.forEach(collect);
  }
  collect(root);
  const transform = new THREE.Matrix4(), normals = new THREE.Matrix3(), value = new THREE.Vector3();
  for (const bin of bins.values()) {
    if (bin.length < 2) continue;
    let count = 0, elements = 0;
    for (const {geometry:g} of bin) {
      count += g.attributes.position.count;
      elements += g.index?.count ?? g.attributes.position.count;
    }
    const geometry = new THREE.BufferGeometry();
    const pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    const norm = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    const uv = new THREE.BufferAttribute(new Float32Array(count * 2), 2);
    const indices = count < 65536 ? new Uint16Array(elements) : new Uint32Array(elements);
    let offset = 0, index = 0;
    for (const mesh of bin) {
      transform.multiplyMatrices(inverse, mesh.matrixWorld);
      normals.getNormalMatrix(transform);
      const {attributes:a, index:idx} = mesh.geometry;
      for (let i = 0; i < (idx?.count ?? a.position.count); i++) {
        indices[index++] = offset + (idx ? idx.getX(i) : i);
      }
      for (let i = 0; i < a.position.count; i++, offset++) {
        value.fromBufferAttribute(a.position, i).applyMatrix4(transform);
        pos.setXYZ(offset, value.x, value.y, value.z);
        value.fromBufferAttribute(a.normal, i).applyNormalMatrix(normals);
        norm.setXYZ(offset, value.x, value.y, value.z);
        uv.setXY(offset, a.uv.getX(i), a.uv.getY(i));
      }
      mesh.removeFromParent();
    }
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.setAttribute('position', pos);
    geometry.setAttribute('normal', norm);
    geometry.setAttribute('uv', uv);
    const first = bin[0];
    const combined = new THREE.Mesh(geometry, first.material);
    combined.castShadow = first.castShadow;
    combined.receiveShadow = first.receiveShadow;
    combined.renderOrder = first.renderOrder;
    root.add(combined);
  }
}
