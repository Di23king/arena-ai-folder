import * as THREE from 'three';
import { buildCharacterModel, CharacterAnimator } from './CharacterFactory.js';

/**
 * Инспектор-преследователь (ТЗ раздел 7).
 * Оригинальный персонаж: инспектор в форменной куртке с фуражкой.
 * После столкновения выходит из-за кадра и пытается догнать игрока.
 * Если не удаётся спастись — забег завершается.
 */
export class Inspector {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);

    // Модель: синяя форма, красный акцент (жезл/нарукавная повязка)
    const model = buildCharacterModel({ color: 0x27408b, accent: 0xd63f3f, scale: 1.06 });
    this.model = model;
    this.animator = new CharacterAnimator(model);
    this.root.add(model.group);

    // Фуражка
    const capMat = new THREE.MeshStandardMaterial({ color: 0x1a2a66, roughness: 0.6, metalness: 0.25 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.29, 0.12, 14), capMat);
    cap.position.y = 2.02;
    model.group.add(cap);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 14), capMat);
    brim.position.set(0, 1.97, 0.16);
    model.group.add(brim);
    const badge = new THREE.Mesh(
      new THREE.CircleGeometry(0.07, 10),
      new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffc300, emissiveIntensity: 0.9, metalness: 0.7 })
    );
    badge.position.set(0, 2.03, 0.265);
    model.group.add(badge);

    // Состояние
    this.active = false;
    this.caught = false;
    this.chaseTimer = 0;
    this.playerZ = 0;
    this.speed = 0;
  }

  /** Начать преследование из-за спин игрока. */
  startChase(playerZ, playerSpeed) {
    this.active = true;
    this.caught = false;
    this.chaseTimer = 0;
    this.playerZ = playerZ;
    this.speed = playerSpeed + 3.5;
    this.root.visible = true;
    this.root.position.set(0, 0, playerZ - 9);
  }

  /** Прекратить преследование (спасся). */
  escape() {
    this.active = false;
    this.root.visible = false;
  }

  /** Сброс для нового забега. */
  reset() {
    this.escape();
    this.chaseTimer = 0;
    this.caught = false;
  }

  /**
   * Обновление. Возвращает 'chasing' | 'caught' | 'escaped' | null.
   */
  update(dt, playerX, playerZ, playerSpeed) {
    if (!this.active) return null;
    this.chaseTimer += dt;

    // Инспектор бежит чуть быстрее игрока, но начинает позади
    const chaseSpeed = Math.max(playerSpeed * 1.06 + 2.2, this.speed);
    this.root.position.z += chaseSpeed * dt;

    // Плавное держание полосы игрока
    this.root.position.x += (playerX - this.root.position.x) * (1 - Math.exp(-5 * dt));

    // Догнал?
    const gap = playerZ - this.root.position.z;
    if (gap < 1.6) {
      this.caught = true;
      this.animator.setState('hit');
      this.animator.update(dt, playerSpeed);
      return 'caught';
    }

    this.animator.setState('run');
    this.animator.update(dt, chaseSpeed);

    // Спастись можно, продержавшись 4.2 секунды без новых столкновений
    if (this.chaseTimer > 4.2) {
      this.escape();
      return 'escaped';
    }
    return 'chasing';
  }

  /** Убрать инспектора при возрождении. */
  remove() {
    this.escape();
    this.caught = false;
    this.chaseTimer = 0;
  }
}
