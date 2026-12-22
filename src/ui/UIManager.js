import { GAME_CONFIG, getUpgradeDuration, getUpgradeValue } from '../config/gameConfig.js';

/**
 * Менеджер интерфейса: главное меню, HUD, экраны персонажей, досок,
 * улучшений, заданий, лидеров, настроек, магазина, паузы и конца забега.
 * Весь интерфейс на русском языке (ТЗ раздел 14).
 */
export class UIManager {
  constructor({ root, game, save, missions, audio, sdk }) {
    this.root = root;
    this.game = game;
    this.save = save;
    this.missions = missions;
    this.audio = audio;
    this.sdk = sdk;

    this.currentScreen = 'menu';
    this._build();
    this._wireGameEvents();
  }

  // ================= Построение DOM =================

  _build() {
    this.root.innerHTML = `
      <div id="toast-container"></div>
      <div class="screen" id="screen-hud"></div>
      <div class="screen" id="screen-menu"></div>
      <div class="screen dim" id="screen-characters"></div>
      <div class="screen dim" id="screen-boards"></div>
      <div class="screen dim" id="screen-upgrades"></div>
      <div class="screen dim" id="screen-missions"></div>
      <div class="screen dim" id="screen-leaderboard"></div>
      <div class="screen dim" id="screen-settings"></div>
      <div class="screen dim" id="screen-shop"></div>
      <div class="screen dim" id="screen-pause"></div>
      <div class="screen dim" id="screen-gameover"></div>
    `;
    this.screens = {
      hud: this._el('screen-hud'),
      menu: this._el('screen-menu'),
      characters: this._el('screen-characters'),
      boards: this._el('screen-boards'),
      upgrades: this._el('screen-upgrades'),
      missions: this._el('screen-missions'),
      leaderboard: this._el('screen-leaderboard'),
      settings: this._el('screen-settings'),
      shop: this._el('screen-shop'),
      pause: this._el('screen-pause'),
      gameover: this._el('screen-gameover'),
    };
  }

  _el(id) {
    return document.getElementById(id);
  }

  // ================= Навигация =================

  showScreen(name) {
    for (const [key, el] of Object.entries(this.screens)) {
      el.classList.toggle('active', key === name);
    }
    this.currentScreen = name;

    if (name === 'menu') this._renderMenu();
    if (name === 'characters') this._renderCharacters();
    if (name === 'boards') this._renderBoards();
    if (name === 'upgrades') this._renderUpgrades();
    if (name === 'missions') this._renderMissions();
    if (name === 'leaderboard') this._renderLeaderboard();
    if (name === 'settings') this._renderSettings();
    if (name === 'shop') this._renderShop();
    if (name === 'pause') this._renderPause();
    if (name === 'hud') this._renderHud();
    if (name === 'gameover') this._renderGameOver(this._lastResult);
    this.audio.sfxMenu();
  }

  backToMenu() {
    this.audio.sfxMenuBack();
    this.showScreen('menu');
  }

  // ================= Тосты =================

  toast(text, kind = '') {
    const container = this._el('toast-container');
    const t = document.createElement('div');
    t.className = `toast ${kind}`;
    t.textContent = text;
    container.appendChild(t);
    setTimeout(() => {
      t.style.opacity = '0';
      t.style.transition = 'opacity 0.4s';
      setTimeout(() => t.remove(), 450);
    }, 2400);
  }

  // ================= Игровые события =================

