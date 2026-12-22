import { GAME_CONFIG } from './config/gameConfig.js';
import { YandexSDK } from './systems/YandexSDK.js';
import { SaveManager } from './systems/SaveManager.js';
import { AudioManager } from './systems/AudioManager.js';
import { MissionsManager } from './systems/MissionsManager.js';
import { InputManager } from './core/InputManager.js';
import { PerformanceManager } from './core/PerformanceManager.js';
import { Game } from './game/Game.js';
import { UIManager } from './ui/UIManager.js';

/**
 * Точка входа: инициализация SDK, сохранений, звука, ввода,
 * игрового цикла и интерфейса (ТЗ — все разделы).
 */

const loadingFill = document.getElementById('loading-fill');
const loadingTip = document.getElementById('loading-tip');
const loadingScreen = document.getElementById('loading-screen');

function setProgress(pct, tip) {
  if (loadingFill) loadingFill.style.width = `${pct}%`;
  if (loadingTip && tip) loadingTip.textContent = tip;
}

async function boot() {
  setProgress(10, 'Инициализация платформы…');

  // 1) Yandex Games SDK (безопасно работает локально)
  const sdk = new YandexSDK();
  await sdk.init();

  setProgress(30, 'Загрузка сохранений…');

  // 2) Сохранения (облако + localStorage)
  const save = new SaveManager(sdk);
  await save.load();

  setProgress(50, 'Подготовка звука…');

  // 3) Звук
  const audio = new AudioManager();
  const enableAudio = () => {
    audio.init();
    audio.resume();
    audio.setMusicEnabled(save.data.settings.music);
    audio.setSfxEnabled(save.data.settings.sfx);
  };
  window.addEventListener('pointerdown', enableAudio, { once: true });
  window.addEventListener('keydown', enableAudio, { once: true });
  window.addEventListener('touchstart', enableAudio, { once: true });

  // 4) Задания
  const missions = new MissionsManager(save);

  setProgress(65, 'Создание мира…');

  // 5) Игра
  const canvas = document.getElementById('game-canvas');
  const game = new Game({ canvas, saveManager: save, audio, sdk, missions });
  game.init();

  // Качество графики из настроек
  const perfManager = new PerformanceManager(game.renderer);
  if (save.data.settings.quality) {
    perfManager.setQuality(save.data.settings.quality);
    game.setQuality(save.data.settings.quality);
  }

  setProgress(80, 'Настройка интерфейса…');

  // 6) Интерфейс
  const ui = new UIManager({
    root: document.getElementById('ui-root'),
    game,
    save,
    missions,
    audio,
    sdk,
  });
  ui.onQualityChange((q) => {
    perfManager.setQuality(q);
    game.setQuality(q);
  });
  ui.showScreen('menu');

  // 7) Ввод
  const input = new InputManager(window, canvas);
  input.on('left', () => game.moveLeft());
  input.on('right', () => game.moveRight());
  input.on('jump', () => game.jump());
  input.on('roll', () => game.roll());
  input.on('board', () => game.activateBoard());
  input.on('pause', () => {
    if (game.state === 'playing') {
      game.pause();
    } else if (game.state === 'paused') {
      game.resume();
    }
  });

  // 8) Ресайз
  const onResize = () => {
    game.resize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 150));

  // 9) Главный цикл
  setProgress(95, 'Готово!');
  let lastTime = performance.now();
  let fpsAccumulator = 0;
  let fpsFrames = 0;
  let fpsValue = 60;

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    // FPS-метрика для адаптивного качества
    fpsAccumulator += dt;
    fpsFrames++;
    if (fpsAccumulator > 0.5) {
      fpsValue = fpsFrames / fpsAccumulator;
      fpsAccumulator = 0;
      fpsFrames = 0;
      perfManager.update(dt, fpsValue);
    }

    game.update(dt);
    game.renderer.render(game.scene, game.camera);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // Скрываем загрузочный экран
  setProgress(100, 'Погнали!');
  setTimeout(() => {
    loadingScreen.classList.add('hidden');
  }, 350);

  // Сохранение при уходе со страницы
  window.addEventListener('beforeunload', () => save.saveNow());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      save.saveNow();
      if (game.state === 'playing') game.pause();
    }
  });
}

boot().catch((err) => {
  console.error('[Boot] Критическая ошибка:', err);
  if (loadingTip) loadingTip.textContent = 'Ошибка загрузки. Обновите страницу.';
});
