import gsap from 'gsap';
import * as THREE from 'three';
import { bus } from '../core/EventBus.js';
import { audio } from '../core/AudioManager.js';

/**
 * AnimationSystem - Orchestrates GSAP transitions for:
 * - Floor Exploded View (Vertical expansion & collapse)
 * - Isolate Floor (Focus on single level, ghosting/hiding others)
 * - Camera fly-to and viewpoint transitions
 *
 * State machine rules:
 * - All tweens are killed before any new transition starts (overwrite safety).
 * - isolateFloor() collapses exploded view first WITHOUT calling resetIsolation(),
 *   so activeIsolatedFloor is set correctly before any emission.
 * - resetIsolation() never triggers from inside toggleExplode().
 */
export class AnimationSystem {
  constructor(camera, controls, floorGroups, config, buildingRoot = null) {
    this.camera = camera;
    this.controls = controls;
    this.floorGroups = floorGroups;
    this.config = config;
    this.buildingRoot = buildingRoot;

    this.isExploded = false;
    this.activeIsolatedFloor = null; // null = overview, 0..N = isolated floor index

    this.cameraDefault = {
      pos: { x: 0, y: 58, z: 92 },
      target: { x: 0, y: 6.5, z: 0 }
    };

    // Pending steps of tourToSlot(); the user taking the camera ends the tour
    this._tour = null;
    this._tourFloor = null;
    controls.addEventListener?.('start', () => this.cancelTour());
  }

  // ─── Slot tour ─────────────────────────────────────────────────────────────

  /**
   * Shows a slot picked outside the scene (Navi, a shared link) step by step: the whole lot, then its floor, then the slot.
   * A direct cut was too fast to follow (Khôi, 22/10). Seconds: ~1.1 move + hold, ~1.0 move + hold, then the 1.2 s slot fly.
   */
  tourToSlot(slot) {
    if (!slot) return;
    this.cancelTour();
    if (this.activeIsolatedFloor === null && !this.isExploded) {
      this._killAllTweens();
      this._animateCamera(this.cameraDefault.pos, this.cameraDefault.target, 1.1);
    } else {
      this.resetIsolation();
    }
    this._tourFloor = slot.floorIndex ?? null;
    this._tour = gsap.timeline({ onComplete: () => this.cancelTour() });
    if (this._tourFloor !== null) this._tour.call(() => this.isolateFloor(this._tourFloor), null, 2.0);
    this._tour.call(() => this.flyToSlot(slot), null, this._tourFloor !== null ? 3.8 : 2.0);
  }

  cancelTour() {
    this._tour?.kill();
    this._tour = null;
    this._tourFloor = null;
  }

  /** The floor a running tour is heading to (the page asks for that same floor while the tour shows the whole lot) */
  get tourFloor() {
    return this._tour ? this._tourFloor : null;
  }

  // ─── Internal helpers ──────────────────────────────────────────────────────

