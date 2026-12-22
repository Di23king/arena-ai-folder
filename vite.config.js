import { defineConfig } from 'vite';

// Сборка под Яндекс Игры: относительные пути, чтобы игра
// корректно грузилась с любого поддомена/пути платформы.
export default defineConfig({
  base: './',
  server: {
    host: true,
    port: 5173,
    // Разрешаем доступ с любого хоста (превью-прокси, локальная сеть)
    allowedHosts: true,
  },
  build: {
    target: 'es2019',
    outDir: 'dist',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
    sourcemap: false,
  },
});
