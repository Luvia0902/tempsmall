import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { artworkReady } from './artwork';
import { batchLandmark } from './batch';
import { CharacterController } from './CharacterController';
import { createMaterialPalette } from './materials';
import { buildBookBase, UPPER_TERRACE_Y } from './builders/BookBaseBuilder';
import {
  buildBellDrumPavilion,
  buildEntrancePaifang,
  buildGoldenPagoda,
  buildGrandPalace,
  buildPrayerRack,
  buildXianguPavilion,
} from './builders/ArchitectureBuilder';
import { buildAscendingDragonGuanyin } from './builders/GuanyinBuilder';
import {
  buildAutumnPaperTree,
  buildBonsaiPine,
  buildChibiMonk,
  buildCypressTree,
  buildFallenLeaves,
  buildLotusPond,
  buildStoneLantern,
  buildTiangongCenser,
  buildWoodenBridge,
} from './builders/NatureBuilder';

/**
 * Independent Pop-up Paper-Cut Book 3D Scene for Yuhuang Palace (玉皇宮立體紙雕書).
 */
export class BookScene {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly controls: OrbitControls;

  // Lock projection from the four photographed cover corners. Fit narrower windows
  // by enlarging the vertical frustum, leaving perspective and model scale intact.
  public readonly defaultCamPos = new THREE.Vector3(0, 40.73125, 69.28202);
  public readonly defaultCamTarget = new THREE.Vector3(0, 0.72225, 0);
  public readonly ready: Promise<void>;
  public character!: CharacterController;
  public followMonk = false;
  public onFollowChange?: (following: boolean) => void;
  private monkGroup!: THREE.Group;
  private disposed = false;
  private relief?: THREE.Object3D;
  private animFrameId = 0;
  private loopFrameId = 0;
  private lastTickTime = 0;
  private pointerDownPos: { x: number; y: number; at: number } | null = null;
  private readonly _followOffset = new THREE.Vector3(0, 10.5, 18.5);
  private readonly _desiredTarget = new THREE.Vector3();
  private readonly _desiredCam = new THREE.Vector3();

