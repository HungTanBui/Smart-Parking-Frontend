import { bus } from '../core/EventBus.js';

const ICONS = {
  building: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18M3 7v14M21 7v14M6 11h4M6 15h4M14 11h4M14 15h4M9 21v-4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v4M12 3l9 4M12 3L3 7"></path></svg>`,
  rate: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>`,
  car: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.5 3.1C2 11.4 2 11.7 2 12v4c0 .6.4 1 1 1h2"></path><circle cx="7" cy="17" r="2"></circle><path d="M9 17h6"></path><circle cx="17" cy="17" r="2"></circle></svg>`,
  clock: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`,
  zap: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>`,
  handicap: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="4" r="2"></circle><path d="m5 10 3 1v5M19 21a6 6 0 0 1-6-6h3l2 4M9 18a5 5 0 1 1 5-5"></path></svg>`,
  star: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`,
  arrowRight: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="9 18 15 12 9 6"></polyline></svg>`
};

/**
 * Tooltip - Glassmorphic cursor-tracking floating HUD preview for parking slots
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
    const statusMap = {
      available: {
        text: 'Còn trống',
        sub: 'Available',
        dotClass: 'dot-avail',
        pillClass: 'status-available',
        borderClass: 'border-status-avail'
      },
      occupied: {
        text: 'Đang đỗ',
        sub: 'Occupied',
        dotClass: 'dot-occ',
        pillClass: 'status-occupied',
        borderClass: 'border-status-occ'
      },
      reserved: {
        text: 'Đã đặt',
        sub: 'Reserved',
        dotClass: 'dot-res',
        pillClass: 'status-reserved',
        borderClass: 'border-status-res'
      }
    };

    const status = statusMap[slot.status] || statusMap.available;

    // Reset status border classes
    this.el.classList.remove('border-status-avail', 'border-status-occ', 'border-status-res');
    this.el.classList.add(status.borderClass);

    let vehicleHtml = '';
    if (slot.status === 'occupied' && slot.vehicle) {
      vehicleHtml = `
        <div class="tooltip-row tooltip-vehicle-row">
          <span class="label">${ICONS.car} Xe đỗ:</span>
          <span class="val font-mono font-bold text-accent">${slot.vehicle.plate}</span>
        </div>
      `;
    } else if (slot.status === 'reserved') {
      vehicleHtml = `
        <div class="tooltip-row">
          <span class="label">${ICONS.clock} Giữ đến:</span>
          <span class="val">${slot.reservedUntil || '18:00'}</span>
        </div>
      `;
    }

    let badgeHtml = '';
    if (slot.isEV) badgeHtml += `<span class="badge ev">${ICONS.zap} Sạc EV</span>`;
    if (slot.isHandicap) badgeHtml += `<span class="badge handicap">${ICONS.handicap} Ưu tiên</span>`;
    if (slot.isVIP) badgeHtml += `<span class="badge vip">${ICONS.star} VIP</span>`;

    this.el.innerHTML = `
      <div class="tooltip-header">
        <div class="tooltip-title-group">
          <span class="slot-id font-mono font-bold">${slot.id}</span>
          <span class="tooltip-floor-tag">${slot.floorName}</span>
        </div>
        <span class="status-pill ${status.pillClass}">
          <span class="stat-dot ${status.dotClass}"></span>
          ${status.text}
        </span>
      </div>
      <div class="tooltip-body">
        <div class="tooltip-row">
          <span class="label">${ICONS.rate} Đơn giá:</span>
          <span class="val text-highlight">${slot.hourlyRate}</span>
        </div>
        ${vehicleHtml}
        ${badgeHtml ? `<div class="tooltip-badges">${badgeHtml}</div>` : ''}
      </div>
      <div class="tooltip-footer">
        <span>Xem chi tiết & điều khiển</span>
        ${ICONS.arrowRight}
      </div>
    `;

    // Position tooltip offset from cursor
    const pad = 16;
    let left = x + pad;
    let top = y + pad;

    // Prevent overflow outside viewport
    const width = 250;
    const height = 150;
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
