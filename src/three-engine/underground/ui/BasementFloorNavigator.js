import { bus } from '../../building/core/EventBus.js';
import { audio } from '../../building/core/AudioManager.js';

/**
 * BasementFloorNavigator - Thanh chọn tầng hầm (dùng lại CSS .floor-navigator-* của bãi nhiều tầng).
 * "Toàn cảnh" = tòa nhà + mặt đất; B1 / B2 = xem riêng tầng hầm từ trên xuống.
 */
export class BasementFloorNavigator {
  constructor(floors, parent = null) {
    this.floors = floors;
    this.current = null;
    this.container = document.createElement('div');
    this.container.className = 'floor-navigator-wrapper';
    (parent || document.body).appendChild(this.container);
    this._render();
    this._unsub = bus.on('floor:isolated', (data) => {
      this.current = data ? data.floorIndex : null;
      this._update();
    });
  }

  _label() {
    return this.current === null ? 'Toàn cảnh tòa nhà' : (this.floors[this.current]?.name || '');
  }

  _render() {
    this.container.innerHTML = `
      <div class="floor-navigator-bar">
        <button class="nav-arrow" data-step="-1" title="Tầng trên">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"></polyline></svg>
        </button>
        <button class="nav-label" data-toggle="1" title="Bấm để chuyển toàn cảnh / B1">
          <span class="floor-indicator-dot"></span>
          <span class="nav-floor-text"></span>
        </button>
        <button class="nav-arrow" data-step="1" title="Tầng dưới">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg>
        </button>
      </div>
      <div class="floor-pills-row">
        <button class="floor-pill" data-floor="overview">Toàn cảnh</button>
        ${this.floors.map((f) => `<button class="floor-pill" data-floor="${f.index}">${f.shortName}</button>`).join('')}
      </div>`;

    this.container.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => this.step(Number(b.dataset.step))));
    this.container.querySelector('[data-toggle]').addEventListener('click', () => this.select(this.current === null ? 0 : null));
    this.container.querySelectorAll('.floor-pill').forEach((b) => b.addEventListener('click', () => {
      const f = b.dataset.floor;
      this.select(f === 'overview' ? null : Number(f));
    }));
    this._update();
  }

  step(delta) {
    audio.playClick?.();
    if (this.current === null) {
      this.select(delta > 0 ? 0 : this.floors.length - 1);
      return;
    }
    const next = this.current + delta;
    this.select(next < 0 || next >= this.floors.length ? null : next);
  }

  select(floorIndex) {
    this.current = floorIndex;
    this._update();
    bus.emit('ui:isolate-floor', floorIndex);
  }

  _update() {
    if (!this.container) return;
    this.container.querySelector('.nav-floor-text').textContent = this._label();
    this.container.querySelector('.floor-indicator-dot').classList.toggle('active', this.current !== null);
    this.container.querySelectorAll('.floor-pill').forEach((b) => {
      const f = b.dataset.floor;
      const on = (f === 'overview' && this.current === null) || Number(f) === this.current;
      b.classList.toggle('selected', on);
    });
  }

  destroy() {
    this._unsub?.();
    this.container?.parentNode?.removeChild(this.container);
    this.container = null;
  }
}
