import * as THREE from 'three';
import { GAME_CONFIG } from '../../config/gameConfig.js';
import { ZONES, zoneIndexAt } from './ZoneThemes.js';
import {
  buildTrain,
  buildContainer,
  buildRailBarrier,
  buildLowObstacle,
  buildHighBar,
  buildTunnelGate,
  buildCoin,
  buildPowerup,
  COIN_VALUE,
} from '../entities/ObstacleFactory.js';
import { ObjectPool } from '../../core/ObjectPool.js';

/**
 * Мир: бесконечная генерация железнодорожных участков (ТЗ раздел 5-6).
 *
 * ГАРАНТИЯ ПРОХОДИМОСТИ (ТЗ раздел 6, 19):
 * На каждый сегмент (24 м):
 *  - «длинные» препятствия (поезда, контейнеры, тоннельные конструкции)
 *    занимают не более 2 из 3 полос => всегда остаётся минимум одна
 *    полностью свободная полоса на всём сегменте;
 *  - «короткие» препятствия (барьеры) проходятся С МЕСТА прыжком ('jump')
 *    или подкатом ('roll'), поэтому никогда не делают путь невозможным;
 *  - на одну полосу в сегменте ставится не более 2 коротких препятствий,
 *    и если их 2 — они одного типа прохода (нет требований «прыжок+подкат»
 *    подряд без времени на реакцию);
 *  - короткие препятствия не ставятся в полосы с длинными.
 * Таким образом любая комбинация всегда проходима.
 */
export class World {
  constructor(scene) {
    this.scene = scene;
    this.segments = [];
    this.activeCoins = [];
    this.activePowerups = [];
    this.activeMoving = [];
    this.distance = 0;
    this.lastSegmentEndZ = 0;

    // Группы для порядка в сцене
    this.root = new THREE.Group();
    this.scene.add(this.root);

    // Кеш материалов/геометрий декора
    this._initPools();
    this._initTrackGeometry();
    this._initDecorations();

    // Генерация первичного трека
    this.reset();
  }

  _initPools() {
    this.coinPool = new ObjectPool(
      () => buildCoin(),
      (c) => {
        c.visible = true;
        c.position.set(0, -100, 0);
      },
      60
    );
  }

  _initTrackGeometry() {
    const cfg = GAME_CONFIG.world;
    this.segLen = cfg.segmentLength;

    // Геометрия земли сегмента
    this.trackGeo = new THREE.BoxGeometry(9.6, 0.4, this.segLen);
    this.trackMat = new THREE.MeshStandardMaterial({ color: 0x1b2242, roughness: 0.95, metalness: 0.05 });
    this.trackEdgeMat = new THREE.MeshStandardMaterial({
      color: 0x2de2e6,
      emissive: 0x2de2e6,
      emissiveIntensity: 0.28,
      roughness: 0.5,
    });

    // Рельсы: 2 рельса на полосу
    this.railGeo = new THREE.BoxGeometry(0.09, 0.12, this.segLen);
    this.railMat = new THREE.MeshStandardMaterial({ color: 0x9aa0b8, metalness: 0.75, roughness: 0.35 });
    this.tieGeo = new THREE.BoxGeometry(2.3, 0.06, 0.32);
    this.tieMat = new THREE.MeshStandardMaterial({ color: 0x2c2431, roughness: 0.9 });

    // Боковые тротуары
    this.walkGeo = new THREE.BoxGeometry(3.6, 0.55, this.segLen);
    this.walkMat = new THREE.MeshStandardMaterial({ color: 0x232a4d, roughness: 0.9 });
  }