  _wireGameEvents() {
    this.game.on('hud', (data) => {
      this._hudData = data;
      if (this.currentScreen === 'hud') this._updateHudValues(data);
    });
    this.game.on('gameover', (result) => {
      this._lastResult = result;
      this.showScreen('gameover');
    });
    this.game.on('toast', ({ text, kind }) => this.toast(text, kind));
    this.game.on('chase', () => {
      /* HUD уже показывает статус погони */
    });
    this.game.on('state', (state) => {
      if (state === 'paused' && this.currentScreen !== 'pause') this.showScreen('pause');
      if (state === 'playing' && (this.currentScreen === 'pause' || this.currentScreen === 'gameover')) {
        this.showScreen('hud');
      }
      if (state === 'menu') this.showScreen('menu');
    });
    this.game.on('revived', () => this.showScreen('hud'));
    this.game.on('powerup', (type) => {
      const names = {
        magnet: 'Магнит!',
        jetpack: 'Джетпак!',
        sneakers: 'Суперкроссовки!',
        multiplier: 'Множитель!',
      };
      this.toast(names[type] || 'Бонус!', 'good');
    });
    this.game.on('runStart', () => this.showScreen('hud'));
  }

  // ================= HUD =================

  _renderHud() {
    this.screens.hud.innerHTML = `
      <div class="hud-top">
        <div>
          <div class="hud-stat"><small>Дистанция</small><span id="hud-distance">0 м</span></div>
          <div class="hud-powerups" id="hud-powerups"></div>
        </div>
        <div style="text-align:right">
          <div class="hud-stat"><small>Score</small><span id="hud-score">0</span></div>
          <div class="hud-stat" style="margin-top:8px"><small>Монеты</small><span id="hud-coins">0</span></div>
        </div>
        <button class="hud-pause-btn" id="hud-pause">❚❚</button>
      </div>
      <div class="hud-board" id="hud-board">
        <div>Доска: <span id="hud-charges">0</span> зарядов</div>
        <div class="key">E / двойное нажатие</div>
      </div>
    `;
    this._el('hud-pause').onclick = () => this.game.pause();
  }

  _updateHudValues(d) {
    const dist = this._el('hud-distance');
    const score = this._el('hud-score');
    const coins = this._el('hud-coins');
    const charges = this._el('hud-charges');
    if (dist) dist.textContent = `${d.distance} м`;
    if (score) score.textContent = `${d.score}${d.multiplier > 1 ? ` ×${d.multiplier}` : ''}`;
    if (coins) coins.textContent = `${d.coins}`;
    if (charges) charges.textContent = `${d.charges}`;

    // Бонусы
    const wrap = this._el('hud-powerups');
    if (wrap) {
      const active = [];
      const defs = [
        ['magnet', 'Магнит', '#ff5252'],
        ['jetpack', 'Джетпак', '#4cc9f0'],
        ['sneakers', 'Кроссовки', '#3ddc84'],
        ['multiplier', 'Множитель', '#9b5de5'],
      ];
      for (const [key, label, color] of defs) {
        const t = d.powerups[key];
        if (t > 0) {
          const max = key === 'multiplier' ? 18 : 16;
          active.push(`
            <div class="powerup-badge" style="border-left-color:${color}">
              <span>${label}</span>
              <div class="bar"><i style="width:${Math.min(100, (t / max) * 100)}%;background:${color}"></i></div>
            </div>
          `);
        }
      }
      if (d.chase) {
        active.push(`<div class="powerup-badge" style="border-left-color:#ff5252"><span>⚠ Инспектор в погоне!</span></div>`);
      }
      wrap.innerHTML = active.join('');
    }
  }

  // ================= Главное меню =================