  constructor(container: HTMLElement) {
    this.scene = new THREE.Scene();
    // Warm studio linen-beige tabletop backdrop matching reference.webp so cream book pages pop
    this.scene.background = new THREE.Color('#e8dfd0');

    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 720;

    this.camera = new THREE.PerspectiveCamera(14.780588, width / height, 0.5, 220);
    this.fitFrame();
    this.camera.position.copy(this.defaultCamPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.defaultCamTarget);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 145;
    this.controls.update();

    this.setupLighting();
    this.buildWorld();

    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);
    this.ready = artworkReady()
      .catch(error => console.error('無法載入紙雕圖層', error))
      .then(() => {
        if (this.disposed) return;
        this.controls.addEventListener('change', this.requestRender);
        this.renderer.shadowMap.needsUpdate = true;
        this.requestRender();
        this.startLoop();
      });
  }

  private setupLighting(): void {
    // Balanced warm studio hemisphere bounce — keeps shadows luminous without washing out paper depth
    const hemi = new THREE.HemisphereLight('#fffbf0', '#cdb899', 0.94);
    this.scene.add(hemi);

    // Primary warm directional studio key light from upper-left-front casting soft paper-cut shadows
    const sun = new THREE.DirectionalLight('#fff3dc', 1.62);
    sun.position.set(-18, 30, 20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 90;
    const d = 22;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 3.5;
    this.scene.add(sun);

    // Subtle warm fill from right to preserve warm gray-brown shadow readability
    const fill = new THREE.DirectionalLight('#f7e8d0', 0.34);
    fill.position.set(18, 18, 16);
    this.scene.add(fill);
  }

  private buildWorld(): void {
    const mats = createMaterialPalette();

    // 1. Open Pop-up Book Base, Courtyard Walls, Upper Terrace & Stone Flagstone Path
    const bookBase = buildBookBase(mats);
    this.scene.add(bookBase);

    // Subtle soft studio tabletop plane under the book to catch the book's contact shadow
    const tableShadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 60),
      new THREE.ShadowMaterial({ opacity: 0.16 })
    );
    tableShadowPlane.rotation.x = -Math.PI * 0.5;
    tableShadowPlane.position.y = -0.645;
    tableShadowPlane.receiveShadow = true;
    this.scene.add(tableShadowPlane);

    // 2. Lingxiao Palace (凌霄寶殿 — Rear Center, GOLDEN double-eave roof)
    const lingxiao = buildGrandPalace(mats, {
      name: 'LingxiaoPalace',
      plaqueText: '凌霄寶殿',
      isGoldRoof: true,
      width: 5.7,
      depth: 2.85,
      baseHeight: 0.72,
      bodyHeight: 1.65,
    });
    lingxiao.position.set(0, UPPER_TERRACE_Y, -10.04);
    lingxiao.scale.set(1.047, 0.878, 1);
    this.scene.add(lingxiao);

    // 3. Central Main Hall (中央正殿 — Center, TEAL double-eave roof)
    const mainHall = buildGrandPalace(mats, {
      name: 'CentralMainHall',
      plaqueText: '正殿',
      isGoldRoof: false,
      width: 5.85,
      depth: 2.85,
      baseHeight: 0.68,
      bodyHeight: 1.55,
    });
    mainHall.position.set(0, 0.03, -0.91);
    mainHall.scale.set(0.976, 0.915, 1);
    this.scene.add(mainHall);

    // 4. Entrance Paifang (玉皇宮入口牌樓 — Front Center)
    const paifang = buildEntrancePaifang(mats);
    paifang.position.set(0, 0, 12.33);
    paifang.scale.set(1.265, 1.26, 1.12);
    this.scene.add(paifang);

    // 5. Left Drum Pavilion & Right Bell Pavilion
    const drumPavilion = buildBellDrumPavilion(mats, 'drum');
    drumPavilion.position.set(-5.7, 0.03, -0.51);
    drumPavilion.scale.set(1.08, 1.07, 1.08);
    this.scene.add(drumPavilion);

    const bellPavilion = buildBellDrumPavilion(mats, 'bell');
    bellPavilion.position.set(5.7, 0.03, -0.51);
    bellPavilion.scale.set(1.04, 1.07, 1.08);
    this.scene.add(bellPavilion);

    // 6. Tianxin Xiangu Divination Pavilion (天心仙姑問事亭 — Front Left)
    const xianguPavilion = buildXianguPavilion(mats);
    xianguPavilion.position.set(-6.73, 0.03, 5.76);
    xianguPavilion.scale.set(1.09, 1.17, 1.12);
    this.scene.add(xianguPavilion);

    // 7. Ascending Dragon Guanyin (昇龍觀音 — Rear Left at the foot of the upper terrace)
    const guanyin = buildAscendingDragonGuanyin(mats);
    guanyin.position.set(-10.36, 0.03, -2.61);
    this.relief = guanyin.getObjectByName('JadePaperRelief');
    this.scene.add(guanyin);

    // 8. Golden Octagonal Pagoda (金色八角塔 — Rear Mid-Left on Upper Terrace)
    const pagoda = buildGoldenPagoda(mats);
    pagoda.position.set(-5.8, UPPER_TERRACE_Y, -6.77);
    pagoda.scale.set(0.95, 0.818, 0.95);
    this.scene.add(pagoda);

    // 9. Prayer / Wishing Display Racks (祈願展示區 — Rear & Mid Right)
    const upperRack = buildPrayerRack(mats, 2.65, 1.65, true);
    upperRack.name = 'UpperRack';
    upperRack.position.set(7.8, UPPER_TERRACE_Y, -5.74);
    upperRack.scale.set(0.9, 1.2, 1);
    upperRack.rotation.y = -0.375;
    this.scene.add(upperRack);

    const midRack = buildPrayerRack(mats, 2.85, 1.75, true);
    midRack.name = 'MiddleRack';
    midRack.position.set(9.67, 0.03, -2.27);
    midRack.scale.set(0.915, 1.105, 1);
    midRack.rotation.y = -0.355;
    this.scene.add(midRack);

    const lanternRack = buildPrayerRack(mats, 3.05, 1.65, false);
    lanternRack.name = 'LanternRack';
    lanternRack.position.set(9.13, 0.03, 1.73);
    lanternRack.scale.set(1.18, 1.24, 1);
    this.scene.add(lanternRack);

    // 10. Lotus Wishing Pond & Wooden Arch Bridge (蓮花許願池 & 木橋 — Front Right)
    const pond = buildLotusPond(mats);
    pond.position.set(7.86, 0.03, 6.1);
    pond.scale.set(1.13, 1, 1.44);
    this.scene.add(pond);

    const bridge = buildWoodenBridge(mats);
    bridge.position.set(5.25, 0.03, 4.38);
    bridge.scale.set(1.1, 1.15, 1.1);
    bridge.rotation.y = 0.62;
    this.scene.add(bridge);

    // 11. Heavenly Lord Incense Burner (天公爐 — Front Courtyard Center)
    const tiangong = buildTiangongCenser(mats);
    tiangong.position.set(0, 0.03, 4.28);
    tiangong.scale.set(1.25, 1.3, 1.2);
    this.scene.add(tiangong);

    // 12. Stone Courtyard Lanterns (matching exact positions in reference image)
    const lanternPositions: [number, number, number, number][] = [
      [-2.2, 0.03, 2.47, 1.19], [2.2, 0.03, 2.47, 1.19],
      [-3.78, 0, 12.98, 1.34], [3.78, 0, 12.98, 1.34],
      [-3.98, UPPER_TERRACE_Y, -5.53, 1.46],
      [6.02, UPPER_TERRACE_Y, -6.97, 1.43],
      [9.93, UPPER_TERRACE_Y, -5.65, 1.42],
      [-11.64, 0.03, 5.42, 1.39],
    ];
    for (const [i, [lx, ly, lz, ls]] of lanternPositions.entries()) {
      const lantern = buildStoneLantern(mats, ls);
      lantern.name = `Lantern${i}`;
      lantern.position.set(lx, ly, lz);
      this.scene.add(lantern);
    }

    // 13. Chibi Monk Protagonist (Q 版小僧人 — Front Path Left of Paifang)
    const monk = buildChibiMonk(mats);
    monk.position.set(-4.39, 0.072, 8.89);
    monk.scale.set(1.29, 1.4, 1.29);
    monk.rotation.y = 0.88;
    this.monkGroup = monk;
    this.scene.add(monk);
    this.character = new CharacterController(monk, this.scene);

    // 14. Autumn Trees, Cypresses, Sculpted Bonsai Pine & Fallen Leaves
    // Front-Left Corner (outside wall)
    const flMaple = buildAutumnPaperTree(mats, 'maple', 1.38, 1);
    flMaple.name = 'FrontLeftMaple';
    flMaple.position.set(-12.46, 0, 11.48);
    flMaple.scale.set(0.8, 0.91, 0.84);
    this.scene.add(flMaple);

    const flGinkgo = buildAutumnPaperTree(mats, 'ginkgo', 1.24, 2);
    flGinkgo.name = 'FrontLeftGinkgo';
    flGinkgo.position.set(-10.08, 0, 12.44);
    flGinkgo.scale.set(0.8, 0.89, 0.8);
    this.scene.add(flGinkgo);

    // Front-Right Corner (outside wall)
    const frOrange = buildAutumnPaperTree(mats, 'orange', 1.18, 3);
    frOrange.name = 'FrontRightOrange';
    frOrange.position.set(9.6, 0, 12.44);
    frOrange.scale.set(0.65, 0.95, 0.75);
    this.scene.add(frOrange);

    const frMaple = buildAutumnPaperTree(mats, 'maple', 1.38, 4);
    frMaple.name = 'FrontRightMaple';
    frMaple.position.set(12.08, 0, 11.48);
    frMaple.scale.set(0.86, 0.92, 0.84);
    this.scene.add(frMaple);

    // Mid-Left Bonsai Pine (below Guanyin, inside wall)
    const bonsaiPine = buildBonsaiPine(mats, 1.48);
    bonsaiPine.name = 'Bonsai';
    bonsaiPine.position.set(-11.53, 0.03, 3.44);
    bonsaiPine.scale.set(0.83, 1.08, 0.87);
    this.scene.add(bonsaiPine);

    // Rear-Left Trees (around Guanyin & Golden Pagoda on Upper Terrace)
    const rlOrange = buildAutumnPaperTree(mats, 'orange', 0.98, 5);
    rlOrange.name = 'RearLeftOrange';
    rlOrange.position.set(-12.43, UPPER_TERRACE_Y, -5.48);
    rlOrange.scale.set(1.1, 0.8, 0.85);
    this.scene.add(rlOrange);

    const rlMaple = buildAutumnPaperTree(mats, 'maple', 0.94, 6);
    rlMaple.name = 'RearLeftMaple';
    rlMaple.position.set(-9.17, UPPER_TERRACE_Y, -5.45);
    rlMaple.scale.set(1.13, 1.02, 0.85);
    this.scene.add(rlMaple);

    const rlCypress = buildCypressTree(mats, 1.28);
    rlCypress.name = 'RearLeftCypress';
    rlCypress.position.set(-9.2, UPPER_TERRACE_Y, -9.76);
    rlCypress.scale.set(0.82, 0.86, 0.9);
    this.scene.add(rlCypress);

    const rlGinkgo = buildAutumnPaperTree(mats, 'ginkgo', 1.35, 7);
    rlGinkgo.name = 'RearLeftGinkgo';
    rlGinkgo.position.set(-7.3, UPPER_TERRACE_Y, -7.86);
    rlGinkgo.scale.set(0.76, 1.13, 0.9);
    this.scene.add(rlGinkgo);

    const rlWarm = buildAutumnPaperTree(mats, 'orange', 1.12, 8);
    rlWarm.name = 'RearLeftWarm';
    rlWarm.position.set(-5.06, UPPER_TERRACE_Y, -9.46);
    rlWarm.scale.set(1, 0.86, 0.9);
    this.scene.add(rlWarm);

    // Rear-Right Trees (right of Lingxiao Palace & Prayer Racks)
    const rrMapleInner = buildAutumnPaperTree(mats, 'maple', 1.24, 9);
    rrMapleInner.name = 'RearRightMapleInner';
    rrMapleInner.position.set(5.21, UPPER_TERRACE_Y, -9.01);
    rrMapleInner.scale.set(0.92, 0.93, 0.91);
    this.scene.add(rrMapleInner);

    const rrCypress1 = buildCypressTree(mats, 1.08);
    rrCypress1.name = 'RearRightCypress1';
    rrCypress1.position.set(8.95, UPPER_TERRACE_Y, -9.24);
    rrCypress1.scale.set(0.86, 0.85, 1);
    this.scene.add(rrCypress1);

    const rrCypress2 = buildCypressTree(mats, 1.35);
    rrCypress2.name = 'RearRightCypress2';
    rrCypress2.position.set(10.1, UPPER_TERRACE_Y, -9.52);
    rrCypress2.scale.set(0.82, 0.9, 1);
    this.scene.add(rrCypress2);

    const rrMapleOuter = buildAutumnPaperTree(mats, 'maple', 1.26, 10);
    rrMapleOuter.name = 'RearRightMapleOuter';
    rrMapleOuter.position.set(11.02, UPPER_TERRACE_Y, -7.68);
    rrMapleOuter.scale.set(0.9, 0.92, 0.85);
    this.scene.add(rrMapleOuter);

    const rrGinkgo = buildAutumnPaperTree(mats, 'ginkgo', 1.24, 11);
    rrGinkgo.name = 'RightGinkgo';
    rrGinkgo.position.set(11.56, 0.03, -2.96);
    rrGinkgo.scale.set(0.92, 0.98, 0.85);
    this.scene.add(rrGinkgo);

    // Mid-Right Courtyard Orange Maple (between Main Hall and Bell Pavilion)
    const mrOrange = buildAutumnPaperTree(mats, 'orange', 1.08, 12);
    mrOrange.name = 'MidOrange';
    mrOrange.position.set(4.27, 0.03, -3.04);
    mrOrange.scale.set(0.88, 1.15, 0.92);
    this.scene.add(mrOrange);

    // Small autumn bush beside Lotus Pond right edge
    const pondBush = buildAutumnPaperTree(mats, 'maple', 0.62, 13);
    pondBush.name = 'PondBush';
    pondBush.position.set(11.07, 0.03, 2.6);
    pondBush.scale.set(0.88, 0.91, 0.9);
    this.scene.add(pondBush);

    // Scattered Fallen Paper-Cut Autumn Leaves
    this.scene.add(buildFallenLeaves(mats));

    for (const child of this.scene.children) {
      // Keep ChibiMonk unbatched so arm/leg/head joints animate freely during Phase 2 walking
      if (child instanceof THREE.Group && child !== this.monkGroup) batchLandmark(child);
    }
  }

  public setFollowMode(enabled: boolean): void {
    this.followMonk = enabled;
    if (enabled) {
      const p = this.character.position;
      this._desiredTarget.set(p.x, p.y + 0.85, p.z);
      this._desiredCam.copy(this._desiredTarget).add(this._followOffset);
      this.camera.zoom = Math.min(1, this.camera.aspect / (16 / 9));
      this.camera.updateProjectionMatrix();
    }
    this.onFollowChange?.(enabled);
    this.requestRender();
  }

  public toggleFollowMode(): boolean {
    this.setFollowMode(!this.followMonk);
    return this.followMonk;
  }

  public resetCamera(): void {
    if (this.followMonk) {
      this.followMonk = false;
      this.onFollowChange?.(false);
    }
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = true;
    this.fitFrame();
    this.requestRender();
    this.camera.position.copy(this.defaultCamPos);
    this.controls.target.copy(this.defaultCamTarget);
    this.controls.update();
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.pointerDownPos = { x: e.clientX, y: e.clientY, at: performance.now() };
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDownPos || e.button !== 0) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    const elapsed = performance.now() - this.pointerDownPos.at;
    this.pointerDownPos = null;
    if (Math.hypot(dx, dy) <= 6 && elapsed < 450) {
      if (this.character.setDestinationFromScreen(e.clientX, e.clientY, this.camera, this.renderer.domElement)) {
        this.requestRender();
      }
    }
  };

  private startLoop(): void {
    this.lastTickTime = performance.now();
    const tick = (now: number) => {
      if (this.disposed) return;
      this.loopFrameId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTickTime) / 1000));
      this.lastTickTime = now;

      const azimuth = this.controls.getAzimuthalAngle();
      const charChanged = this.character.update(dt, azimuth);
      let camChanged = false;

      if (this.followMonk) {
        const p = this.character.position;
        this._desiredTarget.set(p.x, p.y + 0.85, p.z);
        const lerpA = 1 - Math.exp(-6.5 * dt);
        const prevT = this.controls.target.clone();
        this.controls.target.lerp(this._desiredTarget, lerpA);
        const deltaT = this.controls.target.clone().sub(prevT);
        this.camera.position.add(deltaT);
        // Gently pull closer if camera is still far out in full-book overview
        const dist = this.camera.position.distanceTo(this.controls.target);
        if (dist > 28) {
          this._desiredCam.copy(this.controls.target).add(this._followOffset);
          this.camera.position.lerp(this._desiredCam, lerpA);
        }
        camChanged = deltaT.lengthSq() > 1e-6 || dist > 28;
      }

      if (charChanged || camChanged) {
        if (charChanged) this.renderer.shadowMap.needsUpdate = true;
        this.controls.update();
        if (this.relief) {
          this.relief.quaternion.copy(this.camera.quaternion);
          const yaw = this.controls.getAzimuthalAngle();
          this.relief.position.set(1.08 * Math.sin(yaw), .165, 1.08 * Math.cos(yaw));
        }
        this.renderer.render(this.scene, this.camera);
      }
    };
    this.loopFrameId = requestAnimationFrame(tick);
  }

  private onResize = (): void => {
    const parent = this.renderer.domElement.parentElement;
    if (!parent) return;
    const w = parent.clientWidth || window.innerWidth;
    const h = parent.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.fitFrame();
    this.renderer.setSize(w, h);
    this.requestRender();
  };

  private fitFrame(): void {
    this.camera.zoom = Math.min(1, this.camera.aspect / (16 / 9));
    this.camera.updateProjectionMatrix();
  }

  // Static paper diorama. Render on demand, including all damping frames.
  public requestRender = (): void => {
    if (this.animFrameId) return;
    this.animFrameId = requestAnimationFrame(() => {
      this.animFrameId = 0;
      this.controls.update();
      if (this.relief) {
        this.relief.quaternion.copy(this.camera.quaternion);
        const yaw = this.controls.getAzimuthalAngle();
        this.relief.position.set(1.08 * Math.sin(yaw), .165, 1.08 * Math.cos(yaw));
      }
      this.renderer.render(this.scene, this.camera);
    });
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.animFrameId);
    cancelAnimationFrame(this.loopFrameId);
    window.removeEventListener('resize', this.onResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.character?.dispose();
    this.controls.removeEventListener('change', this.requestRender);
    this.controls.dispose();
    const materials = new Set<THREE.Material>();
    this.scene.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (child instanceof THREE.InstancedMesh) child.dispose();
        for (const mat of [child.material].flat()) materials.add(mat);
      }
      if (child instanceof THREE.DirectionalLight) child.shadow.dispose();
    });
    for (const mat of materials) {
      for (const value of Object.values(mat)) if (value instanceof THREE.Texture) value.dispose();
      mat.dispose();
    }
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
