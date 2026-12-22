import * as THREE from 'three';

/**
 * Процедурные модели персонажей с параметрическими анимациями:
 * бег, прыжок, подкат, столкновение, использование доски.
 * Все модели оригинальны (созданы из примитивов, без чужих ресурсов).
 * Система построена так, что новых персонажей можно добавлять
 * конфигом в gameConfig.js без переписывания механик.
 */

function makeMaterial(color, { roughness = 0.6, metalness = 0.15, emissive = 0x000000, emissiveIntensity = 0 } = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
  });
}

/**
 * Собрать гуманоидного персонажа.
 * Возвращает { group, parts } где parts — ссылки на конечности для анимаций.
 */
export function buildCharacterModel({ color = 0xff5d8f, accent = 0x2de2e6, scale = 1 }) {
  const group = new THREE.Group();

  const bodyMat = makeMaterial(color, { roughness: 0.55, metalness: 0.2 });
  const accentMat = makeMaterial(accent, {
    roughness: 0.35,
    metalness: 0.35,
    emissive: accent,
    emissiveIntensity: 0.35,
  });
  const darkMat = makeMaterial(0x1a2036, { roughness: 0.8 });
  const skinMat = makeMaterial(0xf2c9a0, { roughness: 0.7 });

  // Торс
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.5, 6, 12), bodyMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  group.add(torso);

  // Неоновая полоса на торсе
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.12, 0.2), accentMat);
  stripe.position.set(0, 1.28, 0.26);
  group.add(stripe);

  // Голова
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 14), skinMat);
  head.position.y = 1.78;
  head.castShadow = true;
  group.add(head);

  // Шапка / капюшон
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.29, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), bodyMat);
  hood.position.y = 1.83;
  hood.castShadow = true;
  group.add(hood);

  // Визор
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.16), accentMat);
  visor.position.set(0, 1.8, 0.19);
  group.add(visor);

  // Руки
  const armGeo = new THREE.CapsuleGeometry(0.095, 0.42, 4, 8);
  const armL = new THREE.Mesh(armGeo, bodyMat);
  armL.position.set(-0.44, 1.28, 0);
  armL.castShadow = true;
  group.add(armL);
  const armR = new THREE.Mesh(armGeo, bodyMat);
  armR.position.set(0.44, 1.28, 0);
  armR.castShadow = true;
  group.add(armR);

  // Перчатки
  const gloveGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const gloveL = new THREE.Mesh(gloveGeo, accentMat);
  gloveL.position.set(-0.44, 1.0, 0);
  group.add(gloveL);
  const gloveR = new THREE.Mesh(gloveGeo, accentMat);
  gloveR.position.set(0.44, 1.0, 0);
  group.add(gloveR);

  // Ноги
  const legGeo = new THREE.CapsuleGeometry(0.12, 0.52, 4, 8);
  const legL = new THREE.Mesh(legGeo, darkMat);
  legL.position.set(-0.18, 0.52, 0);
  legL.castShadow = true;
  group.add(legL);
  const legR = new THREE.Mesh(legGeo, darkMat);
  legR.position.set(0.18, 0.52, 0);
  legR.castShadow = true;
  group.add(legR);

  // Кроссовки
  const shoeGeo = new THREE.BoxGeometry(0.2, 0.12, 0.34);
  const shoeL = new THREE.Mesh(shoeGeo, accentMat);
  shoeL.position.set(-0.18, 0.1, 0.06);
  shoeL.castShadow = true;
  group.add(shoeL);
  const shoeR = new THREE.Mesh(shoeGeo, accentMat);
  shoeR.position.set(0.18, 0.1, 0.06);
  shoeR.castShadow = true;
  group.add(shoeR);

  group.scale.setScalar(scale);

  const parts = { torso, head, hood, visor, armL, armR, gloveL, gloveR, legL, legR, shoeL, shoeR, stripe };
  return { group, parts };
}

/**
 * Аниматор персонажа. Параметрические анимации по времени:
 * 'run' | 'jump' | 'roll' | 'hit' | 'board' | 'idle'
 */
export class CharacterAnimator {
  constructor(model) {
    this.group = model.group;
    this.parts = model.parts;
    this.time = 0;
    this.state = 'idle';
    this.blend = 1;
  }

  setState(state) {
    if (this.state !== state) {
      this.state = state;
      this.blend = 0;
    }
  }

  update(dt, speed = 0) {
    this.time += dt;
    this.blend = Math.min(1, this.blend + dt * 6);
    const t = this.time;
    const p = this.parts;

    // Сброс мягких трансформаций
    const armBase = { x: 0, z: 0 };
    const legBase = { x: 0 };
    p.armL.rotation.set(0, 0, 0);
    p.armR.rotation.set(0, 0, 0);
    p.legL.rotation.set(0, 0, 0);
    p.legR.rotation.set(0, 0, 0);
    p.torso.rotation.set(0, 0, 0);
    this.group.rotation.set(0, this.group.rotation.y, 0);
    this.group.position.y = 0;

    if (this.state === 'run') {
      const freq = 8 + Math.min(10, speed * 0.35);
      const swing = Math.sin(t * freq) * 0.85;
      p.armL.rotation.x = swing;
      p.armR.rotation.x = -swing;
      p.legL.rotation.x = -swing * 0.95;
      p.legR.rotation.x = swing * 0.95;
      p.torso.rotation.x = 0.14 + Math.sin(t * freq * 2) * 0.03;
      this.group.position.y = Math.abs(Math.sin(t * freq)) * 0.07;
    } else if (this.state === 'jump') {
      p.legL.rotation.x = -0.9;
      p.legR.rotation.x = 0.55;
      p.armL.rotation.x = -2.3;
      p.armR.rotation.x = -2.1;
      p.torso.rotation.x = -0.15;
    } else if (this.state === 'roll') {
      this.group.rotation.x = 1.35;
      this.group.position.y = 0.42;
      p.legL.rotation.x = -1.7;
      p.legR.rotation.x = -1.6;
      p.armL.rotation.x = -1.2;
      p.armR.rotation.x = -1.2;
    } else if (this.state === 'hit') {
      p.torso.rotation.x = -0.55 + Math.sin(t * 12) * 0.12;
      p.armL.rotation.x = -1.9;
      p.armR.rotation.x = -1.7;
      p.armL.rotation.z = -0.7;
      p.armR.rotation.z = 0.7;
      p.legL.rotation.x = 0.5;
      p.legR.rotation.x = -0.4;
      this.group.rotation.z = Math.sin(t * 14) * 0.08;
    } else if (this.state === 'board') {
      p.legL.rotation.x = -1.15;
      p.legR.rotation.x = -1.15;
      p.armL.rotation.x = -0.5 + Math.sin(t * 3) * 0.15;
      p.armR.rotation.x = -0.5 - Math.sin(t * 3) * 0.15;
      p.armL.rotation.z = -0.45;
      p.armR.rotation.z = 0.45;
      p.torso.rotation.x = 0.18;
      this.group.position.y = 0.1;
    } else {
      // idle
      const b = Math.sin(t * 2) * 0.04;
      p.torso.rotation.x = b * 0.5;
      this.group.position.y = b * 0.4;
    }
  }

  /** Плавный поворот модели при смене полосы. */
  setLean(lean) {
    this.group.rotation.z = lean;
  }
}
