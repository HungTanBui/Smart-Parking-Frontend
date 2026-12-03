import '../building/style.css';
import gsap from 'gsap';
import { bus } from '../building/core/EventBus.js';
import { SceneManager } from '../building/core/SceneManager.js';
import { HotspotSystem } from '../building/systems/HotspotSystem.js';
import { AutoTourSystem } from '../building/systems/AutoTourSystem.js';
import { RaycastSystem } from '../building/systems/RaycastSystem.js';
import { prewarmVehicles } from '../building/builders/InstancedVehicleBuilder.js';
import { Tooltip } from '../building/ui/Tooltip.js';
import { HotspotModal } from '../building/ui/HotspotModal.js';
import { UNDERGROUND_CONFIG, UG_DIMENSIONS as D, generateUndergroundSlots } from './data/undergroundConfig.js';
import { UndergroundFacilityBuilder } from './builders/UndergroundFacilityBuilder.js';
import { UndergroundLightingSystem } from './systems/UndergroundLightingSystem.js';
import { UndergroundViewSystem } from './systems/UndergroundViewSystem.js';
import { BasementFloorNavigator } from './ui/BasementFloorNavigator.js';
import { ParkingSpotService, normalizeSlotStatus } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { isSlotEventForLot } from '@/services/realtime/slotEventLot';

/**
 * createUndergroundFacility - Standalone factory for SPACEIN Tower Underground Facility (Basement B1/B2)
 * Supports clean mount(container) and unmount() / dispose() lifecycle without memory leaks.
 * @param {HTMLElement|null} [initialContainer=null]
 * @param {Record<string, any>} [initialOptions={}]
 * @returns {any}
 */
