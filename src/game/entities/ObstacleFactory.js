import * as THREE from 'three';

/**
 * Фабрики препятствий (ТЗ раздел 6):
 * - стоящие и движущиеся поезда,
 * - железнодорожные барьеры,
 * - низкие препятствия (перепрыгиваются),
 * - верхние препятствия (проходятся подкатом),
 * - контейнеры,
 * - тоннельные конструкции.
 *
 * Каждое препятствие описывается AABB-боксом и способом прохода:
 * 'jump' — можно перепрыгнуть, 'roll' — можно пройти подкатом, 'none' — нужно сменить полосу.
 * Генератор гарантирует проходимость комбинаций (см. World.js).
 */

const geoCache = new Map();
const matCache = new Map();

function cachedGeo(key, createFn) {
  if (!geoCache.has(key)) geoCache.set(key, createFn());
  return geoCache.get(key);
}

function cachedMat(key, createFn) {
  if (!matCache.has(key)) matCache.set(key, createFn());
  return matCache.get(key);
}

function stdMat(color, opts = {}) {
  const key = `std_${color}_${opts.emissive || 0}_${opts.metalness || 0}_${opts.roughness || 0.7}`;
  return cachedMat(key, () =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.7,
      metalness: opts.metalness ?? 0.15,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 0.4,
    })
  );
}

// ================= Поезд =================

export function buildTrain(length = 20, color = 0x3550a0, accent = 0x2de2e6) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(cachedGeo('trainBody', () => new THREE.BoxGeometry(2.2, 2.6, 1)), stdMat(color, { metalness: 0.45, roughness: 0.45 }));
  body.scale.z = length;
  body.position.y = 1.55;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Полоса-фара спереди
  const stripe = new THREE.Mesh(
    cachedGeo('trainStripe', () => new THREE.BoxGeometry(2.28, 0.34, 1)),
    stdMat(accent, { emissive: accent, emissiveIntensity: 0.8, roughness: 0.35 })
  );
  stripe.scale.z = length * 0.96;
  stripe.position.y = 2.25;
  group.add(stripe);

  // Кабина (скруглённый спереди блок)
  const cab = new THREE.Mesh(
    cachedGeo('trainCab', () => new THREE.BoxGeometry(2.05, 2.2, 1.2)),
    stdMat(color, { metalness: 0.5, roughness: 0.4 })
  );
  cab.position.set(0, 1.55, length / 2 - 0.6);
  cab.castShadow = true;
  group.add(cab);

  // Лобовое стекло
  const glass = new THREE.Mesh(
    cachedGeo('trainGlass', () => new THREE.BoxGeometry(1.75, 0.95, 0.1)),
    stdMat(0x0d1a33, { emissive: 0x11305c, emissiveIntensity: 0.7, roughness: 0.2, metalness: 0.6 })
  );
  glass.position.set(0, 2.05, length / 2 + 0.01);
  group.add(glass);

  // Фары
  const lightGeo = cachedGeo('trainLight', () => new THREE.SphereGeometry(0.12, 8, 8));
  const lightMat = stdMat(0xfff2b0, { emissive: 0xffe98a, emissiveIntensity: 1.2 });
  for (const x of [-0.75, 0.75]) {
    const l = new THREE.Mesh(lightGeo, lightMat);
    l.position.set(x, 1.15, length / 2 + 0.06);
    group.add(l);
  }

  // Окна (лента)
  const win = new THREE.Mesh(
    cachedGeo('trainWin', () => new THREE.BoxGeometry(2.24, 0.55, 1)),
    stdMat(0x122647, { emissive: 0x1c3f77, emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.5 })
  );
  win.scale.z = length * 0.9;
  win.position.y = 1.75;
  group.add(win);

  return group;
}

// ================= Контейнер =================

