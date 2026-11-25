import { describe, it, expect } from 'vitest';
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
});
