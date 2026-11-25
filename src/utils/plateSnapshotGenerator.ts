export type CameraClarity = 'high' | 'low' | 'unreadable';

export interface PlateSnapshotOptions {
  plate: string;
  lane: 'checkin' | 'checkout';
  clarity?: CameraClarity;
  lotName?: string;
  slotCode?: string;
  timestampText?: string;
}

const SAMPLE_PREFIXES = ['51K', '51H', '30H', '30A', '29A', '43A', '60A', '79A'];

// Minimal valid 1x1 black JPEG (SOI, APP0, DQT, SOF0, DHT, SOS + ECS, EOI)
const MINIMAL_1X1_JPEG_HEADER = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48,
  0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43, 0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
  0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
  0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
  0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
  0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00,
  0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00, 0x14, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0xff, 0xc4, 0x00, 0x14, 0x10,
  0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x37, 0xff, 0xd9,
]);

/**
 * Encodes an ASCII string into UTF-8 bytes, falling back to manual ASCII byte codes when TextEncoder is unavailable.
 */
function encodeAsciiBytes(text: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text);
  }
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    bytes[i] = text.charCodeAt(i) & 0x7f;
  }
  return bytes;
}

/**
 * Normalizes a Vietnamese license plate string for display and metadata embedding.
 */
export function normalizeDemoPlate(plate: string): string {
  return (plate || '').trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Builds the standardized ASCII metadata comment embedded in synthetic JPEG gate snapshots.
 */
export function buildSimulatorCommentMetadata(plate: string, clarity: CameraClarity = 'high'): string {
  const normalized = normalizeDemoPlate(plate);
  if (clarity === 'unreadable' || !normalized) {
    return 'SIM_CAMERA_BLUR SIM_CONF:0';
  }
  const confidence = clarity === 'low' ? 65 : 96;
  return `PLATE:${normalized} SIM_CONF:${confidence}`;
}

/**
 * Injects a valid JPEG COM (0xFF 0xFE) comment segment directly after the SOI (0xFF 0xD8) marker.
 */
export function injectJpegComment(jpegBytes: Uint8Array, comment: string): Uint8Array {
  const base =
    jpegBytes.length >= 2 && jpegBytes[0] === 0xff && jpegBytes[1] === 0xd8
      ? jpegBytes
      : MINIMAL_1X1_JPEG_HEADER;

  const rawComment = encodeAsciiBytes(comment);
  // JPEG COM segment length is uint16 including its 2-byte length field
  const maxPayload = 65530;
  const commentBytes = rawComment.length > maxPayload ? rawComment.subarray(0, maxPayload) : rawComment;
  const segmentLen = commentBytes.length + 2;

  const comSegment = new Uint8Array(2 + segmentLen);
  comSegment[0] = 0xff;
  comSegment[1] = 0xfe;
  comSegment[2] = (segmentLen >> 8) & 0xff;
  comSegment[3] = segmentLen & 0xff;
  comSegment.set(commentBytes, 4);

  const output = new Uint8Array(base.length + comSegment.length);
  output.set(base.subarray(0, 2), 0); // 0xFF 0xD8 SOI
  output.set(comSegment, 2);
  output.set(base.subarray(2), 2 + comSegment.length);
  return output;
}

/**
 * Generates a self-contained valid 1x1 JPEG buffer containing the specified comment metadata.
 */
export function createMinimalJpegWithComment(comment: string): Uint8Array {
  return injectJpegComment(MINIMAL_1X1_JPEG_HEADER, comment);
}

/**
 * Generates a synthetic Vietnamese vehicle plate unlikely to collide with the excluded active plates.
 */
export function generateRandomWalkInPlate(excludePlates?: Iterable<string>): string {
  const excluded = new Set<string>();
  if (excludePlates) {
    for (const p of excludePlates) {
      excluded.add(normalizeDemoPlate(p));
    }
  }

  for (let attempt = 0; attempt < 30; attempt++) {
    const prefix = SAMPLE_PREFIXES[Math.floor(Math.random() * SAMPLE_PREFIXES.length)];
    const high = Math.floor(100 + Math.random() * 900);
    const low = Math.floor(10 + Math.random() * 90);
    const candidate = `${prefix}-${high}.${low}`;
    if (!excluded.has(normalizeDemoPlate(candidate))) {
      return candidate;
    }
  }

  return `51K-${Math.floor(100 + Math.random() * 900)}.88`;
}

/**
 * Mutates the trailing digit(s) of a license plate to simulate an exit PLATE_MISMATCH scenario.
 */
export function generateMismatchedPlate(originalPlate: string): string {
  const clean = normalizeDemoPlate(originalPlate);
  if (!clean) return '51K-999.01';
  const lastDigitMatch = clean.match(/(\d)$/);
  if (lastDigitMatch) {
    const nextDigit = (Number(lastDigitMatch[1]) + 1) % 10;
    return `${clean.slice(0, -1)}${nextDigit}`;
  }
  return `${clean}1`;
}

/**
 * Renders a visual synthetic camera snapshot onto an HTML5 Canvas and embeds ANPR demo metadata as a JPEG COM marker.
 */
export async function generatePlateSnapshotFile(options: PlateSnapshotOptions): Promise<File> {
  const clarity: CameraClarity = options.clarity ?? 'high';
  const normalizedPlate = normalizeDemoPlate(options.plate);
  const metadata = buildSimulatorCommentMetadata(normalizedPlate, clarity);

  let rawBytes: Uint8Array | null = null;

  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 360;
      const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;

      if (ctx) {
        drawCameraFrame(ctx, {
          ...options,
          plate: normalizedPlate,
          clarity,
        });

        const blob = await new Promise<Blob | null>((resolve) => {
          if (typeof canvas.toBlob === 'function') {
            canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92);
          } else {
            resolve(null);
          }
        });

        if (blob) {
          rawBytes = new Uint8Array(await blob.arrayBuffer());
        }
      }
    } catch {
      rawBytes = null;
    }
  }

  const finalBytes = rawBytes ? injectJpegComment(rawBytes, metadata) : createMinimalJpegWithComment(metadata);
  const copyBuffer = new Uint8Array(finalBytes).buffer;
  const safeSlug = (normalizedPlate || 'unknown').replace(/[^A-Z0-9-]/gi, '').toLowerCase() || 'unknown';
  const fileName = `sim-${options.lane}-${safeSlug}.jpg`;

  return new File([copyBuffer], fileName, { type: 'image/jpeg' });
}