export function buildContainer(length = 8, color = 0xb3541e) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    cachedGeo(`cont_${length}`, () => new THREE.BoxGeometry(2.3, 2.4, 1)),
    stdMat(color, { roughness: 0.65, metalness: 0.3 })
  );
  body.scale.z = length;
  body.position.y = 1.25;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Рёбра жёсткости
  const ribGeo = cachedGeo('contRib', () => new THREE.BoxGeometry(2.36, 2.5, 0.12));
  const ribMat = stdMat(0x7c3a15, { roughness: 0.7, metalness: 0.35 });
  const n = Math.max(2, Math.floor(length / 1.6));
  for (let i = 0; i <= n; i++) {
    const rib = new THREE.Mesh(ribGeo, ribMat);
    rib.position.set(0, 1.25, -length / 2 + (i / n) * length);
    group.add(rib);
  }
  return group;
}

// ================= Железнодорожный барьер (низкий, прыжок) =================

export function buildRailBarrier() {
  const group = new THREE.Group();
  const bar = new THREE.Mesh(
    cachedGeo('barrierBar', () => new THREE.BoxGeometry(2.4, 0.16, 0.14)),
    stdMat(0xe8e8f2, { roughness: 0.5, metalness: 0.3 })
  );
  bar.position.y = 0.95;
  bar.castShadow = true;
  group.add(bar);

  const bar2 = new THREE.Mesh(
    cachedGeo('barrierBar2', () => new THREE.BoxGeometry(2.4, 0.16, 0.14)),
    stdMat(0xff5d4d, { emissive: 0xff2d1a, emissiveIntensity: 0.5 })
  );
  bar2.position.y = 0.62;
  group.add(bar2);

  const legGeo = cachedGeo('barrierLeg', () => new THREE.BoxGeometry(0.14, 1.05, 0.14));
  const legMat = stdMat(0x9aa0b8, { metalness: 0.5, roughness: 0.4 });
  for (const x of [-1.05, 1.05]) {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(x, 0.52, 0);
    leg.castShadow = true;
    group.add(leg);
    // Косая опора
    const brace = new THREE.Mesh(
      cachedGeo('barrierBrace', () => new THREE.BoxGeometry(0.1, 1.3, 0.1)),
      legMat
    );
    brace.position.set(x, 0.55, 0.32);
    brace.rotation.x = 0.55;
    group.add(brace);
  }
  return group;
}

// ================= Низкое препятствие (прыжок) =================

export function buildLowObstacle() {
  const group = new THREE.Group();
  const box = new THREE.Mesh(
    cachedGeo('lowBox', () => new THREE.BoxGeometry(2.2, 0.85, 1.1)),
    stdMat(0x4cc9f0, { emissive: 0x1166aa, emissiveIntensity: 0.35, roughness: 0.5, metalness: 0.3 })
  );
  box.position.y = 0.42;
  box.castShadow = true;
  box.receiveShadow = true;
  group.add(box);
  const top = new THREE.Mesh(
    cachedGeo('lowTop', () => new THREE.BoxGeometry(2.28, 0.12, 1.18)),
    stdMat(0x2de2e6, { emissive: 0x2de2e6, emissiveIntensity: 0.7, roughness: 0.4 })
  );
  top.position.y = 0.88;
  group.add(top);
  return group;
}

// ================= Верхнее препятствие (подкат) =================

export function buildHighBar() {
  const group = new THREE.Group();
  // Стойки
  const postGeo = cachedGeo('highPost', () => new THREE.CylinderGeometry(0.11, 0.11, 2.5, 10));
  const postMat = stdMat(0x8d93ad, { metalness: 0.55, roughness: 0.35 });
  for (const x of [-1.15, 1.15]) {
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(x, 1.25, 0);
    post.castShadow = true;
    group.add(post);
  }
  // Перекладина (проём снизу)
  const bar = new THREE.Mesh(
    cachedGeo('highBar', () => new THREE.BoxGeometry(2.5, 1.25, 0.5)),
    stdMat(0xff5d8f, { emissive: 0xd63f7c, emissiveIntensity: 0.5, roughness: 0.45 })
  );
  bar.position.y = 1.95;
  bar.castShadow = true;
  group.add(bar);

  // Сигнальные огни
  const lampGeo = cachedGeo('highLamp', () => new THREE.SphereGeometry(0.09, 8, 8));
  const lampMat = stdMat(0xffd23f, { emissive: 0xffc300, emissiveIntensity: 1.2 });
  for (const x of [-1.15, 1.15]) {
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(x, 2.35, 0.28);
    group.add(lamp);
  }
  return group;
}

