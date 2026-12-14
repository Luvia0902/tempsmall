import * as THREE from 'three';
import { UPPER_TERRACE_Y } from './builders/BookBaseBuilder';

export interface ObstacleBox {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  minY?: number;
  maxY?: number;
}

export interface ObstacleCircle {
  cx: number;
  cz: number;
  r: number;
  minY?: number;
  maxY?: number;
}

interface MonkJoints {
  leftShoulder?: THREE.Object3D;
  rightShoulder?: THREE.Object3D;
  leftHip?: THREE.Object3D;
  rightHip?: THREE.Object3D;
  leftAnkle?: THREE.Object3D;
  rightAnkle?: THREE.Object3D;
  head?: THREE.Object3D;
  torso?: THREE.Object3D;
}

const MONK_RADIUS = 0.34;
const WALK_SPEED = 2.65;
const SPRINT_SPEED = 4.35;
const LOWER_GROUND_Y = 0.04;
const UPPER_GROUND_Y = UPPER_TERRACE_Y + 0.03;

/**
 * Phase 2 人物自由走動控制器（玉皇宮立體紙雕書）
 * - 支援 WASD / 方向鍵、點擊地面自動尋路、手機虛擬搖桿
 * - 驅動 Q 版小僧手腳交替擺動、步伐微彈跳、柔和轉身與待機呼吸
 * - 內建宮廟建築／宮牆／蓮花池碰撞滑動、牌樓通行與東西兩側高台階梯平滑上下
 */
export class CharacterController {
  public readonly monk: THREE.Group;
  public readonly destinationMarker: THREE.Mesh;