  _initDecorations() {
    // Общие геометрии декора (кеш — экономим память)
    this.deco = {
      buildingGeo: new THREE.BoxGeometry(1, 1, 1),
      cylGeo: new THREE.CylinderGeometry(1, 1, 1, 14),
      houseRoofGeo: new THREE.ConeGeometry(1, 1, 4),
      windowGeo: new THREE.PlaneGeometry(0.55, 0.8),
      lampPoleGeo: new THREE.CylinderGeometry(0.06, 0.08, 1, 8),
      lampHeadGeo: new THREE.SphereGeometry(0.16, 8, 8),
      treeTrunkGeo: new THREE.CylinderGeometry(0.12, 0.16, 1, 8),
      treeTopGeo: new THREE.IcosahedronGeometry(1, 0),
      neonGeo: new THREE.BoxGeometry(1, 1, 1),
      archGeo: new THREE.TorusGeometry(1, 1, 8, 18, Math.PI),
      starGeo: new THREE.BufferGeometry(),
    };
    // Звёзды (фон)
    const starCount = 160;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 220;
      positions[i * 3 + 1] = 22 + Math.random() * 70;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 260;
    }
    this.deco.starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.stars = new THREE.Points(
      this.deco.starGeo,
      new THREE.PointsMaterial({ color: 0x8899ff, size: 0.35, transparent: true, opacity: 0.55 })
    );
    this.scene.add(this.stars);
  }

  // ================= Генерация сегмента =================

  _seedRandom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  _zoneForZ(z) {
    return zoneIndexAt(z + this._zoneOffset, GAME_CONFIG.world.zoneLengthMeters);
  }

  /** Создать новый сегмент в конце трека. */
  _spawnSegment() {
    const zStart = this.lastSegmentEndZ;
    const seg = {
      group: new THREE.Group(),
      zStart,
      zEnd: zStart + this.segLen,
      obstacles: [],
      coins: [],
      powerups: [],
      moving: [],
      zone: -1,
    };
    this._buildSegmentVisuals(seg);
    this._buildSegmentGameplay(seg);
    this.root.add(seg.group);
    this.segments.push(seg);
    this.lastSegmentEndZ = seg.zEnd;
    return seg;
  }

  _buildSegmentVisuals(seg) {
    const zoneIdx = this._zoneForZ((seg.zStart + seg.zEnd) / 2);
    seg.zone = zoneIdx;
    const zone = ZONES[zoneIdx];
    const zc = (seg.zStart + seg.zEnd) / 2;

    // Земля / путь
    const track = new THREE.Mesh(this.trackGeo, this.trackMat);
    track.position.set(0, -0.2, zc);
    track.receiveShadow = true;
    seg.group.add(track);

    // Светящиеся края путей
    for (const x of [-4.75, 4.75]) {
      const edge = new THREE.Mesh(this.deco.neonGeo, this.trackEdgeMat);
      edge.scale.set(0.1, 0.08, this.segLen);
      edge.position.set(x, 0.03, zc);
      seg.group.add(edge);
    }

    // Рельсы и шпалы по полосам
    for (const laneX of GAME_CONFIG.lanes.positions) {
      for (const dx of [-0.62, 0.62]) {
        const rail = new THREE.Mesh(this.railGeo, this.railMat);
        rail.position.set(laneX + dx, 0.02, zc);
        seg.group.add(rail);
      }
      const ties = 4;
      for (let i = 0; i < ties; i++) {
        const tie = new THREE.Mesh(this.tieGeo, this.tieMat);
        tie.position.set(laneX, -0.02, seg.zStart + 2.4 + i * (this.segLen / ties));
        tie.receiveShadow = true;
        seg.group.add(tie);
      }
    }

    // Боковые тротуары
    for (const x of [-7.2, 7.2]) {
      const walk = new THREE.Mesh(this.walkGeo, this.walkMat);
      walk.position.set(x, -0.05, zc);
      walk.receiveShadow = true;
      seg.group.add(walk);
    }

    // Декор зоны
    this._decorateSegment(seg, zone, zoneIdx, zc);

    // Железнодорожная станция у старта (фон главного меню — ТЗ раздел 14)
    if (seg.zStart < 170) {
      this._addStationProps(seg, zc);
    }
  }

  /** Платформа с навесом, указателем и скамейками — стартовая станция. */
  _addStationProps(seg, zc) {
    const g = seg.group;
    const platformMat = new THREE.MeshStandardMaterial({ color: 0x2e3760, roughness: 0.85 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x2de2e6, emissive: 0x2de2e6, emissiveIntensity: 0.55, roughness: 0.4,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a2036, roughness: 0.8 });

    // Платформа слева
    const platform = new THREE.Mesh(this.deco.buildingGeo, platformMat);
    platform.scale.set(3.2, 0.9, this.segLen);
    platform.position.set(-7.4, 0.45, zc);
    platform.receiveShadow = true;
    g.add(platform);

    // Край платформы — светящаяся линия безопасности
    const edge = new THREE.Mesh(this.deco.neonGeo, accentMat);
    edge.scale.set(0.16, 0.1, this.segLen);
    edge.position.set(-5.85, 0.94, zc);
    g.add(edge);

    // Колонны навеса
    for (let i = 0; i < 3; i++) {
      const z = seg.zStart + 3 + i * 8;
      const col = new THREE.Mesh(this.deco.lampPoleGeo, darkMat);
      col.scale.set(1.6, 2.6, 1.6);
      col.position.set(-8.2, 2.2, z);
      col.castShadow = true;
      g.add(col);
    }
    // Навес
    const canopy = new THREE.Mesh(this.deco.buildingGeo, darkMat);
    canopy.scale.set(3.4, 0.18, this.segLen);
    canopy.position.set(-7.4, 3.55, zc);
    canopy.castShadow = true;
    g.add(canopy);

    // Указатель станции
    const sign = new THREE.Mesh(this.deco.neonGeo, accentMat);
    sign.scale.set(2.2, 0.5, 0.12);
    sign.position.set(-6.1, 2.75, zc);
    g.add(sign);

    // Скамейки
    for (let i = 0; i < 2; i++) {
      const z = seg.zStart + 6 + i * 12;
      const seat = new THREE.Mesh(this.deco.buildingGeo, darkMat);
      seat.scale.set(1.6, 0.12, 0.5);
      seat.position.set(-7.2, 1.25, z);
      seat.castShadow = true;
      g.add(seat);
      const legs = new THREE.Mesh(this.deco.buildingGeo, darkMat);
      legs.scale.set(1.5, 0.35, 0.42);
      legs.position.set(-7.2, 1.05, z);
      g.add(legs);
    }

    // Табло (светящийся экран)
    const board = new THREE.Mesh(this.deco.neonGeo, new THREE.MeshStandardMaterial({
      color: 0x122647, emissive: 0x2255aa, emissiveIntensity: 0.9, roughness: 0.3,
    }));
    board.scale.set(1.8, 1.0, 0.1);
    board.position.set(-8.9, 2.3, zc);
    g.add(board);
  }

  _decorateSegment(seg, zone, zoneIdx, zc) {
    const rand = this._seedRandom(Math.floor(seg.zStart * 13) + zoneIdx * 977 + 1);
    const g = seg.group;

    if (zone.id === 'tunnel') {
      // Стены и арки тоннеля
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x1c2030, roughness: 0.85, metalness: 0.2 });
      for (const x of [-9.4, 9.4]) {
        const wall = new THREE.Mesh(this.deco.buildingGeo, wallMat);
        wall.scale.set(1.2, 7, this.segLen);
        wall.position.set(x, 3.2, zc);
        wall.receiveShadow = true;
        g.add(wall);
      }
      // Арки
      for (let i = 0; i < 3; i++) {
        const arch = new THREE.Mesh(
          new THREE.TorusGeometry(6.2, 0.32, 8, 20, Math.PI),
          new THREE.MeshStandardMaterial({ color: 0x232840, metalness: 0.5, roughness: 0.5 })
        );
        arch.position.set(0, 0.4, seg.zStart + 4 + i * 8);
        g.add(arch);
        // Лампа под аркой
        const lamp = new THREE.Mesh(this.deco.lampHeadGeo, new THREE.MeshStandardMaterial({
          color: 0x2de2e6, emissive: 0x2de2e6, emissiveIntensity: 1.4,
        }));
        lamp.position.set(0, 6.2, seg.zStart + 4 + i * 8);
        g.add(lamp);
      }
    } else {
      // Здания/декорации с обеих сторон
      for (const side of [-1, 1]) {
        const baseX = side * (10.5 + rand() * 4);
        const count = 2 + Math.floor(rand() * 2);
        for (let i = 0; i < count; i++) {
          const z = seg.zStart + 2 + rand() * (this.segLen - 4);
          this._addZoneProp(g, zone, zoneIdx, baseX + side * rand() * 3, z, rand);
        }
        // Фонарные столбы
        if (rand() < 0.75) {
          this._addLamp(g, side * 8.6, seg.zStart + 3 + rand() * 16, zone.neonColors);
        }
      }
    }
  }

  _addZoneProp(g, zone, zoneIdx, x, z, rand) {
    const colorIdx = Math.floor(rand() * zone.buildingColors.length);
    const color = zone.buildingColors[colorIdx];
    const neon = zone.neonColors[Math.floor(rand() * zone.neonColors.length)];

    if (zone.id === 'city') {
      // Высотные здания с неоновыми вывесками
      const h = 7 + rand() * 16;
      const w = 3.5 + rand() * 3;
      const b = new THREE.Mesh(this.deco.buildingGeo, new THREE.MeshStandardMaterial({
        color, roughness: 0.75, metalness: 0.25,
      }));
      b.scale.set(w, h, 3.5 + rand() * 2.5);
      b.position.set(x, h / 2, z);
      b.castShadow = true;
      b.receiveShadow = true;
      g.add(b);
      // Неоновая вывеска
      const sign = new THREE.Mesh(this.deco.neonGeo, new THREE.MeshStandardMaterial({
        color: neon, emissive: neon, emissiveIntensity: 1.1, roughness: 0.3,
      }));
      const sw = 1 + rand() * 1.6;
      sign.scale.set(sw, 0.32, 0.1);
      sign.position.set(x + (x > 0 ? -w / 2 - 0.08 : w / 2 + 0.08), 2.2 + rand() * (h - 3), z);
      g.add(sign);
      // Окна (несколько светящихся полос)
      const winMat = new THREE.MeshStandardMaterial({
        color: 0x122647, emissive: 0x2255aa, emissiveIntensity: 0.55, roughness: 0.4,
      });
      for (let k = 0; k < 3; k++) {
        const win = new THREE.Mesh(this.deco.windowGeo, winMat);
        win.scale.set(w * 0.75, 0.5, 1);
        win.position.set(x + (x > 0 ? -w / 2 - 0.06 : w / 2 + 0.06), 2 + k * 2.1 + rand(), z + (rand() - 0.5) * 1.6);
        g.add(win);
      }
    } else if (zone.id === 'industrial') {
      const kind = rand();
      if (kind < 0.4) {
        // Силосная башня
        const h = 5 + rand() * 6;
        const silo = new THREE.Mesh(this.deco.cylGeo, new THREE.MeshStandardMaterial({
          color, roughness: 0.7, metalness: 0.4,
        }));
        silo.scale.set(1.6 + rand(), h / 2, 1.6 + rand());
        silo.position.set(x, h / 2, z);
        silo.castShadow = true;
        silo.receiveShadow = true;
        g.add(silo);
      } else if (kind < 0.75) {
        // Склад / цех
        const h = 3.5 + rand() * 3;
        const b = new THREE.Mesh(this.deco.buildingGeo, new THREE.MeshStandardMaterial({
          color, roughness: 0.85, metalness: 0.15,
        }));
        b.scale.set(4 + rand() * 3, h, 5 + rand() * 3);
        b.position.set(x, h / 2, z);
        b.castShadow = true;
        b.receiveShadow = true;
        g.add(b);
        // Труба
        const chimney = new THREE.Mesh(this.deco.cylGeo, new THREE.MeshStandardMaterial({
          color: 0x3c2f3e, roughness: 0.8, metalness: 0.3,
        }));
        chimney.scale.set(0.5, 3.2, 0.5);
        chimney.position.set(x + 1.2, h + 2.6, z);
        chimney.castShadow = true;
        g.add(chimney);
      } else {
        // Штабель контейнеров (декоративный, сбоку)
        const containerColors = [0xb3541e, 0x2c6e49, 0x4a4a8a, 0x8a2c2c];
        for (let k = 0; k < 2; k++) {
          const c = new THREE.Mesh(this.deco.buildingGeo, new THREE.MeshStandardMaterial({
            color: containerColors[Math.floor(rand() * containerColors.length)],
            roughness: 0.65, metalness: 0.35,
          }));
          c.scale.set(2.4, 1.25, 3.2);
          c.position.set(x, 0.63 + k * 1.3, z);
          c.castShadow = true;
          g.add(c);
        }
      }
      // Оранжевый предупреждающий свет
      const warn = new THREE.Mesh(this.deco.lampHeadGeo, new THREE.MeshStandardMaterial({
        color: 0xff9e00, emissive: 0xff9e00, emissiveIntensity: 1.3,
      }));
      warn.position.set(x * 0.92, 2.6 + rand() * 2, z);
      g.add(warn);
    } else {
      // residential — дома с крышами
      const h = 2.6 + rand() * 2.4;
      const house = new THREE.Mesh(this.deco.buildingGeo, new THREE.MeshStandardMaterial({
        color, roughness: 0.8, metalness: 0.1,
      }));
      house.scale.set(3 + rand() * 1.6, h, 3 + rand() * 1.6);
      house.position.set(x, h / 2, z);
      house.castShadow = true;
      house.receiveShadow = true;
      g.add(house);

      const roof = new THREE.Mesh(this.deco.houseRoofGeo, new THREE.MeshStandardMaterial({
        color: 0x7c3a5a, roughness: 0.75,
      }));
      roof.scale.set(2.4, 1.1, 2.4);
      roof.rotation.y = Math.PI / 4;
      roof.position.set(x, h + 0.55, z);
      roof.castShadow = true;
      g.add(roof);

      // Тёплые окна
      const winMat = new THREE.MeshStandardMaterial({
        color: 0xffd9a0, emissive: 0xffb347, emissiveIntensity: 0.85, roughness: 0.5,
      });
      const win = new THREE.Mesh(this.deco.windowGeo, winMat);
      win.scale.set(1.4, 1.0, 1);
      win.position.set(x + (x > 0 ? -1.6 : 1.6), 1.4, z);
      g.add(win);

      // Дерево
      if (rand() < 0.6) this._addTree(g, x + (x > 0 ? -2.8 : 2.8), z + (rand() - 0.5) * 3, rand);
    }
  }

  _addTree(g, x, z, rand) {
    const trunk = new THREE.Mesh(this.deco.treeTrunkGeo, new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 }));
    trunk.scale.set(1, 1.1, 1);
    trunk.position.set(x, 0.55, z);
    trunk.castShadow = true;
    g.add(trunk);
    const top = new THREE.Mesh(this.deco.treeTopGeo, new THREE.MeshStandardMaterial({
      color: 0x2e7d4f, roughness: 0.85,
    }));
    top.scale.setScalar(0.85 + rand() * 0.4);
    top.position.set(x, 1.85, z);
    top.castShadow = true;
    g.add(top);
  }

  _addLamp(g, x, z, neonColors) {
    const pole = new THREE.Mesh(this.deco.lampPoleGeo, new THREE.MeshStandardMaterial({
      color: 0x4a5068, metalness: 0.55, roughness: 0.4,
    }));
    pole.scale.set(1, 3.1, 1);
    pole.position.set(x, 1.55, z);
    pole.castShadow = true;
    g.add(pole);
    const head = new THREE.Mesh(this.deco.lampHeadGeo, new THREE.MeshStandardMaterial({
      color: 0xffe98a, emissive: 0xffd54a, emissiveIntensity: 1.25,
    }));
    head.position.set(x, 3.15, z);
    g.add(head);
    // Неоновый акцент на стойке
    const accent = new THREE.Mesh(this.deco.neonGeo, new THREE.MeshStandardMaterial({
      color: neonColors[0], emissive: neonColors[0], emissiveIntensity: 0.9,
    }));
    accent.scale.set(0.12, 0.5, 0.12);
    accent.position.set(x, 2.2, z);
    g.add(accent);
  }

  // ================= Игровое наполнение сегмента =================

  _buildSegmentGameplay(seg) {
    const rand = this._seedRandom(Math.floor(seg.zStart * 7) + 42);
    const lanes = GAME_CONFIG.lanes.positions;
    const difficulty = Math.min(1, seg.zStart / 2500);

    // 1) Длинные препятствия: 0-2, в разных полосах
    const longCount = rand() < 0.55 + difficulty * 0.3 ? (rand() < 0.25 + difficulty * 0.45 ? 2 : 1) : 0;
    const usedLanes = [];
    for (let i = 0; i < longCount; i++) {
      let laneIdx = Math.floor(rand() * 3);
      let attempts = 0;
      while (usedLanes.includes(laneIdx) && attempts < 5) {
        laneIdx = Math.floor(rand() * 3);
        attempts++;
      }
      if (usedLanes.includes(laneIdx)) continue;
      usedLanes.push(laneIdx);
      const x = lanes[laneIdx];
      const kind = rand();

      if (kind < 0.45) {
        // Стоящий поезд
        const len = 12 + rand() * 8;
        const mesh = buildTrain(len, 0x3550a0, 0x2de2e6);
        mesh.position.set(x, 0, seg.zStart + len / 2 + 1);
        seg.group.add(mesh);
        seg.obstacles.push({
          box: { minX: x - 1.15, maxX: x + 1.15, minY: 0, maxY: 3.4, minZ: seg.zStart + 1, maxZ: seg.zStart + len + 1 },
          pass: 'none',
        });
      } else if (kind < 0.8) {
        // Контейнер
        const len = 7 + rand() * 5;
        const colors = [0xb3541e, 0x2c6e49, 0x4a4a8a, 0x8a2c2c];
        const mesh = buildContainer(len, colors[Math.floor(rand() * colors.length)]);
        mesh.position.set(x, 0, seg.zStart + len / 2 + 2);
        seg.group.add(mesh);
        seg.obstacles.push({
          box: { minX: x - 1.18, maxX: x + 1.18, minY: 0, maxY: 2.5, minZ: seg.zStart + 2, maxZ: seg.zStart + len + 2 },
          pass: 'none',
        });
      } else {
        // Тоннельная конструкция в полосе (часть рамы)
        const mesh = buildTunnelGate();
        mesh.position.set(x, 0, seg.zStart + 8);
        mesh.scale.set(0.42, 1, 1);
        seg.group.add(mesh);
        seg.obstacles.push({
          box: { minX: x - 1.4, maxX: x + 1.4, minY: 0, maxY: 4.4, minZ: seg.zStart + 7.4, maxZ: seg.zStart + 8.6 },
          pass: 'none',
        });
      }
    }

    // 2) Короткие препятствия — только в свободных полосах, всегда проходимы с места
    const freeLanes = [0, 1, 2].filter((l) => !usedLanes.includes(l));
    for (const laneIdx of freeLanes) {
      const x = lanes[laneIdx];
      const shortCount = rand() < 0.35 + difficulty * 0.35 ? 2 : 1;
      // Один тип прохода на полосу (без «прыжок+подкат» подряд)
      const type = rand() < 0.5 ? 'jump' : 'roll';
      const rowOffsets = [4.5, 14.5, 19.5];
      // выбираем позиции с разнесением
      const positions = [];
      for (let i = 0; i < shortCount; i++) {
        const off = rowOffsets[Math.floor(rand() * rowOffsets.length)];
        if (positions.every((p) => Math.abs(p - off) > 7)) positions.push(off);
      }
      for (const off of positions) {
        const z = seg.zStart + off;
        let mesh;
        if (type === 'jump') {
          mesh = rand() < 0.5 ? buildRailBarrier() : buildLowObstacle();
          seg.obstacles.push({
            box: { minX: x - 1.2, maxX: x + 1.2, minY: 0, maxY: 1.15, minZ: z - 0.6, maxZ: z + 0.6 },
            pass: 'jump',
          });
        } else {
          mesh = buildHighBar();
          seg.obstacles.push({
            box: { minX: x - 1.25, maxX: x + 1.25, minY: 1.28, maxY: 2.6, minZ: z - 0.3, maxZ: z + 0.3 },
            pass: 'roll',
          });
        }
        mesh.position.set(x, 0, z);
        seg.group.add(mesh);
      }
    }

    // 3) Движущийся поезд (отдельная динамика, занимает одну из свободных полос)
    if (rand() < 0.12 + difficulty * 0.18 && freeLanes.length > 0) {
      const laneIdx = freeLanes[Math.floor(rand() * freeLanes.length)];
      const x = lanes[laneIdx];
      const len = 10 + rand() * 6;
      const mesh = buildTrain(len, 0x8a2c4a, 0xff5d8f);
      mesh.position.set(x, 0, seg.zStart + 2);
      seg.group.add(mesh);
      const mover = {
        mesh,
        speed: 5 + rand() * 4,
        length: len,
        laneX: x,
        active: true,
        segRef: seg,
      };
      seg.moving.push(mover);
      this.activeMoving.push(mover);
    }

    // 4) Монеты: линия или арка
    const coinLaneIdx = Math.floor(rand() * 3);
    const cx = lanes[coinLaneIdx];
    const pattern = rand();
    if (pattern < 0.5) {
      // Прямая линия из 5-7 монет
      const n = 5 + Math.floor(rand() * 3);
      const startZ = seg.zStart + 3 + rand() * 8;
      for (let i = 0; i < n; i++) {
        this._addCoin(seg, cx, 1.1, startZ + i * 1.35);
      }
    } else if (pattern < 0.8) {
      // Арка из монет (над прыжком)
      const startZ = seg.zStart + 3 + rand() * 8;
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const y = 1.1 + Math.sin(t * Math.PI) * 1.9;
        this._addCoin(seg, cx, y, startZ + i * 1.2);
      }
    } else {
      // Две линии по бокам
      const startZ = seg.zStart + 3 + rand() * 8;
      for (let i = 0; i < 5; i++) {
        this._addCoin(seg, lanes[0], 1.1, startZ + i * 1.4);
        this._addCoin(seg, lanes[2], 1.1, startZ + i * 1.4);
      }
    }

    // 5) Бонус (редко)
    if (rand() < 0.13) {
      const types = ['magnet', 'jetpack', 'sneakers', 'multiplier'];
      const type = types[Math.floor(rand() * types.length)];
      const laneIdx = Math.floor(rand() * 3);
      const mesh = buildPowerup(type);
      const z = seg.zStart + 5 + rand() * 12;
      mesh.position.set(lanes[laneIdx], 1.45, z);
      seg.group.add(mesh);
      seg.powerups.push({ mesh, type, pos: mesh.position, collected: false, phase: rand() * Math.PI * 2 });
    }
  }

  _addCoin(seg, x, y, z) {
    const mesh = this.coinPool.acquire();
    mesh.position.set(x, y, z);
    seg.group.add(mesh);
    const coin = { mesh, collected: false, value: COIN_VALUE, seg };
    seg.coins.push(coin);
  }

  // ================= Обновление мира =================

  update(dt, playerZ, playerX, speed) {
    // Генерация новых сегментов
    while (this.lastSegmentEndZ < playerZ + GAME_CONFIG.world.visibleSegments * this.segLen) {
      this._spawnSegment();
    }

    // Удаление сегментов позади
    while (this.segments.length > 0 && this.segments[0].zEnd < playerZ - GAME_CONFIG.world.recycleBehindZ) {
      const seg = this.segments.shift();
      this._disposeSegment(seg);
    }

    // Движущиеся поезда
    for (let i = this.activeMoving.length - 1; i >= 0; i--) {
      const m = this.activeMoving[i];
      if (!m.active) {
        this.activeMoving.splice(i, 1);
        continue;
      }
      m.mesh.position.z += m.speed * dt;
      // Обновляем AABB движущегося поезда
      const seg = m.segRef;
      const z0 = m.mesh.position.z - m.length / 2;
      const z1 = m.mesh.position.z + m.length / 2;
      if (!m.obstacleRef) {
        m.obstacleRef = {
          box: { minX: m.laneX - 1.15, maxX: m.laneX + 1.15, minY: 0, maxY: 3.4, minZ: z0, maxZ: z1 },
          pass: 'none',
          movingRef: m,
        };
        seg.obstacles.push(m.obstacleRef);
      } else {
        m.obstacleRef.box.minZ = z0;
        m.obstacleRef.box.maxZ = z1;
      }
    }

    // Вращение монет и анимация бонусов
    const time = performance.now() / 1000;
    for (const seg of this.segments) {
      for (const coin of seg.coins) {
        if (!coin.collected) {
          coin.mesh.rotation.y = time * 3.2;
        }
      }
      for (const pu of seg.powerups) {
        if (!pu.collected) {
          pu.mesh.rotation.y = time * 1.8;
          pu.mesh.position.y = 1.45 + Math.sin(time * 2 + pu.phase) * 0.18;
          if (pu.mesh.userData.flame) {
            pu.mesh.userData.flame.scale.y = 0.8 + Math.sin(time * 12) * 0.25;
          }
        }
      }
    }

    // Звёзды плывут вместе с игроком (параллакс)
    if (this.stars) {
      this.stars.position.z = playerZ * 0.35;
    }
  }

  /** Получить препятствия рядом с игроком для проверки коллизий. */
  getNearbyObstacles(playerZ) {
    const result = [];
    for (const seg of this.segments) {
      if (seg.zEnd < playerZ - 3 || seg.zStart > playerZ + 3.5) continue;
      for (const ob of seg.obstacles) {
        if (ob.box.maxZ < playerZ - 3 || ob.box.minZ > playerZ + 3.5) continue;
        result.push(ob);
      }
    }
    return result;
  }

  /** Сбор монет (с учётом магнита). Возвращает количество собранных. */
  collectCoins(playerPos, magnetRadius = 0) {
    let count = 0;
    const time = performance.now() / 1000;
    for (const seg of this.segments) {
      if (seg.zEnd < playerPos.z - 12 || seg.zStart > playerPos.z + 12) continue;
      for (const coin of seg.coins) {
        if (coin.collected) continue;
        const dx = coin.mesh.position.x - playerPos.x;
        const dy = coin.mesh.position.y - (playerPos.y + 1);
        const dz = coin.mesh.position.z - playerPos.z;
        const distSq = dx * dx + dy * dy + dz * dz;

        if (magnetRadius > 0 && distSq < magnetRadius * magnetRadius) {
          // Притяжение магнитом
          const pull = Math.min(1, 14 / Math.sqrt(distSq + 0.01)) * 0.16;
          coin.mesh.position.x += (playerPos.x - coin.mesh.position.x) * pull;
          coin.mesh.position.y += (playerPos.y + 1 - coin.mesh.position.y) * pull;
          coin.mesh.position.z += (playerPos.z - coin.mesh.position.z) * pull;
        }

        const collectRadius = 1.15;
        if (distSq < collectRadius * collectRadius) {
          coin.collected = true;
          coin.mesh.visible = false;
          count++;
        }
      }
    }
    return count;
  }

  /** Проверить подбор бонуса. Возвращает тип или null. */
  collectPowerups(playerPos) {
    for (const seg of this.segments) {
      if (seg.zEnd < playerPos.z - 8 || seg.zStart > playerPos.z + 8) continue;
      for (const pu of seg.powerups) {
        if (pu.collected) continue;
        const dx = pu.mesh.position.x - playerPos.x;
        const dy = pu.mesh.position.y - (playerPos.y + 1);
        const dz = pu.mesh.position.z - playerPos.z;
        if (dx * dx + dy * dy + dz * dz < 1.7 * 1.7) {
          pu.collected = true;
          pu.mesh.visible = false;
          return pu.type;
        }
      }
    }
    return null;
  }

  _disposeSegment(seg) {
    // Монеты возвращаем в пул
    for (const coin of seg.coins) {
      seg.group.remove(coin.mesh);
      this.coinPool.release(coin.mesh);
    }
    for (const m of seg.moving) {
      m.active = false;
    }
    this.root.remove(seg.group);
    // Удаляем только уникальные геометрии (арки тоннеля создаются динамически)
    seg.group.traverse((obj) => {
      if (obj.geometry && obj.geometry.dispose && obj.geometry.userData?.dynamic) {
        obj.geometry.dispose();
      }
    });
    seg.coins.length = 0;
    seg.obstacles.length = 0;
    seg.powerups.length = 0;
    seg.moving.length = 0;
  }

  /** Полный сброс мира (новый забег). */
  reset() {
    for (const seg of this.segments) {
      this._disposeSegment(seg);
    }
    this.segments.length = 0;
    this.activeMoving.length = 0;
    this.activeCoins.length = 0;
    this.activePowerups.length = 0;
    this.lastSegmentEndZ = 0;
    this._zoneOffset = 0;
    // Стартовые сегменты (станция-старт)
    for (let i = 0; i < GAME_CONFIG.world.visibleSegments; i++) {
      this._spawnSegment();
    }
  }

  /** Задать смещение зон (используется при возрождении/новом забеге). */
  setZoneOffset(dist) {
    this._zoneOffset = dist;
  }

  /** Текущая зона для окружения (туман/свет) по дистанции. */
  getCurrentZone(distance) {
    return ZONES[this._zoneForZ(distance)];
  }
}
