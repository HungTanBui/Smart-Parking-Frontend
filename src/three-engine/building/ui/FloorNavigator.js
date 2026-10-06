import { bus } from '../core/EventBus.js';
import { audio } from '../core/AudioManager.js';

/**
 * FloorNavigator - Bottom carousel matching the reference screenshot design
 * Allows cycling through floors (< floor_3 >) and returning to building overview.
 */
export class FloorNavigator {
  constructor(floors, parent = null) {
    this.floors = floors;
    this.parent = parent;
    this.currentFloorIndex = null; // null = overview, 0..3 = isolated

    this.container = document.createElement('div');
    this.container.className = 'floor-navigator-wrapper';

    this._render();
    (this.parent || document.body).appendChild(this.container);

    this._bindEvents();
  }

  _render() {
    const activeLabel = this.currentFloorIndex === null
      ? 'Building Overview'
      : (this.floors[this.currentFloorIndex]?.name || `Floor ${this.currentFloorIndex}`);

    this.container.innerHTML = `
      <div class="floor-navigator-bar">
        <button id="btn-prev-floor" class="nav-arrow" title="Previous Floor">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
        </button>
        <button id="btn-current-floor" class="nav-label" title="Click to toggle overview">
          <span class="floor-indicator-dot ${this.currentFloorIndex !== null ? 'active' : ''}"></span>
          <span id="nav-floor-text">${activeLabel}</span>
        </button>
        <button id="btn-next-floor" class="nav-arrow" title="Next Floor">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <polyline points="9 18 15 12 9 6"></polyline>
          </svg>
        </button>
      </div>
      <div class="floor-pills-row">
        <button class="floor-pill ${this.currentFloorIndex === null ? 'selected' : ''}" data-floor="overview">All Tiers</button>
        ${this.floors.map((f) => `
          <button class="floor-pill ${this.currentFloorIndex === f.index ? 'selected' : ''}" data-floor="${f.index}">
            ${f.shortName}
          </button>
        `).join('')}
      </div>
    `;

    // Bind DOM events
    this.container.querySelector('#btn-prev-floor').addEventListener('click', () => {
      this.stepFloor(-1);
    });

    this.container.querySelector('#btn-next-floor').addEventListener('click', () => {
      this.stepFloor(1);
    });

    this.container.querySelector('#btn-current-floor').addEventListener('click', () => {
      if (this.currentFloorIndex !== null) {
        this.selectFloor(null);
      } else {
        this.selectFloor(3); // Start with rooftop
      }
    });

    this.container.querySelectorAll('.floor-pill').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = e.currentTarget.dataset.floor;
        this.selectFloor(target === 'overview' ? null : parseInt(target, 10));
      });
    });
  }

  stepFloor(delta) {
    audio.playClick();
    if (this.currentFloorIndex === null) {
      this.selectFloor(delta > 0 ? 0 : this.floors.length - 1);
      return;
    }

    let next = this.currentFloorIndex + delta;
    if (next < 0) next = this.floors.length - 1;
    if (next >= this.floors.length) next = 0;

    this.selectFloor(next);
  }

  selectFloor(floorIndex) {
    this.currentFloorIndex = floorIndex;
    this._updateUI();
    bus.emit('ui:isolate-floor', this.currentFloorIndex);
  }

  _updateUI() {
    const textEl = this.container.querySelector('#nav-floor-text');
    const dotEl = this.container.querySelector('.floor-indicator-dot');

    const activeLabel = this.currentFloorIndex === null
      ? 'Building Overview'
      : (this.floors[this.currentFloorIndex]?.name || `Floor ${this.currentFloorIndex}`);

    if (textEl) textEl.textContent = activeLabel;
    if (dotEl) {
      if (this.currentFloorIndex !== null) dotEl.classList.add('active');
      else dotEl.classList.remove('active');
    }

    this.container.querySelectorAll('.floor-pill').forEach((btn) => {
      const target = btn.dataset.floor;
      if (
        (target === 'overview' && this.currentFloorIndex === null) ||
        (parseInt(target, 10) === this.currentFloorIndex)
      ) {
        btn.classList.add('selected');
      } else {
        btn.classList.remove('selected');
      }
    });
  }

  _bindEvents() {
    bus.on('floor:isolated', (data) => {
      this.currentFloorIndex = data ? data.floorIndex : null;
      this._updateUI();
    });
  }

  destroy() {
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    this.container = null;
  }
}