  private readonly joints: MonkJoints = {};
  private readonly restRotations = new Map<THREE.Object3D, THREE.Euler>();
  private readonly keys = new Set<string>();
  private readonly touchMove = new THREE.Vector2(0, 0);
  private readonly waypoints: THREE.Vector3[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -LOWER_GROUND_Y);
  private readonly upperPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -UPPER_GROUND_Y);

  private walkPhase = 0;
  private idlePhase = 0;
  private isMoving = false;
  private hasMovedOnce = false;
  private heading = 0.88;
  private currentSpeed = 0;

  // 建築、高台、宮牆與自然造景碰撞清單（對應 BookScene.ts 實際座標）
  private readonly boxObstacles: ObstacleBox[] = [
    // 正殿（中央）
    { cx: 0, cz: -0.91, hx: 3.1, hz: 1.75, maxY: 1.2 },
    // 凌霄寶殿（上層高台）
    { cx: 0, cz: -10.04, hx: 3.25, hz: 1.8, minY: 0.9 },
    // 左鼓樓 & 右鐘樓（保留與高台階梯間寬敞通道）
    { cx: -5.7, cz: -0.51, hx: 0.92, hz: 0.92, maxY: 1.2 },
    { cx: 5.7, cz: -0.51, hx: 0.92, hz: 0.92, maxY: 1.2 },
    // 天心仙姑問事亭
    { cx: -6.73, cz: 5.76, hx: 1.75, hz: 1.75, maxY: 1.2 },
    // 金色八角塔（上層高台）
    { cx: -5.8, cz: -6.77, hx: 1.05, hz: 1.05, minY: 0.9 },
    // 祈願架與燈籠架
    { cx: 7.8, cz: -5.74, hx: 1.45, hz: 0.55, minY: 0.9 },
    { cx: 9.67, cz: -2.27, hx: 1.45, hz: 0.55, maxY: 1.2 },
    { cx: 9.13, cz: 1.73, hx: 1.85, hz: 0.45, maxY: 1.2 },
    // 前宮牆左右兩段（保留中央牌樓通道 |x| < 1.95 自由進出）
    { cx: -7.4, cz: 10.65, hx: 5.45, hz: 0.32, maxY: 1.2 },
    { cx: 7.4, cz: 10.65, hx: 5.45, hz: 0.32, maxY: 1.2 },
    // 入口牌樓左右柱墩（保留中央大門寬度自由穿越）
    { cx: -2.45, cz: 12.33, hx: 0.65, hz: 0.55, maxY: 1.2 },
    { cx: 2.45, cz: 12.33, hx: 0.65, hz: 0.55, maxY: 1.2 },
  ];

  private readonly circleObstacles: ObstacleCircle[] = [
    // 天公爐
    { cx: 0, cz: 4.28, r: 0.95, maxY: 1.2 },
    // 昇龍觀音與蓮座
    { cx: -10.36, cz: -2.61, r: 2.15, maxY: 1.2 },
    // 蓮花許願池（橢圓近似以雙圓防落水）
    { cx: 7.4, cz: 6.1, r: 2.45, maxY: 1.2 },
    { cx: 9.0, cz: 6.1, r: 2.2, maxY: 1.2 },
    // 庭院內主要樹幹
    { cx: -11.53, cz: 3.44, r: 0.65, maxY: 1.2 },
    { cx: 4.27, cz: -3.04, r: 0.5, maxY: 1.2 },
    { cx: 11.56, cz: -2.96, r: 0.55, maxY: 1.2 },
    { cx: 11.07, cz: 2.6, r: 0.45, maxY: 1.2 },
    // 上層樹幹
    { cx: -7.3, cz: -7.86, r: 0.55, minY: 0.9 },
    { cx: 5.21, cz: -9.01, r: 0.55, minY: 0.9 },
  ];

  constructor(monk: THREE.Group, scene: THREE.Scene) {
    this.monk = monk;
    this.heading = monk.rotation.y;

    this.joints.leftShoulder = monk.getObjectByName('LeftShoulder');
    this.joints.rightShoulder = monk.getObjectByName('RightShoulder');
    this.joints.leftHip = monk.getObjectByName('LeftHip');
    this.joints.rightHip = monk.getObjectByName('RightHip');
    this.joints.leftAnkle = monk.getObjectByName('LeftAnkle');
    this.joints.rightAnkle = monk.getObjectByName('RightAnkle');
    this.joints.head = monk.getObjectByName('Head');
    this.joints.torso = monk.getObjectByName('Torso');

    for (const obj of Object.values(this.joints)) {
      if (obj) this.restRotations.set(obj, obj.rotation.clone());
    }

    // 地面點擊目標紙雕金環標記（預設隱藏）
    const ringGeo = new THREE.RingGeometry(0.22, 0.36, 28);
    ringGeo.rotateX(-Math.PI * 0.5);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#d99b38',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.destinationMarker = new THREE.Mesh(ringGeo, ringMat);
    this.destinationMarker.visible = false;
    this.destinationMarker.userData.ignoreBounds = true;
    scene.add(this.destinationMarker);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  public get moving(): boolean {
    return this.isMoving;
  }

  public get position(): THREE.Vector3 {
    return this.monk.position;
  }

  public setTouchInput(x: number, y: number): void {
    this.touchMove.set(x, y);
    if (Math.hypot(x, y) > 0.08) {
      this.clearWaypoints();
    }
  }

  public clearWaypoints(): void {
    this.waypoints.length = 0;
    this.destinationMarker.visible = false;
  }

  /** 將螢幕點擊位置投影至立體書地面／上層高台並規劃行走路線（跨層自動經由兩側階梯） */
  public setDestinationFromScreen(
    clientX: number,
    clientY: number,
    camera: THREE.Camera,
    domElement: HTMLElement
  ): boolean {
    const rect = domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, camera);

    const hitUpper = new THREE.Vector3();
    const hitLower = new THREE.Vector3();
    const hasUpper = this.raycaster.ray.intersectPlane(this.upperPlane, hitUpper) !== null;
    const hasLower = this.raycaster.ray.intersectPlane(this.groundPlane, hitLower) !== null;

    let target: THREE.Vector3 | null = null;
    if (hasUpper && hitUpper.z <= -4.15 && hitUpper.z >= -11.9 && Math.abs(hitUpper.x) <= 12.2) {
      target = hitUpper;
    } else if (hasLower && hitLower.z > -4.2 && hitLower.z <= 12.7 && Math.abs(hitLower.x) <= 12.4) {
      target = hitLower;
    }
    if (!target) return false;

    this.planPathTo(target.x, target.z);
    return true;
  }

  /** 規劃前往指定 (x, z) 的路徑，跨層自動導引至最近的左右高台階梯 */
  public planPathTo(targetX: number, targetZ: number): void {
    this.waypoints.length = 0;
    const clampedX = THREE.MathUtils.clamp(targetX, -12.1, 12.1);
    const clampedZ = THREE.MathUtils.clamp(targetZ, -11.6, 12.5);

    const startUpper = this.monk.position.z < -4.08;
    const destUpper = clampedZ < -4.08;

    if (startUpper !== destUpper) {
      const stairX = clampedX < 0 ? -7.35 : 7.35;
      if (!startUpper && destUpper) {
        this.waypoints.push(new THREE.Vector3(stairX, LOWER_GROUND_Y, 1.2));
        this.waypoints.push(new THREE.Vector3(stairX, LOWER_GROUND_Y, -2.0));
        this.waypoints.push(new THREE.Vector3(stairX, UPPER_GROUND_Y, -4.75));
      } else {
        this.waypoints.push(new THREE.Vector3(stairX, UPPER_GROUND_Y, -4.75));
        this.waypoints.push(new THREE.Vector3(stairX, LOWER_GROUND_Y, -2.0));
        this.waypoints.push(new THREE.Vector3(stairX, LOWER_GROUND_Y, 1.2));
      }
    }

    // 若跨越前宮牆（z = 10.65），自動經由中央入口牌樓穿越
    const startOutside = this.monk.position.z > 10.75;
    const destOutside = clampedZ > 10.75;
    if (startOutside !== destOutside && Math.abs(clampedX) > 1.8) {
      this.waypoints.push(new THREE.Vector3(0, LOWER_GROUND_Y, startOutside ? 11.4 : 9.8));
      this.waypoints.push(new THREE.Vector3(0, LOWER_GROUND_Y, startOutside ? 9.8 : 11.4));
    }

    const destY = this.sampleGroundY(clampedX, clampedZ);
    this.waypoints.push(new THREE.Vector3(clampedX, destY, clampedZ));

    this.destinationMarker.position.set(clampedX, destY + 0.03, clampedZ);
    this.destinationMarker.visible = true;
  }

  /** 判斷指定點是否位於東西兩側高台階梯通道內 */
  private isInStairCorridor(x: number, z: number): boolean {
    const inLeft = Math.abs(x - -7.22) <= 0.92;
    const inRight = Math.abs(x - 7.22) <= 0.92;
    return (inLeft || inRight) && z >= -4.45 && z <= -2.15;
  }

  /** 計算 (x, z) 對應的可行走地面高度（含階梯線性爬升） */
  public sampleGroundY(x: number, z: number): number {
    if (z <= -4.15) return UPPER_GROUND_Y;
    if (this.isInStairCorridor(x, z)) {
      // z = -2.35 (階梯底部) -> z = -4.15 (上層高台)
      const t = THREE.MathUtils.clamp((-2.35 - z) / (-2.35 - -4.15), 0, 1);
      return THREE.MathUtils.lerp(LOWER_GROUND_Y, UPPER_GROUND_Y, t);
    }
    return LOWER_GROUND_Y;
  }

  /** 檢查 (x, z) 是否阻擋（含書頁邊界、東西側宮牆、高台擋土牆與所有建築／池塘碰撞） */
  private isBlocked(x: number, z: number, prevZ: number): boolean {
    // 1. 書本庭院內外總邊界
    if (Math.abs(x) > 12.15 || z < -11.7 || z > 12.75) return true;

    // 2. 高台擋土牆（z = -4.08）：僅允許經由左右階梯通道穿越
    const crossingTerrace = (prevZ >= -4.08 && z < -4.08) || (prevZ < -4.08 && z >= -4.08);
    if (crossingTerrace && !this.isInStairCorridor(x, z)) return true;

    const y = this.sampleGroundY(x, z);

    // 3. 矩形建築與宮牆碰撞
    for (const b of this.boxObstacles) {
      if (b.minY !== undefined && y < b.minY) continue;
      if (b.maxY !== undefined && y > b.maxY) continue;
      if (Math.abs(x - b.cx) < b.hx + MONK_RADIUS && Math.abs(z - b.cz) < b.hz + MONK_RADIUS) {
        return true;
      }
    }

    // 4. 圓形造景、天公爐、昇龍觀音與蓮花池碰撞
    for (const c of this.circleObstacles) {
      if (c.minY !== undefined && y < c.minY) continue;
      if (c.maxY !== undefined && y > c.maxY) continue;
      if (Math.hypot(x - c.cx, z - c.cz) < c.r + MONK_RADIUS) {
        return true;
      }
    }
    return false;
  }

  /** 每幀更新移動、碰撞、階梯高度與手腳交替行走動畫；回傳是否需要重繪畫面 */
  public update(dt: number, cameraAzimuth: number): boolean {
    const safeDt = Math.min(dt, 0.05);

    // 1. 收集鍵盤／搖桿手動輸入（依目前攝影機水平角度轉換為世界方向）
    let inX = this.touchMove.x;
    let inY = this.touchMove.y;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inY -= 1;

    const hasManual = Math.hypot(inX, inY) > 0.05;
    if (hasManual) {
      this.clearWaypoints();
    }

    let dirX = 0;
    let dirZ = 0;
    let speed = 0;

    if (hasManual) {
      const len = Math.min(1, Math.hypot(inX, inY));
      const nx = inX / Math.max(1e-4, Math.hypot(inX, inY));
      const ny = inY / Math.max(1e-4, Math.hypot(inX, inY));
      const sinA = Math.sin(cameraAzimuth);
      const cosA = Math.cos(cameraAzimuth);
      // Forward = (-sinA, -cosA), Right = (cosA, -sinA)
      dirX = nx * cosA - ny * sinA;
      dirZ = -nx * sinA - ny * cosA;
      const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      speed = (sprint ? SPRINT_SPEED : WALK_SPEED) * len;
    } else if (this.waypoints.length > 0) {
      const wp = this.waypoints[0];
      const dx = wp.x - this.monk.position.x;
      const dz = wp.z - this.monk.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.22) {
        this.waypoints.shift();
        if (this.waypoints.length === 0) {
          this.destinationMarker.visible = false;
        }
      } else {
        dirX = dx / dist;
        dirZ = dz / dist;
        speed = WALK_SPEED;
      }
    }

    // 2. 分軸碰撞滑動更新位置與地面／階梯高度
    let movedDist = 0;
    if (speed > 0.01) {
      const curX = this.monk.position.x;
      const curZ = this.monk.position.z;
      const nextX = curX + dirX * speed * safeDt;
      const nextZ = curZ + dirZ * speed * safeDt;

      let finalX = curX;
      let finalZ = curZ;
      if (!this.isBlocked(nextX, nextZ, curZ)) {
        finalX = nextX;
        finalZ = nextZ;
      } else if (!this.isBlocked(nextX, curZ, curZ)) {
        finalX = nextX;
      } else if (!this.isBlocked(curX, nextZ, curZ)) {
        finalZ = nextZ;
      } else if (this.waypoints.length > 0) {
        // 尋路遇到障礙時自動停止，避免原地踏步
        this.clearWaypoints();
      }

      movedDist = Math.hypot(finalX - curX, finalZ - curZ);
      this.monk.position.x = finalX;
      this.monk.position.z = finalZ;

      // 平滑轉身面向行進方向
      const targetHeading = Math.atan2(dirX, dirZ);
      let diff = targetHeading - this.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.heading += diff * Math.min(1, safeDt * 12);
      this.monk.rotation.y = this.heading;
    }

    this.currentSpeed = movedDist / Math.max(1e-4, safeDt);
    this.isMoving = this.currentSpeed > 0.12;
    if (this.isMoving) this.hasMovedOnce = true;

    // 3. 更新目標金環脈動
    if (this.destinationMarker.visible) {
      this.idlePhase += safeDt;
      const pulse = 1 + Math.sin(this.idlePhase * 6.0) * 0.14;
      this.destinationMarker.scale.set(pulse, pulse, pulse);
    }

    // 4. 更新角色高度與手腳交替步行／待機動畫（未移動前保持 Phase 1 原始靜態站姿）
    if (!this.hasMovedOnce) {
      return false;
    }

    const groundY = this.sampleGroundY(this.monk.position.x, this.monk.position.z);
    if (this.isMoving) {
      this.walkPhase += safeDt * (6.8 + this.currentSpeed * 1.45);
      const swing = Math.sin(this.walkPhase);
      const bounce = Math.abs(Math.sin(this.walkPhase)) * 0.055;
      this.monk.position.y = groundY + 0.03 + bounce;

      if (this.joints.leftHip) this.joints.leftHip.rotation.x = swing * 0.56;
      if (this.joints.rightHip) this.joints.rightHip.rotation.x = -swing * 0.56;
      if (this.joints.leftAnkle) this.joints.leftAnkle.rotation.x = -swing * 0.25;
      if (this.joints.rightAnkle) this.joints.rightAnkle.rotation.x = swing * 0.25;
      if (this.joints.leftShoulder) this.joints.leftShoulder.rotation.x = -swing * 0.48;
      if (this.joints.rightShoulder) this.joints.rightShoulder.rotation.x = swing * 0.48;
      if (this.joints.torso) this.joints.torso.rotation.z = swing * 0.045;
      if (this.joints.head) this.joints.head.rotation.y = Math.sin(this.walkPhase * 0.5) * 0.08;
      return true;
    } else {
      // 平滑回到自然站姿並維持輕微呼吸感
      this.idlePhase += safeDt;
      this.monk.position.y = THREE.MathUtils.lerp(this.monk.position.y, groundY + 0.03, Math.min(1, safeDt * 12));
      const relax = Math.min(1, safeDt * 10);
      if (this.joints.leftHip) this.joints.leftHip.rotation.x = THREE.MathUtils.lerp(this.joints.leftHip.rotation.x, 0, relax);
      if (this.joints.rightHip) this.joints.rightHip.rotation.x = THREE.MathUtils.lerp(this.joints.rightHip.rotation.x, 0, relax);
      if (this.joints.leftAnkle) this.joints.leftAnkle.rotation.x = THREE.MathUtils.lerp(this.joints.leftAnkle.rotation.x, 0, relax);
      if (this.joints.rightAnkle) this.joints.rightAnkle.rotation.x = THREE.MathUtils.lerp(this.joints.rightAnkle.rotation.x, 0, relax);
      if (this.joints.leftShoulder) {
        const rest = this.restRotations.get(this.joints.leftShoulder);
        this.joints.leftShoulder.rotation.x = THREE.MathUtils.lerp(this.joints.leftShoulder.rotation.x, rest ? rest.x : 0, relax);
      }
      if (this.joints.rightShoulder) {
        const rest = this.restRotations.get(this.joints.rightShoulder);
        this.joints.rightShoulder.rotation.x = THREE.MathUtils.lerp(this.joints.rightShoulder.rotation.x, rest ? rest.x : 0, relax);
      }
      if (this.joints.torso) this.joints.torso.rotation.z = THREE.MathUtils.lerp(this.joints.torso.rotation.z, 0, relax);
      return this.destinationMarker.visible || Math.abs(this.joints.leftHip?.rotation.x ?? 0) > 0.01;
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
      this.keys.add(e.code);
      if (e.code.startsWith('Arrow')) e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.touchMove.set(0, 0);
  };

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.destinationMarker.geometry.dispose();
    (this.destinationMarker.material as THREE.Material).dispose();
  }
}
