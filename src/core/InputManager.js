/**
 * Менеджер ввода. Поддерживает клавиатуру (ПК) и свайпы/тапы (телефон/планшет).
 * Эмитит абстрактные действия: 'left','right','jump','roll','board','pause'.
 */
export class InputManager {
  constructor(target = window, domElement = null) {
    this.target = target;
    this.dom = domElement;
    this.listeners = new Map(); // action -> Set<fn>
    this.enabled = true;

    // Состояние клавиш (для удержания)
    this.keys = { left: false, right: false };

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onTouchStart = this._onTouchStart.bind(this);
    this._onTouchEnd = this._onTouchEnd.bind(this);
    this._onTouchMove = this._onTouchMove.bind(this);

    this._touchStart = null;
    this._lastTap = 0;

    this._bind();
  }

  on(action, fn) {
    if (!this.listeners.has(action)) this.listeners.set(action, new Set());
    this.listeners.get(action).add(fn);
    return () => this.listeners.get(action)?.delete(fn);
  }

  emit(action, data) {
    if (!this.enabled) return;
    const set = this.listeners.get(action);
    if (set) set.forEach((fn) => fn(data));
  }

  _bind() {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);

    const dom = this.dom || document.body;
    dom.addEventListener('touchstart', this._onTouchStart, { passive: false });
    dom.addEventListener('touchend', this._onTouchEnd, { passive: false });
    dom.addEventListener('touchmove', this._onTouchMove, { passive: false });
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    const dom = this.dom || document.body;
    dom.removeEventListener('touchstart', this._onTouchStart);
    dom.removeEventListener('touchend', this._onTouchEnd);
    dom.removeEventListener('touchmove', this._onTouchMove);
  }

  _onKeyDown(e) {
    if (!this.enabled) return;
    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        this.emit('left');
        break;
      case 'ArrowRight':
      case 'KeyD':
        this.emit('right');
        break;
      case 'ArrowUp':
      case 'KeyW':
      case 'Space':
        e.preventDefault();
        this.emit('jump');
        break;
      case 'ArrowDown':
      case 'KeyS':
        this.emit('roll');
        break;
      case 'KeyE':
        this.emit('board');
        break;
      case 'Escape':
        this.emit('pause');
        break;
      default:
        break;
    }
  }

  _onKeyUp(e) {
    // зарезервировано под удержание (пока не требуется)
  }

  _onTouchStart(e) {
    if (!this.enabled || e.touches.length === 0) return;
    const t = e.touches[0];
    this._touchStart = { x: t.clientX, y: t.clientY, time: performance.now() };
    // Короткое двойное нажатие = активация доски
    const now = performance.now();
    if (now - this._lastTap < 300) {
      this.emit('board');
      this._lastTap = 0;
    } else {
      this._lastTap = now;
    }
  }

  _onTouchMove(e) {
    if (!this.enabled) e.preventDefault();
  }

  _onTouchEnd(e) {
    if (!this.enabled || !this._touchStart) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - this._touchStart.x;
    const dy = t.clientY - this._touchStart.y;
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);
    const threshold = 30;

    if (adx < threshold && ady < threshold) {
      // Это был тап, не свайп — ничего не делаем (двойной тап обработан в start)
    } else if (adx > ady) {
      if (dx > 0) this.emit('right');
      else this.emit('left');
    } else {
      if (dy < 0) this.emit('jump');
      else this.emit('roll');
    }
    this._touchStart = null;
  }

  setEnabled(v) {
    this.enabled = v;
  }
}
