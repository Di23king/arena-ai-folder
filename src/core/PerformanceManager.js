import * as THREE from 'three';
import { GAME_CONFIG } from '../config/gameConfig.js';

/**
 * Адаптивное качество графики (ТЗ раздел 16).
 * Подстраивает pixelRatio, тени, плотность частиц под устройство и FPS.
 */
export class PerformanceManager {
  constructor(renderer) {
    this.renderer = renderer;
    this.quality = GAME_CONFIG.performance.defaultQuality; // 'low' | 'medium' | 'high'
    this.fpsHistory = [];
    this.lastAdjust = 0;
    this.applied = null;
    this._apply();
  }

  setQuality(q) {
    this.quality = q;
    this._apply();
  }

  _apply() {
    let pixelRatio, shadows, maxLights, particleScale;
    if (this.quality === 'low') {
      pixelRatio = 0.7;
      shadows = false;
      maxLights = 1;
      particleScale = 0.4;
    } else if (this.quality === 'medium') {
      pixelRatio = 1.0;
      shadows = false;
      maxLights = 2;
      particleScale = 0.7;
    } else {
      pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      shadows = true;
      maxLights = 3;
      particleScale = 1.0;
    }
    pixelRatio = Math.min(pixelRatio, 2);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.shadowMap.enabled = shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxLights = maxLights;
    this.particleScale = particleScale;
    this.applied = { pixelRatio, shadows, maxLights, particleScale };
  }

  // Авто-понижение качества при просадках FPS
  update(dt, fps) {
    this.fpsHistory.push(fps);
    if (this.fpsHistory.length > 60) this.fpsHistory.shift();
    const now = performance.now();
    if (now - this.lastAdjust < 4000) return;
    const avg = this.fpsHistory.reduce((a, b) => a + b, 0) / this.fpsHistory.length;
    if (avg < 45 && this.quality !== 'low') {
      this.quality = this.quality === 'high' ? 'medium' : 'low';
      this._apply();
      this.lastAdjust = now;
    }
  }
}