  /** Kill ALL active tweens on camera & floor groups to prevent conflicts */
  _killAllTweens() {
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.controls.target);
    this.floorGroups.forEach((fg) => gsap.killTweensOf(fg.position));
  }

  /** Animated camera move without killing (used inside already-safe contexts) */
  _animateCamera(pos, target, duration = 1.1, ease = 'power3.inOut') {
    gsap.to(this.camera.position, {
      x: pos.x, y: pos.y, z: pos.z,
      duration, ease,
      onUpdate: () => this.controls.update()
    });
    gsap.to(this.controls.target, {
      x: target.x, y: target.y, z: target.z,
      duration, ease,
      onUpdate: () => this.controls.update()
    });
  }

  /**
   * Sets a floor group visible/invisible and correctly propagates shadow flags
   * so hidden floors don't cast shadows onto the visible one.
   * @param {THREE.Group} fGroup
   * @param {boolean} visible
   * @param {boolean} [hideCeilingLights=false] - Also hide ceiling light fixtures
   *        (used when isolating a floor: ceiling lights hang under the slab above,
   *        which is hidden, so they look incorrect when left visible).
   */
  _setFloorVisibility(fGroup, visible, hideCeilingLights = false) {
    fGroup.visible = visible;
    fGroup.traverse((child) => {
      if (child.isMesh || child.isInstancedMesh) {
        // Persist original shadow values on first hide
        if (!visible && child.userData._castShadow === undefined) {
          child.userData._castShadow = child.castShadow;
          child.userData._receiveShadow = child.receiveShadow;
        }
        child.castShadow = visible ? (child.userData._castShadow ?? child.castShadow) : false;
        child.receiveShadow = visible ? (child.userData._receiveShadow ?? child.receiveShadow) : false;
        child.visible = visible;
      }
      // Hide ceiling lights even on the active (visible) floor when isolated
      if (
        hideCeilingLights &&
        child.isGroup &&
        typeof child.name === 'string' &&
        child.name.startsWith('ceiling_lights_')
      ) {
        child.visible = false;
      }
    });
  }

  // ─── Public API ────────────────────────────────────────────────────────────

  /**
   * Toggles Floor Exploded View.
   * Never calls resetIsolation() – isolation state is managed separately.
   */
  toggleExplode(explode = !this.isExploded) {
    // If we are already in the desired state, do nothing
    if (this.isExploded === explode) return this.isExploded;

    this._killAllTweens();
    this.isExploded = explode;
    audio.playTransition();

    // If exploding while a floor is isolated, show all floors first
    if (this.isExploded && this.activeIsolatedFloor !== null) {
      this.activeIsolatedFloor = null;
      this.floorGroups.forEach((fg) => { fg.visible = true; });
      bus.emit('floor:isolated', null);
    }

    const explodeSpacing = 8.5;
    const tl = gsap.timeline({ onUpdate: () => this.controls.update() });

    this.floorGroups.forEach((floorGroup) => {
      const baseElev = floorGroup.userData.baseElevation;
      const targetY = this.isExploded
        ? baseElev + floorGroup.userData.floorIndex * explodeSpacing
        : baseElev;

      tl.to(floorGroup.position, { y: targetY, duration: 1.1, ease: 'power3.inOut' }, 0);
    });

    if (this.isExploded) {
      tl.to(this.camera.position, { x: 85, y: 75, z: 105, duration: 1.2, ease: 'power3.inOut' }, 0);
      tl.to(this.controls.target, { y: 18, duration: 1.2, ease: 'power3.inOut' }, 0);
    } else {
      tl.to(this.camera.position, {
        x: this.cameraDefault.pos.x,
        y: this.cameraDefault.pos.y,
        z: this.cameraDefault.pos.z,
        duration: 1.1, ease: 'power3.inOut'
      }, 0);
      tl.to(this.controls.target, {
        x: this.cameraDefault.target.x,
        y: this.cameraDefault.target.y,
        z: this.cameraDefault.target.z,
        duration: 1.1, ease: 'power3.inOut'
      }, 0);
    }

    bus.emit('view:exploded-changed', this.isExploded);
    return this.isExploded;
  }

  /**
   * Isolates a specific floor level.
   * @param {number|null} floorIndex - 0, 1, 2, 3 or null to restore overview
   */
  isolateFloor(floorIndex) {
    if (floorIndex === null || floorIndex === undefined) {
      this.resetIsolation();
      return;
    }

    // Guard: same floor already isolated
    if (this.activeIsolatedFloor === floorIndex) return;

    this._killAllTweens();

    // Collapse exploded state WITHOUT emitting resetIsolation (avoids double emit)
    if (this.isExploded) {
      this.isExploded = false;
      this.floorGroups.forEach((fg) => {
        gsap.to(fg.position, { y: fg.userData.baseElevation, duration: 0.45, ease: 'power2.out' });
      });
      bus.emit('view:exploded-changed', false);
    }

    // Set isolation state BEFORE any async work
    this.activeIsolatedFloor = floorIndex;
    audio.playTransition();

    const targetFloorGroup = this.floorGroups.find((f) => f.userData.floorIndex === floorIndex);
    if (!targetFloorGroup) return;

    const floorElev = targetFloorGroup.userData.baseElevation;

    // Show only the target floor — also disable shadow casting on hidden floors
    // so they don't project shadow artifacts onto the visible floor.
    // For the active floor: also hide ceiling lights (they hang at the underside of
    // the floor ABOVE, which is now hidden, so they would float in mid-air).
    this.floorGroups.forEach((fGroup) => {
      const isTarget = fGroup.userData.floorIndex === floorIndex;
      this._setFloorVisibility(fGroup, isTarget, /* hideCeilingLights */ isTarget);
    });

    // Quản lý các cấu kiện thuộc tầng trên nằm ngoài floorGroups (như ramp và mảng tường lớn):
    if (this.buildingRoot) {
      // 1. Tắt cột lan can mặt tiền của ramp dốc để không có cột tầng trên vươn lên không trung
      const rampCols = this.buildingRoot.getObjectByName('ramp_facade_columns');
      if (rampCols) rampCols.visible = false;

      // 2. Ẩn các đoạn dốc phía trên tầng hiện tại
      // Run 1: G -> F1, Run 2: F1 -> F2, Run 3: F2 -> Rooftop
      [1, 2, 3].forEach((runId) => {
        const run = this.buildingRoot.getObjectByName(`parallel_ramp_run_${runId}`);
        if (run) {
          run.visible = (floorIndex === 0 && runId === 1) || (floorIndex === 1 && runId <= 2) || (floorIndex >= 2);
        }
      });
      const leftEntry1 = this.buildingRoot.getObjectByName('level_1_left_entry');
      if (leftEntry1) leftEntry1.visible = floorIndex >= 1;
      const leftEntry2 = this.buildingRoot.getObjectByName('level_2_left_entry');
      if (leftEntry2) leftEntry2.visible = floorIndex >= 2;

      // 3. Với Tầng Trệt (G): Ẩn các mảng tường ốp lớn tầng trên để không che khuất góc nhìn
      const westPanel = this.buildingRoot.getObjectByName('west_billboard_panel');
      const westCap = this.buildingRoot.getObjectByName('west_billboard_topcap');
      const eastPanel = this.buildingRoot.getObjectByName('east_upper_cladding_panel');
      const eastCap = this.buildingRoot.getObjectByName('east_upper_topcap');
      if (floorIndex === 0) {
        if (westPanel) westPanel.visible = false;
        if (westCap) westCap.visible = false;
        if (eastPanel) eastPanel.visible = false;
        if (eastCap) eastCap.visible = false;
      } else {
        if (westPanel) westPanel.visible = true;
        if (westCap) westCap.visible = true;
        if (eastPanel) eastPanel.visible = true;
        if (eastCap) eastCap.visible = true;
      }
    }

    // Camera presets per floor — góc nhìn từ phía Tây hạ thấp xuống một chút tạo độ sâu 3D chân thực:
    const camPresets = [
      // Floor G (elevation 0)
      { cam: { x: -68, y: 20, z: 20 }, tgt: { x: 5, y: 0.5, z: 2 } },
      // Floor 1 (elevation 3.8)
      { cam: { x: -68, y: 23.8, z: 20 }, tgt: { x: 5, y: 4.3, z: 2 } },
      // Floor 2 (elevation 7.6)
      { cam: { x: -68, y: 27.6, z: 20 }, tgt: { x: 5, y: 8.1, z: 2 } },
      // Rooftop (elevation 11.4)
      { cam: { x: -68, y: 29.4, z: 20 }, tgt: { x: 5, y: 11.4, z: 2 } },
    ];
    const preset = camPresets[floorIndex] || camPresets[0];
    // Offset camera Y by actual floor elevation so it tracks if floors are displaced
    const elevDelta = floorElev - (this.config.floors[floorIndex]?.elevation ?? 0);
    const finalCam = { ...preset.cam, y: preset.cam.y + elevDelta };
    const finalTgt = { ...preset.tgt, y: preset.tgt.y + elevDelta };

    this._animateCamera(finalCam, finalTgt, 1.0);

    bus.emit('floor:isolated', {
      floorIndex,
      floorName: this.config.floors[floorIndex]?.name
    });
  }

  /**
   * Resets isolation back to full building overview.
   */
  resetIsolation() {
    if (this.activeIsolatedFloor === null && !this.isExploded) return; // Nothing to do

    this._killAllTweens();
    this.activeIsolatedFloor = null;
    this.isExploded = false;
    audio.playTransition();

    // Make all floors visible, restore shadow flags, restore ceiling lights
    this.floorGroups.forEach((fGroup) => {
      this._setFloorVisibility(fGroup, true);
      // Restore ceiling lights that were hidden during floor isolation
      fGroup.traverse((child) => {
        if (child.isGroup && typeof child.name === 'string' && child.name.startsWith('ceiling_lights_')) {
          child.visible = true;
        }
      });
      gsap.to(fGroup.position, {
        y: fGroup.userData.baseElevation,
        duration: 0.8, ease: 'power2.out'
      });
    });

    // Khôi phục hiển thị đầy đủ các cấu kiện ngoại thất tòa nhà
    if (this.buildingRoot) {
      const rampCols = this.buildingRoot.getObjectByName('ramp_facade_columns');
      if (rampCols) rampCols.visible = true;

      [1, 2, 3].forEach((runId) => {
        const run = this.buildingRoot.getObjectByName(`parallel_ramp_run_${runId}`);
        if (run) run.visible = true;
      });
      const leftEntry1 = this.buildingRoot.getObjectByName('level_1_left_entry');
      if (leftEntry1) leftEntry1.visible = true;
      const leftEntry2 = this.buildingRoot.getObjectByName('level_2_left_entry');
      if (leftEntry2) leftEntry2.visible = true;

      const westPanel = this.buildingRoot.getObjectByName('west_billboard_panel');
      const westCap = this.buildingRoot.getObjectByName('west_billboard_topcap');
      const eastPanel = this.buildingRoot.getObjectByName('east_upper_cladding_panel');
      const eastCap = this.buildingRoot.getObjectByName('east_upper_topcap');
      if (westPanel) westPanel.visible = true;
      if (westCap) westCap.visible = true;
      if (eastPanel) eastPanel.visible = true;
      if (eastCap) eastCap.visible = true;
    }

    this._animateCamera(this.cameraDefault.pos, this.cameraDefault.target, 1.1);

    bus.emit('floor:isolated', null);
    bus.emit('view:exploded-changed', false);
  }

  /**
   * Flies camera to inspect a specific hotspot.
   */
  flyToHotspot(hotspot) {
    this._killAllTweens();
    audio.playTransition();

    // If hotspot belongs to a floor that is currently isolated to a different floor,
    // show all floors before flying
    if (this.activeIsolatedFloor !== null && hotspot.targetFloor !== null && this.activeIsolatedFloor !== hotspot.targetFloor) {
      this.floorGroups.forEach((fg) => { fg.visible = true; });
      this.activeIsolatedFloor = null;
      bus.emit('floor:isolated', null);
    }

    const { position, cameraOffset, cameraPos, cameraTarget } = hotspot;
    const finalCamPos = cameraPos || {
      x: position.x + (cameraOffset?.x || 15),
      y: position.y + (cameraOffset?.y || 12),
      z: position.z + (cameraOffset?.z || 20)
    };
    const finalTarget = cameraTarget || {
      x: position.x,
      y: position.y,
      z: position.z
    };

    this._animateCamera(finalCamPos, finalTarget, 1.2);
  }

  /**
   * Di chuyển camera đến ô đỗ xe đã chọn với góc nhìn thẳng từ trên xuống (top-down)
   */
  flyToSlot(slot) {
    if (!slot) return;
    this._killAllTweens();
    audio.playTransition();

    // 1. Tự động isolate tầng chứa slot để các tầng trên không che khuất góc nhìn từ trên xuống
    if (slot.floorIndex !== undefined && this.activeIsolatedFloor !== slot.floorIndex) {
      this.isolateFloor(slot.floorIndex);
    }

    const floorGroup = this.floorGroups.find((fg) => fg.userData.floorIndex === slot.floorIndex);
    const floorElev = floorGroup ? floorGroup.userData.baseElevation : (this.config.floors[slot.floorIndex]?.elevation ?? 0);

    // 2. Điểm ngắm (target) đặt trực tiếp tại tâm ô đỗ xe
    const target = {
      x: slot.position.x,
      y: floorElev + 0.05,
      z: slot.position.z
    };

    // 3. Vị trí camera: ngay phía trên ô đỗ nhìn thẳng xuống
    // Độ cao ~16m ngay trên slot, nghiêng Z nhẹ +3.2m để tạo chiều sâu 3D chân thực
    const cameraPos = {
      x: slot.position.x,
      y: floorElev + 16.0,
      z: slot.position.z + 3.2
    };

    this._animateCamera(cameraPos, target, 1.2, 'power2.inOut');
  }

  /**
   * Switches to camera preset viewpoints.
   */
  setCameraPreset(presetName) {
    this._killAllTweens();
    audio.playClick();

    const presets = {
      overview: {
        pos: { x: 0, y: 58, z: 92 },
        target: { x: 0, y: 6.5, z: 0 }
      },
      rooftop: {
        pos: { x: 37.5, y: 11.4 + 5.8, z: -6.8 },
        target: { x: -8.0, y: 11.4 + 1.8, z: -11.2 }
      },
      ramp: {
        pos: { x: 0, y: 16, z: 76 },
        target: { x: 0, y: 6, z: 24 }
      },
      facade: {
        pos: { x: 2, y: 13, z: -98 },
        target: { x: 2, y: 6.5, z: -21.8 }
      },
      front: {
        pos: { x: 0, y: 58, z: 92 },
        target: { x: 0, y: 6.5, z: 0 }
      },
      back: {
        pos: { x: 0, y: 22, z: -82 },
        target: { x: 0, y: 6, z: -10 }
      },
      westEnd: {
        pos: { x: -84, y: 16, z: -6 },
        target: { x: -43, y: 7, z: -3 }
      },
      eastEnd: {
        pos: { x: 84, y: 16, z: -3 },
        target: { x: 43, y: 7, z: -3 }
      },
      // Top-down / Sky view: góc nhìn từ trên trời rọi thẳng xuống toàn bãi xe
      topDown: {
        pos: { x: 0, y: 96, z: 2.2 },
        target: { x: 0, y: 0, z: 0 }
      },
      sky: {
        pos: { x: 0, y: 110, z: 3 },
        target: { x: 0, y: 0, z: 0 }
      }
    };

    const normalizedKey = presetName === 'topdown' ? 'topDown' : presetName;
    const targetView = presets[normalizedKey] || presets.overview;

    if (normalizedKey === 'overview') {
      this.activeIsolatedFloor = null;
      this.isExploded = false;
      this.floorGroups.forEach((fGroup) => {
        this._setFloorVisibility(fGroup, true);
        fGroup.traverse((child) => {
          if (child.isGroup && typeof child.name === 'string' && child.name.startsWith('ceiling_lights_')) {
            child.visible = true;
          }
        });
        gsap.to(fGroup.position, {
          y: fGroup.userData.baseElevation,
          duration: 0.8,
          ease: 'power2.out'
        });
      });

      if (this.buildingRoot) {
        const rampCols = this.buildingRoot.getObjectByName('ramp_facade_columns');
        if (rampCols) rampCols.visible = true;

        [1, 2, 3].forEach((runId) => {
          const run = this.buildingRoot.getObjectByName(`parallel_ramp_run_${runId}`);
          if (run) run.visible = true;
        });
        const leftEntry1 = this.buildingRoot.getObjectByName('level_1_left_entry');
        if (leftEntry1) leftEntry1.visible = true;
        const leftEntry2 = this.buildingRoot.getObjectByName('level_2_left_entry');
        if (leftEntry2) leftEntry2.visible = true;

        const westPanel = this.buildingRoot.getObjectByName('west_billboard_panel');
        const westCap = this.buildingRoot.getObjectByName('west_billboard_topcap');
        const eastPanel = this.buildingRoot.getObjectByName('east_upper_cladding_panel');
        const eastCap = this.buildingRoot.getObjectByName('east_upper_topcap');
        if (westPanel) westPanel.visible = true;
        if (westCap) westCap.visible = true;
        if (eastPanel) eastPanel.visible = true;
        if (eastCap) eastCap.visible = true;
      }

      bus.emit('floor:isolated', null);
      bus.emit('view:exploded-changed', false);
    }

    this._animateCamera(targetView.pos, targetView.target, 1.1);
  }
}
