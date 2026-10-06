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
  constructor(camera, domElement, slots, slotBuilder, hotspotSystem) {
    this.camera = camera;
    this.domElement = domElement;
    this.slots = slots;
    this.slotBuilder = slotBuilder;
    this.hotspotSystem = hotspotSystem;

    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();

    this.interactivePadMeshes = [];
    this.hoveredSlot = null;
    this.selectedSlot = null;
    this.enabled = true;

    // Pointer drag detection
    this._pointerDownPos = { x: 0, y: 0 };
    this._isDragging = false;

    this._bindEvents();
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
      // Walk up the scene graph: skip if any ancestor is invisible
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

      if (slot && this.hoveredSlot !== slot) {
        // Reset previous hovered slot color
        if (this.hoveredSlot && this.hoveredSlot !== this.selectedSlot) {
          this.slotBuilder.updateSlotColor(
            this.hoveredSlot.padMesh,
            this.hoveredSlot.instanceId,
            this.hoveredSlot.status,
            false,
            false
          );
        }

        this.hoveredSlot = slot;
        audio.playHover();

        this.slotBuilder.updateSlotColor(
          slot.padMesh,
          slot.instanceId,
          slot.status,
          slot === this.selectedSlot,
          true
        );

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
      if (this.hoveredSlot !== this.selectedSlot) {
        this.slotBuilder.updateSlotColor(
          this.hoveredSlot.padMesh,
          this.hoveredSlot.instanceId,
          this.hoveredSlot.status,
          false,
          false
        );
      }
      this.hoveredSlot = null;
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

      if (slot) {
        audio.playClick();
        this.setSelectedSlot(slot);
        bus.emit('slot:selected', slot);
      }
    }
  }

  setSelectedSlot(slot) {
    // Restore previous selection color
    if (this.selectedSlot) {
      this.slotBuilder.updateSlotColor(
        this.selectedSlot.padMesh,
        this.selectedSlot.instanceId,
        this.selectedSlot.status,
        false,
        false
      );
    }

    this.selectedSlot = slot;

    if (this.selectedSlot) {
      this.slotBuilder.updateSlotColor(
        this.selectedSlot.padMesh,
        this.selectedSlot.instanceId,
        this.selectedSlot.status,
        true,
        false
      );
    }
  }

  clearSelection() {
    if (this.selectedSlot) {
      this.slotBuilder.updateSlotColor(
        this.selectedSlot.padMesh,
        this.selectedSlot.instanceId,
        this.selectedSlot.status,
        false,
        false
      );
      this.selectedSlot = null;
    }
  }

  dispose() {
    this.domElement.removeEventListener('pointermove', this._onPointerMove);
    this.domElement.removeEventListener('pointerdown', this._onPointerDown);
    this.domElement.removeEventListener('pointerup', this._onPointerUp);
  }
}
