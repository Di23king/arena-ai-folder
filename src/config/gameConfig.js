/**
 * Центральная конфигурация игры.
 * Все балансные параметры вынесены сюда для удобного тюнинга
 * (требование ТЗ раздела 11).
 */

export const GAME_CONFIG = {
  name: 'МетроБег: Неоновый Город',
  version: '1.0.0',
  storageKey: 'neon_runner_save_v1',

  // ---- Полосы движения ----
  lanes: {
    count: 3,
    width: 2.6,
    // X-координаты полос (лево, центр, право)
    positions: [-2.6, 0, 2.6],
    switchLerp: 14, // плавность перемещения между полосами
  },

  // ---- Игрок ----
  player: {
    gravity: -62,
    jumpVelocity: 19,
    rollDuration: 0.65,
    rollHeightScale: 0.45,
    baseScale: 1.0,
    startInvincibleTime: 1.2, // неуязвимость в начале забега
  },

  // ---- Скорость ----
  speed: {
    start: 13,
    max: 36,
    acceleration: 0.12,      // единиц в секунду
    perMeter: 0.0012,         // прибавка за каждый пройденный метр
    boostOnStart: 0,
  },

  // ---- Счёт / дистанция ----
  score: {
    perMeter: 1,             // очки за метр
    coinValue: 10,           // очки за монету
  },

  // ---- Монеты ----
  coins: {
    magnetBaseRadius: 3.2,
    magnetPerLevel: 0.9,
  },

  // ---- Бонусы (длительности по уровням улучшений 1..5) ----
  powerups: {
    magnet: {
      durations: [5, 7.5, 10, 12.5, 15],
      radiusByLevel: [4, 5, 6, 7, 8],
    },
    jetpack: {
      durations: [6, 9, 12, 14, 16],
      flyHeight: 4.6,
    },
    superSneakers: {
      durations: [6, 9, 12, 14, 16],
      jumpMultiplier: 1.35,
    },
    multiplier: {
      // значение множителя по уровню улучшения (x2 .. x6)
      values: [2, 3, 4, 5, 6],
      durations: [10, 12, 14, 16, 18],
    },
  },

  // ---- Доски ----
  boards: {
    invincibleAfterHit: 1.6, // неуязвимость после потери доски
    defaultCharges: 3,
  },

  // ---- Зоны мира ----
  world: {
    segmentLength: 24,       // длина одного блока трека
    visibleSegments: 14,     // сколько блоков держим в памяти
    recycleBehindZ: 14,      // отодвигаем блоки позади игрока
    zoneLengthMeters: 700,   // длина одной визуальной зоны
    fogDensity: 0.012,
  },

  // ---- Камера ----
  camera: {
    fov: 62,
    behind: 7.5,             // позади персонажа
    height: 4.2,             // немного сверху
    lookAtHeight: 1.2,
    followLerp: 9,
  },

  // ---- Персонажи ----
  characters: [
    {
      id: 'nova',
      name: 'Нова',
      color: 0xff5d8f,
      accent: 0x2de2e6,
      unlock: 'default',
      description: 'Стартовый бегун. Быстрая и ловкая.',
    },
    {
      id: 'bolt',
      name: 'Болт',
      color: 0x4cc9f0,
      accent: 0xf72585,
      unlock: 'distance',
      unlockMeters: 10000,
      description: 'Открывается после 10 000 м общей дистанции.',
    },
    {
      id: 'ember',
      name: 'Эмбер',
      color: 0xff9e00,
      accent: 0x7b2cbf,
      unlock: 'distance',
      unlockMeters: 30000,
      description: 'Открывается после 30 000 м общей дистанции.',
    },
  ],

  // ---- Доски (дизайны) ----
  boardDesigns: [
    { id: 'neon', name: 'Неоновая', color: 0x2de2e6, accent: 0xff5d8f, unlock: 'default' },
    { id: 'flame', name: 'Пламенная', color: 0xff6b35, accent: 0xffd23f, unlock: 'default' },
    { id: 'void', name: 'Пустотная', color: 0x7b2cbf, accent: 0x4cc9f0, unlock: 'reward' },
    { id: 'gold', name: 'Золотая', color: 0xffd700, accent: 0xff8c00, unlock: 'achievement', achievement: 'distance5000' },
  ],

  // ---- Улучшения ----
  upgrades: [
    { id: 'magnet', name: 'Магнит', desc: 'Время работы магнита', maxLevel: 5 },
    { id: 'jetpack', name: 'Джетпак', desc: 'Время полёта', maxLevel: 5 },
    { id: 'sneakers', name: 'Суперкроссовки', desc: 'Время суперпрыжков', maxLevel: 5 },
    { id: 'multiplier', name: 'Множитель', desc: 'Сила множителя очков', maxLevel: 5 },
  ],

  // ---- Ежедневные задания (шаблоны) ----
  missionTemplates: [
    { id: 'coins', name: 'Собрать монеты', target: 500, unit: 'монет', reward: 120, type: 'coins' },
    { id: 'distance', name: 'Пробежать дистанцию', target: 2000, unit: 'м', reward: 100, type: 'distance' },
    { id: 'magnet', name: 'Использовать магнит', target: 5, unit: 'раз', reward: 90, type: 'useMagnet' },
    { id: 'jetpack', name: 'Собрать джетпаки', target: 3, unit: 'шт', reward: 90, type: 'useJetpack' },
    { id: 'jumps', name: 'Выполнить прыжки', target: 20, unit: 'раз', reward: 80, type: 'jumps' },
    { id: 'boards', name: 'Использовать доску', target: 3, unit: 'раз', reward: 100, type: 'useBoard' },
  ],

  // ---- Магазин (за игровую валюту) ----
  shop: [
    { id: 'char_bolt', type: 'character', ref: 'bolt', name: 'Болт', price: 800, desc: 'Открыть персонажа Болт' },
    { id: 'char_ember', type: 'character', ref: 'ember', name: 'Эмбер', price: 2000, desc: 'Открыть персонажа Эмбер' },
    { id: 'board_void', type: 'board', ref: 'void', name: 'Доска «Пустотная»', price: 600, desc: 'Открыть дизайн доски' },
    { id: 'charge_pack', type: 'charges', name: '+5 зарядов доски', price: 300, desc: 'Пополнить заряды досок', amount: 5 },
    { id: 'coin_pack', type: 'coins', name: '+500 монет', price: 250, desc: 'Подкрепление монет', amount: 500 },
  ],

  // ---- Настройки производительности ----
  performance: {
    qualityLevels: ['low', 'medium', 'high'],
    defaultQuality: 'high',
  },
};

// Помощник: получить длительность бонуса по уровню улучшения (1..5)
export function getUpgradeDuration(type, level) {
  const arr = GAME_CONFIG.powerups[type]?.durations;
  if (!arr) return 0;
  return arr[Math.max(0, Math.min(4, level - 1))];
}

// Помощник: значение по уровню (для множителя)
export function getUpgradeValue(type, level) {
  const arr = GAME_CONFIG.powerups[type]?.values;
  if (!arr) return 1;
  return arr[Math.max(0, Math.min(4, level - 1))];
}
