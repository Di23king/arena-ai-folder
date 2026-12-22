/**
 * Визуальные зоны мира (ТЗ раздел 5):
 * 1. Центральный город, 2. Промышленная зона,
 * 3. Жилой район, 4. Подземные тоннели.
 * Переходы — во время забега, без загрузочных экранов.
 */
export const ZONES = [
  {
    id: 'city',
    name: 'Центральный город',
    sky: 0x0b1026,
    fog: 0x0d1330,
    fogDensity: 0.011,
    ambient: 0x36427a,
    ambientIntensity: 0.85,
    hemiIntensity: 0.55,
    ground: 0x1b2242,
    groundEmissive: 0x0c1230,
    buildingColors: [0x2a3466, 0x35407c, 0x232c58, 0x3d2c6b],
    neonColors: [0x2de2e6, 0xff5d8f, 0x9b5de5, 0x00bbf9],
    propDensity: 1.0,
  },
  {
    id: 'industrial',
    name: 'Промышленная зона',
    sky: 0x1a1220,
    fog: 0x241726,
    fogDensity: 0.014,
    ambient: 0x6b4a4a,
    ambientIntensity: 0.9,
    hemiIntensity: 0.5,
    ground: 0x2c2431,
    groundEmissive: 0x140d18,
    buildingColors: [0x4a3c4e, 0x5c4a58, 0x3c2f3e, 0x54434f],
    neonColors: [0xff9e00, 0xff6b35, 0xffd23f, 0xff4d6d],
    propDensity: 1.1,
  },
  {
    id: 'residential',
    name: 'Жилой район',
    sky: 0x10122c,
    fog: 0x171a38,
    fogDensity: 0.012,
    ambient: 0x4a4e8a,
    ambientIntensity: 0.9,
    hemiIntensity: 0.6,
    ground: 0x232a4d,
    groundEmissive: 0x11142c,
    buildingColors: [0x3c4a80, 0x4a3c70, 0x2e4a72, 0x5c4a68],
    neonColors: [0x3ddc84, 0x2de2e6, 0xffd23f, 0xff5d8f],
    propDensity: 1.2,
  },
  {
    id: 'tunnel',
    name: 'Подземные тоннели',
    sky: 0x05060c,
    fog: 0x080a14,
    fogDensity: 0.028,
    ambient: 0x222640,
    ambientIntensity: 0.65,
    hemiIntensity: 0.3,
    ground: 0x181c2c,
    groundEmissive: 0x0a0c16,
    buildingColors: [0x1c2030, 0x232840, 0x161a28],
    neonColors: [0x2de2e6, 0x4cc9f0, 0x7b2cbf, 0x2de2e6],
    propDensity: 0.7,
  },
];

/** Получить зону по пройденной дистанции (в метрах). */
export function zoneAtDistance(distance, zoneLengthMeters) {
  const idx = Math.floor(Math.max(0, distance) / zoneLengthMeters) % ZONES.length;
  return ZONES[idx];
}

/** Индекс зоны по абсолютной позиции Z в мире. */
export function zoneIndexAt(z, zoneLengthMeters) {
  return Math.floor(Math.max(0, z) / zoneLengthMeters) % ZONES.length;
}
