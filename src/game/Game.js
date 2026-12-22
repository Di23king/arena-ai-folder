import * as THREE from 'three';
import { GAME_CONFIG, getUpgradeDuration, getUpgradeValue } from '../config/gameConfig.js';
import { World } from './world/World.js';
import { ZONES } from './world/ZoneThemes.js';
import { Player } from './entities/Player.js';
import { Inspector } from './entities/Inspector.js';

/**
 * Главный игровой цикл и машина состояний.
 * Состояния: 'menu' | 'playing' | 'paused' | 'gameover'
 * (внутри 'playing' может быть режим преследования инспектором).
 */
export class Game {
  constructor({ canvas, saveManager, audio, sdk, missions }) {
    this.canvas = canvas;
    this.save = saveManager;
    this.audio = audio;
    this.sdk = sdk;
    this.missions = missions;

    // Слушатели событий UI
    this._listeners = new Map();

    this.state = 'menu';
    this.speed = 0;
    this.distance = 0;
    this.score = 0;
    this.runCoins = 0;
    this.runStats = { jumps: 0, magnetsUsed: 0, jetpacksUsed: 0, boardsUsed: 0 };

    // Преследование
    this.chaseActive = false;

    // Статистика для HUD
    this._hudAccumulator = 0;
  }

  on(event, fn) {
    if (!this._listeners.has(event)) this._listeners.set(event, new Set());
    this._listeners.get(event).add(fn);
  }

  emit(event, payload) {
    const set = this._listeners.get(event);
    if (set) set.forEach((fn) => fn(payload));
  }

  // ================= Инициализация сцены =================

  init() {
    const w = window.innerWidth;
    const h = window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1026);
    this.scene.fog = new THREE.FogExp2(0x0d1330, GAME_CONFIG.world.fogDensity);

    // Камера
    this.camera = new THREE.PerspectiveCamera(GAME_CONFIG.camera.fov, w / h, 0.1, 260);
    this.camera.position.set(0, 5, -8);

