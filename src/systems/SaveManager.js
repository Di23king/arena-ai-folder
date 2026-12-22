import { GAME_CONFIG } from '../config/gameConfig.js';

/**
 * Менеджер сохранений.
 * Облачные сохранения Яндекс Игр + локальное резервное сохранение (localStorage).
 * При наличии обоих берутся данные с более высокой общей дистанцией.
 */
export class SaveManager {
  constructor(sdk) {
    this.sdk = sdk;
    this.key = GAME_CONFIG.storageKey;
    this.data = this._defaultState();
    this._saveTimer = null;
  }

  _defaultState() {
    return {
      version: 1,
      coins: 0,
      totalDistance: 0,
      totalCoinsCollected: 0,
      runsCompleted: 0,
      bestDistance: 0,
      bestScore: 0,
      selectedCharacter: 'nova',
      selectedBoard: 'neon',
      unlockedCharacters: ['nova'],
      unlockedBoards: ['neon'],
      boardCharges: GAME_CONFIG.boards.defaultCharges,
      upgrades: {
        magnet: 1,
        jetpack: 1,
        sneakers: 1,
        multiplier: 1,
      },
      stats: {
        jumps: 0,
        magnetsUsed: 0,
        jetpacksUsed: 0,
        boardsUsed: 0,
      },
      missions: null, // {date, items: [{id, progress, claimed}]}
      settings: {
        music: true,
        sfx: true,
        quality: GAME_CONFIG.performance.defaultQuality,
      },
    };
  }

  /** Загрузка: localStorage + облако, мерж по лучшему прогрессу. */
  async load() {
    let local = null;
    try {
      const raw = localStorage.getItem(this.key);
      if (raw) local = JSON.parse(raw);
    } catch (e) {
      console.warn('[Save] Локальное чтение не удалось', e);
    }

    let cloud = null;
    if (this.sdk?.isYandex) {
      cloud = await this.sdk.loadData();
    }

    const localD = local?.totalDistance ?? -1;
    const cloudD = cloud?.totalDistance ?? -1;
    const winner = cloudD > localD ? cloud : local;

    this.data = this._merge(this._defaultState(), winner || {});
    this._saveLocal();
    return this.data;
  }

  _merge(base, patch) {
    const out = { ...base };
    for (const key of Object.keys(patch)) {
      if (patch[key] === undefined || patch[key] === null) continue;
      if (
        typeof patch[key] === 'object' &&
        !Array.isArray(patch[key]) &&
        typeof base[key] === 'object' &&
        !Array.isArray(base[key])
      ) {
        out[key] = { ...base[key], ...patch[key] };
      } else {
        out[key] = patch[key];
      }
    }
    // Гарантируем, что базовый персонаж всегда открыт
    if (!Array.isArray(out.unlockedCharacters) || !out.unlockedCharacters.includes('nova')) {
      out.unlockedCharacters = ['nova', ...(out.unlockedCharacters || [])];
    }
    return out;
  }

  /** Сохранение (локально всегда, в облако — с дебаунсом). */
  save() {
    this._saveLocal();
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => this._saveCloud(), 1500);
  }

  saveNow() {
    this._saveLocal();
    this._saveCloud();
  }

  _saveLocal() {
    try {
      localStorage.setItem(this.key, JSON.stringify(this.data));
    } catch (e) {
      console.warn('[Save] Локальное сохранение не удалось', e);
    }
  }

  async _saveCloud() {
    if (this.sdk?.isYandex) {
      await this.sdk.saveData(this.data);
    }
  }

  // ================= Удобные доступаторы =================

  get coins() {
    return this.data.coins;
  }

  addCoins(n) {
    this.data.coins += n;
    if (n > 0) this.data.totalCoinsCollected += n;
    this.save();
  }

  spendCoins(n) {
    if (this.data.coins < n) return false;
    this.data.coins -= n;
    this.save();
    return true;
  }

  addRunResult(distance, score, coinsEarned, statsDelta = {}) {
    this.data.totalDistance += distance;
    this.data.bestDistance = Math.max(this.data.bestDistance, distance);
    this.data.bestScore = Math.max(this.data.bestScore, score);
    this.data.runsCompleted += 1;
    this.data.coins += coinsEarned;
    this.data.totalCoinsCollected += coinsEarned;
    if (statsDelta.jumps) this.data.stats.jumps += statsDelta.jumps;
    if (statsDelta.magnetsUsed) this.data.stats.magnetsUsed += statsDelta.magnetsUsed;
    if (statsDelta.jetpacksUsed) this.data.stats.jetpacksUsed += statsDelta.jetpacksUsed;
    if (statsDelta.boardsUsed) this.data.stats.boardsUsed += statsDelta.boardsUsed;
    this.save();
  }

  isCharacterUnlocked(id) {
    return this.data.unlockedCharacters.includes(id);
  }

  isBoardUnlocked(id) {
    return this.data.unlockedBoards.includes(id);
  }

  unlockCharacter(id) {
    if (!this.data.unlockedCharacters.includes(id)) {
      this.data.unlockedCharacters.push(id);
      this.save();
    }
  }

  unlockBoard(id) {
    if (!this.data.unlockedBoards.includes(id)) {
      this.data.unlockedBoards.push(id);
      this.save();
    }
  }

  /** Проверка разблокировок по дистанции (после каждого забега). */
  checkDistanceUnlocks() {
    const newly = [];
    for (const ch of GAME_CONFIG.characters) {
      if (
        ch.unlock === 'distance' &&
        !this.isCharacterUnlocked(ch.id) &&
        this.data.totalDistance >= (ch.unlockMeters || Infinity)
      ) {
        this.unlockCharacter(ch.id);
        newly.push(ch);
      }
    }
    return newly;
  }
}
