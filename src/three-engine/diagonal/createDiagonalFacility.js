import '../building/style.css';
import gsap from 'gsap';
import { bus } from '../building/core/EventBus.js';
import { SceneManager } from '../building/core/SceneManager.js';
import { OutdoorLightingSystem } from '../outdoor/systems/OutdoorLightingSystem.js';
import { HotspotSystem } from '../building/systems/HotspotSystem.js';
import { AutoTourSystem } from '../building/systems/AutoTourSystem.js';
import { RaycastSystem } from '../building/systems/RaycastSystem.js';
import { prewarmVehicles } from '../building/builders/InstancedVehicleBuilder.js';
import { DiagonalLotBuilder } from './builders/DiagonalLotBuilder.js';
import { DIAGONAL_LOT_CONFIG, generateDiagonalSlots } from './data/diagonalLotConfig.js';
import { HUD } from '../building/ui/HUD.js';
import { Tooltip } from '../building/ui/Tooltip.js';
import { SlotModal } from '../building/ui/SlotModal.js';
import { HotspotModal } from '../building/ui/HotspotModal.js';
import { ParkingSpotService, normalizeSlotStatus } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { isSlotEventForLot } from '@/services/realtime/slotEventLot';

/**
 * createDiagonalFacility - Factory quản lý vòng đời cho Bãi Đỗ Xe Ngoài Trời D (144 Chỗ)
 * Hỗ trợ đầy đủ mount(container) và unmount() / dispose() không rò rỉ bộ nhớ WebGL.
 * @param {HTMLElement|null} [initialContainer=null]
 * @param {Record<string, any>} [initialOptions={}]
 * @returns {any}
 */
