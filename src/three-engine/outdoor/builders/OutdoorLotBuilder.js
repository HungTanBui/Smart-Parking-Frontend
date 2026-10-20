import * as THREE from 'three';
import { PavementBuilder } from './PavementBuilder.js';
import { OutdoorSlotBuilder } from './OutdoorSlotBuilder.js';
import { CanopyBuilder } from './CanopyBuilder.js';
import { OutdoorGateBuilder } from './OutdoorGateBuilder.js';
import { VehicleBuilder } from '../../building/builders/VehicleBuilder.js';
import { PerimeterFenceBuilder } from './PerimeterFenceBuilder.js';
import { RestroomBuilder } from './RestroomBuilder.js';
import { EVChargingStationBuilder } from './EVChargingStationBuilder.js';
import { OutdoorSignageBuilder } from './OutdoorSignageBuilder.js';
import { LandscapeBuilder } from './LandscapeBuilder.js';

/**
 * OutdoorLotBuilder - Master Coordinator assembling the complete 200-slot
 * aerial solar campus digital twin matching the user's reference photograph.
 */
export class OutdoorLotBuilder {
  constructor(config, slots) {
    this.config = config;
    this.slots = slots;

    this.materials = this._initMaterials();
    this.pavementBuilder = new PavementBuilder();
    this.slotBuilder = new OutdoorSlotBuilder(this.materials);
    this.canopyBuilder = new CanopyBuilder(this.materials);
    this.gateBuilder = new OutdoorGateBuilder(this.materials);
    this.fenceBuilder = new PerimeterFenceBuilder();
    this.vehicleBuilder = new VehicleBuilder();
    this.landscapeBuilder = new LandscapeBuilder(this.materials);
    this.restroomBuilder = new RestroomBuilder();
    this.evBuilder = new EVChargingStationBuilder();
    this.signageBuilder = new OutdoorSignageBuilder();

    this.slotPadMeshes = [];
    this.floorVehicleGroups = [];
  }

  _initMaterials() {
    return {
      concreteWall: new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.75,
        metalness: 0.05
      }),
      wheelStop: new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.82,
        metalness: 0.04
      }),
      whiteMarking: new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    };
  }

  /**
   * Assembles the full digital twin
   */
  build() {
    const root = new THREE.Group();
    root.name = 'aerial_solar_campus_root';

    const { canopies, gates } = this.config;

    // 1. High-Realism Asphalt Roadway & Curbs
    const pavement = this.pavementBuilder.buildPavement(this.config);
    root.add(pavement);

    // 2. 200 Parking Bays & Boulevard Markings
    const slotResults = this.slotBuilder.buildSlots(this.slots);
    this.slotPadMeshes.push(slotResults.padMesh);
    root.add(slotResults.group);

    // 3. 8 Gable Teal Solar Canopies
    const canopyResults = this.canopyBuilder.buildAllCanopies(canopies);
    root.add(canopyResults.group);

    // 4. Entrance & Exit Plaza (Dual teal booths, bollards, barriers)
    const accessPlaza = this.gateBuilder.buildOutdoorGates(gates);
    root.add(accessPlaza);

    // 5. Perimeter Security Fence ("hàng rào xung quanh bãi xe")
    const perimeterFence = this.fenceBuilder.buildPerimeterFence();
    root.add(perimeterFence);

    // 6. Dual-Head Street Light Poles (positioned at island end-caps like in the photo)
    const streetLampsGroup = this._buildBoulevardStreetLamps();
    root.add(streetLampsGroup);

    // 7. Modern Modular Restroom Facilities (2 nhà vệ sinh ở 2 bên hông)
    const restrooms = this.restroomBuilder.buildRestrooms();
    root.add(restrooms);

    // 8. Dedicated EV Charging Infrastructure (dãy dành cho xe điện)
    const evZone = this.evBuilder.buildEVChargingZone(this.slots);
    root.add(evZone);

    // 9. Outdoor Signage & Wayfinding Network (thêm các biển báo)
    const signage = this.signageBuilder.buildSignageNetwork();
    root.add(signage);

    // 10. Occupied 3D Vehicles (200 slots distribution)
    const vehiclesGroup = new THREE.Group();
    vehiclesGroup.name = 'parked_vehicles_system';

    this.slots.forEach((slot) => {
      if (slot.status === 'occupied' && slot.vehicle) {
        const car = this.vehicleBuilder.createVehicle(slot.vehicle);
        car.position.set(slot.position.x, 0.05, slot.position.z);
        car.rotation.y = slot.rotationY;
        vehiclesGroup.add(car);

        // Concrete wheel-stop curb behind vehicle
        const stopGeo = new THREE.BoxGeometry(1.6, 0.12, 0.22);
        const stop = new THREE.Mesh(stopGeo, this.materials.wheelStop);
        const stopOffset = new THREE.Vector3(0, 0.06, -1.9);
        stopOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), slot.rotationY);
        stop.position.set(
          slot.position.x + stopOffset.x,
          0.06,
          slot.position.z + stopOffset.z
        );
        stop.rotation.y = slot.rotationY;
        stop.receiveShadow = true;
        vehiclesGroup.add(stop);
      }
    });

    root.add(vehiclesGroup);
    this.floorVehicleGroups.push(vehiclesGroup);

    return {
      root,
      slotPadMeshes: this.slotPadMeshes,
      slotBuilder: this.slotBuilder,
      floorVehicleGroups: this.floorVehicleGroups,
      canopyLedMat: canopyResults.ledMaterial,
      streetLightsGroup: streetLampsGroup
    };
  }

  /**
   * Dual-head high-mast LED street lamps situated in the canopy island end-caps
   * (Exactly matching the white light poles at the ends of canopies in the photo)
   */
  _buildBoulevardStreetLamps() {
    const group = new THREE.Group();
    group.name = 'boulevard_street_lamps';

    // User requirement: "tôi muốn các bãi cỏ gần xe thì bãi nào cũng sẽ có đèn"
    // Every grass island near stalls has a dual-head LED lamp post
    const zTiers = [-37.8, -7.3, 7.3, 37.8];
    const lampPositions = [];

    // 1. Central double-canopy modules (4 columns x 4 ends = 16 lamps)
    [-28.8, -9.6, 9.6, 28.8].forEach((x) => {
      zTiers.forEach((z) => {
        lampPositions.push({ x, z });
      });
    });

    // 2. Outer single-row perimeter modules (2 columns x 4 ends = 8 lamps)
    [-44.5, 44.5].forEach((x) => {
      zTiers.forEach((z) => {
        lampPositions.push({ x, z });
      });
    });

    // 3. Gate Plaza & Continuous Front Lawns
    lampPositions.push(
      // West continuous forecourt lawn
      { x: -38.0, z: 46.9 },
      { x: -24.0, z: 46.9 },
      { x: -12.15, z: 52.0 },
      // East continuous forecourt lawn
      { x: 12.15,  z: 52.0 },
      { x: 24.0,   z: 46.9 },
      { x: 38.0,   z: 46.9 }
    );

    lampPositions.forEach((pos) => {
      const lamp = this.landscapeBuilder.createLampPost(6.4);
      lamp.position.set(pos.x, 0.22, pos.z);
      group.add(lamp);
    });

    return group;
  }
}