  _renderMenu() {
    this.screens.menu.innerHTML = `
      <div class="menu-topbar">
        <div class="coin-pill"><div class="coin-icon"></div><span id="menu-coins">0</span></div>
        <div class="charges-pill"><div class="board-icon"></div><span id="menu-charges">0</span> зарядов</div>
      </div>
      <div class="menu-logo">
        <h1>МЕТРОБЕГ</h1>
        <span>Неоновый Город</span>
      </div>
      <div class="menu-buttons">
        <button class="btn" id="btn-play">▶ ИГРАТЬ</button>
        <button class="btn secondary" id="btn-characters">Персонажи</button>
        <button class="btn secondary" id="btn-boards">Доски</button>
        <button class="btn secondary" id="btn-upgrades">Улучшения</button>
        <button class="btn secondary" id="btn-missions">Задания</button>
        <button class="btn secondary" id="btn-shop">Магазин</button>
        <button class="btn secondary" id="btn-leaderboard">Таблица лидеров</button>
        <button class="btn secondary" id="btn-settings">Настройки</button>
      </div>
    `;
    this._el('menu-coins').textContent = this.save.data.coins;
    this._el('menu-charges').textContent = this.save.data.boardCharges;

    this._el('btn-play').onclick = () => {
      this.audio.init();
      this.audio.resume();
      this.audio.sfxMenu();
      this.game.startRun();
    };
    this._el('btn-characters').onclick = () => this.showScreen('characters');
    this._el('btn-boards').onclick = () => this.showScreen('boards');
    this._el('btn-upgrades').onclick = () => this.showScreen('upgrades');
    this._el('btn-missions').onclick = () => this.showScreen('missions');
    this._el('btn-shop').onclick = () => this.showScreen('shop');
    this._el('btn-leaderboard').onclick = () => this.showScreen('leaderboard');
    this._el('btn-settings').onclick = () => {
      this._returnFromSettings = 'menu';
      this.showScreen('settings');
    };
  }

  // ================= Персонажи =================

  _renderCharacters() {
    const cards = GAME_CONFIG.characters.map((ch) => {
      const unlocked = this.save.isCharacterUnlocked(ch.id);
      const selected = this.save.data.selectedCharacter === ch.id;
      const progress = ch.unlock === 'distance'
        ? Math.min(100, Math.floor((this.save.data.totalDistance / ch.unlockMeters) * 100))
        : 100;
      const shopItem = GAME_CONFIG.shop.find((s) => s.type === 'character' && s.ref === ch.id);
      return `
        <div class="card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}">
          <div class="tag ${selected ? '' : unlocked ? 'gold' : 'pink'}">${selected ? 'Выбран' : unlocked ? 'Открыт' : 'Закрыт'}</div>
          <h4 style="color:#${ch.color.toString(16).padStart(6, '0')}">${ch.name}</h4>
          <p>${ch.desc}</p>
          ${unlocked ? '' : `
            <p>Общая дистанция: ${Math.floor(this.save.data.totalDistance)} / ${ch.unlockMeters} м (${progress}%)</p>
            <div class="mission progress-bar"><i style="width:${progress}%"></i></div>
          `}
          <div class="row">
            ${unlocked
              ? `<button class="btn small ${selected ? 'secondary' : ''}" data-select="${ch.id}" ${selected ? 'disabled' : ''}>${selected ? 'Выбран' : 'Выбрать'}</button>`
              : `
                <button class="btn small pink" data-ad="${ch.id}">Реклама</button>
                ${shopItem ? `<button class="btn small gold" data-buy="${shopItem.id}">Купить за ${shopItem.price}</button>` : ''}
              `}
          </div>
        </div>
      `;
    }).join('');

    this.screens.characters.innerHTML = `
      <div class="screen-title">Персонажи</div>
      <div class="cards">${cards}</div>
      <div class="row" style="margin-top:18px">
        <button class="btn secondary" id="ch-back">← Назад</button>
      </div>
    `;
    this._el('ch-back').onclick = () => this.backToMenu();

    this.screens.characters.querySelectorAll('[data-select]').forEach((b) => {
      b.onclick = () => {
        this.save.data.selectedCharacter = b.dataset.select;
        this.save.save();
        this.game.player.setCharacter(b.dataset.select);
        this.audio.sfxPurchase();
        this.toast('Персонаж выбран', 'good');
        this._renderCharacters();
      };
    });
    this.screens.characters.querySelectorAll('[data-ad]').forEach((b) => {
      b.onclick = async () => {
        const ch = GAME_CONFIG.characters.find((c) => c.id === b.dataset.ad);
        const ok = await this.sdk.showRewarded();
        if (ok) {
          this.save.unlockCharacter(ch.id);
          this.toast(`Персонаж «${ch.name}» открыт!`, 'good');
          this.audio.sfxMissionDone();
          if (!this.sdk.isYandex) this.toast('Реклама симулирована (локальный режим)', '');
          this._renderCharacters();
        } else {
          this.toast('Реклама недоступна', 'bad');
          this.audio.sfxError();
        }
      };
    });
    this.screens.characters.querySelectorAll('[data-buy]').forEach((b) => {
      b.onclick = () => {
        const item = GAME_CONFIG.shop.find((s) => s.id === b.dataset.buy);
        if (this.save.spendCoins(item.price)) {
          this.save.unlockCharacter(item.ref);
          this.toast(`«${item.name}» открыт!`, 'good');
          this.audio.sfxPurchase();
          this._renderCharacters();
        } else {
          this.toast('Недостаточно монет', 'bad');
          this.audio.sfxError();
        }
      };
    });
  }

