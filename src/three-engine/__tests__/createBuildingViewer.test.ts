import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';

const setThemeSpy = vi.fn();
const refreshPenaltyOverlaysSpy = vi.fn();
const disposeSpy = vi.fn();

vi.mock('../building/core/SceneManager.js', () => ({
  SceneManager: class {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera();
    renderer = { domElement: document.createElement('canvas') };
    cameraController = {
      getControls: () => ({ target: new THREE.Vector3(), update: vi.fn() }),
    };
    onUpdate = vi.fn();
    start = vi.fn();
    getDomElement = () => this.renderer.domElement;
    dispose = disposeSpy;
  },
}));

vi.mock('../building/systems/LightingSystem.js', () => ({
  LightingSystem: class {
    registerBuildingMaterials = vi.fn();
    setTheme = vi.fn();
    setNightMode = vi.fn();
    dispose = vi.fn();
  },
}));

vi.mock('../building/builders/BuildingBuilder.js', () => ({
  BuildingBuilder: class {
    build = () => ({
      root: new THREE.Group(),
      floorGroups: [],
      floorVehicleGroups: [],
      slotPadMeshes: [],
      slotBuilder: {
        setTheme: setThemeSpy,
        refreshPenaltyOverlays: refreshPenaltyOverlaysSpy,
        updatePenaltyPulse: vi.fn(),
        setStatusColorsVisible: vi.fn(),
        updateSlotColor: vi.fn(),
        dispose: vi.fn(),
      },
      updateElevator: null,
      materials: null,
      setVehicleParked: vi.fn(),
    });
  },
}));

vi.mock('../building/systems/HotspotSystem.js', () => ({
  HotspotSystem: class {
    update = vi.fn();
    setMarkersVisible = vi.fn();
    dispose = vi.fn();
  },
}));

vi.mock('../building/systems/AutoTourSystem.js', () => ({
  AutoTourSystem: class {
    start = vi.fn();
    pause = vi.fn();
    stop = vi.fn();
    dispose = vi.fn();
  },
}));

vi.mock('../building/systems/AnimationSystem.js', () => ({
  AnimationSystem: class {
    activeIsolatedFloor = null;
    tourFloor = null;
    isolateFloor = vi.fn();
    cancelTour = vi.fn();
    toggleExplode = vi.fn();
    setCameraPreset = vi.fn();
    flyToHotspot = vi.fn();
    flyToSlot = vi.fn();
    tourToSlot = vi.fn();
  },
}));

vi.mock('../building/systems/RaycastSystem.js', () => ({
  RaycastSystem: class {
    setInteractiveMeshes = vi.fn();
    setSelectedSlot = vi.fn();
    clearSelection = vi.fn();
    dispose = vi.fn();
  },
}));

vi.mock('../building/builders/VehicleBuilder.js', () => ({
  VehicleBuilder: class {},
}));

vi.mock('../building/core/AudioManager.js', () => ({
  audio: { dispose: vi.fn(), playClick: vi.fn() },
}));

vi.mock('../building/ui/Tooltip.js', () => ({
  Tooltip: class { destroy = vi.fn(); },
}));

vi.mock('../building/ui/HotspotModal.js', () => ({
  HotspotModal: class { destroy = vi.fn(); },
}));

import { createBuildingViewer } from '../building/createBuildingViewer.js';

describe('createBuildingViewer', () => {
  it('initializes embedded 3D viewer and applies the resolved theme without throwing', () => {
    const container = document.createElement('div');
    const viewer = createBuildingViewer(container, {
      theme: 'light',
      ui: 'embedded',
      lotId: 'lot-central',
      slots: [],
    });

    expect(viewer).not.toBeNull();
    expect(setThemeSpy).toHaveBeenCalledWith('light');
    expect(refreshPenaltyOverlaysSpy).toHaveBeenCalled();

    viewer?.dispose();
    expect(disposeSpy).toHaveBeenCalled();
  });
});