export function createUndergroundFacility(initialContainer = null, initialOptions = {}) {
  let sceneManager = null;
  let lighting = null;
  let raycastSystem = null;
  let slotBuilderRef = null;
  let ownParkedSlotCodes = [];
  let hotspotSystem = null;
  let autoTour = null;
  let unsubs = [];
  let floorNavigator = null;
  let tooltip = null;
  let hotspotModal = null;
  let slots = [];
  let isMounted = false;

  const listen = (event, handler) => {
    const unsub = bus.on(event, handler);
    unsubs.push(unsub);
    return unsub;
  };

  const facility = {
    id: 'lot-underground',
    name: 'Bãi xe ngầm C (SPACEIN Tower)',
    subName: 'SPACEIN Tower Basement B1 · B2 (272 Bays)',
    canExplode: true,
    sceneManager: null,
    raycastSystem: null,
    lightingSystem: null,

    mount(container, options = {}) {
      if (isMounted) return;
      isMounted = true;

      container.classList.add('pb3d-root');

      // 1. Khởi tạo SceneManager
      const lotId = options.lotId || 'lot-underground';
      sceneManager = new SceneManager(container, { lotId });
      facility.sceneManager = sceneManager;
      const { scene, camera } = sceneManager;
      const controls = sceneManager.cameraController.getControls();
      const domElement = sceneManager.getDomElement();
      window.__CAMERA__ = camera;
      window.__CONTROLS__ = controls;
      window.__SCENE__ = scene;

      camera.far = 900;
      camera.updateProjectionMatrix();
      controls.maxDistance = Math.max(controls.maxDistance || 0, 320);

      // 2. Hệ thống chiếu sáng hầm ngầm
      lighting = new UndergroundLightingSystem(scene, sceneManager.renderer);
      facility.lightingSystem = lighting;

      // 3. Khởi tạo cấu hình và dựng mô hình
      slots = generateUndergroundSlots();
      const builder = new UndergroundFacilityBuilder(UNDERGROUND_CONFIG, slots);
      const {
        root,
        siteGroup,
        floorGroups,
        floorVehicleGroups,
        ceilingGroups,
        slotPadMeshes,
        levelLabels,
        carSets,
        setXray,
        slotBuilder
      } = builder.build();
      scene.add(root);
      slotBuilderRef = slotBuilder;
      ownParkedSlotCodes = options.ownParkedSlotCodes || [];
      slotBuilder.setTheme?.(options.theme || 'dark');

      // 4. Prewarm shaders và geometry cho xe instanced
      prewarmVehicles(sceneManager.renderer, scene, camera, floorVehicleGroups);

      // 5. Hệ thống điều khiển góc nhìn
      const view = new UndergroundViewSystem({ camera, controls, siteGroup, floorGroups });
      const start = view.presets.overview;
      camera.position.set(start.pos.x, start.pos.y, start.pos.z);
      controls.target.set(start.target.x, start.target.y, start.target.z);
      controls.update();

      // 6. Điểm tham quan và tour tự động
      hotspotSystem = new HotspotSystem(scene, camera, UNDERGROUND_CONFIG.hotspots, container);
      autoTour = new AutoTourSystem(UNDERGROUND_CONFIG.hotspots, { dwellMs: 3200, flyDuration: 1.2 });

      // 7. Raycast tương tác ô đỗ
      raycastSystem = new RaycastSystem(camera, domElement, slots, slotBuilder, hotspotSystem, scene, floorGroups);
      facility.raycastSystem = raycastSystem;
      raycastSystem.setInteractiveMeshes(slotPadMeshes);
      blockSlotHitsBehind(raycastSystem.raycaster, collectOccluders(siteGroup, floorGroups));

      // 8. Vòng lặp cập nhật theo camera
      sceneManager.onUpdate((time) => {
        hotspotSystem.update();
        slotBuilder.updatePenaltyPulse?.(time);

        const p = camera.position;
        const inBasement =
          !view.interiorVisible &&
          p.y < -0.4 &&
          p.x > D.minX - 1 &&
          p.x < D.maxX + 1 &&
          p.z > D.minZ - 1 &&
          p.z < D.maxZ + 1;

        setXray(!inBasement);
        ceilingGroups.forEach((g) => {
          g.visible = inBasement;
        });
        levelLabels.forEach((l) => {
          l.visible = !inBasement;
        });

        const band = (y) => Math.floor(-y / D.floorHeight);
        hotspotSystem.getMeshes().forEach((sprite) => {
          const y = sprite.userData.hotspot.position.y;
          const inside = y < 0;
          sprite.visible = !view.interiorVisible && (inside ? inBasement && band(y) === band(p.y) : !inBasement);
        });
      });

      // 9. UI Components (chỉ khởi tạo khi không phải embedded hoặc nếu container cho phép)
      if (options.ui !== 'embedded') {
        floorNavigator = new BasementFloorNavigator(UNDERGROUND_CONFIG.floors, container);
      }
      tooltip = new Tooltip(container);
      hotspotModal = new HotspotModal(UNDERGROUND_CONFIG.hotspots, container);

      // 10. Đồng bộ trạng thái ô đỗ trực tiếp từ Database API
      ParkingSpotService.getSlots(null, lotId)
        .then((apiSlots) => {
          if (!apiSlots || !apiSlots.length) return;
          const apiMap = new Map(apiSlots.map((s) => [s.slotCode, s]));
          slots.forEach((slot) => {
            const apiSlot = apiMap.get(slot.id);
            if (apiSlot) {
              const statusStr = normalizeSlotStatus(apiSlot.status);
              slot.status = statusStr;
              slot.isPenaltySlot = Boolean(apiSlot.isPenaltySlot || apiSlot.isPenaltyZone);
              slot.isPenaltyZone = Boolean(apiSlot.isPenaltyZone);
              if (statusStr === 'occupied') {
                slot.vehicle = {
                  type: 'sedan',
                  color: '#f5f5f5',
                  plate: apiSlot.currentPlateNumber || '',
                  parkedAt: apiSlot.lastStatusChangedAt
                    ? new Date(apiSlot.lastStatusChangedAt).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit'
                      })
                    : '10:00'
                };
                carSets[slot.floorIndex]?.setParked(slot.id, true);
              } else {
                slot.vehicle = null;
                carSets[slot.floorIndex]?.setParked(slot.id, false);
              }
              slotBuilder.updateSlotColor(slot.padMesh, slot.instanceId, statusStr, slot);
            }
          });
          slotBuilder.refreshPenaltyOverlays?.(slots, ownParkedSlotCodes);
        })
        .catch((err) => {
          console.warn('[UndergroundFacility] Không thể tải trạng thái từ API, dùng dữ liệu mẫu:', err);
        });

      listen('ui:own-parked-slots', (codes) => {
        ownParkedSlotCodes = Array.isArray(codes) ? codes : [];
        slotBuilder.refreshPenaltyOverlays?.(slots, ownParkedSlotCodes);
      });

      // Đồng bộ thời gian thực qua SignalR cho bãi ngầm
      const unsubSignalR = SignalRService.onSlotStatusChanged((updatedSlot) => {
        if (!updatedSlot || !isSlotEventForLot(updatedSlot, lotId)) return;
        const slotCode = updatedSlot.slotCode || updatedSlot.id;
        const slot = slots.find((s) => s.id === slotCode || s.code === slotCode);
        if (!slot) return;

        const statusStr = normalizeSlotStatus(updatedSlot.status);
        slot.status = statusStr;
        if (updatedSlot.isPenaltySlot !== undefined || updatedSlot.isPenaltyZone !== undefined) {
          slot.isPenaltySlot = Boolean(updatedSlot.isPenaltySlot || updatedSlot.isPenaltyZone);
          slot.isPenaltyZone = Boolean(updatedSlot.isPenaltyZone);
          slotBuilder.refreshPenaltyOverlays?.(slots, ownParkedSlotCodes);
        }
        slotBuilder.updateSlotColor(slot.padMesh, slot.instanceId, statusStr, slot);
        if (statusStr === 'occupied') {
          slot.vehicle = {
            type: 'sedan',
            color: '#f5f5f5',
            plate: updatedSlot.currentPlateNumber || '',
            parkedAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
          };
          carSets[slot.floorIndex]?.setParked(slot.id, true);
        } else {
          slot.vehicle = null;
          carSets[slot.floorIndex]?.setParked(slot.id, false);
        }
        if (raycastSystem?.selectedSlot && raycastSystem.selectedSlot.id === slot.id) {
          raycastSystem.selectedSlot.status = statusStr;
        }
      });
      unsubs.push(unsubSignalR);

      // 11. Event routing
      listen('ui:isolate-floor', (floorIndex) => view.isolateFloor(floorIndex));
      listen('ui:toggle-explode', (explode) => view.toggleExplode(explode));
      listen('camera:preset', (name) => view.setCameraPreset(name));
      listen('camera:fly-to-hotspot', (spot) => view.flyToHotspot(spot));
      listen('camera:fly-to-slot', (slot) => view.flyToSlot(slot));
      listen('slot:select-by-id', (slotId) => {
        const s = slots.find((slot) => slot.id === slotId);
        if (s) {
          raycastSystem.setSelectedSlot(s);
          view.flyToSlot(s);
        }
      });

      listen('ui:toggle-hotspots', (visible) => hotspotSystem.setMarkersVisible(visible));
      listen('ui:toggle-status-colors', (visible) => slotBuilder.setStatusColorsVisible(visible));
      listen('ui:toggle-vehicles', (visible) => {
        floorVehicleGroups.forEach((g) => {
          g.visible = visible;
        });
      });

      listen('tour:request-start', () => autoTour.start());
      listen('tour:request-pause', () => autoTour.pause());
      listen('tour:request-resume', () => autoTour.start());
      listen('tour:request-stop', () => autoTour.stop());

      listen('slot:highlight', (slot) => slot && raycastSystem.setSelectedSlot(slot));
      listen('slot:search-clear', () => raycastSystem.clearSelection());
      listen('slot:selected', (slot) => {
        if (!slot) return;
        raycastSystem.setSelectedSlot(slot);
      });
      listen('slot:deselected', () => raycastSystem.clearSelection());

      listen('slot:updated', (updated) => {
        slotBuilder.updateSlotColor(updated.padMesh, updated.instanceId, updated.status, updated);
        if (raycastSystem.selectedSlot?.id === updated.id) raycastSystem.selectedSlot.status = updated.status;
      });

      listen('slot:park-vehicle', (slot) => carSets[slot.floorIndex]?.setParked(slot.id, true));
      listen('slot:vacate-vehicle', (slot) => carSets[slot.floorIndex]?.setParked(slot.id, false));

      sceneManager.start();
    },

    unmount() {
      if (!isMounted) return;
      isMounted = false;

      unsubs.forEach((u) => u?.());
      unsubs = [];
      gsap.killTweensOf('*');
      autoTour?.dispose?.();
      autoTour = null;
      hotspotSystem?.dispose?.();
      hotspotSystem = null;
      raycastSystem?.dispose();
      facility.raycastSystem = null;
      slotBuilderRef?.dispose?.();
      slotBuilderRef = null;
      lighting?.dispose();
      facility.lightingSystem = null;
      sceneManager?.dispose();
      sceneManager = null;
      facility.sceneManager = null;
      floorNavigator?.destroy();
      tooltip?.destroy?.();
      hotspotModal?.destroy?.();
      slots = [];
    },

    dispose() {
      this.unmount();
    },

    setTheme(theme) {
      lighting?.setTheme?.(theme);
      slotBuilderRef?.setTheme?.(theme);
    },

    getStats() {
      const count = (status) => slots.filter((s) => s.status === status).length;
      return {
        total: slots.length,
        available: count('available'),
        occupied: count('occupied'),
        reserved: count('reserved')
      };
    },

    getSlots() {
      return slots;
    },

    getConfig() {
      return UNDERGROUND_CONFIG;
    }
  };

  if (initialContainer) {
    facility.mount(initialContainer, initialOptions);
  }

  return facility;
}

