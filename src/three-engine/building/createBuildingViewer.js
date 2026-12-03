import { normalizeSlotStatus } from '@/services/api/parking-spot.service';
import { isSlotEventForLot } from '@/services/realtime/slotEventLot';
import './style.css';
import * as THREE from 'three';
import gsap from 'gsap';
import { bus } from './core/EventBus.js';
import { SceneManager } from './core/SceneManager.js';
import { audio } from './core/AudioManager.js';
import { LightingSystem } from './systems/LightingSystem.js';
import { AnimationSystem } from './systems/AnimationSystem.js';
import { HotspotSystem } from './systems/HotspotSystem.js';
import { AutoTourSystem } from './systems/AutoTourSystem.js';
import { RaycastSystem } from './systems/RaycastSystem.js';
import { BuildingBuilder } from './builders/BuildingBuilder.js';
import { VehicleBuilder } from './builders/VehicleBuilder.js';
import { BUILDING_CONFIG, generateBuildingSlots } from './data/buildingConfig.js';
import { HUD } from './ui/HUD.js';
import { FloorNavigator } from './ui/FloorNavigator.js';
import { Tooltip } from './ui/Tooltip.js';
import { SlotModal } from './ui/SlotModal.js';
import { HotspotModal } from './ui/HotspotModal.js';

