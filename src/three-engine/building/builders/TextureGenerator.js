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
  static createUnavailableSlotTexture(theme = 'dark') {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = theme === 'light' ? '#94a3b8' : '#6b7280';
    ctx.lineWidth = 6;
    for (let offset = -64; offset <= 64; offset += 16) {
      ctx.beginPath();
      ctx.moveTo(offset, 64);
      ctx.lineTo(offset + 64, 0);
      ctx.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2, 4);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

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

      // Hạt sỏi sẫm màu (~7% xác suất)
      if (Math.random() < 0.07) {
        n -= (12 + Math.random() * 22);
      }
      // Hạt cát/thạch anh sáng màu (~7% xác suất)
      else if (Math.random() < 0.07) {
        n += (12 + Math.random() * 22);
      }

      data[i] = Math.min(255, Math.max(0, data[i] + n * 1.02));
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
      data[i] = Math.min(255, Math.max(0, data[i] + n));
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
      data[i] = Math.min(255, Math.max(0, data[i] + n));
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
      let n = (Math.random() - 0.5) * 24;
      if (Math.random() < 0.07) n -= (15 + Math.random() * 20);
      else if (Math.random() < 0.07) n += (15 + Math.random() * 20);

      const v = Math.min(255, Math.max(0, 128 + n));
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
      data[i] = Math.min(255, Math.max(0, data[i] + n));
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
      data[i] = Math.min(255, Math.max(0, data[i] + n));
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
      data[i] = Math.min(255, Math.max(0, data[i] + n));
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
      data[i] = Math.min(255, Math.max(0, data[i] + n));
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
      data[i] = Math.min(255, Math.max(0, data[i] + n));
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

  /**
   * Procedural outdoor dark asphalt road texture with subtle aggregate speckles and wear marks
   */
  static createAsphaltTexture(width = 1024, height = 1024) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // 1. Base dark asphalt color
    ctx.fillStyle = '#22262c';
    ctx.fillRect(0, 0, width, height);

    // 2. Subtle organic variations (tire wear / weathering)
    const tones = ['#282c33', '#1e2126', '#252930', '#1b1e22', '#2c3138'];
    for (let i = 0; i < 30; i++) {
      const cx = Math.random() * width;
      const cy = Math.random() * height;
      const radius = 80 + Math.random() * 220;
      const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, radius);
      grad.addColorStop(0, tones[i % tones.length]);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.08 + Math.random() * 0.08;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    // 3. Fine mineral aggregate noise
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const noise = (Math.random() - 0.5) * 22;
      data[i] = Math.min(255, Math.max(0, data[i] + noise));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  /**
   * Procedural photovoltaic solar panel texture with cell grid, busbars, and anti-reflective sheen
   */
  static createSolarPanelTexture(width = 512, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // 1. Silver aluminum module outer frame
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, width, height);

    // 2. White backsheet grid
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(4, 4, width - 8, height - 8);

    // 3. 4x8 Photovoltaic Silicon Solar Cells Grid
    const cols = 4;
    const rows = 8;
    const pad = 3;
    const cellW = (width - 8 - (cols - 1) * pad) / cols;
    const cellH = (height - 8 - (rows - 1) * pad) / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = 4 + c * (cellW + pad);
        const y = 4 + r * (cellH + pad);

        // Deep crystalline photovoltaic blue gradient
        const cellGrad = ctx.createLinearGradient(x, y, x + cellW, y + cellH);
        cellGrad.addColorStop(0.0, '#1d3557');
        cellGrad.addColorStop(0.5, '#15253e');
        cellGrad.addColorStop(1.0, '#101d30');
        ctx.fillStyle = cellGrad;
        ctx.fillRect(x, y, cellW, cellH);

        // Chamfered diamond corner cuts (monocrystalline wafer hallmark)
        ctx.fillStyle = '#cbd5e1';
        const ch = 5;
        // Top-left
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + ch, y); ctx.lineTo(x, y + ch); ctx.fill();
        // Top-right
        ctx.beginPath(); ctx.moveTo(x + cellW, y); ctx.lineTo(x + cellW - ch, y); ctx.lineTo(x + cellW, y + ch); ctx.fill();
        // Bottom-left
        ctx.beginPath(); ctx.moveTo(x, y + cellH); ctx.lineTo(x + ch, y + cellH); ctx.lineTo(x, y + cellH - ch); ctx.fill();
        // Bottom-right
        ctx.beginPath(); ctx.moveTo(x + cellW, y + cellH); ctx.lineTo(x + cellW - ch, y + cellH); ctx.lineTo(x + cellW, y + cellH - ch); ctx.fill();

        // 2 Crisp silver busbar lines per cell (clean, no micro-fingers to prevent moire)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1.6;
        [0.33, 0.67].forEach((frac) => {
          const bx = x + cellW * frac;
          ctx.beginPath();
          ctx.moveTo(bx, y);
          ctx.lineTo(bx, y + cellH);
          ctx.stroke();
        });
      }
    }

    // Heavy perimeter silver aluminum frame border
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, width - 4, height - 4);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 8;
    return texture;
  }

  /**
   * Procedural manicured lawn / grass texture for landscape planter strips
   */
  static createGrassTexture(width = 512, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Base rich green
    ctx.fillStyle = '#2d5a27';
    ctx.fillRect(0, 0, width, height);

    // Multitone grass flecks
    const grassColors = ['#366e2f', '#24481f', '#3f7c37', '#1e3c1a', '#47893e'];
    for (let i = 0; i < 25; i++) {
      const cx = Math.random() * width;
      const cy = Math.random() * height;
      const r = 40 + Math.random() * 80;
      const g = ctx.createRadialGradient(cx, cy, 5, cx, cy, r);
      g.addColorStop(0, grassColors[i % grassColors.length]);
      g.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    // Fine organic grass blade noise
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = (Math.random() - 0.5) * 35;
      data[i] = Math.min(255, Math.max(0, data[i] + n * 0.7));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n * 0.5));
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  /**
   * Corrugated teal steel roofing texture with ribbed shadows and subtle metallic sheen
   */
  static createCorrugatedTealRoofTexture(width = 512, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Base pale teal/cyan color (matches photo)
    ctx.fillStyle = '#94b8b9';
    ctx.fillRect(0, 0, width, height);

    // Standing seam metal roof panels (clean, wide 64px ribs to eliminate moire vibration)
    const ribStep = 64;
    for (let x = 0; x < width; x += ribStep) {
      // Soft standing seam highlight and shadow
      ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
      ctx.fillRect(x, 0, 3, height);
      ctx.fillStyle = 'rgba(40, 75, 78, 0.25)';
      ctx.fillRect(x + 3, 0, 3, height);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 8;
    return texture;
  }

  /**
   * Macro concrete ground texture for outdoor parking facility
   * Pure architectural concrete floor matching user request:
   * "bỏ vết bánh xe và ống cống trên sàn, tôi muốn nó giống như một sàn bê tông thật"
   * - Natural concrete base tone (#d2d6da)
   * - Multi-layered organic hydration/curing mottling
   * - Subtle rotary power-trowel swirl arcs (vết xoa nền bê tông cơ học)
   * - Precision saw-cut expansion joint grid (khe ron co giãn / rãnh cắt bê tông phân chia tấm slab)
   * - Natural aggregate speckles (quartz sand & fine basalt mineral flecks)
   * - Micro-porosity noise for authentic matte concrete scattering
   * - NO tire marks, NO oil stains
   */
  static createRealisticConcreteMacroTexture(width = 2048, height = 2048) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // 1. Natural architectural slate asphalt/concrete base tone matching frontend reference: #585a5e
    ctx.fillStyle = '#585a5e';
    ctx.fillRect(0, 0, width, height);

    // 2. Multi-layer organic bitumen & fine-aggregate tonal nuances (matching frontend reference without blue tint)
    const cloudTones = ['#525458', '#5c5e62', '#505256', '#606266', '#56585c', '#595b5f'];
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

    // 3. User requirement: "và tôi không muốn kẻ ô như vậy"
    // Expansion joint grid completely removed - seamless continuous asphalt surface matching photo.

    // 5. Aggregate speckles (quartz sand grains & dark basalt minerals)
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      // Subtle micro-porosity noise
      let n = (Math.random() - 0.5) * 16;

      // Dark mineral aggregate (~3.5% chance)
      if (Math.random() < 0.035) {
        n -= (10 + Math.random() * 20);
      }
      // Light quartz/silica sand grain (~3.5% chance)
      else if (Math.random() < 0.035) {
        n += (10 + Math.random() * 20);
      }

      data[i] = Math.min(255, Math.max(0, data[i] + n * 1.02));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n * 0.98));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n * 0.95));
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    return texture;
  }

  /**
   * Alias for backward compatibility
   */
  static createRealisticAsphaltMacroTexture(width = 2048, height = 2048) {
    return this.createRealisticConcreteMacroTexture(width, height);
  }

  /**
   * High-frequency stone aggregate roughness/bump map to break up plastic specular reflections
   */
  static createAsphaltRoughnessTexture(width = 512, height = 512) {
    return this.createConcreteRoughnessTexture(width, height);
  }

  /**
   * Micro stone & sand aggregate roughness/bump map for concrete floor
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
      data[i] = v; data[i + 1] = v; data[i + 2] = v; data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  /**
   * Organic tree bark texture with vertical fibrous grain and fissures
   */
  static createBarkTexture(width = 256, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Dark woody brown base
    ctx.fillStyle = '#3a2b1f';
    ctx.fillRect(0, 0, width, height);

    // Vertical grain furrows
    for (let i = 0; i < 70; i++) {
      const x = Math.random() * width;
      const w = 2 + Math.random() * 4;
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, '#261b13');
      g.addColorStop(0.5, '#4a382a');
      g.addColorStop(1, '#231810');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, w, height);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  /**
   * Corrugated pale teal / cyan architectural metal roof texture
   */
  static createCorrugatedTealRoofTexture(width = 512, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Base pale teal
    ctx.fillStyle = '#9ec0c2';
    ctx.fillRect(0, 0, width, height);

    // Corrugation ribs (horizontal rib crests and troughs)
    const ribH = 16;
    const numRibs = height / ribH;
    for (let r = 0; r < numRibs; r++) {
      const y = r * ribH;
      const grad = ctx.createLinearGradient(0, y, 0, y + ribH);
      grad.addColorStop(0, '#8aa8aa');
      grad.addColorStop(0.3, '#9ec0c2');
      grad.addColorStop(0.5, '#bad4d5'); // Highlight on rib crest
      grad.addColorStop(0.7, '#9ec0c2');
      grad.addColorStop(1, '#7e9a9c'); // Shadow in trough
      ctx.fillStyle = grad;
      ctx.fillRect(0, y, width, ribH);
    }

    // Micro metallic noise
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = (Math.random() - 0.5) * 12;
      data[i] = Math.min(255, Math.max(0, data[i] + n));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n));
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  /**
   * Photovoltaic (PV) Solar Panel Texture
   * Monocrystalline silicon cells with dark navy blue gradient, chamfered diamond corners,
   * silver busbars, grid fingers, white backsheet, and silver aluminum module frame.
   */
  static createSolarPanelTexture(width = 512, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // 1. Aluminum module frame border (silver metallic)
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, 0, width, height);

    const frameMargin = Math.round(width * 0.025);
    const innerW = width - frameMargin * 2;
    const innerH = height - frameMargin * 2;

    // 2. White backsheet background (visible at cell borders and chamfered diamond corners)
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(frameMargin, frameMargin, innerW, innerH);

    // 3. Grid of Monocrystalline Silicon Cells (4 columns x 8 rows of wafer cells)
    const cols = 4;
    const rows = 8;
    const cellMargin = 2.5;
    const cellW = (innerW - cellMargin * (cols + 1)) / cols;
    const cellH = (innerH - cellMargin * (rows + 1)) / rows;
    const chamfer = Math.min(cellW, cellH) * 0.14; // Monocrystalline chamfered corners

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = frameMargin + cellMargin + c * (cellW + cellMargin);
        const cy = frameMargin + cellMargin + r * (cellH + cellMargin);

        // Draw wafer cell with chamfered octagonal corners
        ctx.beginPath();
        ctx.moveTo(cx + chamfer, cy);
        ctx.lineTo(cx + cellW - chamfer, cy);
        ctx.lineTo(cx + cellW, cy + chamfer);
        ctx.lineTo(cx + cellW, cy + cellH - chamfer);
        ctx.lineTo(cx + cellW - chamfer, cy + cellH);
        ctx.lineTo(cx + chamfer, cy + cellH);
        ctx.lineTo(cx, cy + cellH - chamfer);
        ctx.lineTo(cx, cy + chamfer);
        ctx.closePath();

        // Dark navy blue / silicon gradient
        const grad = ctx.createLinearGradient(cx, cy, cx + cellW, cy + cellH);
        grad.addColorStop(0, '#152238'); // deep dark blue-grey
        grad.addColorStop(0.5, '#1e293b'); // dark slate
        grad.addColorStop(1, '#0f172a'); // midnight navy
        ctx.fillStyle = grad;
        ctx.fill();

        // Anti-reflective coating subtle sheen
        ctx.fillStyle = 'rgba(56, 189, 248, 0.09)';
        ctx.fill();

        // Thin silver busbars (3 horizontal lines per cell)
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.0;
        const numBusbars = 3;
        for (let b = 1; b <= numBusbars; b++) {
          const by = cy + (b / (numBusbars + 1)) * cellH;
          ctx.beginPath();
          ctx.moveTo(cx + 1, by);
          ctx.lineTo(cx + cellW - 1, by);
          ctx.stroke();
        }

        // Very fine grid contact fingers (vertical micro lines)
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.32)';
        ctx.lineWidth = 0.5;
        const fingers = 7;
        for (let f = 1; f <= fingers; f++) {
          const fx = cx + (f / (fingers + 1)) * cellW;
          ctx.beginPath();
          ctx.moveTo(fx, cy + 2);
          ctx.lineTo(fx, cy + cellH - 2);
          ctx.stroke();
        }
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    return texture;
  }

  /**
   * Welded security wire mesh texture for perimeter fence panels
   */
  static createWireFenceTexture(width = 256, height = 256) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Transparent background
    ctx.clearRect(0, 0, width, height);

    // Dark charcoal / galvanized wire lines
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.88)';
    ctx.lineWidth = 2.0;

    const grid = 16;
    for (let x = 0; x <= width; x += grid) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += grid) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  /**
   * High-detail architectural sidewalk interlocking paver texture
   * User requirement: "vỉa hè sẽ thật chi tiết, các cấu trúc xếp gạch"
   * Features:
   * - Running-bond interlocking rectangular stone paver grid
   * - Multi-tone natural granite/concrete stone variations
   * - Chamfered beveled edges on every individual paver
   * - Crisp recessed dark cement mortar joints
   * - Micro-aggregate mineral speckles
   */
  static createSidewalkPaverTexture(width = 1024, height = 1024) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // 1. Dark cement grout mortar base layer
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, width, height);

    const rows = 16;
    const cols = 16;
    const cellH = height / rows;
    const cellW = width / cols;
    const mortar = 3.5; // 3.5px mortar joint

    // Realistic palette of architectural paver stones (multi-tone natural stone pavers)
    const stonePalettes = [
      { base: '#d1d5db', hi: '#f3f4f6', lo: '#9ca3af' }, // Light stone
      { base: '#cbd5e1', hi: '#f1f5f9', lo: '#94a3b8' }, // Slate gray
      { base: '#e2e8f0', hi: '#ffffff', lo: '#cbd5e1' }, // Pearl gray
      { base: '#d6d3d1', hi: '#f5f5f4', lo: '#a8a29e' }, // Warm limestone
      { base: '#b0bec5', hi: '#eceff1', lo: '#78909c' }, // Cool quartz
      { base: '#94a3b8', hi: '#e2e8f0', lo: '#64748b' }, // Darker granite
      { base: '#c7d2fe', hi: '#e0e7ff', lo: '#a5b4fc' }, // Subtle mineral tint
      { base: '#e5e7eb', hi: '#ffffff', lo: '#d1d5db' }  // White granite
    ];

    for (let r = 0; r < rows; r++) {
      const isOffset = r % 2 === 1;
      const xOffset = isOffset ? cellW / 2 : 0;

      for (let c = -1; c <= cols + 1; c++) {
        const x = c * cellW + xOffset + mortar / 2;
        const y = r * cellH + mortar / 2;
        const w = cellW - mortar;
        const h = cellH - mortar;

        // Deterministic pseudo-random seed based on grid position for tile seamlessness
        const seed = Math.abs(Math.sin((r + 1) * 12.9898 + (c + 1) * 78.233)) * 43758.5453;
        const palIdx = Math.floor((seed - Math.floor(seed)) * stonePalettes.length);
        const pal = stonePalettes[palIdx];

        // Paver body with subtle linear gradient for 3D crown bevel
        const grad = ctx.createLinearGradient(x, y, x + w, y + h);
        grad.addColorStop(0, pal.hi);
        grad.addColorStop(0.45, pal.base);
        grad.addColorStop(1, pal.lo);
        ctx.fillStyle = grad;

        // Rounded chamfered paver corners
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 2.5);
        ctx.fill();

        // Paver border chamfer highlight (top and left edge catch sunlight)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x + 2, y + h - 2);
        ctx.lineTo(x + 2, y + 2);
        ctx.lineTo(x + w - 2, y + 2);
        ctx.stroke();

        // Paver bottom/right bevel shadow (casts shadow into mortar groove)
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.50)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x + w - 2, y + 2);
        ctx.lineTo(x + w - 2, y + h - 2);
        ctx.lineTo(x + 2, y + h - 2);
        ctx.stroke();
      }
    }

    // 2. Fine quartz & granite aggregate stipple noise
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      if (Math.random() < 0.15) {
        const noise = (Math.random() - 0.5) * 26;
        data[i] = Math.min(255, Math.max(0, data[i] + noise));
        data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
        data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
      }
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    return texture;
  }

  /**
   * Bump map for sidewalk pavers providing authentic physical mortar joint depth
   */
  static createSidewalkPaverBumpTexture(width = 1024, height = 1024) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Deep recessed mortar joints = pure black (0)
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, width, height);

    const rows = 16;
    const cols = 16;
    const cellH = height / rows;
    const cellW = width / cols;
    const mortar = 3.5;

    for (let r = 0; r < rows; r++) {
      const isOffset = r % 2 === 1;
      const xOffset = isOffset ? cellW / 2 : 0;

      for (let c = -1; c <= cols + 1; c++) {
        const x = c * cellW + xOffset + mortar / 2;
        const y = r * cellH + mortar / 2;
        const w = cellW - mortar;
        const h = cellH - mortar;

        // Raised paver surface with pillowed bevel gradient towards edges
        const grad = ctx.createRadialGradient(
          x + w / 2, y + h / 2, 4,
          x + w / 2, y + h / 2, Math.max(w, h) / 1.4
        );
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.75, '#eaeaea');
        grad.addColorStop(1, '#666666'); // edge chamfer drops down into groove
        ctx.fillStyle = grad;

        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 2.5);
        ctx.fill();
      }
    }

    // Micro surface roughness on raised paver faces
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 60) {
        const n = (Math.random() - 0.5) * 14;
        const val = Math.min(255, Math.max(0, data[i] + n));
        data[i] = val;
        data[i + 1] = val;
        data[i + 2] = val;
      }
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    return texture;
  }

  /**
   * Tactile warning & directional guide paver texture (Gạch xúc giác màu vàng)
   * High-visibility safety yellow with raised 3D directional guide bars
   */
  static createTactilePaverTexture(width = 512, height = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Vibrant safety yellow base
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, width, height);

    // 4 longitudinal directional guide bars
    const numBars = 4;
    const barPitch = width / numBars;
    const barW = barPitch * 0.44;

    for (let i = 0; i < numBars; i++) {
      const bx = i * barPitch + (barPitch - barW) / 2;
      // Ridge gradient
      const grad = ctx.createLinearGradient(bx, 0, bx + barW, 0);
      grad.addColorStop(0, '#ca8a04'); // left shadow
      grad.addColorStop(0.25, '#fef08a'); // top highlight
      grad.addColorStop(0.75, '#fef08a');
      grad.addColorStop(1, '#a16207'); // right shadow
      ctx.fillStyle = grad;
      ctx.fillRect(bx, 0, barW, height);

      // Top ridge highlight strip
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(bx + barW * 0.25, 0, barW * 0.5, height);
    }

    // Grid divider groove between tiles
    ctx.strokeStyle = '#a16207';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, width, height);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  /**
   * Segmented architectural granite curb stone texture with cut joints
   */
  static createGraniteCurbTexture(width = 512, height = 128) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Base architectural granite stone
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 0, width, height);

    // Segmented curb blocks (every 128px is one 1m block)
    const blockW = 128;
    for (let x = blockW; x < width; x += blockW) {
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(x + 2, 0);
      ctx.lineTo(x + 2, height);
      ctx.stroke();
    }

    // Granite aggregate speckles
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      if (Math.random() < 0.2) {
        const noise = (Math.random() - 0.5) * 32;
        data[i] = Math.min(255, Math.max(0, data[i] + noise));
        data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
        data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
      }
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }
}