function drawCameraFrame(
  ctx: CanvasRenderingContext2D,
  options: PlateSnapshotOptions & { plate: string; clarity: CameraClarity }
) {
  const { plate, lane, clarity, lotName, slotCode, timestampText } = options;
  const isEntry = lane === 'checkin';

  // Background scene (asphalt & gate lane)
  const bg = ctx.createLinearGradient(0, 0, 0, 360);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(1, '#1e293b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 640, 360);

  // Perspective lane lines
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(90, 360);
  ctx.lineTo(185, 110);
  ctx.moveTo(550, 360);
  ctx.lineTo(455, 110);
  ctx.stroke();

  // Stylized vehicle silhouette
  ctx.fillStyle = isEntry ? '#10b981' : '#3b82f6';
  ctx.beginPath();
  ctx.roundRect?.(160, 115, 320, 175, 28);
  if (!ctx.roundRect) ctx.rect(160, 115, 320, 175);
  ctx.fill();

  // Windshield
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(195, 130, 250, 58);

  // Headlights / Taillights
  ctx.fillStyle = isEntry ? '#fef08a' : '#ef4444';
  ctx.fillRect(176, 212, 46, 20);
  ctx.fillRect(418, 212, 46, 20);

  // Plate box
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(228, 212, 184, 52);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3;
  ctx.strokeRect(228, 212, 184, 52);

  // Plate text
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 26px monospace';
  if (clarity === 'unreadable') {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.fillText('???-???.??', 320, 238);
  } else {
    ctx.fillStyle = clarity === 'low' ? 'rgba(15, 23, 42, 0.58)' : '#0f172a';
    ctx.fillText(plate || '51K-882.99', 320, 238);
  }

  // Camera OSD header & footer
  ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.fillRect(0, 0, 640, 42);
  ctx.textAlign = 'left';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillStyle = isEntry ? '#34d399' : '#60a5fa';
  ctx.fillText(isEntry ? 'CAM LÀN VÀO • ENTRY ANPR SIM' : 'CAM LÀN RA • EXIT ANPR SIM', 16, 21);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '12px monospace';
  const ts = timestampText || new Date().toLocaleTimeString('vi-VN');
  ctx.fillText(slotCode ? `${slotCode} | ${ts}` : ts, 624, 21);

  if (lotName) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '12px sans-serif';
    ctx.fillText(lotName, 16, 342);
  }
}
