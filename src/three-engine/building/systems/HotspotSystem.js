import * as THREE from 'three';
import { bus } from '../core/EventBus.js';

/**
 * HotspotSystem - Interactive 3D numbered circular billboard badges matching
 * the ①, ②, ③... markers shown in the reference screenshots.
 */
export class HotspotSystem {
  constructor(scene, camera, hotspotsData, container = null) {
    this.scene = scene;
    this.camera = camera;
    this.hotspotsData = hotspotsData;
    this.container = container;
    this.markersGroup = new THREE.Group();
    this.markersGroup.name = 'hotspots_group';
    this.markerMeshes = [];
    this.hoveredMarker = null;
    this.activeSpot = null;

    this._unsubs = [];
    this._createPillElement();
    this._createMarkers();
    this._bindEvents();
    this.scene.add(this.markersGroup);
  }

  _createPillElement() {
    // Remove any leftover floating pills to guarantee single-instance across the app
    if (typeof document !== 'undefined') {
      document.querySelectorAll('.hotspot-floating-pill').forEach((el) => el.remove());
    }

    this.pill = document.createElement('div');
    this.pill.className = 'hotspot-floating-pill';
    this.pill.style.display = 'none';
    (this.container || document.body).appendChild(this.pill);

    this.pill.addEventListener('click', (e) => {
      // If click close button or tag, return to overview
      this.clearActiveSpot();
      bus.emit('camera:preset', 'overview');
    });
  }

  _bindEvents() {
    this._unsubs.push(
      bus.on('hotspot:selected', (spot) => {
        this.setActiveSpot(spot);
      }),
      bus.on('camera:preset', (preset) => {
        if (preset !== 'hotspot') {
          this.clearActiveSpot();
        }
      }),
      bus.on('ui:isolate-floor', () => {
        this.clearActiveSpot();
      })
    );
  }

  _createBadgeTexture(number) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    // Outer dark ring
    ctx.beginPath();
    ctx.arc(64, 64, 56, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
    ctx.fill();

    // White border ring
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Inner subtle glow
    ctx.beginPath();
    ctx.arc(64, 64, 45, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(28, 36, 52, 0.92)';
    ctx.fill();

    // Number text
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(number), 64, 67);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  _createMarkers() {
    const spriteMatBase = {
      transparent: true,
      depthTest: false,
      depthWrite: false
    };

    this.hotspotsData.forEach((spot) => {
      const tex = this._createBadgeTexture(spot.id);
      const mat = new THREE.SpriteMaterial({
        map: tex,
        ...spriteMatBase
      });

      const sprite = new THREE.Sprite(mat);
      sprite.position.set(spot.position.x, spot.position.y, spot.position.z);
      sprite.scale.set(2.2, 2.2, 1);
      sprite.renderOrder = 999;
      sprite.userData = { hotspot: spot };

      this.markersGroup.add(sprite);
      this.markerMeshes.push(sprite);
    });
  }

  setMarkersVisible(visible) {
    this.markersGroup.visible = visible;
    if (!visible) {
      this.clearActiveSpot();
    }
  }

  getMeshes() {
    return this.markerMeshes;
  }

  setActiveSpot(spot) {
    this.activeSpot = spot;
    if (!spot) {
      if (this.pill) this.pill.style.display = 'none';
      return;
    }

    const shortTitle = spot.shortName || spot.name;
    const subTitle = spot.subName || '';

    this.pill.innerHTML = `
      <span class="hotspot-pill-main">${shortTitle}</span>
      ${subTitle ? `<span class="hotspot-pill-sub">${subTitle}</span>` : ''}
      <button class="hotspot-pill-close" title="Quay lại góc nhìn toàn cảnh">✕</button>
    `;
    this.pill.style.display = 'flex';
    this.update();
  }

  clearActiveSpot() {
    this.activeSpot = null;
    if (this.pill) {
      this.pill.style.display = 'none';
    }
  }

  update() {
    if (!this.markersGroup.visible) {
      if (this.pill) this.pill.style.display = 'none';
      return;
    }

    // Scale markers dynamically based on camera distance so they maintain a sleek, constant screen size (35-45px)
    const camPos = this.camera.position;
    this.markerMeshes.forEach((sprite) => {
      const dist = sprite.position.distanceTo(camPos);
      const s = Math.min(Math.max(dist * 0.032, 0.35), 2.2);
      sprite.scale.set(s, s, 1);
    });

    if (!this.activeSpot) {
      if (this.pill) this.pill.style.display = 'none';
      return;
    }

    const pos = this.activeSpot.position;
    const vec = new THREE.Vector3(pos.x, pos.y, pos.z);
    vec.project(this.camera);

    // Behind camera check
    if (vec.z > 1.0) {
      this.pill.style.display = 'none';
      return;
    }

    const rect = this.container ? this.container.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    const screenX = rect.left + (vec.x * 0.5 + 0.5) * rect.width;
    const screenY = rect.top + (-vec.y * 0.5 + 0.5) * rect.height;

    this.pill.style.display = 'flex';
    this.pill.style.left = `${Math.round(screenX + 26)}px`;
    this.pill.style.top = `${Math.round(screenY)}px`;
  }

  handleHover(intersectedSprite) {
    if (this.hoveredMarker && this.hoveredMarker !== intersectedSprite) {
      this.hoveredMarker.scale.set(2.2, 2.2, 1);
      this.hoveredMarker = null;
    }

    if (intersectedSprite) {
      this.hoveredMarker = intersectedSprite;
      this.hoveredMarker.scale.set(2.6, 2.6, 1);
      document.body.style.cursor = 'pointer';
    } else {
      document.body.style.cursor = 'default';
    }
  }

  handleClick(intersectedSprite) {
    if (intersectedSprite && intersectedSprite.userData.hotspot) {
      const spot = intersectedSprite.userData.hotspot;
      this.setActiveSpot(spot);
      bus.emit('camera:fly-to-hotspot', spot);
      bus.emit('hotspot:selected', spot);
    }
  }

  focusHotspotById(id) {
    const sprite = this.markerMeshes.find(m => m.userData.hotspot?.id === id);
    if (sprite) {
      this.handleClick(sprite);
    }
  }

  dispose() {
    this._unsubs?.forEach((u) => u?.());
    this._unsubs = [];

    if (this.pill && this.pill.parentNode) {
      this.pill.parentNode.removeChild(this.pill);
    }
    this.pill = null;

    if (typeof document !== 'undefined') {
      document.querySelectorAll('.hotspot-floating-pill').forEach((el) => el.remove());
    }

    if (this.markersGroup) {
      this.markersGroup.traverse((child) => {
        if (child.material) {
          child.material.map?.dispose?.();
          child.material.dispose?.();
        }
      });
      this.scene?.remove(this.markersGroup);
    }
    document.body.style.cursor = 'default';
  }
}
