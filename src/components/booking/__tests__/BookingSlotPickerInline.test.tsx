import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import BookingSlotPickerInline from '../BookingSlotPickerInline';

vi.mock('@/components/lot-detail/ParkingSVGMap', () => ({
  default: ({ onSlotSelect }: any) => (
    <div data-testid="svg-map">
      <button
        type="button"
        data-testid="mock-slot-select"
        onClick={() => onSlotSelect({ id: 'G-A01', isEV: false })}
      >
        Select Slot A01
      </button>
    </div>
  ),
}));

vi.mock('@/components/lot-detail/OutdoorParkingSVGMap', () => ({
  default: ({ onSlotSelect }: any) => (
    <div data-testid="outdoor-map">
      <button
        type="button"
        data-testid="mock-outdoor-select"
        onClick={() => onSlotSelect({ id: 'B-02', isEV: true })}
      >
        Select Slot B02 EV
      </button>
    </div>
  ),
}));

vi.mock('@/three-engine/ParkingCanvas', () => ({
  default: () => <div data-testid="three-canvas" />,
}));

describe('BookingSlotPickerInline', () => {
  it('renders floor selector and 2D/3D mode switch for multi-level lot', () => {
    const handleFloorChange = vi.fn();
    render(
      <BookingSlotPickerInline
        lotId="bai-xe-nguyen-hue"
        lotName="Bãi xe nhiều tầng A"
        floorNumber={0}
        floorName="Tầng G"
        selectedSlotCode=""
        onSelectSlot={vi.fn()}
        onFloorChange={handleFloorChange}
      />
    );

    // Floor tabs
    expect(screen.getByRole('button', { name: 'Tầng G' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tầng 1' })).toBeInTheDocument();

    // Mode switch
    expect(screen.getByRole('button', { name: 'Bản đồ 2D' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mô hình 3D' })).toBeInTheDocument();

    // Click floor 1
    fireEvent.click(screen.getByRole('button', { name: 'Tầng 1' }));
    expect(handleFloorChange).toHaveBeenCalledWith(1, 'Tầng 1');
  });

  it('renders outdoor badge for outdoor lot', () => {
    render(
      <BookingSlotPickerInline
        lotId="lot-outdoor"
        lotName="Bãi xe ngoài trời B"
        floorNumber={0}
        floorName="Ngoài trời"
        selectedSlotCode=""
        onSelectSlot={vi.fn()}
      />
    );

    expect(screen.getByText('Khu ngoài trời')).toBeInTheDocument();
    expect(screen.getByTestId('outdoor-map')).toBeInTheDocument();
  });

  it('switches to 3D canvas when clicking Mô hình 3D', () => {
    render(
      <BookingSlotPickerInline
        lotId="bai-xe-nguyen-hue"
        lotName="Bãi xe nhiều tầng A"
        floorNumber={0}
        floorName="Tầng G"
        selectedSlotCode=""
        onSelectSlot={vi.fn()}
      />
    );

    expect(screen.getByTestId('svg-map')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mô hình 3D' }));
    expect(screen.getByTestId('three-canvas')).toBeInTheDocument();
  });

  it('selects slot and fires onSelectSlot callback', () => {
    const handleSelectSlot = vi.fn();
    render(
      <BookingSlotPickerInline
        lotId="bai-xe-nguyen-hue"
        lotName="Bãi xe nhiều tầng A"
        floorNumber={0}
        floorName="Tầng G"
        selectedSlotCode=""
        onSelectSlot={handleSelectSlot}
      />
    );

    fireEvent.click(screen.getByTestId('mock-slot-select'));
    expect(handleSelectSlot).toHaveBeenCalledWith({
      slotCode: 'A01',
      slotType: 'standard',
      floorNumber: 0,
      floorName: 'Tầng G',
    });
  });
});