// ================= Тоннельная конструкция (декоративно-препятствие) =================

export function buildTunnelGate() {
  const group = new THREE.Group();
  const frameMat = stdMat(0x232a40, { metalness: 0.5, roughness: 0.5 });
  const glowMat = stdMat(0x2de2e6, { emissive: 0x2de2e6, emissiveIntensity: 0.8, roughness: 0.3 });

  // Арка-рама над путями
  const topBeam = new THREE.Mesh(cachedGeo('tgTop', () => new THREE.BoxGeometry(9.2, 0.55, 0.6)), frameMat);
  topBeam.position.y = 4.6;
  topBeam.castShadow = true;
  group.add(topBeam);

  for (const x of [-4.2, 4.2]) {
    const col = new THREE.Mesh(cachedGeo('tgCol', () => new THREE.BoxGeometry(0.6, 4.9, 0.6)), frameMat);
    col.position.set(x, 2.35, 0);
    col.castShadow = true;
    group.add(col);
    const glow = new THREE.Mesh(cachedGeo('tgGlow', () => new THREE.BoxGeometry(0.68, 0.16, 0.68)), glowMat);
    glow.position.set(x, 3.6, 0);
    group.add(glow);
  }
  return group;
}

// ================= Монета =================

const COIN_VALUE = 10;

export function buildCoin() {
  const group = new THREE.Group();
  const coin = new THREE.Mesh(
    cachedGeo('coin', () => new THREE.CylinderGeometry(0.34, 0.34, 0.09, 20)),
    stdMat(0xffd23f, { emissive: 0xffb300, emissiveIntensity: 0.75, metalness: 0.85, roughness: 0.28 })
  );
  coin.rotation.x = Math.PI / 2;
  group.add(coin);
  const inner = new THREE.Mesh(
    cachedGeo('coinInner', () => new THREE.TorusGeometry(0.21, 0.05, 8, 18)),
    stdMat(0xffe98a, { emissive: 0xffd54a, emissiveIntensity: 1.0, metalness: 0.8, roughness: 0.25 })
  );
  group.add(inner);
  return group;
}

export { COIN_VALUE };

// ================= Бонусы =================