export function createDiagonalFacility(initialContainer = null, initialOptions = {}) {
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
  let slots = [];
  let isMounted = false;

  const listen = (event, handler) => {
    const unsub = bus.on(event, handler);
    unsubs.push(unsub);
    return unsub;
  };

  const facility = {
    id: 'lot-diagonal',
    name: 'Bãi xe ngoài trời D',
    subName: 'Bãi xe ngoài trời D (144 Chỗ)',
    canExplode: false,
    sceneManager: null,
    raycastSystem: null,
    lightingSystem: null,

    mount(container, options = {}) {
      if (isMounted) return;
      isMounted = true;

      container.classList.add('pb3d-root');

      // 1. Initialize SceneManager với FOV 36 độ giảm thiểu tối đa méo phối cảnh (perspective distortion)
      const lotId = options.lotId || 'lot-diagonal';
      sceneManager = new SceneManager(container, { fov: 36, lotId });
      facility.sceneManager = sceneManager;
      const scene = sceneManager.scene;
      const camera = sceneManager.camera;
      const controls = sceneManager.cameraController.getControls();
      const domElement = sceneManager.getDomElement();

      window.__CAMERA__ = camera;
      window.__CONTROLS__ = controls;
      window.__SCENE__ = scene;

      // Góc nhìn khởi đầu: đặt camera chính diện bao quát toàn cảnh bãi đỗ chéo, căn thẳng tâm hình học Z = -15.25
      camera.position.set(0, 85, 75);
      controls.target.set(0, 0, -15.25);
      controls.minPolarAngle = 0.001; // Cho phép nhìn thẳng 90 độ từ trên xuống không bị ép góc nghiêng 9 độ
      controls.minDistance = 3.0;
      controls.update();

      // 2. Initialize Outdoor Lighting System (Studio 0x38393e + PMREM IBL + 4K Shadows)
      lightingSystem = new OutdoorLightingSystem(scene, sceneManager.renderer);
      facility.lightingSystem = lightingSystem;

      // 3. Generate 144 diagonal slots & build lot
      slots = generateDiagonalSlots();
      const lotBuilder = new DiagonalLotBuilder(DIAGONAL_LOT_CONFIG, slots);
      const {
        root: lotRoot,
        slotPadMeshes,
        slotBuilder,
        floorVehicleGroups,
        setVehicleParked,
        streetLightsGroup
      } = lotBuilder.build();
      scene.add(lotRoot);
      slotBuilderRef = slotBuilder;
      ownParkedSlotCodes = options.ownParkedSlotCodes || [];
      slotBuilder.setTheme?.(options.theme || 'dark');

      lightingSystem.registerMaterials({ streetLightsGroup });
      prewarmVehicles(sceneManager.renderer, scene, camera, floorVehicleGroups);

      // 4. Hotspot & Auto Tour Systems
      hotspotSystem = new HotspotSystem(scene, camera, DIAGONAL_LOT_CONFIG.hotspots, container);
      autoTourSystem = new AutoTourSystem(DIAGONAL_LOT_CONFIG.hotspots, {
        dwellMs: 3200,
        flyDuration: 1.2
      });

      sceneManager.onUpdate((time) => {
        hotspotSystem.update();
        slotBuilder.updatePenaltyPulse?.(time);
      });

      // 5. Raycast System
      raycastSystem = new RaycastSystem(camera, domElement, slots, slotBuilder, hotspotSystem, scene);
      raycastSystem.setInteractiveMeshes(slotPadMeshes);
      facility.raycastSystem = raycastSystem;

      // 6. Mount UI overlays inside the container
      if (options.ui !== 'embedded') {
        hud = new HUD(slots, DIAGONAL_LOT_CONFIG, container);
        slotModal = new SlotModal(container);
      }
      tooltip = new Tooltip(container);
      hotspotModal = new HotspotModal(DIAGONAL_LOT_CONFIG.hotspots, container);

      // 7. Đồng bộ trạng thái ô đỗ trực tiếp từ Database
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
                  color: '#f5f5f5',
                  plate: apiSlot.currentPlateNumber || '',
                  parkedAt: apiSlot.lastStatusChangedAt
                    ? new Date(apiSlot.lastStatusChangedAt).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit'
                      })
                    : '10:00'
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

      // 8. Lắng nghe cập nhật thời gian thực từ SignalR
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
              color: '#f5f5f5',
              plate: updatedSlot.currentPlateNumber || '',
              parkedAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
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

      function animateCamera(pos, target, duration = 1.2) {
        gsap.killTweensOf(camera.position);
        gsap.killTweensOf(controls.target);

        gsap.to(camera.position, {
          x: pos.x,
          y: pos.y,
          z: pos.z,
          duration,
          ease: 'power3.inOut',
          onUpdate: () => controls.update()
        });

        gsap.to(controls.target, {
          x: target.x,
          y: target.y,
          z: target.z,
          duration,
          ease: 'power3.inOut',
          onUpdate: () => controls.update()
        });
      }

      const cameraPresets = {
        overview: {
          pos: { x: 0, y: 85, z: 75 },
          target: { x: 0, y: 0, z: -15.25 }
        },
        sky: {
          pos: { x: 0, y: 155, z: -15.249 },
          target: { x: 0, y: 0, z: -15.25 }
        },
        topDown: {
          pos: { x: 0, y: 155, z: -15.249 },
          target: { x: 0, y: 0, z: -15.25 }
        }
      };

      const viewMap = {
        Overview: cameraPresets.overview,
        Top: cameraPresets.topDown,
        Side: {
          pos: { x: -95, y: 36, z: -15.25 },
          target: { x: 0, y: 0, z: -15.25 }
        },
        Front: {
          pos: { x: 0, y: 32, z: 80 },
          target: { x: 0, y: 0, z: -15.25 }
        },
        Isometric: {
          pos: { x: 75, y: 75, z: 60 },
          target: { x: 0, y: 0, z: -15.25 }
        }
      };

      function flyToSlot(slot) {
        if (!slot) return;
        const floorElev = (slot.position.y || 0) + 0.05;

        const target = {
          x: slot.position.x,
          y: floorElev,
          z: slot.position.z
        };

        const cameraPos = {
          x: slot.position.x,
          y: floorElev + 16.0,
          z: slot.position.z + 3.2
        };
        animateCamera(cameraPos, target, 1.2);
      }

      listen('camera:preset', (presetKey) => {
        const preset = cameraPresets[presetKey] || cameraPresets.overview;
        raycastSystem.clearSelection();
        slotModal?.close();
        animateCamera(preset.pos, preset.target, 1.2);
      });

      listen('camera:view', (viewName) => {
        const preset = viewMap[viewName];
        if (!preset) return;
        raycastSystem.clearSelection();
        slotModal?.close();
        hotspotModal?.close();
        animateCamera(preset.pos, preset.target, 1.3);
      });

      listen('camera:fly-to-hotspot', (spot) => {
        if (!spot) return;
        slotModal?.close();
        raycastSystem.clearSelection();
        animateCamera(spot.cameraPos, spot.cameraTarget, 1.4);
      });

      listen('camera:fly-to-slot', (slot) => {
        if (!slot) return;
        flyToSlot(slot);
      });

      listen('slot:select-by-id', (slotId) => {
        const s = slots.find((slot) => slot.id === slotId);
        if (s) {
          raycastSystem.setSelectedSlot(s);
          flyToSlot(s);
        }
      });

      listen('ui:toggle-night', (isNight) => {
        lightingSystem.setNightMode(isNight);
      });

      listen('ui:toggle-hotspots', (visible) => {
        hotspotSystem.setMarkersVisible(visible);
        if (!visible) {
          autoTourSystem.stop();
          hotspotModal?.close();
        }
      });

      listen('floor:select', (floorIndex) => {
        raycastSystem.clearSelection();
        slotModal?.close();
        hotspotModal?.close();
        if (floorIndex === 'all' || floorIndex === 0) {
          animateCamera(cameraPresets.overview.pos, cameraPresets.overview.target, 1.2);
        }
      });

      listen('hotspots:toggle', (visible) => {
        hotspotSystem.setMarkersVisible(visible);
        if (!visible) {
          autoTourSystem.stop();
          hotspotModal?.close();
        }
      });

      listen('tour:toggle', (enabled) => {
        if (enabled) {
          slotModal?.close();
          raycastSystem.clearSelection();
          autoTourSystem.start();
        } else {
          autoTourSystem.stop();
          hotspotModal?.close();
          animateCamera(cameraPresets.overview.pos, cameraPresets.overview.target, 1.3);
        }
      });

      listen('hotspot:select', (hs) => {
        slotModal?.close();
        raycastSystem.clearSelection();
        hotspotModal?.open(hs);
        animateCamera(hs.cameraPos, hs.cameraTarget, 1.35);
      });

      listen('hotspot:close', () => {
        if (autoTourSystem.isRunning) return;
        animateCamera(cameraPresets.overview.pos, cameraPresets.overview.target, 1.2);
      });

      listen('building:explode', () => {});

      if (floorVehicleGroups) {
        floorVehicleGroups.forEach((vg) => {
          vg.visible = false;
        });
      }

      listen('ui:toggle-vehicles', (visible) => {
        if (floorVehicleGroups) {
          floorVehicleGroups.forEach((vg) => {
            vg.visible = visible;
          });
        }
      });

      listen('ui:toggle-status-colors', (visible) => {
        slotBuilder.setStatusColorsVisible(visible);
      });

      listen('tour:request-start', () => autoTourSystem.start());
      listen('tour:request-pause', () => autoTourSystem.pause());
      listen('tour:request-resume', () => autoTourSystem.start());
      listen('tour:request-stop', () => autoTourSystem.stop());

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
        bus.emit('stats:updated', computeStats(slots));
      });

      listen('slot:park-vehicle', (slot) => setVehicleParked(slot.id, true, slot.vehicle));
      listen('slot:vacate-vehicle', (slot) => setVehicleParked(slot.id, false));

      listen('slot:selected', (slot) => {
        if (!slot) return;
        raycastSystem.setSelectedSlot(slot);
      });

      listen('slot:deselected', () => {
        raycastSystem.clearSelection();
      });

      sceneManager.start();
    },

    unmount() {
      if (!isMounted) return;
      isMounted = false;

      unsubs.forEach((fn) => fn && fn());
      unsubs = [];

      gsap.killTweensOf('*');

      autoTourSystem?.dispose?.();
      hotspotSystem?.dispose?.();
      raycastSystem?.dispose?.();
      slotBuilderRef?.dispose?.();
      slotBuilderRef = null;
      lightingSystem?.dispose?.();
      autoTourSystem = null;
      hotspotSystem = null;
      raycastSystem = null;
      lightingSystem = null;

      if (sceneManager) {
        sceneManager.dispose();
        sceneManager = null;
      }

      if (hud?.destroy) hud.destroy();
      if (tooltip?.destroy) tooltip.destroy();
      if (slotModal?.destroy) slotModal.destroy();
      if (hotspotModal?.destroy) hotspotModal.destroy();
      hud = null;
      tooltip = null;
      slotModal = null;
      hotspotModal = null;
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
      return computeStats(slots);
    },

    getSlots() {
      return slots;
    },

    getConfig() {
      return DIAGONAL_LOT_CONFIG;
    }
  };

  if (initialContainer) {
    facility.mount(initialContainer, initialOptions);
  }

  return facility;
}

function computeStats(slots) {
  const total = slots.length;
  let available = 0;
  let occupied = 0;
  let reserved = 0;

  for (let i = 0; i < total; i++) {
    const st = slots[i].status;
    if (st === 'available') available++;
    else if (st === 'occupied') occupied++;
    else if (st === 'reserved') reserved++;
  }

  return { total, available, occupied, reserved };
}
