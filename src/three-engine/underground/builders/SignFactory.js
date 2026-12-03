import * as THREE from 'three';

/**
 * SignFactory - Biển báo vẽ bằng canvas (không cần ảnh ngoài): biển hộp đèn, chữ sơn sàn, nhãn cột.
 */
export class SignFactory {
  constructor() {
    this._cache = new Map();
  }

  /**
   * lines: [{ text, size (px), color, weight }] – xếp dọc, căn giữa.
   */
  textTexture({ lines, bg = '#16a34a', width = 512, height = 256, border = null, radius = 18 }) {
    const key = JSON.stringify({ lines, bg, width, height, border, radius });
    if (this._cache.has(key)) return this._cache.get(key);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, width, height);
    if (bg) {
      ctx.fillStyle = bg;
      this._roundRect(ctx, 0, 0, width, height, radius);
      ctx.fill();
    }
    if (border) {
      ctx.lineWidth = border.width || 10;
      ctx.strokeStyle = border.color || '#ffffff';
      this._roundRect(ctx, ctx.lineWidth / 2, ctx.lineWidth / 2, width - ctx.lineWidth, height - ctx.lineWidth, radius);
      ctx.stroke();
    }

    const totalH = lines.reduce((sum, l) => sum + l.size * 1.12, 0);
    let y = (height - totalH) / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    lines.forEach((l) => {
      ctx.font = `${l.weight || 800} ${l.size}px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif`;
      ctx.fillStyle = l.color || '#ffffff';
      ctx.fillText(l.text, width / 2, y + l.size * 0.06);
      y += l.size * 1.12;
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this._cache.set(key, tex);
    return tex;
  }

  /** Biển hộp đèn: khung hộp + mặt chữ phát sáng ở 2 mặt (trước/sau). */
  lightBox(width, height, texture, { depth = 0.14, frameColor = 0x1f2937, emissive = 0.85, doubleSided = true } = {}) {
    const group = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.08, height + 0.08, depth),
      new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.5, metalness: 0.4 })
    );
    group.add(frame);

    const faceMat = new THREE.MeshStandardMaterial({
      map: texture,
      emissive: 0xffffff,
      emissiveMap: texture,
      emissiveIntensity: emissive,
      roughness: 0.4,
      transparent: true
    });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(width, height), faceMat);
    front.position.z = depth / 2 + 0.002;
    group.add(front);
    if (doubleSided) {
      const back = front.clone();
      back.rotation.y = Math.PI;
      back.position.z = -depth / 2 - 0.002;
      group.add(back);
    }
    return group;
  }

  /** Chữ / ký hiệu sơn trên mặt sàn (nằm ngang). */
  floorDecal(width, length, texture, opacity = 0.9) {
    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -8,
      polygonOffsetUnits: -8
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length), mat);
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  }

  /** Dải sọc vàng – đen cảnh báo (cho thanh giới hạn chiều cao, mép ramp, chân cột). */
  hazardTexture(stripes = 8) {
    const key = `hazard_${stripes}`;
    if (this._cache.has(key)) return this._cache.get(key);
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#1f2937';
    const w = 256 / stripes;
    for (let i = -1; i < stripes + 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * w, 64);
      ctx.lineTo(i * w + w / 2, 64);
      ctx.lineTo(i * w + w, 0);
      ctx.lineTo(i * w + w / 2, 0);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    this._cache.set(key, tex);
    return tex;
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
