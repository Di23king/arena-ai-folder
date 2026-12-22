// Смоук-тест: загрузка игры, проверка консольных ошибок, скриншоты меню и забега.
import { chromium } from 'playwright';

const url = process.env.GAME_URL || 'http://127.0.0.1:5173/';
const errors = [];
const warnings = [];

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

page.on('console', (msg) => {
  const type = msg.type();
  if (type === 'error') errors.push(msg.text());
  if (type === 'warning') warnings.push(msg.text());
});
page.on('pageerror', (err) => errors.push('PAGEERROR: ' + err.message));

console.log('Открываю', url);
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

// Ждём исчезновения экрана загрузки
await page.waitForSelector('#loading-screen.hidden', { timeout: 30000 }).catch(() => {
  warnings.push('Экран загрузки не скрылся за 30 с');
});
await page.waitForTimeout(1500);

// Проверяем меню
const menuVisible = await page.isVisible('#screen-menu');
console.log('Главное меню видно:', menuVisible);
await page.screenshot({ path: 'smoke-menu.png' });

// Запуск забега
await page.click('#btn-play');
await page.waitForTimeout(2500);
const hudVisible = await page.isVisible('#screen-hud');
console.log('HUD виден:', hudVisible);

// Управление: влево, прыжок, подкат, доска
await page.keyboard.press('KeyA');
await page.waitForTimeout(400);
await page.keyboard.press('Space');
await page.waitForTimeout(400);
await page.keyboard.press('KeyS');
await page.waitForTimeout(400);
await page.keyboard.press('KeyE');
await page.waitForTimeout(1200);
await page.screenshot({ path: 'smoke-run.png' });

// Проверяем, что дистанция растёт
const dist1 = await page.textContent('#hud-distance').catch(() => '0');
await page.waitForTimeout(1500);
const dist2 = await page.textContent('#hud-distance').catch(() => '0');
console.log('Дистанция:', dist1, '->', dist2);

// Пауза
await page.keyboard.press('Escape');
await page.waitForTimeout(700);
const pauseVisible = await page.isVisible('#screen-pause');
console.log('Пауза видна:', pauseVisible);
await page.screenshot({ path: 'smoke-pause.png' });

// В меню
await page.click('#pa-quit');
await page.waitForTimeout(800);

// Экраны
for (const [btn, shot] of [
  ['#btn-characters', 'smoke-characters.png'],
  ['#btn-upgrades', 'smoke-upgrades.png'],
  ['#btn-missions', 'smoke-missions.png'],
]) {
  await page.click(btn).catch(() => {});
  await page.waitForTimeout(600);
  await page.screenshot({ path: shot });
  await page.click('#ch-back, #up-back, #ms-back').catch(() => {});
  await page.waitForTimeout(400);
}

console.log('\n=== РЕЗУЛЬТАТ ===');
console.log('Ошибки:', errors.length);
errors.forEach((e) => console.log('  ✗', e));
console.log('Предупреждения:', warnings.length);
warnings.forEach((w) => console.log('  !', w.slice(0, 200)));

await browser.close();
process.exit(errors.length > 0 ? 1 : 0);