  // ================= Доски =================

  _renderBoards() {
    const cards = GAME_CONFIG.boardDesigns.map((b) => {
      const unlocked = this.save.isBoardUnlocked(b.id);
      const selected = this.save.data.selectedBoard === b.id;
      const shopItem = GAME_CONFIG.shop.find((s) => s.type === 'board' && s.ref === b.id);
      return `
        <div class="card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}">
          <div class="tag ${selected ? '' : unlocked ? 'gold' : 'pink'}">${selected ? 'Выбрана' : unlocked ? 'Открыта' : 'Закрыта'}</div>
          <h4 style="color:#${b.color.toString(16).padStart(6, '0')}">${b.name}</h4>
          <p>Визуальный дизайн доски. Защищает от одного столкновения.</p>
          <div class="row">
            ${unlocked
              ? `<button class="btn small ${selected ? 'secondary' : ''}" data-select="${b.id}" ${selected ? 'disabled' : ''}>${selected ? 'Выбрана' : 'Выбрать'}</button>`
              : `
                <button class="btn small pink" data-ad="${b.id}">Реклама</button>
                ${shopItem ? `<button class="btn small gold" data-buy="${shopItem.id}">За ${shopItem.price}</button>` : ''}
                ${b.unlock === 'achievement' ? '<p class="tag">Достижение: 5 000 м за забег</p>' : ''}
              `}
          </div>
        </div>
      `;
    }).join('');

    this.screens.boards.innerHTML = `
      <div class="screen-title">Доски</div>
      <div class="stat-grid">
        <div class="stat-item"><div class="value">${this.save.data.boardCharges}</div><div class="label">Заряды досок</div></div>
      </div>
      <div class="cards">${cards}</div>
      <div class="row" style="margin-top:14px">
        <button class="btn pink small" id="br-refill">+3 заряда за рекламу</button>
        <button class="btn gold small" id="br-buy-charges">+5 зарядов за 300 монет</button>
      </div>
      <div class="row" style="margin-top:14px">
        <button class="btn secondary" id="br-back">← Назад</button>
      </div>
    `;
    this._el('br-back').onclick = () => this.backToMenu();
    this._el('br-refill').onclick = async () => {
      const ok = await this.sdk.showRewarded();
      if (ok) {
        this.save.data.boardCharges += 3;
        this.save.save();
        this.toast('+3 заряда досок', 'good');
        this.audio.sfxPurchase();
        if (!this.sdk.isYandex) this.toast('Реклама симулирована (локальный режим)', '');
        this._renderBoards();
      } else {
        this.toast('Реклама недоступна', 'bad');
        this.audio.sfxError();
      }
    };
    this._el('br-buy-charges').onclick = () => {
      if (this.save.spendCoins(300)) {
        this.save.data.boardCharges += 5;
        this.save.save();
        this.toast('+5 зарядов досок', 'good');
        this.audio.sfxPurchase();
        this._renderBoards();
      } else {
        this.toast('Недостаточно монет', 'bad');
        this.audio.sfxError();
      }
    };

    this.screens.boards.querySelectorAll('[data-select]').forEach((b) => {
      b.onclick = () => {
        this.save.data.selectedBoard = b.dataset.select;
        this.save.save();
        this.game.player.setBoardDesign(b.dataset.select);
        this.audio.sfxPurchase();
        this._renderBoards();
      };
    });
    this.screens.boards.querySelectorAll('[data-ad]').forEach((b) => {
      b.onclick = async () => {
        const def = GAME_CONFIG.boardDesigns.find((x) => x.id === b.dataset.ad);
        const ok = await this.sdk.showRewarded();
        if (ok) {
          this.save.unlockBoard(def.id);
          this.toast(`Доска «${def.name}» открыта!`, 'good');
          this.audio.sfxMissionDone();
          if (!this.sdk.isYandex) this.toast('Реклама симулирована (локальный режим)', '');
          this._renderBoards();
        } else {
          this.toast('Реклама недоступна', 'bad');
          this.audio.sfxError();
        }
      };
    });
    this.screens.boards.querySelectorAll('[data-buy]').forEach((b) => {
      b.onclick = () => {
        const item = GAME_CONFIG.shop.find((s) => s.id === b.dataset.buy);
        if (this.save.spendCoins(item.price)) {
          this.save.unlockBoard(item.ref);
          this.toast(`Доска «${item.name}» открыта!`, 'good');
          this.audio.sfxPurchase();
          this._renderBoards();
        } else {
          this.toast('Недостаточно монет', 'bad');
          this.audio.sfxError();
        }
      };
    });
  }

