import * as THREE from 'three';
import { COLORS } from '../data/colors.js';

/**
 * TextureGenerator - Procedural high-fidelity textures using HTML5 Canvas
 * BƯỚC 4 - TEXTURE:
 * - Mọi CanvasTexture dùng cho 'map' set texture.colorSpace = THREE.SRGBColorSpace
 * - Canvas texture bê tông fill nền màu SÁNG (#b4b7b5 cho bê tông, #a8987f cho sàn)
 * - Vẽ noise/loang với độ mờ thấp (alpha tối đa 0.15) để không làm tối màu chính
 */
export class TextureGenerator {
  /**
   * 2. MẶT SÀN TẦNG MÁI VÀ CÁC TẦNG ĐỖ XE
   * Màu nền bê tông / nhựa đường phong hóa tự nhiên chuẩn theo ảnh người dùng (RGB: 154, 148, 145 - #9a9491)
   * Với các hạt sỏi cát, vệt loang tự nhiên và độ nhám chân thực
   */
  static createConcreteTexture(width = 1024, height = 1024) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // 1. Base màu sàn của tòa nhà: #939596
    ctx.fillStyle = '#939596';
    ctx.fillRect(0, 0, width, height);

    // 2. Các mảng loang hữu cơ đa tầng quanh #939596
    const tones = ['#9a9c9d', '#8c8e8f', '#969899', '#888a8b', '#9ea0a1', '#919394'];
    for (let i = 0; i < 28; i++) {
      const cx = Math.random() * width;
      const cy = Math.random() * height;
      const radius = 90 + Math.random() * 240;
      const alpha = 0.04 + Math.random() * 0.08;
      const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, radius);
      const col = tones[i % tones.length];
      grad.addColorStop(0, col);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    // 3. Vệt mòn bánh xe và đường đi tự nhiên
    for (let s = 0; s < 10; s++) {
      const sx = Math.random() * width;
      const sy = Math.random() * height;
      const sLen = 120 + Math.random() * 260;
      const sWidth = 14 + Math.random() * 24;
      const sg = ctx.createLinearGradient(sx, sy, sx + sLen, sy);
      sg.addColorStop(0, 'rgba(135, 129, 126, 0.06)');
      sg.addColorStop(0.5, 'rgba(165, 158, 153, 0.05)');
      sg.addColorStop(1, 'transparent');
      ctx.fillStyle = sg;
      ctx.fillRect(sx, sy, sLen, sWidth);
    }

    // 4. Hạt sỏi cát & vi hạt cốt liệu (fine gravel/aggregate asphalt speckles)
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      // Hạt mịn nền
      let n = (Math.random() - 0.5) * 22;

      // Hạt sỏi sẫm màu & hạt thạch anh sáng
      const randP = Math.random();
      if (randP < 0.07) {
        n -= (12 + Math.random() * 22);
      } else if (randP < 0.14) {
        n += (12 + Math.random() * 22);
      }

