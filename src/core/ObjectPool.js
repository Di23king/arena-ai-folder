/**
 * Универсальный пул объектов (Object Pooling).
 * Используется для монет, препятствий, бонусов и блоков трека,
 * чтобы избежать частого выделения/удаления памяти (ТЗ раздел 16).
 */
export class ObjectPool {
  constructor(createFn, resetFn, initialSize = 0) {
    this._createFn = createFn;
    this._resetFn = resetFn;
    this._free = [];
    this._active = new Set();
    for (let i = 0; i < initialSize; i++) {
      this._free.push(this._createFn());
    }
  }

  acquire() {
    const obj = this._free.length > 0 ? this._free.pop() : this._createFn();
    this._active.add(obj);
    return obj;
  }

  release(obj) {
    if (!this._active.has(obj)) return;
    this._active.delete(obj);
    if (this._resetFn) this._resetFn(obj);
    this._free.push(obj);
  }

  releaseAll() {
    for (const obj of this._active) {
      if (this._resetFn) this._resetFn(obj);
      this._free.push(obj);
    }
    this._active.clear();
  }

  forEachActive(fn) {
    this._active.forEach(fn);
  }

  get activeCount() {
    return this._active.size;
  }
}
