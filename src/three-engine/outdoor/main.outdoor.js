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

function initOutdoorApp() {
  const appContainer = document.getElementById('app');

  // 1. Initialize 3D Scene, Camera & Renderer
  const sceneManager = new SceneManager(appContainer);
  const scene = sceneManager.scene;
  const camera = sceneManager.camera;
  const controls = sceneManager.cameraController.getControls();
  controls.minDistance = 3.0;
  const domElement = sceneManager.getDomElement();

  window.__CAMERA__ = camera;
  window.__CONTROLS__ = controls;

  // Set initial camera perspective matching the aerial flycam photograph
  camera.position.set(0, 36, 116);
  controls.target.set(0, 2.0, 11.0);
  controls.update();

  // 2. Initialize Outdoor Lighting with PureSky HDR Environment Mapping
  const lightingSystem = new OutdoorLightingSystem(scene, sceneManager.renderer);

  // 3. Generate 200 Slots & Build 3D Solar Campus Digital Twin
  const slots = generateOutdoorSlots();
  const lotBuilder = new OutdoorLotBuilder(OUTDOOR_LOT_CONFIG, slots);
  const { root: lotRoot, slotPadMeshes, slotBuilder, floorVehicleGroups, canopyLedMat, streetLightsGroup } = lotBuilder.build();
  scene.add(lotRoot);

  // Synchronize canopy LEDs and street lamps with day/night transitions
  lightingSystem.registerMaterials({ canopyLedMat, streetLightsGroup });

  // 4. Initialize Hotspot System (5 key architectural observation points)
  const hotspotSystem = new HotspotSystem(scene, camera, OUTDOOR_LOT_CONFIG.hotspots, appContainer);
  window.__HOTSPOT_SYSTEM__ = hotspotSystem;

  // 4b. Auto Tour System
  const autoTourSystem = new AutoTourSystem(OUTDOOR_LOT_CONFIG.hotspots, {
    dwellMs: 4500,
    flyDuration: 1.4
  });
  window.__AUTO_TOUR__ = autoTourSystem;

  sceneManager.onUpdate(() => {
    hotspotSystem.update();
  });

  // 5. Initialize Raycast System (Slot hover & click detection)
  const raycastSystem = new RaycastSystem(camera, domElement, slots, slotBuilder, hotspotSystem, scene);
  raycastSystem.setInteractiveMeshes(slotPadMeshes);

  // 6. Vehicle Builder for interactive parking / vacating
  const vehicleBuilder = new VehicleBuilder();
  const vehicleMeshMap = new Map();

  // 7. Initialize UI & HUD Overlays
  new HUD(slots, OUTDOOR_LOT_CONFIG);
  new Tooltip();
  new SlotModal();
  new HotspotModal(OUTDOOR_LOT_CONFIG.hotspots);

  // ── Camera Animation Helper ───────────────────────────────────────────────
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

  // ── Camera Presets Map ────────────────────────────────────────────────────
  const cameraPresets = {
    overview: { // Flycam aerial view directly matching reference photograph
      pos: { x: 0, y: 36, z: 116 },
      target: { x: 0, y: 2.0, z: 11.0 }
    },
    rooftop: { // High angle view of teal gable solar canopies
      pos: { x: 0, y: 35, z: 55 },
      target: { x: 0, y: 3.5, z: 10 }
    },
    ramp: { // Entrance & Exit Gate Plaza (straight-on view matching photo 1)
      pos: { x: 0.0, y: 13.5, z: 75.0 },
      target: { x: 0.0, y: 1.8, z: 46.0 }
    },
    facade: { // Central Boulevard longitudinal view
      pos: { x: 0, y: 22, z: 56 },
      target: { x: 0, y: 2.5, z: 0 }
    },
    westEnd: { // West wing view
      pos: { x: -55, y: 28, z: 6 },
      target: { x: -17, y: 2.5, z: 6 }
    },
    eastEnd: { // East wing view
      pos: { x: 55, y: 28, z: 6 },
      target: { x: 17, y: 2.5, z: 6 }
    },
    topDown: { // 2D Orthogonal Top-Down site plan
      pos: { x: 0, y: 135, z: 4.5 },
      target: { x: 0, y: 0, z: 4.0 }
    }
  };

  // ── Event Bus Routing ────────────────────────────────────────────────────

  bus.on('camera:preset', (presetName) => {
    const p = cameraPresets[presetName] || cameraPresets.overview;
    animateCamera(p.pos, p.target, 1.2);
  });

  bus.on('camera:fly-to-hotspot', (spot) => {
    if (!spot) return;
    animateCamera(spot.cameraPos, spot.cameraTarget, 1.4);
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
    floorVehicleGroups.forEach((vg) => {
      vg.visible = visible;
    });
    vehicleMeshMap.forEach((mesh) => {
      mesh.visible = visible;
    });
  });

  bus.on('ui:toggle-status-colors', (visible) => {
    slotBuilder.setStatusColorsVisible(visible);
  });

  // Auto Tour routing
  bus.on('tour:request-start',  () => autoTourSystem.start());
  bus.on('tour:request-pause',  () => autoTourSystem.pause());
  bus.on('tour:request-resume', () => autoTourSystem.start());
  bus.on('tour:request-stop',   () => autoTourSystem.stop());

  /**
   * Fly camera to slot position (Search & selection)
   */
  bus.on('camera:fly-to-slot', (slot) => {
    if (!slot) return;
    const rotY = slot.rotationY || 0;
    const dirX = Math.sin(rotY);
    const dirZ = Math.cos(rotY);
    const floorElev = (slot.position?.y || 0);

    const target = {
      x: slot.position.x - dirX * 0.5,
      y: floorElev + 0.7,
      z: slot.position.z - dirZ * 0.5
    };

    const camDist = 6.8;
    const camHeight = 2.35;
    const cameraPos = {
      x: slot.position.x + dirX * camDist,
      y: floorElev + camHeight,
      z: slot.position.z + dirZ * camDist
    };

    animateCamera(cameraPos, target, 1.2);
  });

  bus.on('slot:highlight', (slot) => {
    if (!slot) return;
    raycastSystem.setSelectedSlot(slot);
  });

  bus.on('slot:search-clear', () => {
    raycastSystem.clearSelection();
  });

  bus.on('slot:updated', (updatedSlot) => {
    slotBuilder.updateSlotColor(updatedSlot.padMesh, updatedSlot.instanceId, updatedSlot.status);
    if (raycastSystem.selectedSlot && raycastSystem.selectedSlot.id === updatedSlot.id) {
      raycastSystem.selectedSlot.status = updatedSlot.status;
    }
  });

  bus.on('slot:park-vehicle', (slot) => {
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

  bus.on('slot:selected', (slot) => {
    raycastSystem.setSelectedSlot(slot);
  });

  bus.on('slot:deselected', () => {
    raycastSystem.clearSelection();
  });

  // 8. Start Render Loop
  sceneManager.start();

  window.__BUS__ = bus;
  window.__OUTDOOR_LOT_CONFIG__ = OUTDOOR_LOT_CONFIG;
  window.__SCENE__ = scene;

  console.log('✅ SPACEIN 200-Slot Aerial Solar Campus Facility initialized with', slots.length, 'slots.');
}

window.addEventListener('DOMContentLoaded', initOutdoorApp);