/** Các mặt đặc che khuất tầng hầm */
function collectOccluders(siteGroup, floorGroups) {
  const list = [];
  const isOpaque = (mat) => (Array.isArray(mat) ? mat.some((m) => !m.transparent) : !mat.transparent);
  siteGroup.traverse((o) => {
    if (!o.isMesh || !isOpaque(o.material)) return;
    for (let p = o; p; p = p.parent) if (p.name === 'xray_ground') return;
    list.push(o);
  });
  floorGroups.forEach((fg) =>
    fg.traverse((o) => {
      if (!o.isMesh) return;
      for (let p = o; p && p !== fg; p = p.parent) {
        if (p.name === 'floor_slab' || p.name.startsWith('inner_ramp_')) {
          list.push(o);
          return;
        }
      }
    })
  );
  return list;
}

/** Lọc kết quả raycast vào ô đỗ */
function blockSlotHitsBehind(raycaster, occluders) {
  const original = raycaster.intersectObjects.bind(raycaster);
  const shown = (o) => {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  };
  raycaster.intersectObjects = (objects, recursive = true, target = []) => {
    const hits = original(objects, recursive, target);
    if (!hits.length || !objects[0]?.userData?.floorSlots) return hits;
    const blocker = original(occluders, false).find((h) => shown(h.object));
    if (!blocker) return hits;
    const kept = hits.filter((h) => h.distance < blocker.distance);
    hits.length = 0;
    hits.push(...kept);
    return hits;
  };
}

