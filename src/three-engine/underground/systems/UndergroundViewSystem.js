import gsap from 'gsap';
import { bus } from '../../building/core/EventBus.js';
import { audio } from '../../building/core/AudioManager.js';

/**
 * UndergroundViewSystem - Chuyển cảnh cho bãi ngầm:
 * - Bung tầng: nâng mặt đất + tòa nhà lên cao, tách rời B1 / B2.
 * - Xem riêng một tầng: ẩn mặt đất, tòa nhà và các tầng còn lại; camera nhìn từ trên xuống.
 * (Thiết bị trần do vòng lặp của facility tự ẩn/hiện theo vị trí camera.)
 * - Bay tới ô đỗ / điểm tham quan (điểm tham quan trong hầm luôn quay về trạng thái bình thường trước).
 */
export class UndergroundViewSystem {
  constructor({ camera, controls, siteGroup, floorGroups }) {
    this.camera = camera;
    this.controls = controls;
    this.siteGroup = siteGroup;
    this.floorGroups = floorGroups;

    this.isExploded = false;
    this.activeIsolatedFloor = null;

    this.presets = {
      overview: { pos: { x: 0, y: 52, z: 88 }, target: { x: 0, y: 0, z: 0 } },
      sky: { pos: { x: 0, y: 98, z: 6 }, target: { x: 0, y: 0, z: 2 } }
    };
    this.explodeOffsets = { site: 30, perFloor: 14 }; // mặt đất + tòa nhà nâng 30 m, mỗi tầng cách nhau thêm 14 m, tầng dưới cùng giữ nguyên
  }

  get interiorVisible() {
    return this.isExploded || this.activeIsolatedFloor !== null;
  }

  _kill() {
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.controls.target);
    gsap.killTweensOf(this.siteGroup.position);
    this.floorGroups.forEach((fg) => gsap.killTweensOf(fg.position));
  }

  _camera(pos, target, duration = 1.2) {
    gsap.to(this.camera.position, { ...pos, duration, ease: 'power3.inOut', onUpdate: () => this.controls.update() });
    gsap.to(this.controls.target, { ...target, duration, ease: 'power3.inOut', onUpdate: () => this.controls.update() });
  }

  _restoreLayout(duration = 0.9) {
    gsap.to(this.siteGroup.position, { y: 0, duration, ease: 'power3.inOut' });
    this.floorGroups.forEach((fg) => gsap.to(fg.position, { y: fg.userData.baseElevation, duration, ease: 'power3.inOut' }));
  }

  toggleExplode(explode = !this.isExploded) {
    if (this.isExploded === explode) return;
    this._kill();
    audio.playTransition?.();
    if (this.activeIsolatedFloor !== null) this._showAll();
    this.isExploded = explode;

    if (explode) {
      const { site, perFloor } = this.explodeOffsets;
      gsap.to(this.siteGroup.position, { y: site, duration: 1.2, ease: 'power3.inOut' });
      const n = this.floorGroups.length;
      this.floorGroups.forEach((fg) => {
        const lift = (n - 1 - fg.userData.floorIndex) * perFloor;
        gsap.to(fg.position, { y: fg.userData.baseElevation + lift, duration: 1.2, ease: 'power3.inOut' });
      });
      this._camera({ x: 116, y: 52, z: 128 }, { x: 0, y: 15, z: -4 }, 1.3);
    } else {
      this._restoreLayout(1.1);
      this._camera(this.presets.overview.pos, this.presets.overview.target, 1.2);
    }
    bus.emit('view:exploded-changed', this.isExploded);
  }

  _showAll() {
    this.activeIsolatedFloor = null;
    this.siteGroup.visible = true;
    this.floorGroups.forEach((fg) => { fg.visible = true; });
    bus.emit('floor:isolated', null);
  }

  isolateFloor(floorIndex, { moveCamera = true } = {}) {
    if (floorIndex === null || floorIndex === undefined) {
      this.resetIsolation();
      return;
    }
    if (this.activeIsolatedFloor === floorIndex && !this.isExploded) return;
    this._kill();
    audio.playTransition?.();
    if (this.isExploded) {
      this.isExploded = false;
      bus.emit('view:exploded-changed', false);
    }
    this._restoreLayout(0.6);

    this.activeIsolatedFloor = floorIndex;
    this.siteGroup.visible = false;
    this.floorGroups.forEach((fg) => { fg.visible = fg.userData.floorIndex === floorIndex; });

    const fg = this.floorGroups.find((g) => g.userData.floorIndex === floorIndex);
    const y = fg ? fg.userData.baseElevation : 0;
    if (moveCamera) this._camera({ x: 10, y: y + 74, z: 70 }, { x: 0, y, z: -4 }, 1.2);
    bus.emit('floor:isolated', { floorIndex });
  }

  resetIsolation() {
    this._kill();
    this._restoreLayout(0.8);
    this.isExploded = false;
    this._showAll();
    this._camera(this.presets.overview.pos, this.presets.overview.target, 1.2);
  }

  setCameraPreset(name) {
    const p = this.presets[name] || this.presets.overview;
    if (name === 'overview' && this.interiorVisible) {
      this.resetIsolation();
      return;
    }
    this._kill();
    this._camera(p.pos, p.target, 1.2);
  }

  flyToHotspot(spot) {
    if (!spot) return;
    if (this.interiorVisible) {
      this._kill();
      this.isExploded = false;
      this._restoreLayout(0.6);
      this._showAll();
      bus.emit('view:exploded-changed', false);
    }
    this._camera(spot.cameraPos, spot.cameraTarget, 1.4);
  }

  flyToSlot(slot) {
    if (!slot) return;
    if (this.activeIsolatedFloor !== slot.floorIndex) this.isolateFloor(slot.floorIndex, { moveCamera: false });
    const fg = this.floorGroups.find((g) => g.userData.floorIndex === slot.floorIndex);
    const y = (fg ? fg.userData.baseElevation : slot.worldY) + 0.05;
    this._camera(
      { x: slot.position.x, y: y + 15, z: slot.position.z + 7.5 },
      { x: slot.position.x, y, z: slot.position.z },
      1.2
    );
  }
}