  // ================= Улучшения =================

  _upgradeCost(level) {
    return level * 350;
  }

  _renderUpgrades() {
    const rows = GAME_CONFIG.upgrades.map((up) => {
      const level = this.save.data.upgrades[up.id];
      const maxed = level >= up.maxLevel;
      const cost = this._upgradeCost(level);
      const pips = Array.from({ length: up.maxLevel }, (_, i) =>
        `<div class="pip ${i < level ? 'on' : ''}"></div>`).join('');
      let effectText = '';
      if (up.id === 'multiplier') {
        effectText = `Множитель ×${getUpgradeValue('multiplier', level)} → ×${getUpgradeValue('multiplier', Math.min(5, level + 1))}`;
      } else {
        const puKey = up.id === 'sneakers' ? 'superSneakers' : up.id;
        const dur = getUpgradeDuration(puKey, level);
        const next = getUpgradeDuration(puKey, Math.min(5, level + 1));
        effectText = `${dur} с → ${next} с`;
      }
      return `
        <div class="upgrade-row">
          <div class="info">
            <div class="name">${up.name} <span class="tag">Ур. ${level}</span></div>
            <div class="desc">${up.desc}: ${effectText}</div>
            <div class="pips">${pips}</div>
          </div>
          <button class="btn small ${maxed ? 'secondary' : 'gold'}" data-upgrade="${up.id}" ${maxed ? 'disabled' : ''}>
            ${maxed ? 'Максимум' : `Улучшить за ${cost}`}
          </button>
        </div>
      `;
    }).join('');

    this.screens.upgrades.innerHTML = `
      <div class="screen-title">Улучшения</div>
      <div class="panel" style="max-height:none">
        ${rows}
        <div class="row" style="margin-top:14px">
          <button class="btn secondary" id="up-back">← Назад</button>
        </div>
      </div>
    `;
    this._el('up-back').onclick = () => this.backToMenu();

    this.screens.upgrades.querySelectorAll('[data-upgrade]').forEach((b) => {
      b.onclick = () => {
        const up = GAME_CONFIG.upgrades.find((u) => u.id === b.dataset.upgrade);
        const level = this.save.data.upgrades[up.id];
        if (level >= up.maxLevel) return;
        const cost = this._upgradeCost(level);
        if (this.save.spendCoins(cost)) {
          this.save.data.upgrades[up.id]++;
          this.save.save();
          this.game.player.setUpgradeLevels(this.save.data.upgrades);
          this.toast(`${up.name}: уровень ${this.save.data.upgrades[up.id]}!`, 'good');
          this.audio.sfxPurchase();
          this._renderUpgrades();
        } else {
          this.toast('Недостаточно монет', 'bad');
          this.audio.sfxError();
        }
      };
    });
  }

