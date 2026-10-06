import { bus } from '../core/EventBus.js';
import { audio } from '../core/AudioManager.js';

const MODAL_ICONS = {
  close: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`,
  checkCircle: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`,
  car: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.5 3.1C2 11.4 2 11.7 2 12v4c0 .6.4 1 1 1h2"></path><circle cx="7" cy="17" r="2"></circle><path d="M9 17h6"></path><circle cx="17" cy="17" r="2"></circle></svg>`,
  calendarClock: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line><circle cx="12" cy="15" r="3"></circle><polyline points="12 14 12 15 13.5 15"></polyline></svg>`,
  vacate: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>`,
  park: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="4"></rect><path d="M9 17V7h4a3 3 0 0 1 0 6H9"></path></svg>`,
  reserve: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>`,
  ruler: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.3 8.7 8.7 21.3c-1 1-2.5 1-3.4 0l-2.6-2.6c-1-1-1-2.5 0-3.4L15.3 2.7c1-1 2.5-1 3.4 0l2.6 2.6c1 1 1 2.5 0 3.4Z"></path><path d="m14.5 3.5 2 2"></path><path d="m11.5 6.5 2 2"></path><path d="m8.5 9.5 2 2"></path><path d="m5.5 12.5 2 2"></path></svg>`,
  rate: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>`,
  pin: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"></path><circle cx="12" cy="10" r="3"></circle></svg>`,
  zap: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>`,
  handicap: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="4" r="2"></circle><path d="m5 10 3 1v5M19 21a6 6 0 0 1-6-6h3l2 4M9 18a5 5 0 1 1 5-5"></path></svg>`,
  star: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`
};

/**
 * SlotModal - Slide-over drawer for comprehensive slot inspection,
 * vehicle data, and real-time status management.
 */
export class SlotModal {
  constructor(parent = null) {
    this.parent = parent;
    this.currentSlot = null;
    this.el = document.createElement('div');
    this.el.className = 'slot-modal-drawer';
    (this.parent || document.body).appendChild(this.el);

    this._bindEvents();
  }

  _bindEvents() {
    bus.on('slot:selected', (slot) => {
      this.open(slot);
    });

    bus.on('slot:modal-close', () => {
      this.close();
    });
  }

  open(slot) {
    this.currentSlot = slot;
    this._render();
    this.el.classList.add('open');
  }

  close() {
    this.el.classList.remove('open');
    bus.emit('slot:deselected');
  }

  _render() {
    if (!this.currentSlot) return;

    const s = this.currentSlot;

    // Status hero banner configuration
    const statusHeroConfig = {
      available: {
        title: 'Chỗ đỗ đang sẵn sàng',
        sub: 'Ready for Arrival',
        badge: 'Trống (Available)',
        icon: MODAL_ICONS.checkCircle,
        dotClass: 'dot-avail',
        cardClass: 'hero-status-avail'
      },
      occupied: {
        title: 'Vị trí đang có xe đỗ',
        sub: 'Currently Occupied',
        badge: 'Đang đỗ (Occupied)',
        icon: MODAL_ICONS.car,
        dotClass: 'dot-occ',
        cardClass: 'hero-status-occ'
      },
      reserved: {
        title: 'Vị trí đã được đặt trước',
        sub: 'Reserved Bay',
        badge: 'Đã đặt (Reserved)',
        icon: MODAL_ICONS.calendarClock,
        dotClass: 'dot-res',
        cardClass: 'hero-status-res'
      }
    };

    const hero = statusHeroConfig[s.status] || statusHeroConfig.available;

    // Vehicle Telematics Section (when occupied)
    let vehicleSection = '';
    if (s.status === 'occupied' && s.vehicle) {
      vehicleSection = `
        <div class="modal-section telematics-section">
          <div class="section-title-row">
            <span class="sec-label">Thông tin phương tiện</span>
            <span class="telematics-badge">Telematics Live</span>
          </div>

          <!-- Official License Plate Mockup -->
          <div class="plate-card-container">
            <div class="vietnam-license-plate">
              <div class="plate-inner">
                <span class="plate-badge-ico">${MODAL_ICONS.car}</span>
                <span class="plate-number font-mono">${s.vehicle.plate}</span>
              </div>
            </div>
          </div>

          <div class="telematics-grid">
            <div class="tele-item">
              <span class="tele-lbl">Dòng xe:</span>
              <span class="tele-val font-bold">${s.vehicle.type ? s.vehicle.type.toUpperCase() : 'SEDAN'}</span>
            </div>
            <div class="tele-item">
              <span class="tele-lbl">Màu sơn:</span>
              <span class="tele-val color-badge">
                <span class="color-dot" style="background-color: ${s.vehicle.color}"></span>
                ${s.vehicle.color}
              </span>
            </div>
            <div class="tele-item">
              <span class="tele-lbl">Thời gian vào:</span>
              <span class="tele-val font-mono">${s.vehicle.parkedAt || 'Vừa đỗ'}</span>
            </div>
            <div class="tele-item">
              <span class="tele-lbl">Trạng thái:</span>
              <span class="tele-val text-emerald font-semibold">Đã khóa chốt an toàn</span>
            </div>
          </div>
        </div>
      `;
    } else if (s.status === 'reserved') {
      vehicleSection = `
        <div class="modal-section reservation-section">
          <div class="section-title-row">
            <span class="sec-label">Chi tiết đặt trước</span>
            <span class="reservation-badge">VIP Pass</span>
          </div>
          <div class="reservation-card">
            <div class="res-row">
              <span class="lbl">Mã khách hàng:</span>
              <span class="val font-mono font-bold">${s.reservedBy || 'Khách vãng lai'}</span>
            </div>
            <div class="res-row">
              <span class="lbl">Hiệu lực đến:</span>
              <span class="val text-amber font-semibold">${s.reservedUntil || '18:00 hôm nay'}</span>
            </div>
            <div class="res-row">
              <span class="lbl">Mã xác thực:</span>
              <span class="val font-mono text-xs text-muted">TOKEN-${Math.floor(100000 + Math.random() * 900000)}</span>
            </div>
          </div>
        </div>
      `;
    }

    // Amenities chips
    const amenities = [];
    if (s.isEV) amenities.push(`<span class="spec-amenity-chip chip-ev">${MODAL_ICONS.zap} Trạm sạc EV 22kW</span>`);
    if (s.isHandicap) amenities.push(`<span class="spec-amenity-chip chip-handicap">${MODAL_ICONS.handicap} Xe lăn ưu tiên</span>`);
    if (s.isVIP) amenities.push(`<span class="spec-amenity-chip chip-vip">${MODAL_ICONS.star} VIP Priority Bay</span>`);
    if (amenities.length === 0) amenities.push(`<span class="spec-amenity-chip chip-std">Vị trí tiêu chuẩn</span>`);

    this.el.innerHTML = `
      <!-- Modal Header -->
      <div class="modal-header">
        <div class="modal-header-titles">
          <div class="modal-breadcrumb">
            <span class="bc-building">3D PARKING</span>
            <span class="bc-sep">/</span>
            <span class="bc-floor">${s.floorName.toUpperCase()}</span>
          </div>
          <h2 class="modal-title font-mono">VỊ TRÍ ${s.id}</h2>
        </div>
        <button id="modal-close-btn" class="close-btn" title="Đóng bảng chi tiết" aria-label="Đóng">
          ${MODAL_ICONS.close}
        </button>
      </div>

      <div class="modal-body">
        <!-- Hero Status Card -->
        <div class="status-hero-card ${hero.cardClass}">
          <div class="hero-icon-wrap">
            ${hero.icon}
          </div>
          <div class="hero-content">
            <span class="hero-title">${hero.title}</span>
            <span class="hero-sub">${hero.sub}</span>
          </div>
          <span class="hero-pill">
            <span class="stat-dot ${hero.dotClass}"></span>
            ${hero.badge}
          </span>
        </div>

        <!-- Specifications Grid -->
        <div class="modal-section">
          <div class="section-title-row">
            <span class="sec-label">Thông số kỹ thuật</span>
          </div>
          <div class="specs-grid">
            <div class="spec-card">
              <span class="spec-ico">${MODAL_ICONS.ruler}</span>
              <div class="spec-meta">
                <span class="spec-lbl">Kích thước</span>
                <span class="spec-val font-mono">${s.width}m × ${s.length}m</span>
              </div>
            </div>
            <div class="spec-card">
              <span class="spec-ico">${MODAL_ICONS.rate}</span>
              <div class="spec-meta">
                <span class="spec-lbl">Giá gửi xe</span>
                <span class="spec-val text-accent font-bold">${s.hourlyRate}</span>
              </div>
            </div>
            <div class="spec-card">
              <span class="spec-ico">${MODAL_ICONS.pin}</span>
              <div class="spec-meta">
                <span class="spec-lbl">Tọa độ 3D</span>
                <span class="spec-val font-mono text-xs">X:${s.position.x.toFixed(1)}, Z:${s.position.z.toFixed(1)}</span>
              </div>
            </div>
            <div class="spec-card spec-card-wide">
              <div class="spec-amenities-row">
                ${amenities.join('')}
              </div>
            </div>
          </div>
        </div>

        ${vehicleSection}

        <!-- Realtime Simulation Actions -->
        <div class="modal-section">
          <div class="section-title-row">
            <span class="sec-label">Mô phỏng tác vụ thực tế</span>
          </div>
          <div class="action-buttons-grid">
            ${s.status !== 'available' ? `
              <button id="btn-set-available" class="btn-action btn-vacate" aria-label="Giải phóng vị trí">
                <span class="btn-icon">${MODAL_ICONS.vacate}</span>
                <span class="btn-text">
                  <span class="btn-main">Giải phóng chỗ đỗ</span>
                  <span class="btn-sub">Vacate & Free Bay</span>
                </span>
              </button>
            ` : ''}

            ${s.status !== 'occupied' ? `
              <button id="btn-set-occupied" class="btn-action btn-occupy" aria-label="Cho xe vào đỗ">
                <span class="btn-icon">${MODAL_ICONS.park}</span>
                <span class="btn-text">
                  <span class="btn-main">Cho xe vào đỗ</span>
                  <span class="btn-sub">Park Vehicle Here</span>
                </span>
              </button>
            ` : ''}

            ${s.status !== 'reserved' ? `
              <button id="btn-set-reserved" class="btn-action btn-reserve" aria-label="Đặt trước vị trí">
                <span class="btn-icon">${MODAL_ICONS.reserve}</span>
                <span class="btn-text">
                  <span class="btn-main">Đặt trước vị trí</span>
                  <span class="btn-sub">Reserve This Bay</span>
                </span>
              </button>
            ` : ''}
          </div>
        </div>
      </div>
    `;

    // Button actions
    this.el.querySelector('#modal-close-btn').addEventListener('click', () => {
      this.close();
    });

    const btnVacate = this.el.querySelector('#btn-set-available');
    if (btnVacate) {
      btnVacate.addEventListener('click', () => {
        this._updateStatus('available');
      });
    }

    const btnOccupy = this.el.querySelector('#btn-set-occupied');
    if (btnOccupy) {
      btnOccupy.addEventListener('click', () => {
        this._updateStatus('occupied');
      });
    }

    const btnReserve = this.el.querySelector('#btn-set-reserved');
    if (btnReserve) {
      btnReserve.addEventListener('click', () => {
        this._updateStatus('reserved');
      });
    }
  }

  _updateStatus(newStatus) {
    if (!this.currentSlot) return;
    audio.playSuccess();

    const prevStatus = this.currentSlot.status;
    this.currentSlot.status = newStatus;

    if (newStatus === 'available') {
      // Remove vehicle from 3D scene
      if (prevStatus === 'occupied') {
        bus.emit('slot:vacate-vehicle', this.currentSlot);
      }
      this.currentSlot.vehicle = null;
      this.currentSlot.reservedBy = null;
      this.currentSlot.reservedUntil = null;
    } else if (newStatus === 'occupied') {
      // Add vehicle to 3D scene
      this.currentSlot.vehicle = {
        type: 'sedan',
        color: '#ffffff',
        plate: '29A-' + Math.floor(10000 + Math.random() * 90000),
        parkedAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
      };
      bus.emit('slot:park-vehicle', this.currentSlot);
    } else if (newStatus === 'reserved') {
      // Remove existing car if transitioning from occupied
      if (prevStatus === 'occupied') {
        bus.emit('slot:vacate-vehicle', this.currentSlot);
        this.currentSlot.vehicle = null;
      }
      this.currentSlot.reservedBy = 'User#' + Math.floor(1000 + Math.random() * 9000);
      this.currentSlot.reservedUntil = 'Trong 2 giờ';
    }

    bus.emit('slot:updated', this.currentSlot);
    this._render();
  }

  destroy() {
    if (this.el && this.el.parentNode) {
      this.el.parentNode.removeChild(this.el);
    }
    this.el = null;
  }
}
