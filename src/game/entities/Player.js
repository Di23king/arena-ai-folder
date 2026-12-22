import * as THREE from 'three';
import { GAME_CONFIG } from '../../config/gameConfig.js';
import { buildCharacterModel, CharacterAnimator } from './CharacterFactory.js';
import { buildBoardModel } from './ObstacleFactory.js';

/**
 * Контроллер игрока (ТЗ раздел 3, 7, 8, 9):
 * - плавное перемещение по 3 полосам,
 * - прыжок и подкат с анимациями и коллизиями,
 * - бонусы (магнит, джетпак, суперкроссовки, множитель),
 * - доска: активация, защита от одного столкновения, разрушение.
 */
export class Player {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);

    // Физическое состояние
    this.laneIndex = 1;
    this.targetX = 0;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vy = 0;
    this.onGround = true;
    this.rolling = false;
    this.rollTimer = 0;
    this.jumpCount = 0;

    // Размеры коллизии
    this.halfWidth = 0.42;
    this.normalHeight = 1.75;
    this.rollHeight = 1.75 * GAME_CONFIG.player.rollHeightScale;

    // Состояния
    this.state = 'run'; // run | jump | roll | hit | board | idle
    this.alive = true;
    this.invincibleTimer = 0;

    // Бонусы
    this.activePowerups = {
      magnet: 0,
      jetpack: 0,
      sneakers: 0,
      multiplier: 0,
    };

    // Доска
    this.boardActive = false;
    this.boardMesh = null;

    // Модель персонажа
    this.characterId = null;
    this.model = null;
    this.animator = null;

    // Эффекты
    this._jetTrailTimer = 0;
  }

  /** Установить персонажа по id из конфига. */
  setCharacter(characterId) {
    if (this.characterId === characterId && this.model) return;
    if (this.model) {
      this.root.remove(this.model.group);
    }
    const def = GAME_CONFIG.characters.find((c) => c.id === characterId) || GAME_CONFIG.characters[0];
    this.characterId = def.id;
    this.model = buildCharacterModel({ color: def.color, accent: def.accent });
    this.animator = new CharacterAnimator(this.model);
    this.root.add(this.model.group);
    // Доска создаётся под ногами, скрыта до активации
    if (!this.boardMesh) {
      this.boardMesh = buildBoardModel({ color: def.accent, accent: def.color });
      this.boardMesh.visible = false;
      this.root.add(this.boardMesh);
    }
  }

  /** Установить дизайн доски. */
  setBoardDesign(boardId) {
    const def = GAME_CONFIG.boardDesigns.find((b) => b.id === boardId) || GAME_CONFIG.boardDesigns[0];
    if (this.boardMesh) {
      this.root.remove(this.boardMesh);
    }
    this.boardMesh = buildBoardModel({ color: def.color, accent: def.accent });
    this.boardMesh.visible = this.boardActive;
    this.root.add(this.boardMesh);
    this.boardDesignId = def.id;
  }

  reset() {
    this.laneIndex = 1;
    this.x = 0;
    this.targetX = 0;
    this.y = 0;
    this.z = 0;
    this.vy = 0;
    this.onGround = true;
    this.rolling = false;
    this.rollTimer = 0;
    this.state = 'run';
    this.alive = true;
    this.invincibleTimer = GAME_CONFIG.player.startInvincibleTime;
    this.activePowerups = { magnet: 0, jetpack: 0, sneakers: 0, multiplier: 0 };
    this.boardActive = false;
    if (this.boardMesh) this.boardMesh.visible = false;
    this.jumpCount = 0;
  }

  // ================= Управление =================

  moveLeft() {
    if (this.laneIndex > 0) {
      this.laneIndex--;
      this.targetX = GAME_CONFIG.lanes.positions[this.laneIndex];
    }
  }

  moveRight() {
    if (this.laneIndex < GAME_CONFIG.lanes.count - 1) {
      this.laneIndex++;
      this.targetX = GAME_CONFIG.lanes.positions[this.laneIndex];
    }
  }

  jump() {
    if (this.activePowerups.jetpack > 0) return;
    if (this.onGround) {
      const mult = this.activePowerups.sneakers > 0 ? GAME_CONFIG.powerups.superSneakers.jumpMultiplier : 1;
      this.vy = GAME_CONFIG.player.jumpVelocity * mult;
      this.onGround = false;
      this.rolling = false;
      this.rollTimer = 0;
      this.jumpCount++;
      this.state = 'jump';
      return true;
    }
    return false;
  }

  roll() {
    if (this.activePowerups.jetpack > 0) return false;
    if (!this.rolling) {
      this.rolling = true;
      this.rollTimer = GAME_CONFIG.player.rollDuration;
      // Быстрое падение при подкате в воздухе
      if (!this.onGround) {
        this.vy = Math.min(this.vy, -14);
      }
      this.state = 'roll';
      return true;
    }
    return false;
  }

  /** Активация доски (если заряды есть — проверяется снаружи). */
  activateBoard() {
    if (this.boardActive) return false;
    this.boardActive = true;
    if (this.boardMesh) {
      this.boardMesh.visible = true;
      this.boardMesh.position.y = 0.02;
    }
    this.state = 'board';
    return true;
  }

  /** Столкновение. Возвращает: 'board' (доска поглотила), 'hit' (столкновение), null (неуязвим). */
  hit() {
    if (this.invincibleTimer > 0) return null;
    if (this.boardActive) {
      this.boardActive = false;
      if (this.boardMesh) this.boardMesh.visible = false;
      this.invincibleTimer = GAME_CONFIG.boards.invincibleAfterHit;
      return 'board';
    }
    this.state = 'hit';
    return 'hit';
  }

  isInvincible() {
    return this.invincibleTimer > 0;
  }

  // ================= Обновление =================

  update(dt, speed) {
    const cfg = GAME_CONFIG;

    // Плавное перемещение между полосами
    const lerp = 1 - Math.exp(-cfg.lanes.switchLerp * dt);
    const prevX = this.x;
    this.x += (this.targetX - this.x) * lerp;
    const lateralSpeed = (this.x - prevX) / Math.max(dt, 0.0001);

    // Продвижение вперёд
    this.z += speed * dt;

    // Гравитация / полёт
    if (this.activePowerups.jetpack > 0) {
      // Плавный подъём на высоту полёта
      const targetY = cfg.powerups.jetpack.flyHeight;
      this.y += (targetY - this.y) * (1 - Math.exp(-3.2 * dt));
      this.vy = 0;
      this.onGround = false;
    } else {
      this.vy += cfg.player.gravity * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        if (!this.onGround && this.state === 'jump') {
          // приземление
          this.onGround = true;
        }
        this.y = 0;
        this.vy = 0;
        this.onGround = true;
      }
    }

    // Подкат: таймер
    if (this.rolling) {
      this.rollTimer -= dt;
      if (this.rollTimer <= 0 && this.onGround) {
        this.rolling = false;
      }
    }

    // Бонусные таймеры
    for (const key of Object.keys(this.activePowerups)) {
      if (this.activePowerups[key] > 0) {
        this.activePowerups[key] = Math.max(0, this.activePowerups[key] - dt);
      }
    }

    // Неуязвимость
    if (this.invincibleTimer > 0) {
      this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    }

    // Определение визуального состояния
    if (this.state !== 'hit') {
      if (this.boardActive) {
        this.state = 'board';
      } else if (this.rolling) {
        this.state = 'roll';
      } else if (!this.onGround || this.activePowerups.jetpack > 0) {
        this.state = 'jump';
      } else {
        this.state = 'run';
      }
    }

    // Синхронизация модели
    if (this.animator) {
      this.animator.setState(this.state);
      this.animator.update(dt, speed);
      // Наклон при смене полосы
      this.animator.setLean(THREE.MathUtils.clamp(-lateralSpeed * 0.045, -0.32, 0.32));
    }
    this.root.position.set(this.x, this.y, this.z);

    // Доска под ногами
    if (this.boardActive && this.boardMesh) {
      this.boardMesh.position.y = 0.02 + Math.sin(performance.now() / 200) * 0.015;
    }

    // Джетпак-трейл (простая вспышка сзади при полёте)
    if (this.activePowerups.jetpack > 0) {
      this._jetTrailTimer -= dt;
    }

    return this.state;
  }

  /** AABB игрока для коллизий. */
  getAABB() {
    const height = this.rolling ? this.rollHeight : this.normalHeight;
    return {
      minX: this.x - this.halfWidth,
      maxX: this.x + this.halfWidth,
      minY: this.y,
      maxY: this.y + height,
      minZ: this.z - 0.35,
      maxZ: this.z + 0.35,
    };
  }

  /** Позиция для сбора предметов. */
  getCollectPos() {
    return new THREE.Vector3(this.x, this.y, this.z);
  }

  // ================= Бонусы =================

  applyPowerup(type) {
    switch (type) {
      case 'magnet': {
        const level = this._upgradeLevels?.magnet || 1;
        this.activePowerups.magnet = GAME_CONFIG.powerups.magnet.durations[level - 1];
        break;
      }
      case 'jetpack': {
        const level = this._upgradeLevels?.jetpack || 1;
        this.activePowerups.jetpack = GAME_CONFIG.powerups.jetpack.durations[level - 1];
        break;
      }
      case 'sneakers': {
        const level = this._upgradeLevels?.sneakers || 1;
        this.activePowerups.sneakers = GAME_CONFIG.powerups.superSneakers.durations[level - 1];
        break;
      }
      case 'multiplier': {
        const level = this._upgradeLevels?.multiplier || 1;
        this.activePowerups.multiplier = GAME_CONFIG.powerups.multiplier.durations[level - 1];
        break;
      }
      default:
        break;
    }
  }

  /** Установить уровни улучшений (для длительностей бонусов). */
  setUpgradeLevels(levels) {
    this._upgradeLevels = levels;
  }

  getMultiplier() {
    if (this.activePowerups.multiplier > 0) {
      const level = this._upgradeLevels?.multiplier || 1;
      return GAME_CONFIG.powerups.multiplier.values[level - 1];
    }
    return 1;
  }

  getMagnetRadius() {
    if (this.activePowerups.magnet <= 0) return 0;
    const level = this._upgradeLevels?.magnet || 1;
    return GAME_CONFIG.powerups.magnet.radiusByLevel[level - 1];
  }
}