export function createBuildingViewer(appContainer, options = {}) {
  if (!appContainer) {
    console.error('[ParkingBuilding3D] Container element is required');
    return null;
  }

  // Ensure root styling class is present
  appContainer.classList.add('pb3d-root');

  const unsubs = [];
  const listen = (event, callback) => {
    const unsub = bus.on(event, callback);
    unsubs.push(unsub);
    return unsub;
  };

  const currentTheme = options.theme || 'dark';
  const isEmbedded = options.ui === 'embedded';

  // 1. Initialize 3D Scene, Camera & Renderer
  const sceneManager = new SceneManager(appContainer, { lotId: options.lotId });
  const scene = sceneManager.scene;
  const camera = sceneManager.camera;
  const controls = sceneManager.cameraController.getControls();
  const domElement = sceneManager.getDomElement();

  // Set initial camera perspective to direct frontal overview (góc chính diện)
  camera.position.set(0, 58, 92);
  controls.target.set(0, 6.5, 0);
  controls.update();

  if (import.meta.env?.DEV) {
    window.__CAMERA__ = camera;
    window.__CONTROLS__ = controls;
    window.__SCENE__ = scene;
    window.__BUS__ = bus;
  }

  // 2. Initialize Lighting System with Theme
  const lightingSystem = new LightingSystem(scene, sceneManager.renderer, currentTheme);

  // 3. Resolve Building Data: From JSON options or default fallback
  const activeBuildingConfig = options.buildingConfig?.building || options.buildingConfig || BUILDING_CONFIG;
  const slots = options.slots || activeBuildingConfig.slots || generateBuildingSlots();

  if (import.meta.env?.DEV) {
    window.__BUILDING_CONFIG__ = activeBuildingConfig;
  }

  const buildingBuilder = new BuildingBuilder(activeBuildingConfig, slots);
  const { root: buildingRoot, floorGroups, floorVehicleGroups, slotPadMeshes, slotBuilder, updateElevator, materials, setVehicleParked } = buildingBuilder.build();
  scene.add(buildingRoot);

  // Synchronize building lighting materials with lighting system
  if (materials) {
    lightingSystem.registerBuildingMaterials({
      interiorLightMat: materials.interiorCeilingLight,
      rooftopLampMat: materials.lampEmitter
    });
  }

  // 4. Initialize Hotspot System (Numbered circular badges)
  const hotspotSystem = new HotspotSystem(scene, camera, activeBuildingConfig.hotspots || [], appContainer);
  if (import.meta.env?.DEV) {
    window.__HOTSPOT_SYSTEM__ = hotspotSystem;
  }

  // 4b. Auto Tour System
  const autoTourSystem = new AutoTourSystem(activeBuildingConfig.hotspots || [], {
    dwellMs: 3200,
    flyDuration: 1.2
  });
  if (import.meta.env?.DEV) {
    window.__AUTO_TOUR__ = autoTourSystem;
  }

  let ownParkedSlotCodes = options.ownParkedSlotCodes || [];
  slotBuilder.setTheme?.(currentTheme);
  slotBuilder.refreshPenaltyOverlays?.(slots, ownParkedSlotCodes);

  sceneManager.onUpdate((time) => {
    if (updateElevator) {
      updateElevator(time);
    }
    hotspotSystem.update();
    slotBuilder.updatePenaltyPulse?.(time);
  });

  // 5. Initialize Animation System (GSAP Exploded View & Isolate Floor)
  const animationSystem = new AnimationSystem(camera, controls, floorGroups, activeBuildingConfig, buildingRoot);

  // 6. Initialize Raycast System (Hover & Click detection with 3D border frames)
  const raycastSystem = new RaycastSystem(camera, domElement, slots, slotBuilder, hotspotSystem, scene, floorGroups);
  raycastSystem.setInteractiveMeshes(slotPadMeshes);

  // 7. Vehicle Builder — manages 3D car meshes per slot
  const vehicleBuilder = new VehicleBuilder();
  const vehicleMeshMap = new Map();

  // 8. Initialize UI Overlays
  // In embedded mode, the React UI renders top controls, floor tabs and spot drawer.
  let hud = null;
  let floorNavigator = null;
  let slotModal = null;

  if (!isEmbedded) {
    hud = new HUD(slots, activeBuildingConfig, appContainer);
    floorNavigator = new FloorNavigator(activeBuildingConfig.floors || [], appContainer);
    slotModal = new SlotModal(appContainer);
  }

  const tooltip = new Tooltip(appContainer);
  const hotspotModal = new HotspotModal(activeBuildingConfig.hotspots || [], appContainer);

  // ── Event Bus Routing ────────────────────────────────────────────────────

  listen('ui:isolate-floor', (floorIndex) => {
    // The page syncs its floor to the slot's floor while the slot tour still shows the whole lot: the tour gets there
    if (floorIndex !== null && floorIndex === animationSystem.tourFloor) return;
    animationSystem.cancelTour();
    animationSystem.isolateFloor(floorIndex);
  });

  listen('ui:toggle-explode', (isExploded) => {
    animationSystem.cancelTour();
    animationSystem.toggleExplode(isExploded);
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
      floorVehicleGroups.forEach((vg) => {
        vg.visible = visible;
      });
    }
    vehicleMeshMap.forEach((mesh) => {
      mesh.visible = visible;
    });
  });

  listen('ui:toggle-status-colors', (visible) => {
    slotBuilder.setStatusColorsVisible(visible);
  });

  listen('ui:own-parked-slots', (codes) => {
    ownParkedSlotCodes = Array.isArray(codes) ? codes : [];
    slotBuilder.refreshPenaltyOverlays?.(slots, ownParkedSlotCodes);
  });

  listen('camera:preset', (presetName) => {
    animationSystem.cancelTour();
    animationSystem.setCameraPreset(presetName);
  });

  listen('camera:fly-to-hotspot', (spot) => {
    animationSystem.cancelTour();
    animationSystem.flyToHotspot(spot);
  });

  // A slot picked outside the scene (Navi, link): whole lot → floor → slot
  listen('camera:tour-to-slot', (slot) => {
    animationSystem.tourToSlot(slot);
  });

  // Auto Tour request routing
  listen('tour:request-start', () => autoTourSystem.start());
  listen('tour:request-pause', () => autoTourSystem.pause());
  listen('tour:request-resume', () => autoTourSystem.start());
  listen('tour:request-stop', () => autoTourSystem.stop());

  /**
   * Fly camera to a slot's world position with top-down view
   */
  listen('camera:fly-to-slot', (slot) => {
    if (!slot) return;
    animationSystem.cancelTour();
    animationSystem.flyToSlot(slot);
  });

  /**
   * Visual-only slot highlight from search (no modal)
   */
  listen('slot:highlight', (slot) => {
    if (!slot) return;
    raycastSystem.setSelectedSlot(slot);
  });

  /**
   * Clear search highlight
   */
  listen('slot:search-clear', () => {
    raycastSystem.clearSelection();
  });

  /**
   * Update slot color when status changes (from modal actions)
   */
  listen('slot:updated', (updatedSlot) => {
    slotBuilder.updateSlotColor(updatedSlot.padMesh, updatedSlot.instanceId, updatedSlot.status, updatedSlot);
    if (raycastSystem.selectedSlot && raycastSystem.selectedSlot.id === updatedSlot.id) {
      raycastSystem.selectedSlot.status = updatedSlot.status;
    }
  });

  /**
   * Update slot in 3D Scene directly from SignalR broadcast
   */
  listen('slot:realtime-updated', (slotDto) => {
    if (!slotDto) return;
    if (options.lotId && !isSlotEventForLot(slotDto, options.lotId)) return;
    const slotCode = slotDto.slotCode || slotDto.id;
    const targetSlot = slots.find((s) => s.id === slotCode || s.code === slotCode);
    if (!targetSlot) return;

    const statusString = normalizeSlotStatus(slotDto.status);

    targetSlot.status = statusString;
    if (slotDto.isPenaltySlot !== undefined || slotDto.isPenaltyZone !== undefined) {
      targetSlot.isPenaltySlot = Boolean(slotDto.isPenaltySlot || slotDto.isPenaltyZone);
      targetSlot.isPenaltyZone = Boolean(slotDto.isPenaltyZone);
      slotBuilder.refreshPenaltyOverlays?.(slots, ownParkedSlotCodes);
    }
    slotBuilder.updateSlotColor(targetSlot.padMesh, targetSlot.instanceId, statusString, targetSlot);

    if (statusString === 'occupied') {
      targetSlot.vehicle = {
        type: 'sedan',
        color: '#ffffff',
        plate: slotDto.currentPlateNumber || '',
        parkedAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
      };
      bus.emit('slot:park-vehicle', targetSlot);
    } else if (statusString === 'available' || statusString === 'maintenance' || statusString === 'unavailable') {
      bus.emit('slot:vacate-vehicle', targetSlot);
      targetSlot.vehicle = null;
    }

    if (raycastSystem.selectedSlot && raycastSystem.selectedSlot.id === targetSlot.id) {
      raycastSystem.selectedSlot.status = statusString;
    }
  });

  /**
   * Park Vehicle – show pre-allocated 3D car instance in the slot
   */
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
    const floorGroup = floorGroups.find((fg) => fg.userData.floorIndex === slot.floorIndex);
    if (floorGroup) {
      vehicleMesh.position.set(slot.position.x, slot.position.y + 0.01, slot.position.z);
      vehicleMesh.rotation.y = (slot.rotationY || 0);
      vehicleMesh.visible = vehiclesVisible;
      floorGroup.add(vehicleMesh);
      vehicleMeshMap.set(slot.id, vehicleMesh);
    }
  });

  /**
   * Vacate Vehicle – hide 3D car instance in the slot
   */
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

  /**
   * Slot selected event: sync raycast selection and handle floor isolation
   */
  listen('slot:selected', (slot) => {
    if (
      animationSystem.activeIsolatedFloor !== null &&
      animationSystem.activeIsolatedFloor !== slot.floorIndex
    ) {
      animationSystem.isolateFloor(slot.floorIndex);
    }
    raycastSystem.setSelectedSlot(slot);
  });

  listen('slot:deselected', () => {
    raycastSystem.clearSelection();
  });

  listen('ui:theme', (t) => {
    lightingSystem.setTheme(t);
    slotBuilder.setTheme?.(t);
  });

  // 9. Start Render Loop
  sceneManager.start();

  console.log('✅ 3D Multi-story Parking Viewer initialized with', slots.length, 'slots across 4 floors.');

  // Return controller with complete teardown lifecycle
  return {
    sceneManager,
    buildingRoot,
    slots,
    raycastSystem,
    lightingSystem,
    animationSystem,
    setTheme(t) {
      lightingSystem.setTheme(t);
      slotBuilder.setTheme?.(t);
    },
    dispose() {
      // 1. Stop auto tour & timers
      autoTourSystem.dispose?.();
      animationSystem.cancelTour();

      // 2. Dispose UI components
      hud?.destroy?.();
      floorNavigator?.destroy?.();
      tooltip?.destroy?.();
      slotModal?.destroy?.();
      hotspotModal?.destroy?.();
      hotspotSystem?.dispose?.();

      // 3. Dispose raycasting & lighting & audio
      raycastSystem.dispose?.();
      slotBuilder.dispose?.();
      lightingSystem.dispose?.();
      audio.dispose?.();

      // 4. Dispose scene & WebGL renderer
      sceneManager.dispose?.();

      // 5. Cleanup internal EventBus listeners
      unsubs.forEach((u) => u?.());

      // 6. Cleanup dev global references
      if (typeof window !== 'undefined') {
        delete window.__CAMERA__;
        delete window.__CONTROLS__;
        delete window.__HOTSPOT_SYSTEM__;
        delete window.__AUTO_TOUR__;
        delete window.__BUS__;
        delete window.__BUILDING_CONFIG__;
        delete window.__SCENE__;
      }
    }
  };
}
