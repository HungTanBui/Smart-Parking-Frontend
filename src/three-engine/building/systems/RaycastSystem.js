import * as THREE from 'three';
import { bus } from '../core/EventBus.js';
import { audio } from '../core/AudioManager.js';

/**
 * RaycastSystem - High performance raycasting for InstancedMesh parking slots
 * across all building levels and 3D Hotspot markers with hover & click detection.
 *
 * Fixes applied:
 * - Selection uses pointerup + movement threshold (≤ 4px) to avoid
 *   triggering a slot click when the user is rotating the camera.
 * - Raycaster respects mesh.visible: hidden floors (isolation mode) are skipped.
 * - Hotspot markers that belong to a hidden group are skipped.
 * - Raycaster only tests the top-most hit per floor to prevent ray penetration.
 */
export class RaycastSystem {
  constructor(camera, domElement, slots, slotBuilder, hotspotSystem, scene = null, floorGroups = []) {
    this.camera = camera;
    this.domElement = domElement;
    this.slots = slots;
    this.slotBuilder = slotBuilder;
    this.hotspotSystem = hotspotSystem;
    this.scene = scene;
    this.floorGroups = floorGroups;

    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();

    this.interactivePadMeshes = [];
    this.hoveredSlot = null;
    this.selectedSlot = null;
    this.enabled = true;
    this.allowUnavailable = false;
    this.allowPenalty = false;

    // Pointer drag detection
    this._pointerDownPos = { x: 0, y: 0 };
    this._isDragging = false;

    // Visual Outline Frame Indicators (Chỉ hiện viền màu vàng khi hover và khi chọn slot, không làm mất màu status)
    this.hoverIndicator = this._createOutlineFrame(0xfacc15, 0.14, 0.85); // Viền vàng thanh thoát khi hover
    this.selectedIndicator = this._createOutlineFrame(0xfacc15, 0.22, 1.0); // Viền vàng đậm nét nổi bật khi chọn
    if (this.scene) {
      this.scene.add(this.hoverIndicator);
      this.scene.add(this.selectedIndicator);
    }

    this._bindEvents();
  }

