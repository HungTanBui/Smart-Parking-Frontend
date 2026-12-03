import { bus } from '../core/EventBus.js';
import { audio } from '../core/AudioManager.js';

/**
 * HotspotModal - Popup card when clicking any numbered hotspot ①..⑧
 */
export class HotspotModal {
  constructor(allHotspots, parent = null) {
    this.allHotspots = allHotspots;
    this.parent = parent;
    this.currentSpot = null;

    this.el = document.createElement('div');
    this.el.className = 'hotspot-modal-card';
    this.el.style.display = 'none';
    (this.parent || document.body).appendChild(this.el);

    this._bindEvents();
  }

  _bindEvents() {
    bus.on('hotspot:selected', (spot) => {
      if (!spot) {
        this.close();
        return;
      }
      this.open(spot);
    });
  }

  open(spot) {
    if (!spot) {
      this.close();
      return;
    }
    this.currentSpot = spot;
    audio.playClick();

    // Tự động chuyển góc cam đẹp ngay lập tức khi click vào số!
    bus.emit('camera:fly-to-hotspot', spot);

    this.el.innerHTML = `
      <div class="hotspot-modal-header">
        <div class="hotspot-num-badge">${spot.id}</div>
        <div class="hotspot-title-wrap">
          <span class="hotspot-tag">Architectural Feature Point</span>
          <h3 class="hotspot-title">${spot.name}</h3>
        </div>
        <button id="hotspot-close-btn" class="close-btn" title="Đóng">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
      <div class="hotspot-modal-body">
        <p class="hotspot-desc">${spot.description}</p>
      </div>
      <div class="hotspot-modal-footer">
        <div class="hotspot-status-badge">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.5">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
          <span>Góc Cam Đã Căn Chỉnh</span>
        </div>
        <button id="btn-reset-overview" class="btn-overview-reset" title="Quay lại góc nhìn toàn cảnh">
          Toàn cảnh
        </button>
      </div>
    `;

    this.el.querySelector('#hotspot-close-btn').addEventListener('click', () => {
      this.close();
    });

    const btnReset = this.el.querySelector('#btn-reset-overview');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        bus.emit('camera:preset', 'overview');
        this.close();
      });
    }

    // Tránh che khuất màn hình: Sử dụng nhãn nổi floating pill trực tiếp tại vị trí điểm theo đúng ảnh mẫu
    this.el.style.display = 'none';
  }

  close() {
    this.el.style.display = 'none';
    this.currentSpot = null;
  }

  destroy() {
    if (this.el && this.el.parentNode) {
      this.el.parentNode.removeChild(this.el);
    }
    this.el = null;
  }
}