    // Освещение (ограниченное количество — ТЗ раздел 16)
    this.hemi = new THREE.HemisphereLight(0x8899ff, 0x1a2040, 0.55);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffffff, 1.15);
    this.sun.position.set(6, 18, -6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 60;
    const s = 18;
    this.sun.shadow.camera.left = -s;
    this.sun.shadow.camera.right = s;
    this.sun.shadow.camera.top = s;
    this.sun.shadow.camera.bottom = -s;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.playerLight = new THREE.PointLight(0x2de2e6, 14, 18, 2);
    this.scene.add(this.playerLight);

    // Сущности
    this.world = new World(this.scene);
    this.player = new Player(this.scene);
    this.player.setCharacter(this.save.data.selectedCharacter);
    this.player.setBoardDesign(this.save.data.selectedBoard);
    this.player.setUpgradeLevels(this.save.data.upgrades);
    this.inspector = new Inspector(this.scene);

    // Текущая зона (для плавных переходов)
    this._currentZone = new THREE.Color(ZONES[0].sky);
    this._currentFog = new THREE.Color(ZONES[0].fog);
    this._currentFogDensity = ZONES[0].fogDensity;
    this._currentAmbient = new THREE.Color(ZONES[0].ambient);

    // Камера в меню — медленный облёт
    this._menuAngle = 0;

    // Стейт экрана меню
    this._setState('menu');
  }

  resize(w, h) {
    if (!this.renderer) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  setQuality(quality) {
    // Управляется PerformanceManager из main.js; здесь — тени по запросу
    if (quality === 'low') {
      this.renderer.shadowMap.enabled = false;
    } else {
      this.renderer.shadowMap.enabled = true;
    }
    this.hemi.intensity = quality === 'low' ? 0.7 : 0.55;
    this.playerLight.visible = quality !== 'low';
  }

  _setState(state) {
    this.state = state;
    this.emit('state', state);
  }

  // ================= Запуск забега =================

  startRun() {
    this.world.reset();
    this.player.reset();
    this.player.setCharacter(this.save.data.selectedCharacter);
    this.player.setBoardDesign(this.save.data.selectedBoard);
    this.player.setUpgradeLevels(this.save.data.upgrades);
    this.inspector.reset();

    this.speed = GAME_CONFIG.speed.start;
    this.distance = 0;
    this.score = 0;
    this.runCoins = 0;
    this.runStats = { jumps: 0, magnetsUsed: 0, jetpacksUsed: 0, boardsUsed: 0 };
    this.chaseActive = false;

    this._setState('playing');
    this.sdk.gameplayStart();
    this.audio.startMusic();
    this.audio.startRunSteps();
    this.emit('runStart');
  }

  pause() {
    if (this.state !== 'playing') return;
    this._setState('paused');
    this.audio.pauseAll();
    this.sdk.gameplayStop();
    this.emit('state', 'paused');
  }

  resume() {
    if (this.state !== 'paused') return;
    this._setState('playing');
    this.audio.startMusic();
    this.sdk.gameplayStart();
  }

  quitToMenu() {
    this._setState('menu');
    this.audio.stopRunSteps();
    this.audio.stopMusic();
    this.inspector.reset();
    this.sdk.gameplayStop();
  }

  restart() {
    this.startRun();
  }

  // ================= Управление игроком =================

  moveLeft() {
    if (this.state === 'playing') this.player.moveLeft();
  }

  moveRight() {
    if (this.state === 'playing') this.player.moveRight();
  }

  jump() {
    if (this.state !== 'playing') return;
    if (this.player.jump()) {
      this.runStats.jumps++;
      this.audio.sfxJump();
    }
  }

  roll() {
    if (this.state !== 'playing') return;
    if (this.player.roll()) {
      this.audio.sfxRoll();
    }
  }

  /** Активация доски (клавиша E / двойное нажатие). */
  activateBoard() {
    if (this.state !== 'playing') return;
    if (this.player.boardActive) return;
    if (this.save.data.boardCharges <= 0) {
      this.emit('toast', { text: 'Заряды доски закончились', kind: 'bad' });
      this.audio.sfxError();
      return;
    }
    this.save.data.boardCharges--;
    this.save.save();
    this.player.activateBoard();
    this.runStats.boardsUsed++;
    this.audio.sfxBoard();
    this.emit('toast', { text: 'Доска активирована!', kind: 'good' });
    this._pushHud(true);
  }

  // ================= Игровой цикл =================

  update(dt) {
    if (this.state === 'menu') {
      this._updateMenu(dt);
      return;
    }
    if (this.state !== 'playing') return;

    const player = this.player;

    // Ускорение
    this.speed = Math.min(
      GAME_CONFIG.speed.max,
      this.speed + GAME_CONFIG.speed.acceleration * dt + GAME_CONFIG.speed.perMeter * (this.speed * dt)
    );

    // Позиция и анимации
    const prevState = player.state;
    player.update(dt, this.speed);
    if (prevState !== 'hit' && player.state === 'hit') {
      // столкновение только что произошло — обрабатывается в _checkCollisions
    }

    // Дистанция и очки
    const meters = this.speed * dt;
    this.distance += meters;
    const mult = player.getMultiplier();
    this.score += meters * GAME_CONFIG.score.perMeter * mult;

    // Обновление мира
    this.world.update(dt, player.z, player.x, this.speed);

    // Коллизии
    this._checkCollisions();

    // Сбор монет
    const collected = this.world.collectCoins(player.getCollectPos(), player.getMagnetRadius());
    if (collected > 0) {
      this.runCoins += collected;
      this.score += collected * GAME_CONFIG.score.coinValue * mult;
      this.audio.sfxCoin();
    }

    // Сбор бонусов
    const pu = this.world.collectPowerups(player.getCollectPos());
    if (pu) {
      const before = { ...player.activePowerups };
      player.applyPowerup(pu);
      if (pu === 'magnet' && before.magnet <= 0) this.runStats.magnetsUsed++;
      if (pu === 'jetpack' && before.jetpack <= 0) {
        this.runStats.jetpacksUsed++;
        this.audio.sfxJetpack();
      } else {
        this.audio.sfxPowerup();
      }
      this.emit('powerup', pu);
    }

    // Инспектор
    if (this.chaseActive) {
      const res = this.inspector.update(dt, player.x, player.z, this.speed);
      if (res === 'caught') {
        this._endRun();
        return;
      } else if (res === 'escaped') {
        this.chaseActive = false;
        this.emit('toast', { text: 'Инспектор отстал!', kind: 'good' });
      }
    }

    // Камера
    this._updateCamera(dt);

    // Окружение (плавные переходы зон)
    this._updateAtmosphere(dt);

    // Звук шагов
    this.audio.updateRunSteps(this.speed, player.onGround, player.rolling);

    // HUD (4 раза в секунду достаточно + мгновенно при событиях)
    this._hudAccumulator += dt;
    if (this._hudAccumulator > 0.1) {
      this._hudAccumulator = 0;
      this._pushHud();
    }
  }

  _checkCollisions() {
    const player = this.player;
    if (player.isInvincible()) return;
    const aabb = player.getAABB();
    const obstacles = this.world.getNearbyObstacles(player.z);

    for (const ob of obstacles) {
      const b = ob.box;
      const overlap =
        aabb.maxX > b.minX && aabb.minX < b.maxX &&
        aabb.maxY > b.minY && aabb.minY < b.maxY &&
        aabb.maxZ > b.minZ && aabb.minZ < b.maxZ;
      if (!overlap) continue;

      const hitResult = player.hit();
      if (hitResult === 'board') {
        this.audio.sfxBoardBreak();
        this.emit('toast', { text: 'Доска разбилась!', kind: 'bad' });
        this._shakeCamera(0.35);
      } else if (hitResult === 'hit') {
        this.audio.sfxCollision();
        this._shakeCamera(0.8);
        if (this.chaseActive) {
          // Уже преследуют — пойман
          this.inspector.startChase(player.z - 0.2, this.speed);
          this._endRun();
          return;
        }
        // Начинается преследование
        this.chaseActive = true;
        this.inspector.startChase(player.z, this.speed);
        this.emit('chase', true);
        this.emit('toast', { text: 'Инспектор в погоне! Спасайся!', kind: 'bad' });
      }
      break;
    }
  }

  _updateCamera(dt) {
    const cfg = GAME_CONFIG.camera;
    const player = this.player;

    if (this.state === 'menu') {
      // Медленный облёт персонажа
      this._menuAngle += dt * 0.22;
      const r = 7.2;
      const cx = Math.sin(this._menuAngle) * r * 0.55;
      const cz = player.z - 6.5 - Math.cos(this._menuAngle) * 2.2;
      this.camera.position.lerp(new THREE.Vector3(cx, 3.2 + Math.sin(this._menuAngle * 0.6) * 0.8, cz), 0.045);
      this.camera.lookAt(player.x, 1.4, player.z + 1.5);
      return;
    }

    const targetY = cfg.height + player.y * 0.55 + (player.activePowerups.jetpack > 0 ? 1.6 : 0);
    const targetPos = new THREE.Vector3(
      player.x * 0.72,
      targetY,
      player.z - cfg.behind
    );
    this.camera.position.lerp(targetPos, 1 - Math.exp(-cfg.followLerp * dt));
    this.camera.lookAt(player.x * 0.85, player.y + cfg.lookAtHeight, player.z + 6);

    // Тряска камеры
    if (this._shake > 0) {
      this._shake = Math.max(0, this._shake - dt * 2.2);
      const s = this._shake * 0.35;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
    }

    // Свет следует за игроком
    this.sun.position.set(player.x + 6, 18, player.z - 6);
    this.sun.target.position.set(player.x, 0, player.z + 8);
    this.playerLight.position.set(player.x, player.y + 3, player.z + 1);
  }

  _shakeCamera(amount) {
    this._shake = Math.max(this._shake || 0, amount);
  }

  _updateAtmosphere(dt) {
    const zone = this.world.getCurrentZone(this.distance);
    const k = 1 - Math.exp(-1.2 * dt);

    if (!this._tmpColorA) {
      this._tmpColorA = new THREE.Color();
      this._tmpColorB = new THREE.Color();
      this._tmpColorC = new THREE.Color();
    }
    this._currentZone.lerp(this._tmpColorA.setHex(zone.sky), k);
    this._currentFog.lerp(this._tmpColorB.setHex(zone.fog), k);
    this._currentFogDensity += (zone.fogDensity - this._currentFogDensity) * k;
    this._currentAmbient.lerp(this._tmpColorC.setHex(zone.ambient), k);

    this.scene.background.copy(this._currentZone);
    this.scene.fog.color.copy(this._currentFog);
    this.scene.fog.density = this._currentFogDensity;
    this.hemi.color.copy(this._currentAmbient);
    this.hemi.intensity += (zone.hemiIntensity - this.hemi.intensity) * k;
    this.sun.intensity += ((zone.id === 'tunnel' ? 0.35 : 1.15) - this.sun.intensity) * k;

    // Звёзды скрываем в тоннеле
    if (this.world.stars) {
      const targetOpacity = zone.id === 'tunnel' ? 0 : 0.55;
      this.world.stars.material.opacity += (targetOpacity - this.world.stars.material.opacity) * k;
    }
  }

  _updateMenu(dt) {
    // В меню мир стоит на месте, персонаж idle
    this.player.update(dt, 0);
    this.player.state = 'idle';
    if (this.player.animator) {
      this.player.animator.setState('idle');
      this.player.animator.update(dt, 0);
    }
    this.world.update(dt, 0, 0, 0);
    this._updateCamera(dt);
    this._updateAtmosphere(dt);
  }

  _pushHud(force = false) {
    const p = this.player;
    this.emit('hud', {
      distance: Math.floor(this.distance),
      score: Math.floor(this.score),
      coins: this.runCoins,
      multiplier: p.getMultiplier(),
      powerups: { ...p.activePowerups },
      boardActive: p.boardActive,
      charges: this.save.data.boardCharges,
      chase: this.chaseActive,
    });
  }

  // ================= Конец забега =================

  _endRun() {
    if (this.state === 'gameover') return;
    this._setState('gameover');
    this.audio.stopRunSteps();
    this.audio.stopMusic();
    this.sdk.gameplayStop();

    const distance = Math.floor(this.distance);
    const score = Math.floor(this.score);
    const bonusCoins = Math.floor(distance / 20); // награда за завершение забега
    const coinsEarned = this.runCoins + bonusCoins;

    // Сохранение прогресса
    this.save.addRunResult(distance, score, coinsEarned, this.runStats);

    // Прогресс заданий
    this.missions.update({
      coins: this.runCoins,
      distance,
      useMagnet: this.runStats.magnetsUsed,
      useJetpack: this.runStats.jetpacksUsed,
      jumps: this.runStats.jumps,
      useBoard: this.runStats.boardsUsed,
    });

    // Таблицы лидеров (Яндекс Игры)
    this.sdk.submitScore('distance', distance);
    this.sdk.submitScore('score', score);

    // Проверка разблокировок по дистанции
    const newUnlocks = this.save.checkDistanceUnlocks();
    for (const ch of newUnlocks) {
      this.emit('toast', { text: `Новый персонаж: ${ch.name}!`, kind: 'good' });
    }

    this.emit('gameover', {
      distance,
      score,
      coinsEarned,
      runCoins: this.runCoins,
      bonusCoins,
      bestDistance: this.save.data.bestDistance,
      bestScore: this.save.data.bestScore,
      newUnlocks,
    });
  }

  // ================= Возрождение за рекламу =================

  async revive() {
    if (this.state !== 'gameover') return false;

    this.emit('toast', { text: 'Загрузка рекламы…', kind: '' });
    const ok = await this.sdk.showRewarded();

    if (!ok) {
      this.emit('toast', { text: 'Реклама недоступна, попробуйте позже', kind: 'bad' });
      this.audio.sfxError();
      return false;
    }

    if (!this.sdk.isYandex) {
      this.emit('toast', { text: 'Реклама симулирована (локальный режим)', kind: '' });
    }

    // Возрождение: короткая неуязвимость (ТЗ раздел 7)
    const savedZ = this.player.z;
    const savedLane = this.player.laneIndex;
    this.chaseActive = false;
    this.inspector.remove();
    this.player.reset();
    // Сохраняем позицию в мире — забег продолжается с места падения
    this.player.z = savedZ;
    this.player.laneIndex = savedLane;
    this.player.targetX = GAME_CONFIG.lanes.positions[savedLane];
    this.player.invincibleTimer = 2.5;
    this.speed = GAME_CONFIG.speed.start;
    this._setState('playing');
    this.audio.startMusic();
    this.sdk.gameplayStart();
    this.emit('revived');
    this.emit('toast', { text: 'Возрождение! Неуязвимость 2.5 с', kind: 'good' });
    return true;
  }

  /** Показ межстраничной рекламы при выходе в меню (не блокирует игру). */
  async showInterstitial() {
    await this.sdk.showFullscreen();
  }

  // ================= Утилиты состояния =================

  getCurrentZoneName() {
    return this.world.getCurrentZone(this.distance).name;
  }
}
