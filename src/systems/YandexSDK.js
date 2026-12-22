/**
 * Обёртка над официальным Yandex Games SDK v2.
 * Если SDK недоступен (локальная разработка / офлайн), все методы
 * безопасно переключаются на локальные заглушки — игра НЕ зависает
 * и НЕ ломается (требование ТЗ раздел 7, 13, 17).
 */
export class YandexSDK {
  constructor() {
    this.sdk = null;
    this.player = null;
    this.ready = false;
    this.isYandex = false;
    this._leaderboards = null;
  }

  /** Инициализация SDK (ждём появления объекта YaGames не более timeoutMs). */
  async init(timeoutMs = 4000) {
    try {
      const ya = await this._waitForSdk(timeoutMs);
      if (ya) {
        this.sdk = await ya.init();
        this.isYandex = true;
        try {
          this.player = await this.sdk.getPlayer({ scopes: false });
        } catch (e) {
          console.warn('[SDK] Игрок недоступен:', e);
          this.player = null;
        }
        this.ready = true;
        // Сигнализируем платформе, что игра готова
        this.sdk.features?.LoadingAPI?.ready();
        return true;
      }
    } catch (e) {
      console.warn('[SDK] Инициализация не удалась, работаем локально:', e);
    }
    this.ready = true;
    return false;
  }

  _waitForSdk(timeoutMs) {
    return new Promise((resolve) => {
      const start = Date.now();
      const check = () => {
        if (window.YaGames) return resolve(window.YaGames);
        if (Date.now() - start > timeoutMs) return resolve(null);
        setTimeout(check, 120);
      };
      check();
    });
  }

  // ================= Облачные сохранения =================

  /** Загрузить облачный прогресс (или null). */
  async loadData() {
    if (this.player && typeof this.player.getData === 'function') {
      try {
        const data = await this.player.getData();
        return data && Object.keys(data).length ? data : null;
      } catch (e) {
        console.warn('[SDK] getData failed', e);
      }
    }
    return null;
  }

  /** Сохранить облачный прогресс. */
  async saveData(data) {
    if (this.player && typeof this.player.setData === 'function') {
      try {
        await this.player.setData(data, true);
      } catch (e) {
        console.warn('[SDK] setData failed', e);
      }
    }
  }

  // ================= Реклама =================

  /**
   * Показать рекламу с вознаграждением.
   * Возвращает true только при УСПЕШНОМ просмотре.
   * При ошибке/отказе — false, но игра продолжает работать.
   * В локальном режиме (без платформы Яндекс Игр) реклама
   * СИМУЛИРУЕТСЯ с задержкой, чтобы механики можно было протестировать;
   * UI при этом показывает честное уведомление «Реклама симулирована».
   */
  showRewarded() {
    return new Promise((resolve) => {
      if (this.sdk?.adv?.showRewardedVideo) {
        let resolved = false;
        const done = (val) => {
          if (!resolved) {
            resolved = true;
            resolve(val);
          }
        };
        try {
          this.sdk.adv.showRewardedVideo({
            callbacks: {
              onRewarded: () => done(true),
              onClose: () => done(false),
              onError: (err) => {
                console.warn('[SDK] Rewarded error', err);
                done(false);
              },
            },
          });
        } catch (e) {
          console.warn('[SDK] Rewarded exception', e);
          done(false);
        }
      } else {
        // Локальный режим: симуляция успешного просмотра
        console.warn('[SDK] Rewarded симулирована (локальный режим, SDK недоступен)');
        setTimeout(() => resolve(true), 500);
      }
    });
  }

  /** Межстраничная реклама (не блокирует игру при недоступности). */
  showFullscreen() {
    return new Promise((resolve) => {
      if (this.sdk?.adv?.showFullscreenAdv) {
        try {
          this.sdk.adv.showFullscreenAdv({
            callbacks: {
              onClose: () => resolve(true),
              onError: (err) => {
                console.warn('[SDK] Interstitial error', err);
                resolve(false);
              },
            },
          });
          return;
        } catch (e) {
          console.warn('[SDK] Interstitial exception', e);
        }
      }
      resolve(false);
    });
  }

  // ================= Таблицы лидеров =================

  async submitScore(boardName, score) {
    if (!this.isYandex || !this.sdk?.getLeaderboards) return false;
    try {
      const lb = await this.sdk.getLeaderboards();
      await lb.setLeaderboardScore(boardName, Math.floor(score));
      return true;
    } catch (e) {
      console.warn('[SDK] setLeaderboardScore failed', e);
      return false;
    }
  }

  async getTopScores(boardName, quantity = 10) {
    if (!this.isYandex || !this.sdk?.getLeaderboards) return null;
    try {
      const lb = await this.sdk.getLeaderboards();
      const res = await lb.getLeaderboardEntries(boardName, {
        quantityTop: quantity,
        includeUser: true,
        quantityAround: 3,
      });
      return res;
    } catch (e) {
      console.warn('[SDK] getLeaderboardEntries failed', e);
      return null;
    }
  }

  /** Уведомить платформу о паузе/возобновлении (звук). */
  gameplayStart() {
    try {
      this.sdk?.features?.GameplayAPI?.start?.();
    } catch (e) {
      /* не критично */
    }
  }

  gameplayStop() {
    try {
      this.sdk?.features?.GameplayAPI?.stop?.();
    } catch (e) {
      /* не критично */
    }
  }
}