  // ================= Задания =================

  _renderMissions() {
    const items = this.missions.getMissions();
    const rows = items.map((m) => {
      const done = m.progress >= m.target;
      const pct = Math.min(100, Math.floor((m.progress / m.target) * 100));
      return `
        <div class="mission ${m.claimed ? 'claimed' : done ? 'done' : ''}">
          <div class="info">
            <div class="name">${m.name}</div>
            <div class="progress">${m.progress} / ${m.target} ${m.unit} · Награда: ${m.reward} монет</div>
            <div class="progress-bar"><i style="width:${pct}%"></i></div>
          </div>
          ${m.claimed
            ? '<span class="tag">Получено</span>'
            : done
              ? `<button class="btn small gold" data-claim="${m.id}">Забрать</button>`
              : '<span class="tag">В процессе</span>'}
        </div>
      `;
    }).join('');

    this.screens.missions.innerHTML = `
      <div class="screen-title">Задания дня</div>
      <div class="panel">
        ${rows}
        <p style="color:var(--text-dim);font-size:12px;margin-top:14px">Задания обновляются каждый день автоматически.</p>
        <div class="row" style="margin-top:14px">
          <button class="btn secondary" id="ms-back">← Назад</button>
        </div>
      </div>
    `;
    this._el('ms-back').onclick = () => this.backToMenu();

    this.screens.missions.querySelectorAll('[data-claim]').forEach((b) => {
      b.onclick = () => {
        const reward = this.missions.claim(b.dataset.claim);
        if (reward > 0) {
          this.toast(`+${reward} монет за задание!`, 'good');
          this.audio.sfxMissionDone();
          this._renderMissions();
        }
      };
    });
  }

  // ================= Таблица лидеров =================

  async _renderLeaderboard() {
    this.screens.leaderboard.innerHTML = `
      <div class="screen-title">Таблица лидеров</div>
      <div class="panel">
        <div class="tabs">
          <div class="tab active" data-lb="distance">Дистанция</div>
          <div class="tab" data-lb="score">Score</div>
        </div>
        <div id="lb-content"><p style="text-align:center;color:var(--text-dim)">Загрузка…</p></div>
        <div class="stat-grid" style="margin-top:16px">
          <div class="stat-item"><div class="value">${Math.floor(this.save.data.bestDistance)} м</div><div class="label">Ваш рекорд дистанции</div></div>
          <div class="stat-item"><div class="value">${Math.floor(this.save.data.bestScore)}</div><div class="label">Ваш рекорд Score</div></div>
        </div>
        <div class="row" style="margin-top:14px">
          <button class="btn secondary" id="lb-back">← Назад</button>
        </div>
      </div>
    `;
    this._el('lb-back').onclick = () => this.backToMenu();

    let mode = 'distance';
    const load = async () => {
      const content = this._el('lb-content');
      content.innerHTML = '<p style="text-align:center;color:var(--text-dim)">Загрузка…</p>';
      const boardName = mode === 'distance' ? 'distance' : 'score';
      const res = await this.sdk.getTopScores(boardName, 10);
      if (res && res.entries && res.entries.length > 0) {
        const rows = res.entries.map((e, i) => `
          <div class="leader-row ${i === 0 ? 'top1' : i === 1 ? 'top2' : i === 2 ? 'top3' : ''}">
            <div class="rank">${i + 1}</div>
            <div class="name">${e.player?.publicName || 'Игрок'}</div>
            <div class="score">${mode === 'distance' ? `${Math.floor(e.score)} м` : Math.floor(e.score)}</div>
          </div>
        `).join('');
        content.innerHTML = rows;
      } else {
        // Локальный фолбэк: собственные рекорды
        content.innerHTML = `
          <div class="leader-row top1">
            <div class="rank">1</div>
            <div class="name">Вы (макс. дистанция)</div>
            <div class="score">${Math.floor(this.save.data.bestDistance)} м</div>
          </div>
          <div class="leader-row">
            <div class="rank">2</div>
            <div class="name">Вы (макс. Score)</div>
            <div class="score">${Math.floor(this.save.data.bestScore)}</div>
          </div>
          <p style="text-align:center;color:var(--text-dim);font-size:12px;margin-top:12px">
            ${this.sdk.isYandex ? 'Записи появятся после публикации на Яндекс Играх.' : 'Локальный режим: глобальные таблицы доступны на платформе Яндекс Игр.'}
          </p>
        `;
      }
    };
    await load();

    this.screens.leaderboard.querySelectorAll('[data-lb]').forEach((tab) => {
      tab.onclick = () => {
        mode = tab.dataset.lb;
        this.screens.leaderboard.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        load();
      };
    });
  }