export function buildPowerup(type) {
  const group = new THREE.Group();
  if (type === 'magnet') {
    const mat = stdMat(0xff5252, { emissive: 0xff2222, emissiveIntensity: 0.7, metalness: 0.5, roughness: 0.35 });
    const u = new THREE.Mesh(cachedGeo('mgU', () => new THREE.TorusGeometry(0.38, 0.13, 10, 22, Math.PI)), mat);
    u.rotation.z = Math.PI;
    group.add(u);
    for (const x of [-0.38, 0.38]) {
      const tip = new THREE.Mesh(cachedGeo('mgTip', () => new THREE.BoxGeometry(0.24, 0.22, 0.24)), stdMat(0xe8e8f2, { metalness: 0.6, roughness: 0.3 }));
      tip.position.set(x, -0.32, 0);
      group.add(tip);
    }
  } else if (type === 'jetpack') {
    const body = new THREE.Mesh(cachedGeo('jpBody', () => new THREE.CapsuleGeometry(0.22, 0.5, 6, 12)), stdMat(0x4cc9f0, { emissive: 0x1188cc, emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.35 }));
    body.position.y = 0.12;
    group.add(body);
    for (const x of [-0.14, 0.14]) {
      const nozzle = new THREE.Mesh(cachedGeo('jpNozzle', () => new THREE.CylinderGeometry(0.1, 0.16, 0.3, 10)), stdMat(0x9aa0b8, { metalness: 0.65, roughness: 0.3 }));
      nozzle.position.set(x, -0.36, 0);
      group.add(nozzle);
    }
    const flame = new THREE.Mesh(cachedGeo('jpFlame', () => new THREE.ConeGeometry(0.13, 0.5, 10)), stdMat(0xff9e00, { emissive: 0xff7b00, emissiveIntensity: 1.3 }));
    flame.position.y = -0.75;
    flame.rotation.x = Math.PI;
    group.add(flame);
    group.userData.flame = flame;
  } else if (type === 'sneakers') {
    const shoeMat = stdMat(0x3ddc84, { emissive: 0x18b45e, emissiveIntensity: 0.7, roughness: 0.4 });
    const shoe = new THREE.Mesh(cachedGeo('snShoe', () => new THREE.BoxGeometry(0.62, 0.3, 0.34)), shoeMat);
    group.add(shoe);
    const sole = new THREE.Mesh(cachedGeo('snSole', () => new THREE.BoxGeometry(0.68, 0.1, 0.4)), stdMat(0xffffff, { emissive: 0x3ddc84, emissiveIntensity: 0.8 }));
    sole.position.y = -0.19;
    group.add(sole);
    const wing = new THREE.Mesh(cachedGeo('snWing', () => new THREE.ConeGeometry(0.16, 0.5, 8)), stdMat(0xffd23f, { emissive: 0xffc300, emissiveIntensity: 1.1 }));
    wing.rotation.z = -Math.PI / 2;
    wing.position.set(-0.5, 0.12, 0);
    group.add(wing);
  } else {
    // multiplier — неоновый кристалл с кольцом
    const core = new THREE.Mesh(cachedGeo('mtCore', () => new THREE.IcosahedronGeometry(0.36, 0)), stdMat(0x9b5de5, { emissive: 0x7b2cbf, emissiveIntensity: 1.0, metalness: 0.4, roughness: 0.3 }));
    group.add(core);
    const ring = new THREE.Mesh(cachedGeo('mtRing', () => new THREE.TorusGeometry(0.55, 0.05, 8, 26)), stdMat(0xffd23f, { emissive: 0xffc300, emissiveIntensity: 1.1 }));
    ring.rotation.x = Math.PI / 2.4;
    group.add(ring);
  }
  // Общий ореол
  const halo = new THREE.Mesh(
    cachedGeo('puHalo', () => new THREE.SphereGeometry(0.72, 14, 12)),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08 })
  );
  group.add(halo);
  return group;
}

// ================= Доска =================

export function buildBoardModel({ color = 0x2de2e6, accent = 0xff5d8f }) {
  const group = new THREE.Group();
  const deck = new THREE.Mesh(
    cachedGeo('boardDeck', () => new THREE.BoxGeometry(0.62, 0.09, 1.7)),
    stdMat(color, { emissive: color, emissiveIntensity: 0.5, metalness: 0.4, roughness: 0.35 })
  );
  deck.position.y = 0.16;
  deck.castShadow = true;
  group.add(deck);

  // Закруглённые концы
  for (const z of [-0.86, 0.86]) {
    const tip = new THREE.Mesh(
      cachedGeo('boardTip', () => new THREE.CylinderGeometry(0.31, 0.31, 0.09, 14)),
      stdMat(color, { emissive: color, emissiveIntensity: 0.5, metalness: 0.4, roughness: 0.35 })
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.set(0, 0.16, z);
    group.add(tip);
  }

  // Декоративная полоса
  const stripe = new THREE.Mesh(
    cachedGeo('boardStripe', () => new THREE.BoxGeometry(0.18, 0.105, 1.45)),
    stdMat(accent, { emissive: accent, emissiveIntensity: 0.9, roughness: 0.3 })
  );
  stripe.position.y = 0.16;
  group.add(stripe);

  // Свечение снизу
  const glow = new THREE.Mesh(
    cachedGeo('boardGlow', () => new THREE.PlaneGeometry(0.85, 1.9)),
    new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.02;
  group.add(glow);

  group.userData.glow = glow;
  return group;
}
