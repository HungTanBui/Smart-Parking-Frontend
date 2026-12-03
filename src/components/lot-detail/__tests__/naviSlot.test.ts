import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  OPEN_NAVI_CHAT,
  askNavi,
  listenForSlot,
  selectSlotOnPage,
  slotBookingLink,
  slotLink,
  slotOf,
  type SlotRequest,
} from '../naviSlot';

const lotA: SlotRequest = { lotCode: 'bai-xe-nguyen-hue', slotCode: 'G-D10', floorNumber: 0 };

describe('naviSlot – Navi chat ↔ lot map page', () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => cleanups.splice(0).forEach((stop) => stop()));

  it('askNavi opens the chat with the question', () => {
    // Arrange
    const onOpen = vi.fn();
    window.addEventListener(OPEN_NAVI_CHAT, onOpen);
    cleanups.push(() => window.removeEventListener(OPEN_NAVI_CHAT, onOpen));

    // Act
    askNavi('Gợi ý chỗ đỗ tối ưu cho mình ở Bãi xe nhiều tầng A');

    // Assert
    expect((onOpen.mock.calls[0][0] as CustomEvent).detail).toEqual({
      message: 'Gợi ý chỗ đỗ tối ưu cho mình ở Bãi xe nhiều tầng A',
    });
  });

  it('askNavi can ask quietly, without opening the chat', () => {
    // Arrange
    const onOpen = vi.fn();
    window.addEventListener(OPEN_NAVI_CHAT, onOpen);
    cleanups.push(() => window.removeEventListener(OPEN_NAVI_CHAT, onOpen));

    // Act
    askNavi('Gợi ý chỗ đỗ tối ưu cho mình ở Bãi xe ngoài trời B', { quiet: true });

    // Assert
    expect((onOpen.mock.calls[0][0] as CustomEvent).detail).toEqual({
      message: 'Gợi ý chỗ đỗ tối ưu cho mình ở Bãi xe ngoài trời B',
      quiet: true,
    });
  });

  it('slotOf reads only complete select_slot actions', () => {
    // Act + Assert
    expect(
      slotOf({ type: 'select_slot', label: 'Xem ô G-D10', lotCode: 'bai-xe-nguyen-hue', slotCode: 'G-D10', floorNumber: 0 }),
    ).toEqual(lotA);
    expect(slotOf({ type: 'select_slot', label: 'Xem ô A02', lotCode: 'lot-outdoor', slotCode: 'A02' })).toEqual({
      lotCode: 'lot-outdoor',
      slotCode: 'A02',
      floorNumber: 0,
    });
    expect(slotOf({ type: 'select_slot', label: 'Xem ô', lotCode: 'lot-outdoor' })).toBeNull();
    expect(slotOf({ type: 'navigate', label: 'Chỉ đường', url: 'https://maps.google.com' })).toBeNull();
  });

  it('slotLink opens the lot map page on the slot, only for lots that have one', () => {
    // Act + Assert
    expect(slotLink({ lotCode: 'bai-xe-nguyen-hue', slotCode: '2-E03', floorNumber: 2 })).toBe(
      '/lots/lot-central?view=2d&slot=2-E03&floor=2',
    );
    expect(slotLink({ lotCode: 'lot-outdoor', slotCode: 'A02', floorNumber: 0 })).toBe(
      '/lots/lot-outdoor?view=2d&slot=A02&floor=0',
    );
    expect(slotLink({ lotCode: 'lot-outdoor', slotCode: 'EV04', floorNumber: 0, view: '3d' })).toBe(
      '/lots/lot-outdoor?view=3d&slot=EV04&floor=0',
    );
    expect(slotLink({ lotCode: 'bai-xe-thao-dien', slotCode: 'G-A01', floorNumber: 0 })).toBeNull();
  });

  it('slotBookingLink builds a prefilled booking route with encoded params', () => {
    expect(slotBookingLink({ lotCode: 'bai-xe-nguyen-hue', slotCode: '2-E03', floorNumber: 2 })).toBe(
      '/booking?lotId=bai-xe-nguyen-hue&slotCode=2-E03&floor=2',
    );
    expect(slotBookingLink({ lotCode: 'lot-diagonal', slotCode: 'EV 01', floorNumber: 0 })).toBe(
      '/booking?lotId=lot-diagonal&slotCode=EV%2001&floor=0',
    );
  });

  it('the map page of that lot takes the slot; nobody else does', () => {
    // Arrange
    const onLotA = vi.fn();
    const onLotB = vi.fn();
    cleanups.push(listenForSlot('bai-xe-nguyen-hue', onLotA), listenForSlot('lot-outdoor', onLotB));

    // Act
    const taken = selectSlotOnPage(lotA);
    const notTaken = selectSlotOnPage({ lotCode: 'bai-xe-thao-dien', slotCode: 'G-A01', floorNumber: 0 });

    // Assert
    expect(taken).toBe(true);
    expect(notTaken).toBe(false);
    expect(onLotA).toHaveBeenCalledExactlyOnceWith(lotA);
    expect(onLotB).not.toHaveBeenCalled();
  });

  it('a page that stopped listening no longer takes slots', () => {
    // Arrange
    const onSlot = vi.fn();
    listenForSlot('bai-xe-nguyen-hue', onSlot)();

    // Act + Assert
    expect(selectSlotOnPage(lotA)).toBe(false);
    expect(onSlot).not.toHaveBeenCalled();
  });
});