  // ================= Настройки =================

  _renderSettings() {
    const s = this.save.data.settings;
    this.screens.settings.innerHTML = `
      <div class="screen-title">Настройки</div>
      <div class="panel">
        <div class="setting-row">
          <div><b>Музыка</b><div style="font-size:12px;color:var(--text-dim)">Фоновая музыка в игре</div></div>
          <div class="toggle ${s.music ? 'on' : ''}" id="set-music"><i></i></div>
        </div>
        <div class="setting-row">
          <div><b>Звуковые эффекты</b><div style="font-size:12px;color:var(--text-dim)">Прыжки, монеты, бонусы</div></div>
          <div class="toggle ${s.sfx ? 'on' : ''}" id="set-sfx"><i></i></div>
        </div>
        <div class="setting-row">
          <div><b>Качество графики</b><div style="font-size:12px;color:var(--text-dim)">Адаптируется автоматически при просадках FPS</div></div>
          <div class="row">
            <div class="tab ${s.quality === 'low' ? 'active' : ''}" data-q="low">Низкое</div>
            <div class="tab ${s.quality === 'medium' ? 'active' : ''}" data-q="medium">Среднее</div>
            <div class="tab ${s.quality === 'high' ? 'active' : ''}" data-q="high">Высокое</div>
          </div>
        </div>
        <div class="row" style="margin-top:18px">
          <button class="btn secondary" id="set-back">← Назад</button>
        </div>
      </div>
    `;
    this._el('set-back').onclick = () => {
      this.audio.sfxMenuBack();
      this.showScreen(this._returnFromSettings || 'menu');
    };

    this._el('set-music').onclick = () => {
      s.music = !s.music;
      this.audio.setMusicEnabled(s.music);
      this.save.save();
      this._renderSettings();
    };
    this._el('set-sfx').onclick = () => {
      s.sfx = !s.sfx;
      this.audio.setSfxEnabled(s.sfx);
      this.save.save();
      this.audio.sfxMenu();
      this._renderSettings();
    };
    this.screens.settings.querySelectorAll('[data-q]').forEach((t) => {
      t.onclick = () => {
        s.quality = t.dataset.q;
        this.save.save();
        this.game.setQuality(s.quality);
        this.emitQuality?.(s.quality);
        this._renderSettings();
      };
    });
  }

  // ================= Магазин =================

