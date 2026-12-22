import { GAME_CONFIG } from '../config/gameConfig.js';

/**
 * Ежедневные задания (ТЗ раздел 12).
 * Прогресс сохраняется, задания обновляются автоматически по дате.
 */
export class MissionsManager {
  constructor(saveManager) {
    this.save = saveManager;
  }

  _todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  }

  _shuffle(arr, seed) {
    // Детерминированный шаффл по дате, чтобы задания менялись ровно раз в сутки
    let s = seed;
    const rand = () => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /** Получить текущий список заданий (с автообновлением по дате). */
  getMissions() {
    const today = this._todayKey();
    let state = this.save.data.missions;
    if (!state || state.date !== today) {
      // Выбираем 3 случайных задания из шаблонов
      const seed = today.split('-').reduce((a, b) => a * 31 + parseInt(b, 10), 7);
      const chosen = this._shuffle(GAME_CONFIG.missionTemplates, seed).slice(0, 3);
      state = {
        date: today,
        items: chosen.map((t) => ({
          id: t.id,
          progress: 0,
          claimed: false,
        })),
      };
      this.save.data.missions = state;
      this.save.save();
    }
    return state.items.map((item) => {
      const template = GAME_CONFIG.missionTemplates.find((t) => t.id === item.id);
      return { ...template, progress: item.progress, claimed: item.claimed };
    });
  }

  /**
   * Обновить прогресс заданий.
   * events: {coins, distance, useMagnet, useJetpack, jumps, useBoard}
   */
  update(events) {
    const state = this.save.data.missions;
    if (!state) return;
    const map = {
      coins: 'coins',
      distance: 'distance',
      useMagnet: 'magnet',
      useJetpack: 'jetpack',
      jumps: 'jumps',
      useBoard: 'boards',
    };
    for (const item of state.items) {
      const inc = events[map[item.id]];
      if (inc && !item.claimed) {
        const template = GAME_CONFIG.missionTemplates.find((t) => t.id === item.id);
        item.progress = Math.min(template.target, item.progress + inc);
      }
    }
    this.save.save();
  }

  /** Попытаться забрать награду за задание. Возвращает сумму монет или 0. */
  claim(missionId) {
    const state = this.save.data.missions;
    if (!state) return 0;
    const item = state.items.find((i) => i.id === missionId);
    if (!item || item.claimed) return 0;
    const template = GAME_CONFIG.missionTemplates.find((t) => t.id === missionId);
    if (!template || item.progress < template.target) return 0;
    item.claimed = true;
    this.save.addCoins(template.reward);
    return template.reward;
  }
}
