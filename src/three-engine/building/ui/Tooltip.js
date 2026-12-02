import { bus } from '../core/EventBus.js';

/**
 * Tooltip - Minimal cursor-tracking floating HUD preview showing slot ID
 */
export class Tooltip {
  constructor(parent = null) {
    this.parent = parent;
    this.el = document.createElement('div');
    this.el.className = 'slot-tooltip';
    this.el.style.display = 'none';
    (this.parent || document.body).appendChild(this.el);

    this._bindEvents();
  }

  _bindEvents() {
    bus.on('slot:hover', ({ slot, clientX, clientY }) => {
      this.show(slot, clientX, clientY);
    });

    bus.on('tooltip:hide', () => {
      this.hide();
    });
  }

  show(slot, x, y) {
    if (!slot) return;

    if (slot.isPenaltyBlocked) {
      this.el.textContent = `${slot.id} · Ô thuộc khu vực phạt, không đặt được`;
    } else if (slot.isPenaltySlot || slot.isPenaltyZone) {
      this.el.textContent = `${slot.id} · Khu phạt`;
    } else {
      this.el.textContent = slot.id;
    }

    // Position tooltip offset from cursor
    const pad = 12;
    let left = x + pad;
    let top = y + pad;

    const width = slot.isPenaltyBlocked ? 260 : slot.isPenaltySlot || slot.isPenaltyZone ? 150 : 80;
    const height = 28;
    if (left + width > window.innerWidth) {
      left = x - width - pad;
    }
    if (top + height > window.innerHeight) {
      top = y - height - pad;
    }

    this.el.style.left = `${left}px`;
    this.el.style.top = `${top}px`;
    this.el.style.display = 'block';
  }

  hide() {
    this.el.style.display = 'none';
  }

  destroy() {
    if (this.el && this.el.parentNode) {
      this.el.parentNode.removeChild(this.el);
    }
    this.el = null;
  }
}
