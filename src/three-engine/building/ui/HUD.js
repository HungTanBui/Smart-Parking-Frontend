import { bus } from '../core/EventBus.js';
import { audio } from '../core/AudioManager.js';

// Thư viện Icon chuẩn UI/UX Pro Max (SVG Feather/Lucide sắc nét, tối ưu trải nghiệm trực quan)
const HUD_ICONS = {
  overview: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>`,
  rooftop: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>`,
  ramp: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19L20 5"></path><polyline points="13 5 20 5 20 12"></polyline><path d="M4 19h16"></path></svg>`,
  facade: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"></rect><line x1="9" y1="6" x2="9" y2="6.01"></line><line x1="15" y1="6" x2="15" y2="6.01"></line><line x1="9" y1="10" x2="9" y2="10.01"></line><line x1="15" y1="10" x2="15" y2="10.01"></line><line x1="9" y1="14" x2="9" y2="14.01"></line><line x1="15" y1="14" x2="15" y2="14.01"></line><path d="M10 22v-4h4v4"></path></svg>`,
  westEnd: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="9" y1="3" x2="9" y2="21"></line><path d="m15 9-3 3 3 3"></path></svg>`,
  eastEnd: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="15" y1="3" x2="15" y2="21"></line><path d="m9 9 3 3-3 3"></path></svg>`,
  topDown: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="22" y1="12" x2="18" y2="12"></line><line x1="6" y1="12" x2="2" y1="12"></line><line x1="12" y1="2" x2="12" y2="6"></line><line x1="12" y1="18" x2="12" y2="22"></line><circle cx="12" cy="12" r="2.5"></circle></svg>`,
  explode: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z"></path><path d="M2 17l10 5 10-5"></path><path d="M2 12l10 5 10-5"></path></svg>`,
  sun: `<svg class="icon-sun" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`,
  moon: `<svg class="icon-moon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`,
  hotspots: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"></path><circle cx="12" cy="10" r="3"></circle></svg>`,
  vehicles: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"></path><circle cx="7" cy="17" r="2"></circle><path d="M9 17h6"></path><circle cx="17" cy="17" r="2"></circle></svg>`,
  statusColors: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"></circle><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"></circle><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"></circle><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"></circle><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"></path></svg>`,
  tour: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon></svg>`,
  volumeOn: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>`,
  volumeOff: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`,
  help: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>`,
  reset: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path><polyline points="3 3 3 8 8 8"></polyline></svg>`,
  play: `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>`,
  pause: `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>`,
  stop: `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="4" width="16" height="16" rx="2"></rect></svg>`
};

/**
 * HUD - Top statistics header, search bar, camera view presets, and display toggles
 * Designed according to UI/UX Pro Max standards with vector icon tool dock.
 */
export class HUD {
  constructor(slots, buildingConfig, parent = null) {
    this.slots = slots;
    this.config = buildingConfig;
    this.parent = parent;

    this.isExploded = false;
    this.isNight = false;
    this.showHotspots = true;
    this.showVehicles = true;
    this.showStatusColors = true;
    this.soundOn = true;
    this.isTourRunning = false;
    this.isTourPaused  = false;
    this._onKeyDown = null;
    this._onDocClick = null;

    this.el = document.createElement('div');
    this.el.className = 'hud-container';
    (this.parent || document.body).appendChild(this.el);

    this._render();
    this._bindEvents();
  }

  _calculateStats() {
    let available = 0;
    let occupied = 0;
    let reserved = 0;

    this.slots.forEach((s) => {
      if (s.status === 'available') available++;
      else if (s.status === 'occupied') occupied++;
      else if (s.status === 'reserved') reserved++;
    });

    return { total: this.slots.length, available, occupied, reserved };
  }

  _render() {
    const stats = this._calculateStats();

    this.el.innerHTML = `
      <!-- Top Bar -->
      <header class="hud-top-bar">
        <div class="hud-brand">
          <div class="hud-brand-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <rect x="3" y="3" width="18" height="18" rx="3"></rect>
              <path d="M9 17V7h4a3 3 0 0 1 0 6H9"></path>
            </svg>
          </div>
          <div class="hud-brand-text">
            <h1 class="hud-title">3D PARKING FACILITY</h1>
            <span class="hud-subtitle">4-LEVEL MULTI-STORY DIGITAL TWIN</span>
          </div>
        </div>

        <!-- Live Statistics Counter with glowing LED dots (No emoji) -->
        <div class="hud-stats-group">
          <div class="stat-pill stat-total">
            <span class="stat-num">${stats.total}</span>
            <span class="stat-lbl">Total Bays</span>
          </div>
          <div class="stat-pill stat-avail">
            <span class="stat-dot dot-avail"></span>
            <span class="stat-num" id="stat-avail-val">${stats.available}</span>
            <span class="stat-lbl">Available</span>
          </div>
          <div class="stat-pill stat-occ">
            <span class="stat-dot dot-occ"></span>
            <span class="stat-num" id="stat-occ-val">${stats.occupied}</span>
            <span class="stat-lbl">Occupied</span>
          </div>
          <div class="stat-pill stat-res">
            <span class="stat-dot dot-res"></span>
            <span class="stat-num" id="stat-res-val">${stats.reserved}</span>
            <span class="stat-lbl">Reserved</span>
          </div>
        </div>

        <!-- Omni Search Slot Bar with Live Dropdown (UI/UX Pro Max) -->
        <div class="hud-search-wrapper" id="hud-search-wrapper">
          <div class="search-input-box">
            <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input type="text" id="slot-search-input" placeholder="Tìm vị trí (G-A01, 2-B08) hoặc biển số..." autocomplete="off" spellcheck="false" />
            <span class="search-kbd-hint">/</span>
            <button id="btn-clear-search" class="clear-search-btn" style="display:none;" aria-label="Xóa tìm kiếm">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>

          <!-- Realtime Popover Dropdown -->
          <div class="search-dropdown" id="search-dropdown" style="display: none;">
            <div class="search-filter-pills" id="search-filter-pills">
              <button class="filter-pill active" data-filter="all">Tất cả</button>
              <button class="filter-pill" data-filter="available"><span class="stat-dot dot-avail"></span> Trống</button>
              <button class="filter-pill" data-filter="occupied"><span class="stat-dot dot-occ"></span> Có xe</button>
              <button class="filter-pill" data-filter="reserved"><span class="stat-dot dot-res"></span> Đã đặt</button>
              <button class="filter-pill" data-filter="ev">⚡ EV</button>
            </div>
            <div class="search-results-list" id="search-results-list">
              <!-- Rendered via JS -->
            </div>
            <div class="search-dropdown-footer">
              <span><kbd>↑</kbd><kbd>↓</kbd> Duyệt • <kbd>Enter</kbd> Chọn • <kbd>Esc</kbd> Đóng</span>
              <span id="search-count-label">401 vị trí</span>
            </div>
          </div>
        </div>
      </header>

      <!-- Right Action Dock - UI/UX Pro Max Floating Icon Toolbar -->
      <aside class="hud-right-dock" aria-label="Bảng công cụ điều khiển">
        <!-- Group 1: Camera View Presets -->
        <div class="dock-group" aria-label="Góc nhìn Camera">
          <div class="dock-group-header">
            <span class="dock-group-title">Camera</span>
          </div>
          <div class="dock-tools-grid">
            <button class="dock-tool-btn btn-span-2 active" data-view="overview" aria-label="Toàn cảnh (Overview)">
              ${HUD_ICONS.overview}
              <span class="dock-tooltip">
                <span class="tt-title">Toàn cảnh</span>
                <span class="tt-sub">Isometric Overview</span>
              </span>
            </button>

            <button class="dock-tool-btn" data-view="rooftop" aria-label="Sân Thượng (Rooftop)">
              ${HUD_ICONS.rooftop}
              <span class="dock-tooltip">
                <span class="tt-title">Sân Thượng</span>
                <span class="tt-sub">Rooftop Deck</span>
              </span>
            </button>

            <button class="dock-tool-btn" data-view="ramp" aria-label="Ramp Dốc (Access Ramp)">
              ${HUD_ICONS.ramp}
              <span class="dock-tooltip">
                <span class="tt-title">Ramp Dốc</span>
                <span class="tt-sub">Spiral Access Ramp</span>
              </span>
            </button>

            <button class="dock-tool-btn" data-view="facade" aria-label="Mặt Tiền Sau (Rear Facade)">
              ${HUD_ICONS.facade}
              <span class="dock-tooltip">
                <span class="tt-title">Mặt Tiền Sau</span>
                <span class="tt-sub">Rear Facade & Stairs</span>
              </span>
            </button>

            <button class="dock-tool-btn" data-view="westEnd" aria-label="Đầu Hồi Tây (West Wall)">
              ${HUD_ICONS.westEnd}
              <span class="dock-tooltip">
                <span class="tt-title">Đầu Hồi Tây</span>
                <span class="tt-sub">West Billboard Wall</span>
              </span>
            </button>

            <button class="dock-tool-btn" data-view="eastEnd" aria-label="Đầu Hồi Đông (East Wall)">
              ${HUD_ICONS.eastEnd}
              <span class="dock-tooltip">
                <span class="tt-title">Đầu Hồi Đông</span>
                <span class="tt-sub">East Stepped Wall</span>
              </span>
            </button>

            <button class="dock-tool-btn" data-view="topDown" aria-label="Mặt Bằng (Top-Down)">
              ${HUD_ICONS.topDown}
              <span class="dock-tooltip">
                <span class="tt-title">Mặt Bằng</span>
                <span class="tt-sub">Top-Down 2D Plan</span>
              </span>
            </button>
          </div>
        </div>

        <div class="dock-divider"></div>

        <!-- Group 2: Interactive Modes & Display Toggles -->
        <div class="dock-group" aria-label="Chế độ Tương tác">
          <div class="dock-group-header">
            <span class="dock-group-title">Modes</span>
          </div>
          <div class="dock-tools-grid">
            <button id="btn-toggle-explode" class="dock-tool-btn" aria-label="Bung Tầng (Exploded View)">
              ${HUD_ICONS.explode}
              <span class="dock-indicator"></span>
              <span class="dock-tooltip">
                <span class="tt-title">Bung Tầng</span>
                <span class="tt-sub" id="txt-explode-status">Exploded View</span>
              </span>
            </button>

            <button id="btn-toggle-night" class="dock-tool-btn" aria-label="Ánh sáng Ngày/Đêm (Day/Night)">
              <span id="night-icon-wrapper">${HUD_ICONS.sun}</span>
              <span class="dock-indicator"></span>
              <span class="dock-tooltip">
                <span class="tt-title">Ánh Sáng</span>
                <span class="tt-sub" id="txt-night-status">Ban ngày (Daylight)</span>
              </span>
            </button>

            <button id="btn-toggle-hotspots" class="dock-tool-btn active" aria-label="Điểm Kiến Trúc (Hotspots)">
              ${HUD_ICONS.hotspots}
              <span class="dock-indicator"></span>
              <span class="dock-tooltip">
                <span class="tt-title">Điểm Trọng Yếu</span>
                <span class="tt-sub" id="txt-hotspot-status">Points ①-⑦ (Bật)</span>
              </span>
            </button>

            <button id="btn-toggle-vehicles" class="dock-tool-btn active" aria-label="Xe Đang Đỗ (Parked Vehicles)">
              ${HUD_ICONS.vehicles}
              <span class="dock-indicator"></span>
              <span class="dock-tooltip">
                <span class="tt-title">Xe Đậu</span>
                <span class="tt-sub" id="txt-vehicle-status">Cars Visible (Bật)</span>
              </span>
            </button>

            <button id="btn-toggle-status-colors" class="dock-tool-btn active" aria-label="Màu Trạng Thái (Status Colors)">
              ${HUD_ICONS.statusColors}
              <span class="dock-indicator"></span>
              <span class="dock-tooltip">
                <span class="tt-title">Màu Trạng Thái</span>
                <span class="tt-sub" id="txt-status-color-status">Colors Visible (Bật)</span>
              </span>
            </button>

            <button id="btn-auto-tour" class="dock-tool-btn tour-tool-btn btn-span-2" aria-label="Auto Tour Tham Quan">
              ${HUD_ICONS.tour}
              <span class="dock-indicator tour-indicator"></span>
              <span class="dock-tooltip">
                <span class="tt-title">Auto Tour</span>
                <span class="tt-sub" id="txt-tour-status">7 Điểm Kiến Trúc</span>
              </span>
            </button>
          </div>
        </div>

        <div class="dock-divider"></div>

        <!-- Group 3: System Utilities -->
        <div class="dock-group" aria-label="Tiện ích">
          <div class="dock-tools-grid">
            <button id="btn-reset-view" class="dock-tool-btn" aria-label="Đặt Lại Toàn Cảnh (Reset View)">
              ${HUD_ICONS.reset}
              <span class="dock-tooltip">
                <span class="tt-title">Toàn Cảnh</span>
                <span class="tt-sub">Reset View</span>
              </span>
            </button>

            <button id="btn-toggle-sound" class="dock-tool-btn" aria-label="Âm Thanh (Sound FX)">
              <span id="sound-icon-wrapper">${HUD_ICONS.volumeOn}</span>
              <span class="dock-tooltip">
                <span class="tt-title">Âm Thanh</span>
                <span class="tt-sub">Toggle Sound FX</span>
              </span>
            </button>

            <button id="btn-show-help" class="dock-tool-btn btn-span-2" aria-label="Hướng Dẫn & Phím Tắt">
              ${HUD_ICONS.help}
              <span class="dock-tooltip">
                <span class="tt-title">Hướng Dẫn</span>
                <span class="tt-sub">Controls & Shortcuts</span>
              </span>
            </button>
          </div>
        </div>
      </aside>

      <!-- Auto Tour progress banner (visible only during tour) -->
      <div id="tour-banner" class="tour-banner" style="display:none;">
        <div class="tour-banner-left">
          <span class="tour-badge" id="tour-badge">①</span>
          <div class="tour-info">
            <span class="tour-spot-name" id="tour-spot-name">–</span>
            <span class="tour-spot-sub"  id="tour-spot-sub">Auto Tour</span>
          </div>
        </div>
        <div class="tour-progress-track">
          <div class="tour-progress-fill" id="tour-progress-fill" style="width:0%"></div>
        </div>
        <div class="tour-banner-controls">
          <button id="tour-btn-playpause" class="tour-ctrl-btn" title="Pause / Resume" aria-label="Tạm dừng / Tiếp tục">${HUD_ICONS.pause}</button>
          <button id="tour-btn-stop"      class="tour-ctrl-btn" title="Stop Tour" aria-label="Dừng tour">${HUD_ICONS.stop}</button>
        </div>
      </div>

      <!-- Keyboard shortcuts helper toast (hidden by default) -->
      <div id="help-modal" class="help-modal" style="display: none;">
        <div class="help-card">
          <div class="help-header">
            <h3>Navigation & Controls Guide</h3>
            <button id="btn-close-help" class="close-btn" aria-label="Đóng">✕</button>
          </div>
          <div class="help-body">
            <ul>
              <li><strong>Left Mouse Drag:</strong> Orbit camera around facility</li>
              <li><strong>Right Mouse Drag:</strong> Pan camera laterally</li>
              <li><strong>Scroll Wheel:</strong> Zoom in / out</li>
              <li><strong>Click on Slot:</strong> Inspect slot data & reserve/occupy</li>
              <li><strong>Click on Marker ①-⑦:</strong> Align camera to feature point</li>
              <li><strong>Bottom Carousel:</strong> Isolate specific floor level</li>
              <li><strong>Exploded View:</strong> Expand building tiers vertically</li>
              <li><strong>Right Toolbar:</strong> Quick camera views & interactive display toggles</li>
            </ul>
          </div>
        </div>
      </div>
    `;

    this._setupHandlers();
  }

  _setupHandlers() {
    // 1. Camera presets
    this.el.querySelectorAll('.dock-tool-btn[data-view], .dock-btn[data-view]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        this.el.querySelectorAll('.dock-tool-btn[data-view], .dock-btn[data-view]').forEach((b) => b.classList.remove('active'));
        e.currentTarget.classList.add('active');
        const view = e.currentTarget.dataset.view;
        bus.emit('camera:preset', view);
      });
    });

    // 2. Explode view toggle
    const btnExplode = this.el.querySelector('#btn-toggle-explode');
    if (btnExplode) {
      btnExplode.addEventListener('click', () => {
        this.isExploded = !this.isExploded;
        btnExplode.classList.toggle('active', this.isExploded);
        const txt = this.el.querySelector('#txt-explode-status');
        if (txt) txt.textContent = this.isExploded ? 'Exploded Active' : 'Collapsed View';
        bus.emit('ui:toggle-explode', this.isExploded);
      });
    }

    // 3. Day / Night mode toggle
    const btnNight = this.el.querySelector('#btn-toggle-night');
    if (btnNight) {
      btnNight.addEventListener('click', () => {
        audio.playClick();
        this.isNight = !this.isNight;
        btnNight.classList.toggle('active', this.isNight);
        const nightIconWrap = this.el.querySelector('#night-icon-wrapper');
        if (nightIconWrap) {
          nightIconWrap.innerHTML = this.isNight ? HUD_ICONS.moon : HUD_ICONS.sun;
        }
        const statusTxt = this.el.querySelector('#txt-night-status');
        if (statusTxt) {
          statusTxt.textContent = this.isNight ? 'Ban đêm (Đèn sáng)' : 'Ban ngày (Daylight)';
        }
        bus.emit('ui:toggle-night', this.isNight);
      });
    }

    // 4. Hotspots toggle
    const btnHotspots = this.el.querySelector('#btn-toggle-hotspots');
    if (btnHotspots) {
      btnHotspots.addEventListener('click', () => {
        audio.playClick();
        this.showHotspots = !this.showHotspots;
        btnHotspots.classList.toggle('active', this.showHotspots);
        const txt = this.el.querySelector('#txt-hotspot-status');
        if (txt) txt.textContent = this.showHotspots ? 'Points ①-⑦ (Bật)' : 'Points Hidden (Tắt)';
        bus.emit('ui:toggle-hotspots', this.showHotspots);
      });
    }

    // 4b. Parked Vehicles toggle
    const btnVehicles = this.el.querySelector('#btn-toggle-vehicles');
    if (btnVehicles) {
      btnVehicles.addEventListener('click', () => {
        audio.playClick();
        this.showVehicles = !this.showVehicles;
        btnVehicles.classList.toggle('active', this.showVehicles);
        const txt = this.el.querySelector('#txt-vehicle-status');
        if (txt) txt.textContent = this.showVehicles ? 'Cars Visible (Bật)' : 'Cars Hidden (Tắt)';
        bus.emit('ui:toggle-vehicles', this.showVehicles);
      });
    }

    // 4c. Status Colors toggle
    const btnStatusColors = this.el.querySelector('#btn-toggle-status-colors');
    if (btnStatusColors) {
      btnStatusColors.addEventListener('click', () => {
        audio.playClick();
        this.showStatusColors = !this.showStatusColors;
        btnStatusColors.classList.toggle('active', this.showStatusColors);
        const txt = this.el.querySelector('#txt-status-color-status');
        if (txt) txt.textContent = this.showStatusColors ? 'Colors Visible (Bật)' : 'Colors Hidden (Tắt)';
        bus.emit('ui:toggle-status-colors', this.showStatusColors);
      });
    }

    // 4d. Auto Tour button
    const btnTour = this.el.querySelector('#btn-auto-tour');
    if (btnTour) {
      btnTour.addEventListener('click', () => {
        audio.playClick();
        if (!this.isTourRunning) {
          bus.emit('tour:request-start');
        } else if (this.isTourPaused) {
          bus.emit('tour:request-resume');
        } else {
          bus.emit('tour:request-pause');
        }
      });
    }

    // Tour banner inline controls
    const tourBtnPlayPause = this.el.querySelector('#tour-btn-playpause');
    const tourBtnStop      = this.el.querySelector('#tour-btn-stop');
    if (tourBtnPlayPause) {
      tourBtnPlayPause.addEventListener('click', () => {
        if (this.isTourPaused) {
          bus.emit('tour:request-resume');
        } else {
          bus.emit('tour:request-pause');
        }
      });
    }
    if (tourBtnStop) {
      tourBtnStop.addEventListener('click', () => bus.emit('tour:request-stop'));
    }

    // 5. Sound toggle
    const btnSound = this.el.querySelector('#btn-toggle-sound');
    if (btnSound) {
      btnSound.addEventListener('click', () => {
        this.soundOn = audio.toggleSound();
        const iconWrap = this.el.querySelector('#sound-icon-wrapper');
        if (iconWrap) {
          iconWrap.innerHTML = this.soundOn ? HUD_ICONS.volumeOn : HUD_ICONS.volumeOff;
        }
      });
    }

    // 5b. Reset View button
    const btnResetView = this.el.querySelector('#btn-reset-view');
    if (btnResetView) {
      btnResetView.addEventListener('click', () => {
        audio.playClick();
        bus.emit('camera:preset', 'overview');
        bus.emit('ui:isolate-floor', null);
      });
    }

    // 6. Help modal
    const helpModal = this.el.querySelector('#help-modal');
    const btnHelp = this.el.querySelector('#btn-show-help');
    if (btnHelp && helpModal) {
      btnHelp.addEventListener('click', () => {
        audio.playClick();
        helpModal.style.display = 'flex';
      });
      this.el.querySelector('#btn-close-help')?.addEventListener('click', () => {
        helpModal.style.display = 'none';
      });
    }

    // 7. Omni Search System with Live Popover Dropdown (UI/UX Pro Max)
    const searchWrapper = this.el.querySelector('#hud-search-wrapper');
    const searchInput = this.el.querySelector('#slot-search-input');
    const clearBtn = this.el.querySelector('#btn-clear-search');
    const searchDropdown = this.el.querySelector('#search-dropdown');
    const resultsList = this.el.querySelector('#search-results-list');
    const filterPills = this.el.querySelectorAll('.filter-pill');
    const countLabel = this.el.querySelector('#search-count-label');

    let _activeFilter = 'all';
    let _activeQuery = '';
    let _highlightedIndex = 0;
    let _currentFilteredSlots = [];
    let _searchTimer = null;
    let _lastHighlightedSlot = null;

    const getFilteredSlots = () => {
      let list = this.slots;

      // Filter by category
      if (_activeFilter === 'available') {
        list = list.filter((s) => s.status === 'available');
      } else if (_activeFilter === 'occupied') {
        list = list.filter((s) => s.status === 'occupied');
      } else if (_activeFilter === 'reserved') {
        list = list.filter((s) => s.status === 'reserved');
      } else if (_activeFilter === 'ev') {
        list = list.filter((s) => s.isEV);
      }

      // Filter by text query
      if (_activeQuery) {
        list = list.filter((s) => {
          if (s.id.toUpperCase().includes(_activeQuery)) return true;
          if (s.vehicle && s.vehicle.plate && s.vehicle.plate.toUpperCase().includes(_activeQuery)) return true;
          if (s.floorName && s.floorName.toUpperCase().includes(_activeQuery)) return true;
          return false;
        });

        // Sort: exact ID matches first, then startsWith
        list.sort((a, b) => {
          const aId = a.id.toUpperCase();
          const bId = b.id.toUpperCase();
          if (aId === _activeQuery) return -1;
          if (bId === _activeQuery) return 1;
          if (aId.startsWith(_activeQuery) && !bId.startsWith(_activeQuery)) return -1;
          if (!aId.startsWith(_activeQuery) && bId.startsWith(_activeQuery)) return 1;
          return 0;
        });
      }

      return list;
    };

    const selectSlot = (slot) => {
      if (!slot) return;
      audio.playSuccess();
      searchDropdown.style.display = 'none';
      searchInput.value = slot.id;
      clearBtn.style.display = 'flex';
      _lastHighlightedSlot = slot;

      // Select and fly to slot
      bus.emit('camera:fly-to-slot', slot);
      bus.emit('slot:selected', slot);
    };

    const renderResults = () => {
      _currentFilteredSlots = getFilteredSlots();
      const totalMatches = _currentFilteredSlots.length;
      if (countLabel) {
        countLabel.textContent = `${totalMatches} vị trí`;
      }

      if (totalMatches === 0) {
        resultsList.innerHTML = `
          <div class="search-empty-state">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <span>Không tìm thấy vị trí nào phù hợp</span>
          </div>
        `;
        return;
      }

      const displayList = _currentFilteredSlots.slice(0, 8);
      if (_highlightedIndex >= displayList.length) {
        _highlightedIndex = 0;
      }

      const statusMap = {
        available: { text: 'Trống', dot: 'dot-avail', pill: 'status-available' },
        occupied: { text: 'Đã đỗ', dot: 'dot-occ', pill: 'status-occupied' },
        reserved: { text: 'Đã đặt', dot: 'dot-res', pill: 'status-reserved' }
      };

      resultsList.innerHTML = displayList.map((s, idx) => {
        const st = statusMap[s.status] || statusMap.available;
        const isHighlight = idx === _highlightedIndex;

        let detailHtml = '';
        if (s.status === 'occupied' && s.vehicle) {
          detailHtml = `<span class="sri-plate font-mono">${s.vehicle.plate}</span><span class="sri-type">(${s.vehicle.type})</span>`;
        } else if (s.status === 'reserved') {
          detailHtml = `<span class="sri-res">Đến ${s.reservedUntil || '18:00'}</span>`;
        } else {
          detailHtml = `<span class="sri-rate">${s.hourlyRate}</span>`;
        }

        const tags = [];
        if (s.isEV) tags.push('<span class="sri-tag tag-ev">⚡ EV</span>');
        if (s.isVIP) tags.push('<span class="sri-tag tag-vip">⭐ VIP</span>');
        if (s.isHandicap) tags.push('<span class="sri-tag tag-hc">♿ Ưu tiên</span>');

        return `
          <div class="search-result-item ${isHighlight ? 'active-highlight' : ''}" data-slot-id="${s.id}">
            <div class="sri-id-wrap">
              <span class="sri-id font-mono font-bold">${s.id}</span>
              <span class="sri-floor-tag">${s.floorName}</span>
            </div>
            <div class="sri-detail">
              ${detailHtml}
              ${tags.join('')}
            </div>
            <div class="sri-status">
              <span class="status-pill ${st.pill}">
                <span class="stat-dot ${st.dot}"></span>
                ${st.text}
              </span>
            </div>
          </div>
        `;
      }).join('');

      // Click on result item
      resultsList.querySelectorAll('.search-result-item').forEach((itemEl) => {
        itemEl.addEventListener('click', () => {
          const slotId = itemEl.dataset.slotId;
          const targetSlot = this.slots.find((s) => s.id === slotId);
          if (targetSlot) selectSlot(targetSlot);
        });
      });
    };

    // Open dropdown on focus
    searchInput.addEventListener('focus', () => {
      searchDropdown.style.display = 'flex';
      _highlightedIndex = 0;
      renderResults();
    });

    // Debounced input search
    searchInput.addEventListener('input', (e) => {
      _activeQuery = e.target.value.trim().toUpperCase();
      clearBtn.style.display = _activeQuery ? 'flex' : 'none';
      searchDropdown.style.display = 'flex';
      _highlightedIndex = 0;

      clearTimeout(_searchTimer);
      _searchTimer = setTimeout(() => {
        renderResults();
        // 3D highlight best match
        if (_activeQuery && _currentFilteredSlots.length > 0) {
          const topMatch = _currentFilteredSlots[0];
          bus.emit('slot:highlight', topMatch);
        } else {
          bus.emit('slot:search-clear');
        }
      }, 150);
    });

    // Keyboard navigation
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const max = Math.min(_currentFilteredSlots.length, 8);
        if (max > 0) {
          _highlightedIndex = (_highlightedIndex + 1) % max;
          renderResults();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const max = Math.min(_currentFilteredSlots.length, 8);
        if (max > 0) {
          _highlightedIndex = (_highlightedIndex - 1 + max) % max;
          renderResults();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (_currentFilteredSlots.length > 0) {
          const selected = _currentFilteredSlots[_highlightedIndex] || _currentFilteredSlots[0];
          selectSlot(selected);
        }
      } else if (e.key === 'Escape') {
        searchDropdown.style.display = 'none';
        searchInput.blur();
      }
    });

    // Filter pills
    filterPills.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        filterPills.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        _activeFilter = btn.dataset.filter;
        _highlightedIndex = 0;
        renderResults();
      });
    });

    // Clear search
    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      _activeQuery = '';
      clearBtn.style.display = 'none';
      _highlightedIndex = 0;
      bus.emit('slot:search-clear');
      renderResults();
      searchInput.focus();
    });

    // Global shortcut '/' to focus search
    this._onKeyDown = (e) => {
      if (e.key === '/' && document.activeElement !== searchInput && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
      }
    };
    window.addEventListener('keydown', this._onKeyDown);

    // Close dropdown when clicking outside
    this._onDocClick = (e) => {
      if (searchWrapper && !searchWrapper.contains(e.target)) {
        searchDropdown.style.display = 'none';
      }
    };
    document.addEventListener('click', this._onDocClick);
  }

  _bindEvents() {
    bus.on('slot:updated', () => {
      const stats = this._calculateStats();
      const availEl = this.el.querySelector('#stat-avail-val');
      const occEl = this.el.querySelector('#stat-occ-val');
      const resEl = this.el.querySelector('#stat-res-val');
      if (availEl) availEl.textContent = stats.available;
      if (occEl) occEl.textContent = stats.occupied;
      if (resEl) resEl.textContent = stats.reserved;
    });

    bus.on('view:exploded-changed', (isExploded) => {
      this.isExploded = isExploded;
      const btn = this.el.querySelector('#btn-toggle-explode');
      if (btn) btn.classList.toggle('active', isExploded);
      const txt = this.el.querySelector('#txt-explode-status');
      if (txt) txt.textContent = isExploded ? 'Exploded Active' : 'Collapsed View';
    });

    // ── Tour event listeners ─────────────────────────────────────────────────
    const tourBanner   = this.el.querySelector('#tour-banner');
    const tourBadge    = this.el.querySelector('#tour-badge');
    const tourName     = this.el.querySelector('#tour-spot-name');
    const tourSub      = this.el.querySelector('#tour-spot-sub');
    const tourFill     = this.el.querySelector('#tour-progress-fill');
    const tourPlayBtn  = this.el.querySelector('#tour-btn-playpause');
    const btnTour      = this.el.querySelector('#btn-auto-tour');
    const tourStatusTxt = this.el.querySelector('#txt-tour-status');

    const circledNums = ['①','②','③','④','⑤','⑥','⑦','⑧','⑨'];

    const setTourBtn = (running, paused) => {
      this.isTourRunning = running;
      this.isTourPaused  = paused;
      if (!btnTour) return;
      btnTour.classList.toggle('active', running);
      const mainTxt = btnTour.querySelector('.main-txt');
      if (mainTxt) {
        mainTxt.textContent = running
          ? (paused ? '▶ Resume Tour' : '⏸ Pause Tour')
          : '▶ Auto Tour';
      }
      if (tourStatusTxt) {
        tourStatusTxt.textContent = running
          ? (paused ? 'Tour Paused' : 'Tour Running…')
          : '7 Điểm Kiến Trúc';
      }
    };

    bus.on('tour:started', ({ total }) => {
      setTourBtn(true, false);
      if (tourBanner) tourBanner.style.display = 'flex';
      if (tourFill) tourFill.style.width = '0%';
    });

    bus.on('tour:step', ({ index, hotspot, total }) => {
      const pct = total > 1 ? (index / (total - 1)) * 100 : 100;
      if (tourFill)  tourFill.style.width = `${pct}%`;
      if (tourBadge) tourBadge.textContent = circledNums[index] || String(index + 1);
      if (tourName)  tourName.textContent = hotspot.shortName || hotspot.name;
      if (tourSub)   tourSub.textContent = hotspot.subName || `Point ${index + 1} / ${total}`;
      setTourBtn(true, false);
    });

    bus.on('tour:paused', () => {
      setTourBtn(true, true);
      if (tourPlayBtn) tourPlayBtn.textContent = '▶';
    });

    bus.on('tour:resumed', () => {
      setTourBtn(true, false);
      if (tourPlayBtn) tourPlayBtn.textContent = '⏸';
    });

    bus.on('tour:stopped', () => {
      setTourBtn(false, false);
      if (tourBanner) tourBanner.style.display = 'none';
      if (tourPlayBtn) tourPlayBtn.textContent = '⏸';
    });

    bus.on('tour:completing', () => {
      // Show "returning to overview" message on banner for 1.2s
      if (tourFill)  tourFill.style.width = '100%';
      if (tourBadge) tourBadge.textContent = '✓';
      if (tourName)  tourName.textContent = 'Tour Hoàn Tất';
      if (tourSub)   tourSub.textContent = 'Đang quay về toàn cảnh…';
      // Disable controls during completion
      if (tourPlayBtn) tourPlayBtn.disabled = true;
      const stopBtn = this.el.querySelector('#tour-btn-stop');
      if (stopBtn) stopBtn.disabled = true;
    });

    bus.on('tour:completed', () => {
      setTourBtn(false, false);
      if (tourBanner) tourBanner.style.display = 'none';
      if (tourPlayBtn) {
        tourPlayBtn.textContent = '⏸';
        tourPlayBtn.disabled = false;
      }
      const stopBtn = this.el.querySelector('#tour-btn-stop');
      if (stopBtn) stopBtn.disabled = false;
    });
  }

  destroy() {
    if (this._onKeyDown) {
      window.removeEventListener('keydown', this._onKeyDown);
      this._onKeyDown = null;
    }
    if (this._onDocClick) {
      document.removeEventListener('click', this._onDocClick);
      this._onDocClick = null;
    }
    if (this.el && this.el.parentNode) {
      this.el.parentNode.removeChild(this.el);
    }
    this.el = null;
  }
}
