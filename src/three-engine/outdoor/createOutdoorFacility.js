import '../building/style.css';
import * as THREE from 'three';
import gsap from 'gsap';
import { bus } from '../building/core/EventBus.js';
import { SceneManager } from '../building/core/SceneManager.js';
import { OutdoorLightingSystem } from './systems/OutdoorLightingSystem.js';
import { HotspotSystem } from '../building/systems/HotspotSystem.js';
import { AutoTourSystem } from '../building/systems/AutoTourSystem.js';
import { RaycastSystem } from '../building/systems/RaycastSystem.js';
import { VehicleBuilder } from '../building/builders/VehicleBuilder.js';
import { OutdoorLotBuilder } from './builders/OutdoorLotBuilder.js';
import { OUTDOOR_LOT_CONFIG, generateOutdoorSlots } from './data/outdoorLotConfig.js';
import { HUD } from '../building/ui/HUD.js';
import { Tooltip } from '../building/ui/Tooltip.js';
import { SlotModal } from '../building/ui/SlotModal.js';
import { HotspotModal } from '../building/ui/HotspotModal.js';
import { ParkingSpotService, STATUS_ENUM_TO_STRING, normalizeSlotStatus } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { isSlotEventForLot } from '@/services/realtime/slotEventLot';

/**
 * createOutdoorFacility - Standalone factory for Outdoor Solar Campus Facility
 * Supports clean mount(container) and unmount() / dispose() lifecycle without memory leaks.
 * @param {HTMLElement|null} [initialContainer=null]
 * @param {Record<string, any>} [initialOptions={}]
 * @returns {any}
 */