      data[i]     = Math.min(255, Math.max(0, data[i] + n * 1.02));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n * 0.98));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n * 0.95));
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /**
   * 3. MẶT ĐƯỜNG RAMP (ĐƯỜNG ĐI LÊN)
   * Màu 0x939596 (#939596)
   */
  static createRampRoadTexture(width = 1024, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Base màu #939596
    ctx.fillStyle = '#939596';
    ctx.fillRect(0, 0, width, height);

    // Texture hạt mịn & loang nhẹ quanh #939596 (alpha <= 0.10)
    const tones = ['#9a9c9d', '#8c8e8f', '#969899', '#8f9192'];
    for (let i = 0; i < 12; i++) {
      const cx = Math.random() * width;
      const cy = Math.random() * height;
      const r = 80 + Math.random() * 160;
      const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
      grad.addColorStop(0, tones[i % tones.length]);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = (Math.random() - 0.5) * 12;
      data[i]     = Math.min(255, Math.max(0, data[i] + n));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n));
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /**
   * 4. NỀN XUNG QUANH (GROUND)
   * Bê tông xám sáng #c4c7c7, texture loang nhẹ
   */
  static createGroundTexture(width = 1024, height = 1024) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // 1. Base màu sàn bên ngoài: #b4babc
    ctx.fillStyle = '#b4babc';
    ctx.fillRect(0, 0, width, height);

    // 2. Texture loang nhẹ tự nhiên quanh #b4babc với alpha <= 0.12
    const tones = ['#b9bfc1', '#afb5b7', '#bcc2c4', '#aab0b2', '#c0c6c8'];
    for (let i = 0; i < 18; i++) {
      const cx = Math.random() * width;
      const cy = Math.random() * height;
      const r = 120 + Math.random() * 240;
      const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
      grad.addColorStop(0, tones[i % tones.length]);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    // 3. Fine grain
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = (Math.random() - 0.5) * 12;
      data[i]     = Math.min(255, Math.max(0, data[i] + n));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n));
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /**
   * Generates micro-bump surface texture for tactile concrete slab finish
   */
  static createConcreteBumpTexture(width = 512, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, width, height);

    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const randB = Math.random();
      if (randB < 0.07) n -= (15 + Math.random() * 20);
      else if (randB < 0.14) n += (15 + Math.random() * 20);

      const v = Math.min(255, Math.max(0, 128 + n));
      data[i]     = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  /**
   * Micro stone & sand aggregate roughness/bump map for concrete floor
   * Breaks up plastic specular reflections, matching outdoor pavement
   */
  static createConcreteRoughnessTexture(width = 512, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Concrete base roughness (0.86)
    ctx.fillStyle = '#dbdbdb';
    ctx.fillRect(0, 0, width, height);

    // Fine sand grit and micro aggregate voids
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const grit = (Math.random() - 0.5) * 50;
      const v = Math.min(255, Math.max(60, 219 + grit));
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  /**
   * High-realism macro concrete & pavement texture
   * Slate asphalt/concrete base tone with organic aggregate variations
   */
  static createRealisticConcreteMacroTexture(width = 2048, height = 2048) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // 1. Natural slate asphalt base tone matching user reference photo: #58606d (rgb: 88, 96, 109)
    ctx.fillStyle = '#58606d';
    ctx.fillRect(0, 0, width, height);

    // 2. Multi-layer organic bitumen & fine-aggregate tonal nuances (soft variance without blotches)
    const cloudTones = ['#525a66', '#5c6472', '#505864', '#606876', '#565e6b', '#59616e'];
    for (let i = 0; i < 40; i++) {
      const cx = Math.random() * width;
      const cy = Math.random() * height;
      const r = 160 + Math.random() * 380;
      const g = ctx.createRadialGradient(cx, cy, 20, cx, cy, r);
      g.addColorStop(0, cloudTones[i % cloudTones.length]);
      g.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.04 + Math.random() * 0.04;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      let n = (Math.random() - 0.5) * 16;
      const randM = Math.random();
      if (randM < 0.035) {
        n -= (10 + Math.random() * 20);
      } else if (randM < 0.07) {
        n += (10 + Math.random() * 20);
      }
      data[i] = Math.min(255, Math.max(0, data[i] + n));
      data[i + 1] = Math.min(255, Math.max(0, data[i] + n));
      data[i + 2] = Math.min(255, Math.max(0, data[i] + n));
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  /**
   * TEXTURE GẠCH KIẾN TRÚC CAO CẤP (ARCHITECTURAL BRICK RUNNING BOND)
   * Tạo các hàng gạch xếp so le với các đường ron vữa (mortar joints) sắc nét,
   * độ biến thiên màu tinh tế giữa các viên gạch để khi kết hợp cùng mã màu nâu gạch
   * sẽ tạo nên bề mặt gạch tự nhiên, sang trọng như ảnh tham chiếu.
   */
  static createBrickTexture(width = 1024, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // 1. Nền ron vữa xám nhạt tự nhiên (mortar joints với độ tương phản rõ ràng)
    ctx.fillStyle = '#b8b2a7';
    ctx.fillRect(0, 0, width, height);

    // 2. Kích thước & thông số hàng gạch (16 hàng gạch chạy ngang)
    const numRows = 16;
    const rowH = height / numRows; // 32px mỗi hàng
    const brickW = 64; // tỷ lệ 2:1 chuẩn viên gạch
    const mortarGap = 3.2;

    // Bảng biến thiên màu viên gạch (tông sáng trung tính, ấm nhẹ kiến trúc)
    const brickShades = [
      '#faf7f2', '#f3eee6', '#ede7dc', '#f5f0e9',
      '#e6ded4', '#ebe4db', '#f8f4ee', '#e4dcd1'
    ];

    for (let r = 0; r < numRows; r++) {
      const y = r * rowH;
      // So le (running bond) giữa các hàng chẵn/lẻ
      const xOffset = (r % 2 === 0) ? 0 : -(brickW / 2);
      const cols = Math.ceil(width / brickW) + 2;

      for (let c = -1; c < cols; c++) {
        const x = xOffset + c * brickW;
        const shade = brickShades[Math.floor(Math.random() * brickShades.length)];
        ctx.fillStyle = shade;
        ctx.fillRect(x + mortarGap / 2, y + mortarGap / 2, brickW - mortarGap, rowH - mortarGap);

        // Gradient ánh sáng nhẹ tạo bề mặt gạch nung hơi lồi ở giữa
        if (Math.random() < 0.65) {
          const grad = ctx.createLinearGradient(x, y, x + brickW, y + rowH);
          grad.addColorStop(0, 'rgba(0,0,0,0.04)');
          grad.addColorStop(0.5, 'rgba(255,255,255,0.06)');
          grad.addColorStop(1, 'rgba(0,0,0,0.03)');
          ctx.fillStyle = grad;
          ctx.fillRect(x + mortarGap / 2, y + mortarGap / 2, brickW - mortarGap, rowH - mortarGap);
        }
      }
    }

    // 3. Vi hạt cát & độ nhám bề mặt gạch nung (fine brick pores)
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = (Math.random() - 0.5) * 12;
      data[i]     = Math.min(255, Math.max(0, data[i] + n));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n));
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /**
   * BUMP MAP CHO TƯỜNG GẠCH
   * Rãnh ron vữa lõm sâu (màu tối), mặt viên gạch nổi cao (màu sáng)
   */
  static createBrickBumpTexture(width = 512, height = 256) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Nền ron vữa tối (rãnh sâu tạo độ lõm nổi khối rõ nét)
    ctx.fillStyle = '#1c1c1c';
    ctx.fillRect(0, 0, width, height);

    const numRows = 16;
    const rowH = height / numRows;
    const brickW = 32;
    const mortarGap = 2.4;

    for (let r = 0; r < numRows; r++) {
      const y = r * rowH;
      const xOffset = (r % 2 === 0) ? 0 : -(brickW / 2);
      const cols = Math.ceil(width / brickW) + 2;

      for (let c = -1; c < cols; c++) {
        const x = xOffset + c * brickW;
        const bVal = 210 + Math.floor(Math.random() * 35);
        ctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
        ctx.fillRect(x + mortarGap / 2, y + mortarGap / 2, brickW - mortarGap, rowH - mortarGap);
      }
    }

    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = (Math.random() - 0.5) * 16;
      const v = Math.min(255, Math.max(0, data[i] + n));
      data[i] = v; data[i + 1] = v; data[i + 2] = v; data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  /**
   * TƯỜNG ĐẦU HỒI (MẶT TƯỜNG LỚN PHÍA TÂY)
   * Màu trắng sáng kiến trúc với vân vữa mịn tự nhiên (#f5f7f6)
   */
  static createFacadePanelTexture(width = 1024, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // 1. Base màu tường trắng sáng (#f5f7f6)
    ctx.fillStyle = '#f5f7f6';
    ctx.fillRect(0, 0, width, height);

    // 2. Các mảng loang hữu cơ vữa trát trắng mịn màng
    const tones = ['#ffffff', '#ebeeed', '#f2f4f3', '#f8faf9', '#e8eceb', '#f4f6f5'];
    for (let i = 0; i < 28; i++) {
      const cx = Math.random() * width;
      const cy = Math.random() * height;
      const r = 70 + Math.random() * 220;
      const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
      grad.addColorStop(0, tones[i % tones.length]);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.06 + Math.random() * 0.08;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    // 3. Fine white surface micro-grain
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = (Math.random() - 0.5) * 8;
      data[i]     = Math.min(255, Math.max(0, data[i] + n));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n));
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /**
   * 1. BÊ TÔNG KẾT CẤU (tường, tháp thang máy, cột, dầm, thành cua ramp)
   * Tông màu trắng bê tông sáng kiến trúc (#f2f4f3)
   */
  static createWallTexture(width = 1024, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // 1. Base màu bê tông trắng sáng (#f2f4f3)
    ctx.fillStyle = '#f2f4f3';
    ctx.fillRect(0, 0, width, height);

    // 2. Texture loang mềm màu trắng ngà tự nhiên
    const tones = ['#ffffff', '#ebeeed', '#f0f3f2', '#e5eae8', '#f6f8f7', '#ecefef'];
    for (let i = 0; i < 24; i++) {
      const cx = Math.random() * width;
      const cy = Math.random() * height;
      const r = 80 + Math.random() * 200;
      const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
      grad.addColorStop(0, tones[i % tones.length]);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.07 + Math.random() * 0.08;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    // 3. Đường ghép coppha ngang (panel seams thanh mảnh, màu xám nhạt)
    ctx.strokeStyle = 'rgba(195, 200, 198, 0.28)';
    ctx.lineWidth = 1.0;
    for (let y = 0; y < height; y += 128) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();

      // Lỗ ty coppha (tie holes)
      for (let x = 64; x < width; x += 128) {
        ctx.fillStyle = 'rgba(165, 170, 168, 0.35)';
        ctx.beginPath(); ctx.arc(x, y, 2.0, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Đường ghép coppha dọc (every 256px)
    ctx.strokeStyle = 'rgba(195, 200, 198, 0.18)';
    ctx.lineWidth = 0.8;
    for (let x = 0; x < width; x += 256) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }

    // 4. Fine surface micro-grain
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = (Math.random() - 0.5) * 8;
      data[i]     = Math.min(255, Math.max(0, data[i] + n));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n));
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /**
   * Generates weathered white painted metal texture for guardrails & railings
   */
  static createWeatheredWhiteMetalTexture(width = 512, height = 256) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // 1. Base aged off-white paint
    ctx.fillStyle = '#eaedea';
    ctx.fillRect(0, 0, width, height);

    // 2. Subtle tone variation
    const paintShades = ['#f2f5f2', '#e2e6e3', '#e7ebe8', '#dde2de', '#f5f7f5'];
    for (let i = 0; i < 14; i++) {
      const cx = Math.random() * width;
      const cy = Math.random() * height;
      const r = 30 + Math.random() * 80;
      const g = ctx.createRadialGradient(cx, cy, 5, cx, cy, r);
      g.addColorStop(0, paintShades[i % paintShades.length]);
      g.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    // 3. Delicate rust stains & paint chipping spots
    for (let s = 0; s < 10; s++) {
      const rx = Math.random() * width;
      const ry = Math.random() * height;
      const spotR = 1.5 + Math.random() * 3.5;

      const rg = ctx.createRadialGradient(rx, ry, 0, rx, ry, spotR * 2.0);
      rg.addColorStop(0, 'rgba(165, 85, 35, 0.25)');
      rg.addColorStop(1, 'rgba(190, 110, 50, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(rx, ry, spotR * 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Fine micro noise
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = (Math.random() - 0.5) * 10;
      data[i]     = Math.min(255, Math.max(0, data[i] + n));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n));
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /**
   * Generates high-contrast billboard / architectural facade graphic
   */
  static createBillboardTexture(width = 1024, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Deep panel background
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#1e293b');
    bg.addColorStop(1, '#334155');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle horizontal scan lines
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 1;
    for (let y = 0; y < height; y += 6) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }

    // Blue accent bar on left
    const accent = ctx.createLinearGradient(0, 0, 0, height);
    accent.addColorStop(0, '#3b82f6');
    accent.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 22, height);

    // Large "P" symbol circle
    const cx = 100, cy = height / 2;
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath(); ctx.arc(cx, cy, 68, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 96px "Arial Black", Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('P', cx, cy + 4);

    // Main title text
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 72px "Segoe UI", Arial, sans-serif';
    ctx.fillText('PARKING', 200, height / 2 - 28);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '400 36px "Segoe UI", Arial, sans-serif';
    ctx.fillText('MULTI-LEVEL PARKING FACILITY', 200, height / 2 + 36);

    // Thin bottom border line in blue
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(0, height - 8, width, 8);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /**
   * Generates directional arrow on pavement texture
   */
  static createDirectionalArrowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(240, 238, 232, 0.85)';

    // Draw clean arrow
    ctx.beginPath();
    ctx.moveTo(128, 40);
    ctx.lineTo(200, 120);
    ctx.lineTo(155, 120);
    ctx.lineTo(155, 220);
    ctx.lineTo(101, 220);
    ctx.lineTo(101, 120);
    ctx.lineTo(56, 120);
    ctx.closePath();
    ctx.fill();

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /**
   * CỘT BÊ TÔNG CHỊU LỰC NHÀ XE (PARKING GARAGE STRUCTURAL COLUMN)
   * Đúng theo ảnh tham chiếu của người dùng:
   * - Thân cột bê tông màu xám than tối (#3a3d42 / #42454b)
   * - Đường rãnh chỉ dọc giữa mặt cột (vertical center groove line) và các đường ron ngang (horizontal panel seams)
   * - Băng dán cảnh báo an toàn sọc chéo Vàng - Đen (Yellow/Black 45° diagonal hazard warning stripes) ở chân cột
   * - Chân đế bệ cột tối màu
   */
  static createColumnTexture(width = 512, height = 1024) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // 1. Toàn bộ thân cột: Bê tông xám than đậm kiến trúc (#3c3f44)
    ctx.fillStyle = '#3c3f44';
    ctx.fillRect(0, 0, width, height);

    // 2. Texture loang hạt mịn tự nhiên của bề mặt bê tông đúc
    const tones = ['#43464c', '#36393e', '#3f4247', '#383b40', '#484b51'];
    for (let i = 0; i < 24; i++) {
      const cx = Math.random() * width;
      const cy = Math.random() * height;
      const r = 60 + Math.random() * 150;
      const grad = ctx.createRadialGradient(cx, cy, 5, cx, cy, r);
      grad.addColorStop(0, tones[i % tones.length]);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.09;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    // 3. Đường rãnh chỉ kỹ thuật dọc giữa tâm mỗi mặt cột (Vertical Center Groove)
    const midX = width / 2;
    ctx.fillStyle = 'rgba(18, 20, 23, 0.85)';
    ctx.fillRect(midX - 1.5, 0, 3, height);
    // Viền vát đón sáng bên cạnh rãnh chỉ
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(midX + 1.5, 0, 1, height);

    // 4. Các đường ron phân đoạn ngang (Horizontal Panel Joints)
    const bandTop = height - 320; // Đỉnh của dải sọc cảnh báo vàng đen
    [bandTop * 0.33, bandTop * 0.67, bandTop].forEach((hy) => {
      ctx.fillStyle = 'rgba(18, 20, 23, 0.85)';
      ctx.fillRect(0, hy - 1.5, width, 3);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(0, hy + 1.5, width, 1);
    });

    // 5. BĂNG SỌC CHÉO VÀNG - ĐEN CẢNH BÁO AN TOÀN (Hazard Warning Band)
    const bandBottom = height - 40;
    const bandHeight = bandBottom - bandTop;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, bandTop, width, bandHeight);
    ctx.clip();

    // Nền vàng an toàn rực rỡ
    ctx.fillStyle = '#ffcc00';
    ctx.fillRect(0, bandTop, width, bandHeight);

    // Vẽ các sọc đen nghiêng 45°
    const stripeWidth = 26; // 26px vàng, 26px đen
    const totalStep = stripeWidth * 2;
    ctx.fillStyle = '#18191c';

    for (let x = -height; x < width + height; x += totalStep) {
      ctx.beginPath();
      ctx.moveTo(x, bandBottom);
      ctx.lineTo(x + stripeWidth, bandBottom);
      ctx.lineTo(x + stripeWidth + bandHeight, bandTop);
      ctx.lineTo(x + bandHeight, bandTop);
      ctx.closePath();
      ctx.fill();
    }

    // Viền trên và dưới của dải sọc
    ctx.fillStyle = 'rgba(10, 10, 12, 0.9)';
    ctx.fillRect(0, bandTop, width, 3);
    ctx.fillRect(0, bandBottom - 3, width, 3);

    ctx.restore();

    // 6. Chân đế dưới cùng (Base Collar từ bandBottom đến height)
    ctx.fillStyle = '#282a2e';
    ctx.fillRect(0, bandBottom, width, height - bandBottom);

    // 7. Vi hạt bề mặt bê tông & sơn chịu lực
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = (Math.random() - 0.5) * 14;
      data[i]     = Math.min(255, Math.max(0, data[i] + n));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n));
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /**
   * BUMP MAP CHO CỘT BÊ TÔNG
   * Rãnh chỉ chìm sâu, vệt mép gờ nổi khối sắc nét
   */
  static createColumnBumpTexture(width = 512, height = 1024) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Nền trung tính 128
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, width, height);

    const bandTop = height - 320;
    const bandBottom = height - 40;

    // Rãnh chỉ dọc giữa
    const midX = width / 2;
    ctx.fillStyle = '#202020';
    ctx.fillRect(midX - 1.5, 0, 3, height);

    // Rãnh chỉ ngang
    [bandTop * 0.33, bandTop * 0.67, bandTop, bandBottom].forEach((hy) => {
      ctx.fillStyle = '#202020';
      ctx.fillRect(0, hy - 1.5, width, 3);
    });

    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = (Math.random() - 0.5) * 16;
      const v = Math.min(255, Math.max(0, data[i] + n));
      data[i] = v; data[i + 1] = v; data[i + 2] = v; data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    return texture;
  }
}

