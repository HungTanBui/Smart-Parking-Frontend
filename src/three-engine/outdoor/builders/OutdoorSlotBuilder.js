import * as THREE from 'three';
import { SlotBuilder } from '../../building/builders/SlotBuilder.js';
import { COLORS } from '../data/colors.outdoor.js';

import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * OutdoorSlotBuilder - 200-Slot Instanced Bay Builder & Boulevard Pavement Markings
 * Matches the aerial flycam photograph:
 * - 200 total bays (160 covered under 8 gable canopies, 40 uncovered along borders)
 * - Clean open U-shaped stall dividers without closed boxes or solid floor fill
 */
export class OutdoorSlotBuilder extends SlotBuilder {
  constructor(materials) {
    super(materials);

    // User requirement: "và tôi không muốn kẻ ô như vậy"
    // 1. Hide solid colored pads covering floor (opacity 0)
    this.statusColorsVisible = false;

    // 2. Open-ended U-shaped stall frame (left line, right line, back line only - NO front entrance stripe)
    this.stallFrameGeo = this._createStallFrameGeometry(2.7, 5.2, 0.10);

    this.yellowMarkingMat = new THREE.MeshBasicMaterial({
      color: COLORS.outdoorMarkingYellow || 0xf59e0b,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4
    });

    this.markingWhiteMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4
    });
  }

  /**
   * Constructs an open U-shaped white stall boundary (side stripes + back stripe, NO front stripe)
   * Avoids turning parking bays into closed boxes ("kẻ ô") and matches real aerial photo.
   */
  _createStallFrameGeometry(width = 2.7, length = 5.2, lineWidth = 0.10) {
    const halfW = width / 2;

    // 1. Left stripe (divider line between stalls)
    const leftGeo = new THREE.PlaneGeometry(lineWidth, length);
    leftGeo.rotateX(-Math.PI / 2);
    leftGeo.translate(-halfW + lineWidth / 2, 0, 0);

    // 2. Right stripe (divider line between stalls)
    const rightGeo = new THREE.PlaneGeometry(lineWidth, length);
    rightGeo.rotateX(-Math.PI / 2);
    rightGeo.translate(halfW - lineWidth / 2, 0, 0);

    // 3. Back curb stripe (back limit line)
    const backGeo = new THREE.PlaneGeometry(width, lineWidth);
    backGeo.rotateX(-Math.PI / 2);
    backGeo.translate(0, 0, -length / 2 + lineWidth / 2);

    // NOTE: NO front stripe! Leaving the entrance open creates realistic parking stalls rather than closed boxes
    return BufferGeometryUtils.mergeGeometries([leftGeo, rightGeo, backGeo]);
  }

  /**
   * Overrides _createAisleMarkings to remove all road markings per user request:
   * "bỏ các vạch kẻ đường đi"
   * Leaves driving road surface clean and smooth matching reference design photo.
   */
  _createAisleMarkings() {
    const group = new THREE.Group();
    group.name = 'boulevard_and_aisle_markings_cleaned';
    // Road driving markings (crosswalks, dashes, arrows) removed per user request
    return group;
  }
}