  _renderShop() {
    const rows = GAME_CONFIG.shop.map((item) => {
      const owned =
        (item.type === 'character' && this.save.isCharacterUnlocked(item.ref)) ||
        (item.type === 'board' && this.save.isBoardUnlocked(item.ref));
      return `
        <div class="upgrade-row">
          <div class="info">
            <div class="name">${item.name}</div>
            <div class="desc">${item.desc}</div>
          </div>
          ${owned
            ? '<span class="tag">Куплено</span>'
            : `<button class="btn small gold" data-item="${item.id}">За ${item.price} монет</button>`}
        </div>
      `;
    }).join('');

    this.screens.shop.innerHTML = `
      <div class="screen-title">Магазин</div>
      <div class="panel">
        <div class="coin-pill" style="margin:0 auto 14px;width:max-content"><div class="coin-icon"></div><span id="shop-coins">${this.save.data.coins}</span></div>
        ${rows}
        <p style="color:var(--text-dim);font-size:12px;margin-top:12px">Реальные покупки появятся в следующих версиях.</p>
        <div class="row" style="margin-top:14px">
          <button class="btn secondary" id="shop-back">← Назад</button>
        </div>
      </div>
    `;
    this._el('shop-back').onclick = () => this.backToMenu();

    this.screens.shop.querySelectorAll('[data-item]').forEach((b) => {
      b.onclick = () => {
        const item = GAME_CONFIG.shop.find((s) => s.id === b.dataset.item);
        if (this.save.spendCoins(item.price)) {
          if (item.type === 'character') this.save.unlockCharacter(item.ref);
          if (item.type === 'board') this.save.unlockBoard(item.ref);
          if (item.type === 'charges') {
            this.save.data.boardCharges += item.amount;
            this.save.save();
          }
          if (item.type === 'coins') this.save.addCoins(item.amount);
          this.toast(`«${item.name}» — покупка успешна!`, 'good');
          this.audio.sfxPurchase();
          this._renderShop();
        } else {
          this.toast('Недостаточно монет', 'bad');
          this.audio.sfxError();
        }
      };
    });
  }

  // ================= Пауза =================

  _renderPause() {
    this.screens.pause.innerHTML = `
      <div class="screen-title">Пауза</div>
      <div class="menu-buttons">
        <button class="btn" id="pa-resume">Продолжить</button>
        <button class="btn secondary" id="pa-restart">Заново</button>
        <button class="btn secondary" id="pa-settings">Настройки</button>
        <button class="btn pink" id="pa-quit">В главное меню</button>
      </div>
    `;
    this._el('pa-resume').onclick = () => this.game.resume();
    this._el('pa-restart').onclick = () => {
      this.audio.sfxMenu();
      this.game.restart();
    };
    this._el('pa-settings').onclick = () => {
      this._returnFromSettings = 'pause';
      this.showScreen('settings');
    };
    this._el('pa-quit').onclick = () => {
      this.audio.sfxMenuBack();
      this.game.quitToMenu();
      this.game.showInterstitial();
    };
  }

  // ================= Конец забега =================

  _renderGameOver(result) {
    if (!result) return;
    this.screens.gameover.innerHTML = `
      <div class="result-label">Забег завершён</div>
      <div class="result-big">${result.distance} м</div>
      <div class="result-grid">
        <div class="stat-item"><div class="value">${result.score}</div><div class="label">Score</div></div>
        <div class="stat-item"><div class="value">+${result.coinsEarned}</div><div class="label">Монеты</div></div>
        <div class="stat-item"><div class="value">${Math.floor(result.bestDistance)} м</div><div class="label">Рекорд дистанции</div></div>
        <div class="stat-item"><div class="value">${Math.floor(result.bestScore)}</div><div class="label">Рекорд Score</div></div>
      </div>
      ${result.newUnlocks?.length
        ? `<div class="toast good" style="margin-bottom:10px">Открыто: ${result.newUnlocks.map((u) => u.name).join(', ')}</div>`
        : ''}
      <div class="menu-buttons">
        <button class="btn pink" id="go-revive">▶ Возрождение (реклама)</button>
        <button class="btn" id="go-again">Играть снова</button>
        <button class="btn secondary" id="go-menu">В главное меню</button>
      </div>
    `;
    this._el('go-revive').onclick = async () => {
      this._el('go-revive').disabled = true;
      await this.game.revive();
      if (this.game.state !== 'playing') {
        const b = this._el('go-revive');
        if (b) b.disabled = false;
      }
    };
    this._el('go-again').onclick = () => {
      this.audio.sfxMenu();
      this.game.startRun();
    };
    this._el('go-menu').onclick = () => {
      this.audio.sfxMenuBack();
      this.game.quitToMenu();
      this.game.showInterstitial();
    };
  }

  // ================= Прочее =================

  /** Вызывается из main.js при изменении качества. */
  onQualityChange(fn) {
    this.emitQuality = fn;
  }
}
