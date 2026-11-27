import { describe, it, expect } from 'vitest';
import {
  ENGINE_TYPE_OPTIONS,
  VIETNAMESE_PROVINCES,
  getVehicleTypeLabel,
  canVehicleUseEvSlot,
  removeVietnameseTones,
  normalizePlate,
  formatPlateDisplay,
  validateVietnamesePlate,
  parsePlateSegments,
  combinePlateSegments,
  getVehicleCategoryLabel,
} from '../vehicle.entity';

describe('vehicle.entity', () => {
  it('defines engine options and province lookup table', () => {
    expect(ENGINE_TYPE_OPTIONS.map((o) => o.value)).toEqual(['ev', 'gas/oil', 'hybrid']);
    expect(VIETNAMESE_PROVINCES['51']).toBe('TP. Hồ Chí Minh');
    expect(VIETNAMESE_PROVINCES['29']).toBe('Hà Nội');
  });

  it('getVehicleTypeLabel maps Vietnamese and English variants', () => {
    expect(getVehicleTypeLabel('ev')).toBe('Điện');
    expect(getVehicleTypeLabel('Electric')).toBe('Điện');
    expect(getVehicleTypeLabel('điện')).toBe('Điện');
    expect(getVehicleTypeLabel('hybrid')).toBe('Hybrid');
    expect(getVehicleTypeLabel('gas/oil')).toBe('Xăng');
    expect(getVehicleTypeLabel('diesel')).toBe('Xăng');
    expect(getVehicleTypeLabel(undefined)).toBe('Xăng');
  });

  it('canVehicleUseEvSlot detects EV, hybrid, and VinFast VF models', () => {
    expect(canVehicleUseEvSlot(null)).toBe(false);
    expect(canVehicleUseEvSlot({ type: 'ev' })).toBe(true);
    expect(canVehicleUseEvSlot({ type: 'Electric' })).toBe(true);
    expect(canVehicleUseEvSlot({ type: 'hybrid' })).toBe(true);
    expect(canVehicleUseEvSlot({ type: 'gas/oil', model: 'VF 8' })).toBe(true);
    expect(canVehicleUseEvSlot({ type: 'gas/oil', model: 'Vios' })).toBe(false);
  });

  it('removeVietnameseTones and normalizePlate strip diacritics and punctuation', () => {
    expect(removeVietnameseTones('')).toBe('');
    expect(removeVietnameseTones('51Đ-123.45')).toBe('51D-123.45');
    expect(normalizePlate(' 51H - 123.45 ')).toBe('51H12345');
  });

  it('formatPlateDisplay formats car, 2-letter car, motorbike, and electric motorbike plates', () => {
    expect(formatPlateDisplay('')).toBe('');
    expect(formatPlateDisplay('51H')).toBe('51H');
    expect(formatPlateDisplay('51H12345')).toBe('51H-123.45');
    expect(formatPlateDisplay('29A1234')).toBe('29A-1234');
    expect(formatPlateDisplay('29LD1234')).toBe('29LD-1234');
    expect(formatPlateDisplay('29LD-12345')).toBe('29LD-123.45');
    // Without a separator a 2-letter car series reads like a motorbike series + digit.
    expect(formatPlateDisplay('29LD12345')).toBe('29-LD1 2345');
    expect(formatPlateDisplay('66F187656')).toBe('66-F1 876.56');
    expect(formatPlateDisplay('66F1-1234')).toBe('66-F1 1234');
    expect(formatPlateDisplay('29MD187656')).toBe('29-MD1 876.56');
    expect(formatPlateDisplay('12-A6 1123')).toBe('12-A6 1123');
    expect(formatPlateDisplay('51H-12345')).toBe('51H-123.45');
    // Explicit separator with non-digits in suffix and fallback branches
    expect(formatPlateDisplay('12-A6 .')).toBe('12-A6');
    expect(formatPlateDisplay('51H-.')).toBe('51H');
    expect(formatPlateDisplay('51ABC123')).toBe('51ABC-123');
    expect(formatPlateDisplay('51ABCD')).toBe('51ABCD');
  });

  it('validateVietnamesePlate validates length, province code, and series pattern', () => {
    expect(validateVietnamesePlate('51H-123.45')).toEqual({ isValid: true, province: 'TP. Hồ Chí Minh' });
    expect(validateVietnamesePlate('66-F1 876.56')).toEqual({ isValid: true, province: 'Đồng Tháp' });
    expect(validateVietnamesePlate('29LD-123.45')).toEqual({ isValid: true, province: 'Hà Nội' });

    const tooShort = validateVietnamesePlate('51H12');
    expect(tooShort.isValid).toBe(false);
    expect(tooShort.message).toMatch(/6 - 10 ký tự/);

    const badProvince = validateVietnamesePlate('00H-123.45');
    expect(badProvince.isValid).toBe(false);
    expect(badProvince.message).toMatch(/Mã tỉnh 00/);

    const badFormat = validateVietnamesePlate('51-ABCDEF');
    expect(badFormat.isValid).toBe(false);
    expect(badFormat.message).toMatch(/Định dạng sê-ri/);
  });

  it('parsePlateSegments and combinePlateSegments round-trip car and motorbike plates', () => {
    expect(parsePlateSegments('')).toEqual({ province: '', series: '', numbers: '' });
    expect(parsePlateSegments('51')).toEqual({ province: '51', series: '', numbers: '' });
    expect(parsePlateSegments('12-A6 1123')).toEqual({ province: '12', series: 'A6', numbers: '1123' });
    expect(parsePlateSegments('12-A6 12345')).toEqual({ province: '12', series: 'A6', numbers: '123.45' });
    expect(parsePlateSegments('51H-123.45')).toEqual({ province: '51', series: 'H', numbers: '123.45' });
    expect(parsePlateSegments('51H-1234')).toEqual({ province: '51', series: 'H', numbers: '1234' });
    expect(parsePlateSegments('29MD187656')).toEqual({ province: '29', series: 'MD1', numbers: '876.56' });
    expect(parsePlateSegments('66F11234')).toEqual({ province: '66', series: 'F1', numbers: '1234' });
    expect(parsePlateSegments('29LD-12345')).toEqual({ province: '29', series: 'LD', numbers: '123.45' });
    expect(parsePlateSegments('29LD')).toEqual({ province: '29', series: 'LD', numbers: '' });

    expect(combinePlateSegments({ province: '', series: '', numbers: '' })).toBe('');
    expect(combinePlateSegments({ province: '51', series: 'h', numbers: '12345' })).toBe('51H-123.45');
    expect(combinePlateSegments({ province: '29', series: 'A', numbers: '1234' })).toBe('29A-1234');
    expect(combinePlateSegments({ province: '66', series: 'F1', numbers: '87656' })).toBe('66-F1 876.56');
    expect(combinePlateSegments({ province: '12', series: 'A6', numbers: '' })).toBe('12-A6');
    expect(combinePlateSegments({ province: '12', series: '1', numbers: '' })).toBe('12-1');
    expect(combinePlateSegments({ province: '51', series: 'H', numbers: '' })).toBe('51H');
  });

  it('getVehicleCategoryLabel maps vehicle category strings', () => {
    expect(getVehicleCategoryLabel('Motorbike')).toBe('Xe máy');
    expect(getVehicleCategoryLabel('xe_máy')).toBe('Xe máy');
    expect(getVehicleCategoryLabel('Car')).toBe('Ô tô');
    expect(getVehicleCategoryLabel('truck')).toBe('Xe tải');
    expect(getVehicleCategoryLabel('xe tải')).toBe('Xe tải');
    expect(getVehicleCategoryLabel('van')).toBe('Xe khách');
    expect(getVehicleCategoryLabel('xe khách')).toBe('Xe khách');
    expect(getVehicleCategoryLabel('unknown_category')).toBe('Ô tô');
    expect(getVehicleCategoryLabel(undefined)).toBe('Ô tô');
  });
});