// In-memory canvas cache for instant texture reuse across page navigations
const _canvasCache = new Map();

function memoizeTexture(targetMethod, name) {
  return function (...args) {
    const key = `${name}_${args.join('_')}`;
    const cached = _canvasCache.get(key);
    if (!cached) {
      const tex = targetMethod.apply(this, args);
      if (tex && tex.image) {
        _canvasCache.set(key, {
          canvas: tex.image,
          wrapS: tex.wrapS,
          wrapT: tex.wrapT,
          colorSpace: tex.colorSpace,
        });
      }
      return tex;
    }
    const tex = new THREE.CanvasTexture(cached.canvas);
    tex.wrapS = cached.wrapS;
    tex.wrapT = cached.wrapT;
    if (cached.colorSpace) tex.colorSpace = cached.colorSpace;
    return tex;
  };
}

// Wrap all procedural texture methods for 0ms subsequent calls
[
  'createConcreteTexture',
  'createRampRoadTexture',
  'createGroundTexture',
  'createConcreteBumpTexture',
  'createBrickTexture',
  'createBrickBumpTexture',
  'createFacadePanelTexture',
  'createWallTexture',
  'createWeatheredWhiteMetalTexture',
  'createBillboardTexture',
  'createDirectionalArrowTexture',
  'createColumnTexture',
  'createColumnBumpTexture',
  'createConcreteRoughnessTexture',
  'createRealisticConcreteMacroTexture',
].forEach((methodName) => {
  if (typeof TextureGenerator[methodName] === 'function') {
    TextureGenerator[methodName] = memoizeTexture(TextureGenerator[methodName], methodName);
  }
});

// Prewarm function to run in background during idle time
TextureGenerator.prewarm = function () {
  TextureGenerator.createConcreteTexture();
  TextureGenerator.createConcreteBumpTexture();
  TextureGenerator.createConcreteRoughnessTexture();
  TextureGenerator.createRealisticConcreteMacroTexture();
  TextureGenerator.createGroundTexture();
  TextureGenerator.createRampRoadTexture();
  TextureGenerator.createWallTexture();
  TextureGenerator.createFacadePanelTexture();
  TextureGenerator.createBrickTexture();
  TextureGenerator.createBrickBumpTexture();
  TextureGenerator.createColumnTexture();
  TextureGenerator.createColumnBumpTexture();
  TextureGenerator.createBillboardTexture();
  TextureGenerator.createWeatheredWhiteMetalTexture();
  TextureGenerator.createDirectionalArrowTexture();
};