export function createOutdoorFacility(initialContainer = null, initialOptions = {}) {
  let sceneManager = null;
  let unsubs = [];
  let tooltip = null;
  let slotModal = null;
  let hotspotModal = null;
  let hotspotSystem = null;
  let autoTourSystem = null;
  let hud = null;
  let raycastSystem = null;
  let lightingSystem = null;
  let slotBuilderRef = null;
  let ownParkedSlotCodes = [];
  let vehicleMeshMap = new Map();
  let slots = [];
  let isMounted = false;

  const listen = (event, handler) => {
    const unsub = bus.on(event, handler);
    unsubs.push(unsub);
    return unsub;
  };

  const facility = {
    id: 'lot-outdoor',
    name: 'Bãi xe ngoài trời B',
    subName: 'Bãi đỗ xe ngoài trời Solar (200 Chỗ)',
    canExplode: false,
    sceneManager: null,
    raycastSystem: null,
    lightingSystem: null,

    mount(container, options = {}) {
      if (isMounted) return;
      isMounted = true;

      container.classList.add('pb3d-root');

      // 1. Initialize SceneManager
      const lotId = options.lotId || 'lot-outdoor';
      sceneManager = new SceneManager(container, { lotId });
      facility.sceneManager = sceneManager;
      const scene = sceneManager.scene;
      const camera = sceneManager.camera;
      const controls = sceneManager.cameraController.getControls();
      controls.minDistance = 3.0;
      const domElement = sceneManager.getDomElement();

      window.__CAMERA__ = camera;
      window.__CONTROLS__ = controls;
      window.__SCENE__ = scene;

      // Set initial camera perspective matching the aerial flycam photograph
      camera.position.set(0, 36, 116);
      controls.target.set(0, 2.0, 11.0);
      controls.update();

      // 2. Initialize Outdoor Lighting with PureSky HDR Environment Mapping
      lightingSystem = new OutdoorLightingSystem(scene, sceneManager.renderer, options.theme || 'dark');
      facility.lightingSystem = lightingSystem;

      // 3. Generate slots & build lot
      slots = generateOutdoorSlots();
      const lotBuilder = new OutdoorLotBuilder(OUTDOOR_LOT_CONFIG, slots);
      const { root: lotRoot, slotPadMeshes, slotBuilder, floorVehicleGroups, canopyLedMat, streetLightsGroup, setVehicleParked } = lotBuilder.build();
      scene.add(lotRoot);
      slotBuilderRef = slotBuilder;
      ownParkedSlotCodes = options.ownParkedSlotCodes || [];
      slotBuilder.setTheme?.(options.theme || 'dark');

      lightingSystem.registerMaterials({ canopyLedMat, streetLightsGroup });

      // 4. Hotspot & Auto Tour Systems
      hotspotSystem = new HotspotSystem(scene, camera, OUTDOOR_LOT_CONFIG.hotspots, container);
      autoTourSystem = new AutoTourSystem(OUTDOOR_LOT_CONFIG.hotspots, {
        dwellMs: 4500,
        flyDuration: 1.4
      });

      sceneManager.onUpdate((time) => {
        hotspotSystem.update();
        slotBuilder.updatePenaltyPulse?.(time);
      });

      // 5. Raycast System
      raycastSystem = new RaycastSystem(camera, domElement, slots, slotBuilder, hotspotSystem, scene);
      raycastSystem.setInteractiveMeshes(slotPadMeshes);
      facility.raycastSystem = raycastSystem;

      // 6. Vehicle Builder
      const vehicleBuilder = new VehicleBuilder();

      // 7. Mount UI overlays inside the container
      if (options.ui !== 'embedded') {
        hud = new HUD(slots, OUTDOOR_LOT_CONFIG, container);
        slotModal = new SlotModal(container);
      }
      tooltip = new Tooltip(container);
      hotspotModal = new HotspotModal(OUTDOOR_LOT_CONFIG.hotspots, container);

      // 8. Đồng bộ trạng thái ô đỗ trực tiếp từ Database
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
              slotBuilder.updateSlotColor(slot.padMesh, slot.instanceId, statusStr, slot);
              if (statusStr === 'occupied') {
                slot.vehicle = {
                  type: 'sedan',
                  color: '#ffffff',
                  plate: apiSlot.currentPlateNumber || '',
                  parkedAt: apiSlot.lastStatusChangedAt
                    ? new Date(apiSlot.lastStatusChangedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
                    : '10:00',
                };
                setVehicleParked?.(slot.id, true, slot.vehicle);
              } else {
                slot.vehicle = null;
                setVehicleParked?.(slot.id, false);
              }
            }
          });
          slotBuilder.refreshPenaltyOverlays?.(slots, ownParkedSlotCodes);
          hud?.updateStats?.();
        })
        .catch(() => {});

      listen('ui:own-parked-slots', (codes) => {
        ownParkedSlotCodes = Array.isArray(codes) ? codes : [];
        slotBuilder.refreshPenaltyOverlays?.(slots, ownParkedSlotCodes);
      });

      // 9. Lắng nghe cập nhật thời gian thực từ SignalR
      const unsubSignalR = SignalRService.onSlotStatusChanged((updatedSlot) => {
        if (!updatedSlot || !isSlotEventForLot(updatedSlot, lotId)) return;
        const slotCode = updatedSlot.slotCode || updatedSlot.id;
        const slot = slots.find((s) => s.id === slotCode || s.code === slotCode);
        if (slot) {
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
              color: '#ffffff',
              plate: updatedSlot.currentPlateNumber || '',
              parkedAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
            };
            setVehicleParked?.(slot.id, true, slot.vehicle);
          } else {
            slot.vehicle = null;
            setVehicleParked?.(slot.id, false);
          }
          if (raycastSystem?.selectedSlot && raycastSystem.selectedSlot.id === slot.id) {
            raycastSystem.selectedSlot.status = statusStr;
          }
          hud?.updateStats?.();
        }
      });
      unsubs.push(unsubSignalR);

      // Helper function to animate camera smoothly
      function animateCamera(pos, target, duration = 1.2) {
        gsap.killTweensOf(camera.position);
        gsap.killTweensOf(controls.target);

        gsap.to(camera.position, {
          x: pos.x, y: pos.y, z: pos.z,
          duration, ease: 'power3.inOut',
          onUpdate: () => controls.update()
        });

        gsap.to(controls.target, {
          x: target.x, y: target.y, z: target.z,
          duration, ease: 'power3.inOut',
          onUpdate: () => controls.update()
        });
      }

      const cameraPresets = {
        overview: {
          pos: { x: 0, y: 36, z: 116 },
          target: { x: 0, y: 2.0, z: 11.0 }
        },
        sky: {
          pos: { x: 0, y: 135, z: 4.5 },
          target: { x: 0, y: 0, z: 4.0 }
        },
        topDown: {
          pos: { x: 0, y: 135, z: 4.5 },
          target: { x: 0, y: 0, z: 4.0 }
        }
      };

      function flyToSlot(slot) {
        if (!slot) return;
        const rotY = slot.rotationY || 0;
        // Vector chỉ hướng ra lối đi (aisle) trước mặt ô đỗ xe
        const dirX = Math.sin(rotY);
        const dirZ = Math.cos(rotY);

        const floorElev = (slot.position?.y || 0);

        // Target: Tâm ô đỗ xe, lùi nhẹ về phía sau sát chặn bánh xe, cao ngang tầm mắt trong ô (y ~ 0.7m)
        const target = {
          x: slot.position.x - dirX * 0.5,
          y: floorElev + 0.7,
          z: slot.position.z - dirZ * 0.5
        };

        // Camera: Đặt ở lối đi trước mặt ô đỗ xe, góc nhìn ngang tầm mắt người lái/người đi bộ (y ~ 2.35m)
        // nhìn thẳng vào ô đỗ xe bên dưới mái che năng lượng mặt trời (khớp với ảnh mẫu)
        const camDist = 6.8;
        const camHeight = 2.35;
        const cameraPos = {
          x: slot.position.x + dirX * camDist,
          y: floorElev + camHeight,
          z: slot.position.z + dirZ * camDist
        };

        animateCamera(cameraPos, target, 1.2);
      }

      // A slot picked outside the scene (Navi, link): the whole lot first, then the slot (a direct cut was too fast to follow)
      let tourStep = null;
      const cancelTour = () => {
        tourStep?.kill();
        tourStep = null;
      };
      controls.addEventListener('start', cancelTour);
      unsubs.push(() => {
        cancelTour();
        controls.removeEventListener('start', cancelTour);
      });

      // 8. Event Bus Routing
      listen('camera:preset', (presetName) => {
        cancelTour();
        const p = cameraPresets[presetName] || cameraPresets.overview;
        animateCamera(p.pos, p.target, 1.2);
      });

      listen('camera:fly-to-hotspot', (spot) => {
        if (!spot) return;
        cancelTour();
        animateCamera(spot.cameraPos, spot.cameraTarget, 1.4);
      });

      listen('camera:fly-to-slot', (slot) => {
        cancelTour();
        flyToSlot(slot);
      });

      listen('camera:tour-to-slot', (slot) => {
        if (!slot) return;
        cancelTour();
        animateCamera(cameraPresets.overview.pos, cameraPresets.overview.target, 1.2);
        tourStep = gsap.delayedCall(2.2, () => {
          tourStep = null;
          flyToSlot(slot);
        });
      });

      listen('ui:toggle-night', (isNight) => {
        lightingSystem.setNightMode(isNight);
      });

      listen('ui:toggle-hotspots', (visible) => {
        hotspotSystem.setMarkersVisible(visible);
      });

      // Mặc định luôn hiển thị mô hình xe khi vào 3D
      let vehiclesVisible = true;
      if (floorVehicleGroups) {
        floorVehicleGroups.forEach((vg) => {
          vg.visible = true;
        });
      }
      vehicleMeshMap.forEach((mesh) => {
        mesh.visible = true;
      });

      listen('ui:toggle-vehicles', (visible) => {
        vehiclesVisible = visible;
        if (floorVehicleGroups) {
          floorVehicleGroups.forEach((vg) => { vg.visible = visible; });
        }
        vehicleMeshMap.forEach((mesh) => { mesh.visible = visible; });
      });

      listen('ui:toggle-status-colors', (visible) => {
        slotBuilder.setStatusColorsVisible(visible);
      });

      listen('tour:request-start',  () => autoTourSystem.start());
      listen('tour:request-pause',  () => autoTourSystem.pause());
      listen('tour:request-resume', () => autoTourSystem.start());
      listen('tour:request-stop',   () => autoTourSystem.stop());

      listen('slot:highlight', (slot) => {
        if (!slot) return;
        raycastSystem.setSelectedSlot(slot);
      });

      listen('slot:search-clear', () => {
        raycastSystem.clearSelection();
      });

      listen('slot:updated', (updatedSlot) => {
        slotBuilder.updateSlotColor(updatedSlot.padMesh, updatedSlot.instanceId, updatedSlot.status);
        if (raycastSystem.selectedSlot && raycastSystem.selectedSlot.id === updatedSlot.id) {
          raycastSystem.selectedSlot.status = updatedSlot.status;
        }
      });

      listen('slot:park-vehicle', (slot) => {
        if (setVehicleParked) {
          setVehicleParked(slot.id, true, slot.vehicle);
          return;
        }

        if (vehicleMeshMap.has(slot.id)) {
          const old = vehicleMeshMap.get(slot.id);
          old.parent?.remove(old);
          vehicleMeshMap.delete(slot.id);
        }
        const vehicleMesh = vehicleBuilder.createVehicle(slot.vehicle);
        vehicleMesh.position.set(slot.position.x, slot.position.y + 0.01, slot.position.z);
        vehicleMesh.rotation.y = slot.rotationY || 0;
        vehicleMesh.visible = vehiclesVisible;
        lotRoot.add(vehicleMesh);
        vehicleMeshMap.set(slot.id, vehicleMesh);
      });

      listen('slot:vacate-vehicle', (slot) => {
        if (setVehicleParked) {
          setVehicleParked(slot.id, false);
          return;
        }

        if (vehicleMeshMap.has(slot.id)) {
          const mesh = vehicleMeshMap.get(slot.id);
          mesh.parent?.remove(mesh);
          mesh.traverse((child) => {
            if (child.isMesh) {
              child.geometry?.dispose();
              if (Array.isArray(child.material)) {
                child.material.forEach((m) => m.dispose());
              } else {
                child.material?.dispose();
              }
            }
          });
          vehicleMeshMap.delete(slot.id);
        }
      });

      listen('slot:selected', (slot) => {
        if (!slot) return;
        raycastSystem.setSelectedSlot(slot);
      });

      listen('slot:deselected', () => {
        raycastSystem.clearSelection();
      });

      // 9. Start render loop
      sceneManager.start();
    },

    unmount() {
      if (!isMounted) return;
      isMounted = false;

      // 1. Unsubscribe from all event listeners
      unsubs.forEach((unsub) => unsub?.());
      unsubs = [];

      // 2. Kill all GSAP animations
      gsap.killTweensOf('*');

      // 3. Dispose 3D scene & WebGLRenderer
      if (sceneManager) {
        sceneManager.dispose();
        sceneManager = null;
      }

      // 4. Clean up UI elements
      if (hud?.destroy) hud.destroy();
      if (tooltip?.destroy) tooltip.destroy();
      if (slotModal?.destroy) slotModal.destroy();
      if (hotspotModal?.destroy) hotspotModal.destroy();
      if (hotspotSystem?.dispose) hotspotSystem.dispose();
      hotspotSystem = null;
      if (autoTourSystem?.dispose) autoTourSystem.dispose();
      autoTourSystem = null;

      raycastSystem?.dispose?.();
      slotBuilderRef?.dispose?.();
      slotBuilderRef = null;
      lightingSystem?.dispose?.();

      facility.sceneManager = null;
      facility.raycastSystem = null;
      facility.lightingSystem = null;

      vehicleMeshMap.clear();
      slots = [];
    },

    dispose() {
      this.unmount();
    },

    setTheme(theme) {
      lightingSystem?.setTheme?.(theme);
      slotBuilderRef?.setTheme?.(theme);
    },

    getStats() {
      const total = slots.length || 232;
      const available = slots.filter((s) => s.status === 'available').length || 68;
      const occupied = slots.filter((s) => s.status === 'occupied').length || 108;
      const reserved = slots.filter((s) => s.status === 'reserved').length || 24;
      return { total, available, occupied, reserved };
    },

    getSlots() {
      return slots;
    },

    getConfig() {
      return OUTDOOR_LOT_CONFIG;
    }
  };

  if (initialContainer) {
    facility.mount(initialContainer, initialOptions);
  }

  return facility;
}