  /**
   * Tạo khung viền chữ nhật 3D màu vàng nổi bật bao quanh ô đỗ xe (chỉ có viền 4 cạnh, không có nền che phủ màu status)
   */
  _createOutlineFrame(colorHex = 0xfacc15, strokeWidth = 0.16, opacity = 1.0) {
    const group = new THREE.Group();
    group.name = 'slot_outline_indicator';
    group.visible = false;

    const width = 2.7;
    const length = 5.2;
    const s = strokeWidth;
    const halfW = width / 2;
    const halfL = length / 2;

    const borderMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -12,
      polygonOffsetUnits: -12
    });

    const createStrip = (w, l, x, z) => {
      const geo = new THREE.PlaneGeometry(w, l);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, borderMat);
      mesh.position.set(x, 0, z);
      return mesh;
    };

    // 4 viền xung quanh ô đỗ
    group.add(createStrip(s, length, -halfW + s / 2, 0)); // Trái
    group.add(createStrip(s, length, halfW - s / 2, 0));  // Phải
    group.add(createStrip(width, s, 0, -halfL + s / 2));  // Sau
    group.add(createStrip(width, s, 0, halfL - s / 2));   // Trước

    return group;
  }

  setInteractiveMeshes(padMeshes) {
    this.interactivePadMeshes = Array.isArray(padMeshes) ? padMeshes : [padMeshes];
  }

  setInteractiveMesh(padMesh) {
    this.setInteractiveMeshes([padMesh]);
  }

  _getPointerPos(event) {
    const rect = this.domElement.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
      y: -((event.clientY - rect.top) / rect.height) * 2 + 1,
      clientX: event.clientX,
      clientY: event.clientY
    };
  }

  _bindEvents() {
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);

    this.domElement.addEventListener('pointermove', this._onPointerMove);
    this.domElement.addEventListener('pointerdown', this._onPointerDown);
    this.domElement.addEventListener('pointerup', this._onPointerUp);

    bus.on('slot:clear-selection', () => {
      this.clearSelection();
    });

    bus.on('slot:select-by-id', (slotId) => {
      const target = this.slots.find((s) => s.id === slotId);
      if (target) {
        this.setSelectedSlot(target);
        // Picked outside the scene (Navi, a link): walk the camera there step by step instead of cutting to it
        bus.emit('camera:tour-to-slot', target);
      }
    });

    this._unsubAllowUnavailable = bus.on('ui:allow-unavailable', (allowed) => {
      this.allowUnavailable = Boolean(allowed);
    });

    this._unsubAllowPenalty = bus.on('ui:allow-penalty', (allowed) => {
      this.allowPenalty = Boolean(allowed);
    });
  }

  _onPointerMove(event) {
    if (!this.enabled) return;

    const pos = this._getPointerPos(event);
    this.mouse.x = pos.x;
    this.mouse.y = pos.y;

    // Track drag distance from pointerdown origin
    if (this._pointerDownPos) {
      const dx = event.clientX - this._pointerDownPos.x;
      const dy = event.clientY - this._pointerDownPos.y;
      if (Math.sqrt(dx * dx + dy * dy) > 4) {
        this._isDragging = true;
      }
    }

    this.raycaster.setFromCamera(this.mouse, this.camera);

    // 1. Check Hotspots first (only if group is visible)
    const hotspotSprites = (this.hotspotSystem && this.hotspotSystem.markersGroup.visible)
      ? this.hotspotSystem.getMeshes()
      : [];
    const hotspotHits = hotspotSprites.length > 0
      ? this.raycaster.intersectObjects(hotspotSprites, false)
      : [];

    if (hotspotHits.length > 0) {
      this.hotspotSystem.handleHover(hotspotHits[0].object);
      this._clearSlotHover();
      bus.emit('tooltip:hide');
      return;
    } else if (this.hotspotSystem) {
      this.hotspotSystem.handleHover(null);
    }

    // 2. Check Parking Slots (only visible InstancedMesh floors)
    const visibleMeshes = this.interactivePadMeshes.filter((m) => {
      let node = m;
      while (node) {
        if (!node.visible) return false;
        node = node.parent;
      }
      return true;
    });

    if (visibleMeshes.length === 0) {
      this._clearSlotHover();
      return;
    }

    const slotHits = this.raycaster.intersectObjects(visibleMeshes, false);

    if (slotHits.length > 0) {
      const hit = slotHits[0];
      const mesh = hit.object;
      const instanceId = hit.instanceId;
      const slot = mesh.userData.floorSlots ? mesh.userData.floorSlots[instanceId] : null;

      if (slot && !this.allowUnavailable && (slot.status === 'unavailable' || slot.status === 'maintenance')) {
        this._clearSlotHover();
        return;
      }

      if (slot && this.hoveredSlot !== slot) {
        this.hoveredSlot = slot;
        const isPenaltyBlocked = Boolean((slot.isPenaltySlot || slot.isPenaltyZone) && !this.allowPenalty);

        if (isPenaltyBlocked) {
          if (this.hoverIndicator) {
            this.hoverIndicator.visible = false;
          }
          this.domElement.style.cursor = 'not-allowed';
          bus.emit('slot:hover', {
            slot: { ...slot, isPenaltyBlocked: true },
            clientX: pos.clientX,
            clientY: pos.clientY
          });
          return;
        }

        audio.playHover();

        // Hiển thị khung viền 3D màu vàng quanh ô đang hover (không làm mất màu status của slot)
        if (slot !== this.selectedSlot && this.hoverIndicator) {
          const floorGroup = this.floorGroups?.find((fg) => fg.userData.floorIndex === slot.floorIndex);
          const baseY = floorGroup ? floorGroup.position.y : (slot.position?.y || 0);
          const worldY = baseY + 0.08;
          this.hoverIndicator.position.set(slot.position.x, worldY, slot.position.z);
          this.hoverIndicator.rotation.set(0, slot.rotationY || 0, 0);
          this.hoverIndicator.visible = true;
        } else if (this.hoverIndicator) {
          this.hoverIndicator.visible = false;
        }

        this.domElement.style.cursor = 'pointer';

        bus.emit('slot:hover', {
          slot,
          clientX: pos.clientX,
          clientY: pos.clientY
        });
      }
    } else {
      this._clearSlotHover();
    }
  }

  _clearSlotHover() {
    if (this.hoveredSlot) {
      this.hoveredSlot = null;
      if (this.hoverIndicator) {
        this.hoverIndicator.visible = false;
      }
      this.domElement.style.cursor = 'default';
      bus.emit('tooltip:hide');
    }
  }

  _onPointerDown(event) {
    if (!this.enabled) return;
    this._pointerDownPos = { x: event.clientX, y: event.clientY };
    this._isDragging = false;
  }

  _onPointerUp(event) {
    if (!this.enabled) return;

    // Ignore if the pointer moved too far (camera drag)
    if (this._isDragging) {
      this._isDragging = false;
      return;
    }

    // Update mouse position from the up event for accuracy on touch
    const pos = this._getPointerPos(event);
    this.mouse.x = pos.x;
    this.mouse.y = pos.y;

    this.raycaster.setFromCamera(this.mouse, this.camera);

    // Check hotspots (only if visible)
    const hotspotSprites = (this.hotspotSystem && this.hotspotSystem.markersGroup.visible)
      ? this.hotspotSystem.getMeshes()
      : [];
    const hotspotHits = hotspotSprites.length > 0
      ? this.raycaster.intersectObjects(hotspotSprites, false)
      : [];

    if (hotspotHits.length > 0) {
      audio.playClick();
      this.hotspotSystem.handleClick(hotspotHits[0].object);
      return;
    }

    // Check visible slot meshes only
    const visibleMeshes = this.interactivePadMeshes.filter((m) => {
      let node = m;
      while (node) {
        if (!node.visible) return false;
        node = node.parent;
      }
      return true;
    });

    if (visibleMeshes.length === 0) return;

    const slotHits = this.raycaster.intersectObjects(visibleMeshes, false);

    if (slotHits.length > 0) {
      const hit = slotHits[0];
      const mesh = hit.object;
      const instanceId = hit.instanceId;
      const slot = mesh.userData.floorSlots ? mesh.userData.floorSlots[instanceId] : null;

      const isPenaltyBlocked = Boolean((slot?.isPenaltySlot || slot?.isPenaltyZone) && !this.allowPenalty);
      if (slot && !isPenaltyBlocked && (this.allowUnavailable || (slot.status !== 'unavailable' && slot.status !== 'maintenance'))) {
        audio.playClick();
        this.setSelectedSlot(slot);
        bus.emit('slot:selected', slot);
        if (!this.controlledSelection) bus.emit('camera:fly-to-slot', slot);
      }
    }
  }

  setSelectedSlot(slot) {
    this.selectedSlot = slot;

    if (this.selectedSlot) {
      // Hiển thị khung viền chữ nhật 3D màu vàng nổi bật quanh ô được chọn (không làm mất màu status)
      if (this.selectedIndicator) {
        const floorGroup = this.floorGroups?.find((fg) => fg.userData.floorIndex === slot.floorIndex);
        const baseY = floorGroup ? floorGroup.position.y : (slot.position?.y || 0);
        const worldY = baseY + 0.09;
        this.selectedIndicator.position.set(slot.position.x, worldY, slot.position.z);
        this.selectedIndicator.rotation.set(0, slot.rotationY || 0, 0);
        this.selectedIndicator.visible = true;
      }
      if (this.hoverIndicator) {
        this.hoverIndicator.visible = false;
      }
    } else {
      if (this.selectedIndicator) {
        this.selectedIndicator.visible = false;
      }
    }
  }

  setSelectedSlots(codes, normalizeCode, activeFloorIndex = null) {
    this.controlledSelection = true;
    this.clearSelection();
    for (const marker of this.groupIndicators || []) marker.removeFromParent();
    this.groupIndicators = [];
    if (!this.selectedIndicator) return;
    for (const slot of this.slots) {
      if (
        activeFloorIndex !== null &&
        activeFloorIndex !== undefined &&
        slot.floorIndex !== undefined &&
        slot.floorIndex !== activeFloorIndex
      ) {
        continue;
      }
      if (!codes.has(normalizeCode(slot.code || slot.id))) continue;
      this.setSelectedSlot(slot);
      const marker = this.selectedIndicator.clone();
      // Parenting to the floor keeps selection hidden when another floor is isolated.
      const floor = this.floorGroups?.find((group) => group.userData.floorIndex === slot.floorIndex);
      if (floor) {
        marker.position.y -= floor.position.y;
        floor.add(marker);
      } else {
        this.scene.add(marker);
      }
      this.groupIndicators.push(marker);
    }
    this.clearSelection();
  }

  clearSelection() {
    this.selectedSlot = null;
    if (this.selectedIndicator) {
      this.selectedIndicator.visible = false;
    }
    if (this.hoverIndicator) {
      this.hoverIndicator.visible = false;
    }
  }

  dispose() {
    for (const marker of this.groupIndicators || []) marker.removeFromParent();
    this.domElement.removeEventListener('pointermove', this._onPointerMove);
    this.domElement.removeEventListener('pointerdown', this._onPointerDown);
    this.domElement.removeEventListener('pointerup', this._onPointerUp);
    this._unsubAllowUnavailable?.();
    this._unsubAllowPenalty?.();

    if (this.scene) {
      if (this.hoverIndicator) this.scene.remove(this.hoverIndicator);
      if (this.selectedIndicator) this.scene.remove(this.selectedIndicator);
    }
  }
}
