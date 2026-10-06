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

  // Clear any existing bus listeners
  bus.clear();

  const currentTheme = options.theme || 'dark';
  const isEmbedded = options.ui === 'embedded';

  // 1. Initialize 3D Scene, Camera & Renderer
  const sceneManager = new SceneManager(appContainer);
  const scene = sceneManager.scene;
  const camera = sceneManager.camera;
  const controls = sceneManager.cameraController.getControls();
  const domElement = sceneManager.getDomElement();

  if (import.meta.env?.DEV) {
    window.__CAMERA__ = camera;
    window.__CONTROLS__ = controls;
    window.__SCENE__ = scene;
    window.__BUS__ = bus;
    window.__BUILDING_CONFIG__ = BUILDING_CONFIG;
  }

  // 2. Initialize Lighting System with Theme
  const lightingSystem = new LightingSystem(scene, sceneManager.renderer, currentTheme);

  // 3. Generate Building Data & Procedural Geometry
  const slots = options.slots || generateBuildingSlots();
  const buildingBuilder = new BuildingBuilder(BUILDING_CONFIG, slots);
  const { root: buildingRoot, floorGroups, floorVehicleGroups, slotPadMeshes, slotBuilder, updateElevator, materials } = buildingBuilder.build();
  scene.add(buildingRoot);

  // Synchronize building lighting materials with lighting system
  if (materials) {
    lightingSystem.registerBuildingMaterials({
      interiorLightMat: materials.interiorCeilingLight,
      rooftopLampMat: materials.lampEmitter
    });
  }

  // 4. Initialize Hotspot System (Numbered circular badges)
  const hotspotSystem = new HotspotSystem(scene, camera, BUILDING_CONFIG.hotspots, appContainer);
  if (import.meta.env?.DEV) {
    window.__HOTSPOT_SYSTEM__ = hotspotSystem;
  }

  // 4b. Auto Tour System
  const autoTourSystem = new AutoTourSystem(BUILDING_CONFIG.hotspots, {
    dwellMs: 4500,
    flyDuration: 1.4
  });
  if (import.meta.env?.DEV) {
    window.__AUTO_TOUR__ = autoTourSystem;
  }

  sceneManager.onUpdate((time) => {
    if (updateElevator) {
      updateElevator(time);
    }
    hotspotSystem.update();
  });

  // 5. Initialize Animation System (GSAP Exploded View & Isolate Floor)
  const animationSystem = new AnimationSystem(camera, controls, floorGroups, BUILDING_CONFIG, buildingRoot);

  // 6. Initialize Raycast System (Hover & Click detection)
  const raycastSystem = new RaycastSystem(camera, domElement, slots, slotBuilder, hotspotSystem);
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
    hud = new HUD(slots, BUILDING_CONFIG, appContainer);
    floorNavigator = new FloorNavigator(BUILDING_CONFIG.floors, appContainer);
    slotModal = new SlotModal(appContainer);
  }

  const tooltip = new Tooltip(appContainer);
  const hotspotModal = new HotspotModal(BUILDING_CONFIG.hotspots, appContainer);

  // ── Event Bus Routing ────────────────────────────────────────────────────

  bus.on('ui:isolate-floor', (floorIndex) => {
    animationSystem.isolateFloor(floorIndex);
  });

  bus.on('ui:toggle-explode', (isExploded) => {
    animationSystem.toggleExplode(isExploded);
  });

  bus.on('ui:toggle-night', (isNight) => {
    lightingSystem.setNightMode(isNight);
  });

  bus.on('ui:toggle-hotspots', (visible) => {
    hotspotSystem.setMarkersVisible(visible);
  });

  let vehiclesVisible = true;
  bus.on('ui:toggle-vehicles', (visible) => {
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

  bus.on('ui:toggle-status-colors', (visible) => {
    slotBuilder.setStatusColorsVisible(visible);
  });

  bus.on('camera:preset', (presetName) => {
    animationSystem.setCameraPreset(presetName);
  });

  bus.on('camera:fly-to-hotspot', (spot) => {
    animationSystem.flyToHotspot(spot);
  });

  // Auto Tour request routing
  bus.on('tour:request-start',  () => autoTourSystem.start());
  bus.on('tour:request-pause',  () => autoTourSystem.pause());
  bus.on('tour:request-resume', () => autoTourSystem.start());
  bus.on('tour:request-stop',   () => autoTourSystem.stop());

  /**
   * Fly camera to a slot's world position (used by search)
   */
  bus.on('camera:fly-to-slot', (slot) => {
    if (!slot) return;
    const floorGroup = floorGroups.find((fg) => fg.userData.floorIndex === slot.floorIndex);
    const worldY = floorGroup ? floorGroup.position.y + slot.position.y + 4 : slot.position.y + 4;
    gsap.killTweensOf(camera.position);
    gsap.killTweensOf(controls.target);
    gsap.to(controls.target, {
      x: slot.position.x, y: worldY - 3, z: slot.position.z,
      duration: 1.1, ease: 'power3.inOut',
      onUpdate: () => controls.update()
    });
    gsap.to(camera.position, {
      x: slot.position.x + 12,
      y: worldY + 10,
      z: slot.position.z + 16,
      duration: 1.1, ease: 'power3.inOut',
      onUpdate: () => controls.update()
    });
  });

  /**
   * Visual-only slot highlight from search (no modal)
   */
  bus.on('slot:highlight', (slot) => {
    if (!slot) return;
    raycastSystem.setSelectedSlot(slot);
  });

  /**
   * Clear search highlight
   */
  bus.on('slot:search-clear', () => {
    raycastSystem.clearSelection();
  });

  /**
   * Update slot color when status changes (from modal actions)
   */
  bus.on('slot:updated', (updatedSlot) => {
    slotBuilder.updateSlotColor(updatedSlot.padMesh, updatedSlot.instanceId, updatedSlot.status);
    if (raycastSystem.selectedSlot && raycastSystem.selectedSlot.id === updatedSlot.id) {
      raycastSystem.selectedSlot.status = updatedSlot.status;
    }
  });

  /**
   * Park Vehicle – create a 3D car mesh and position it in the slot
   */
  bus.on('slot:park-vehicle', (slot) => {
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
   * Vacate Vehicle – remove the 3D car mesh from the scene
   */
  bus.on('slot:vacate-vehicle', (slot) => {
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
  bus.on('slot:selected', (slot) => {
    if (
      animationSystem.activeIsolatedFloor !== null &&
      animationSystem.activeIsolatedFloor !== slot.floorIndex
    ) {
      animationSystem.isolateFloor(slot.floorIndex);
    }
    raycastSystem.setSelectedSlot(slot);
  });

  bus.on('slot:deselected', () => {
    raycastSystem.clearSelection();
  });

  bus.on('ui:theme', (theme) => {
    lightingSystem.setTheme(theme);
  });

  // 9. Start Render Loop
  sceneManager.start();

  console.log('✅ 3D Multi-story Parking Viewer initialized with', slots.length, 'slots across 4 floors.');

  // Return controller with complete teardown lifecycle
  return {
    sceneManager,
    buildingRoot,
    slots,
    lightingSystem,
    animationSystem,
    setTheme(t) {
      lightingSystem.setTheme(t);
    },
    dispose() {
      // 1. Stop auto tour & timers
      autoTourSystem.dispose?.();

      // 2. Dispose UI components
      hud?.destroy?.();
      floorNavigator?.destroy?.();
      tooltip?.destroy?.();
      slotModal?.destroy?.();
      hotspotModal?.destroy?.();
      hotspotSystem?.dispose?.();

      // 3. Dispose raycasting & audio
      raycastSystem.dispose?.();
      audio.dispose?.();

      // 4. Dispose scene & WebGL renderer
      sceneManager.dispose?.();

      // 5. Clear EventBus handlers
      bus.clear();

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
