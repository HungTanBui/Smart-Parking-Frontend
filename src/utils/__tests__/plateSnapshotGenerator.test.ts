import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buildSimulatorCommentMetadata,
  createMinimalJpegWithComment,
  generateMismatchedPlate,
  generatePlateSnapshotFile,
  generateRandomWalkInPlate,
  injectJpegComment,
  normalizeDemoPlate,
} from '../plateSnapshotGenerator';

function decodeLatin1(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => String.fromCharCode(b)).join('');
}

function readFileBytes(file: File): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file bytes'));
    reader.readAsArrayBuffer(file);
  });
}

describe('plateSnapshotGenerator', () => {
  it('normalizes demo license plates', () => {
    expect(normalizeDemoPlate('  51k - 882.99  ')).toBe('51K-882.99');
    expect(normalizeDemoPlate('')).toBe('');
  });

  it('builds simulator comment metadata for high, low, and unreadable clarity', () => {
    expect(buildSimulatorCommentMetadata('51k-882.99', 'high')).toBe('PLATE:51K-882.99 SIM_CONF:96');
    expect(buildSimulatorCommentMetadata('30h-123.45', 'low')).toBe('PLATE:30H-123.45 SIM_CONF:65');
    expect(buildSimulatorCommentMetadata('30h-123.45', 'unreadable')).toBe('SIM_CAMERA_BLUR SIM_CONF:0');
    expect(buildSimulatorCommentMetadata('   ', 'high')).toBe('SIM_CAMERA_BLUR SIM_CONF:0');
  });

  it('embeds valid JPEG COM (0xFF 0xFE) segment after SOI marker', () => {
    const comment = 'PLATE:30H-123.45 SIM_CONF:96';
    const bytes = createMinimalJpegWithComment(comment);

    expect(bytes[0]).toBe(0xff);
    expect(bytes[1]).toBe(0xd8);
    expect(bytes[2]).toBe(0xff);
    expect(bytes[3]).toBe(0xfe);
    expect(bytes[bytes.length - 2]).toBe(0xff);
    expect(bytes[bytes.length - 1]).toBe(0xd9);
    expect(decodeLatin1(bytes)).toContain(comment);

    // Invalid base bytes fall back cleanly to valid JPEG wrapper
    const fallback = injectJpegComment(new Uint8Array([1, 2, 3]), comment);
    expect(fallback[0]).toBe(0xff);
    expect(fallback[1]).toBe(0xd8);
    expect(decodeLatin1(fallback)).toContain(comment);
  });

  it('generates unique walk-in plates and mutates mismatched exit plates', () => {
    const generated = generateRandomWalkInPlate(['51K-111.11', '30H-222.22']);
    expect(generated).toMatch(/^\d{2}[A-Z]-\d{3}\.\d{2}$/);
    expect(['51K-111.11', '30H-222.22']).not.toContain(generated);

    const mismatched = generateMismatchedPlate('51K-882.99');
    expect(mismatched).toBe('51K-882.90');
    expect(mismatched).not.toBe('51K-882.99');
    expect(generateMismatchedPlate('')).toBe('51K-999.01');
  });

  it('produces JPEG File with embedded plate & confidence metadata', async () => {
    const file = await generatePlateSnapshotFile({
      plate: '51k-882.99',
      lane: 'checkin',
      clarity: 'low',
      lotName: 'Bãi Demo A',
    });

    expect(file).toBeInstanceOf(File);
    expect(file.name).toBe('sim-checkin-51k-88299.jpg');
    expect(file.type).toBe('image/jpeg');

    const bytes = await readFileBytes(file);
    expect(bytes[0]).toBe(0xff);
    expect(bytes[1]).toBe(0xd8);
    expect(decodeLatin1(bytes)).toContain('PLATE:51K-882.99 SIM_CONF:65');
  });

  describe('canvas rendering and edge cases', () => {
    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    it('renders camera frame onto 2D canvas for checkin (roundRect) and checkout (rect fallback)', async () => {
      const fillText = vi.fn();
      const roundRect = vi.fn();
      const rect = vi.fn();
      const baseCtx = {
        createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
        fillRect: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
        fill: vi.fn(),
        strokeRect: vi.fn(),
        fillText,
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        textAlign: 'left',
        textBaseline: 'alphabetic',
        font: '',
      };

      const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x02, 0xff, 0xd9]);
      const getContextSpy = vi
        .spyOn(HTMLCanvasElement.prototype, 'getContext')
        .mockReturnValueOnce({ ...baseCtx, roundRect } as unknown as CanvasRenderingContext2D)
        .mockReturnValueOnce({ ...baseCtx, rect } as unknown as CanvasRenderingContext2D);

      vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
        cb(new Blob([fakeJpeg], { type: 'image/jpeg' }));
      });

      const entryFile = await generatePlateSnapshotFile({
        plate: '51K-123.45',
        lane: 'checkin',
        clarity: 'high',
        lotName: 'Bãi A',
        slotCode: 'A01',
        timestampText: '10:00:00',
      });
      expect(getContextSpy).toHaveBeenCalledWith('2d');
      expect(roundRect).toHaveBeenCalled();
      expect(fillText).toHaveBeenCalledWith('CAM LÀN VÀO • ENTRY ANPR SIM', 16, 21);
      expect(fillText).toHaveBeenCalledWith('A01 | 10:00:00', 624, 21);
      expect(fillText).toHaveBeenCalledWith('Bãi A', 16, 342);
      expect(entryFile.name).toBe('sim-checkin-51k-12345.jpg');

      const exitFile = await generatePlateSnapshotFile({
        plate: '',
        lane: 'checkout',
        clarity: 'unreadable',
      });
      expect(rect).toHaveBeenCalled();
      expect(fillText).toHaveBeenCalledWith('CAM LÀN RA • EXIT ANPR SIM', 16, 21);
      expect(fillText).toHaveBeenCalledWith('???-???.??', 320, 238);
      expect(exitFile.name).toBe('sim-checkout-unknown.jpg');
    });

    it('falls back to minimal JPEG when the canvas cannot be used', async () => {
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
        throw new Error('canvas unsupported');
      });
      const file = await generatePlateSnapshotFile({ plate: '30A-111.22', lane: 'checkin' });
      const bytes = await readFileBytes(file);
      expect(bytes[0]).toBe(0xff);
      expect(bytes[1]).toBe(0xd8);
      expect(decodeLatin1(bytes)).toContain('PLATE:30A-111.22 SIM_CONF:96');
    });

    it('truncates oversized JPEG comments and supports TextEncoder fallback', () => {
      vi.stubGlobal('TextEncoder', undefined);
      const huge = 'A'.repeat(70000);
      const bytes = createMinimalJpegWithComment(huge);
      const segLen = (bytes[4] << 8) | bytes[5];
      expect(segLen).toBe(65532); // 65530 payload + 2 length bytes
    });

    it('handles non-digit suffix in generateMismatchedPlate and collision fallback in generateRandomWalkInPlate', () => {
      expect(generateMismatchedPlate('51H-ABC')).toBe('51H-ABC1');
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const excluded = ['51K-100.10'];
      const fallbackPlate = generateRandomWalkInPlate(excluded);
      expect(fallbackPlate).toBe('51K-100.88');
    });

    it('handles low-clarity default plate text, missing toBlob/getContext, and non-alphanumeric slug fallback', async () => {
      const fillText = vi.fn();
      const baseCtx = {
        createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
        fillRect: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
        fill: vi.fn(),
        strokeRect: vi.fn(),
        rect: vi.fn(),
        fillText,
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        textAlign: 'left',
        textBaseline: 'alphabetic',
        font: '',
      };

      const origCreateElement = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementationOnce((tag: string) => {
        if (tag === 'canvas') {
          return {
            width: 0,
            height: 0,
            getContext: () => baseCtx,
            toBlob: undefined,
          } as unknown as HTMLCanvasElement;
        }
        return origCreateElement(tag);
      });

      const noBlobFile = await generatePlateSnapshotFile({
        plate: '',
        lane: 'checkin',
        clarity: 'low',
      });
      expect(fillText).toHaveBeenCalledWith('51K-882.99', 320, 238);
      expect(noBlobFile.name).toBe('sim-checkin-unknown.jpg');

      vi.spyOn(document, 'createElement').mockImplementationOnce((tag: string) => {
        if (tag === 'canvas') {
          return {
            width: 0,
            height: 0,
            getContext: undefined,
          } as unknown as HTMLCanvasElement;
        }
        return origCreateElement(tag);
      });

      const specialSlugFile = await generatePlateSnapshotFile({
        plate: '@@@',
        lane: 'checkout',
      });
      expect(specialSlugFile.name).toBe('sim-checkout-unknown.jpg');
    });
  });
});
