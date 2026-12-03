import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { resolveLotLayoutInfo } from '@/utils/lotLayoutKind';
import LotMapViewer from '../LotMapViewer';
import ManagerLotPage from '@/pages/manager/ManagerLotPage';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { useThemeStore } from '@/stores/useThemeStore';
import type { LayoutGridSpot } from '@/domain/entities';

const capturedCanvasProps: Array<Record<string, any>> = [];

vi.mock('@/three-engine/ParkingCanvas', () => ({
  default: (props: any) => {
    capturedCanvasProps.push(props);
    return (
      <div
        data-testid="mock-parking-canvas"
        data-lot-id={props.lotId}
        data-is-outdoor={String(Boolean(props.isOutdoor))}
        data-floor={String(props.floorId ?? '')}
        data-theme={props.theme}
      />
    );
  },
}));

describe('LotMapViewer & Manager Layout Editor Synchronization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedCanvasProps.length = 0;
    useThemeStore.setState({ theme: 'light' });
  });

  it('classifies all 4 lot types accurately including DB GUIDs and Diagonal name containing ngoài trời', () => {
    expect(
      resolveLotLayoutInfo({
        lotId: '99999999-1111-2222-3333-444444444444',
        lotCode: 'lot-diagonal',
        lotName: 'Bãi xe ngoài trời D',
      })
    ).toEqual({ kind: 'diagonal', canonicalLotCode: 'lot-diagonal' });

    expect(
      resolveLotLayoutInfo({
        lotId: '88888888-1111-2222-3333-444444444444',
        lotName: 'Bãi xe ngầm C',
      })
    ).toEqual({ kind: 'underground', canonicalLotCode: 'lot-underground' });

    expect(
      resolveLotLayoutInfo({
        lotId: '77777777-1111-2222-3333-444444444444',
        lotName: 'Bãi xe ngoài trời B',
      })
    ).toEqual({ kind: 'outdoor', canonicalLotCode: 'lot-outdoor' });

    expect(
      resolveLotLayoutInfo({
        lotId: '231528ca-7f0e-4ac2-a882-8a387824c932',
        lotCode: 'bai-xe-nguyen-hue',
        lotName: 'Bãi xe nhiều tầng A',
      })
    ).toEqual({ kind: 'building', canonicalLotCode: 'bai-xe-nguyen-hue' });
  });

  it('renders dedicated 2D maps and canonical 3D canvas props for Diagonal and Underground lots in LotMapViewer', async () => {
    const diagonalGuid = '99999999-1111-2222-3333-444444444444';
    const { container, rerender } = render(
      <LotMapViewer
        viewMode="2d"
        lotId={diagonalGuid}
        lotCode="lot-diagonal"
        lotName="Bãi xe ngoài trời D"
        isEditable={true}
      />
    );

    expect(container.querySelector('svg[aria-label="Sơ đồ 2D bãi đỗ xe ngoài trời D"]')).toBeInTheDocument();

    rerender(
      <LotMapViewer
        viewMode="2d"
        lotId="88888888-1111-2222-3333-444444444444"
        lotCode="lot-underground"
        lotName="Bãi xe ngầm C"
        floorNumber={0}
        isEditable={true}
      />
    );

    expect(screen.getByText('ĐƯỜNG RAMP LÊN MẶT ĐẤT')).toBeInTheDocument();
    expect(screen.getByText(/RAMP XUỐNG TẦNG B2/)).toBeInTheDocument();

    rerender(
      <LotMapViewer
        viewMode="3d"
        lotId={diagonalGuid}
        lotCode="lot-diagonal"
        lotName="Bãi xe ngoài trời D"
        theme="light"
      />
    );

    const canvas = await screen.findByTestId('mock-parking-canvas');
    expect(canvas).toHaveAttribute('data-lot-id', 'lot-diagonal');
    expect(canvas).toHaveAttribute('data-is-outdoor', 'false');
    expect(canvas).toHaveAttribute('data-theme', 'light');
  });

  it('renders Diagonal 2D map (144 slots) and switches to canonical 3D with active theme inside LotLayoutEditorPage', async () => {
    const diagonalGuid = '44444444-1111-2222-3333-444444444444';
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue({
      items: [
        {
          id: diagonalGuid,
          code: 'lot-diagonal',
          name: 'Bãi xe ngoài trời D',
          address: '1 Võ Văn Ngân, Thủ Đức',
          latitude: 10.85,
          longitude: 106.77,
          status: 'Open',
          isActive: true,
          totalFloors: 1,
          totalCapacity: 144,
          slots: { total: 144, available: 144, occupied: 0, reserved: 0, maintenance: 0 },
          updatedAt: new Date().toISOString(),
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
      totalPages: 1,
    } as any);
    vi.spyOn(ParkingLotService, 'getFloors').mockResolvedValue([]);
    vi.spyOn(ParkingLotService, 'getLotById').mockResolvedValue(null as any);
    vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue([]);

    const { container } = render(
      <MemoryRouter initialEntries={[`/manager/lots?lotId=${diagonalGuid}`]}>
        <Toaster />
        <ManagerLotPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(container.querySelector('svg[aria-label="Sơ đồ 2D bãi đỗ xe ngoài trời D"]')).toBeInTheDocument();
      expect(container.querySelectorAll('svg[aria-label="Sơ đồ 2D bãi đỗ xe ngoài trời D"] [data-slot-id]')).toHaveLength(144);
    });
    expect(container.querySelector('#architectural-2d-svg')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^3D$/i }));
    const canvas = await screen.findByTestId('mock-parking-canvas');
    expect(canvas).toHaveAttribute('data-lot-id', 'lot-diagonal');
    expect(canvas).toHaveAttribute('data-theme', 'light');
  });

  it('renders Underground 2D map (Tầng B1) instead of Building A overlay inside LotLayoutEditorPage', async () => {
    const undergroundGuid = '33333333-1111-2222-3333-444444444444';
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue({
      items: [
        {
          id: undergroundGuid,
          code: 'lot-underground',
          name: 'Bãi xe ngầm C',
          address: '12 Lê Duẩn, Quận 1',
          latitude: 10.78,
          longitude: 106.7,
          status: 'Open',
          isActive: true,
          totalFloors: 2,
          totalCapacity: 272,
          slots: { total: 272, available: 272, occupied: 0, reserved: 0, maintenance: 0 },
          updatedAt: new Date().toISOString(),
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
      totalPages: 1,
    } as any);
    vi.spyOn(ParkingLotService, 'getFloors').mockResolvedValue([
      { id: 'f-b1', floorNumber: 0, name: 'Tầng B1', totalSlots: 136 },
      { id: 'f-b2', floorNumber: 1, name: 'Tầng B2', totalSlots: 136 },
    ] as any);
    vi.spyOn(ParkingLotService, 'getLotById').mockResolvedValue(null as any);
    vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue([]);

    const { container } = render(
      <MemoryRouter initialEntries={[`/manager/lots?lotId=${undergroundGuid}`]}>
        <Toaster />
        <ManagerLotPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('ĐƯỜNG RAMP LÊN MẶT ĐẤT')).toBeInTheDocument();
      expect(screen.getByText(/RAMP XUỐNG TẦNG B2/)).toBeInTheDocument();
    });
    expect(container.querySelector('#architectural-2d-svg')).not.toBeInTheDocument();
  });

  it.each([
    {
      label: 'Building Lot A',
      lotId: '231528ca-7f0e-4ac2-a882-8a387824c932',
      lotCode: 'bai-xe-nguyen-hue',
      lotName: 'Bãi xe nhiều tầng A',
      zoomInLabel: '125%',
    },
    {
      label: 'Outdoor Lot B',
      lotId: 'lot-outdoor',
      lotCode: 'lot-outdoor',
      lotName: 'Bãi xe ngoài trời B',
      zoomInLabel: '125%',
    },
    {
      label: 'Underground Lot C',
      lotId: 'lot-underground',
      lotCode: 'lot-underground',
      lotName: 'Bãi xe ngầm C',
      zoomInLabel: '125%',
    },
    {
      label: 'Diagonal Lot D',
      lotId: 'lot-diagonal',
      lotCode: 'lot-diagonal',
      lotName: 'Bãi xe ngoài trời D',
      zoomInLabel: '125%',
    },
  ])(
    'zooms only the 2D view model on wheel and prevents parent page scroll for $label',
    ({ lotId, lotCode, lotName, zoomInLabel }) => {
      const addListenerSpy = vi.spyOn(HTMLElement.prototype, 'addEventListener');
      try {
        const parentWheelSpy = vi.fn();
        render(
          <div data-testid="outer-page-wrapper">
            <LotMapViewer
              viewMode="2d"
              lotId={lotId}
              lotCode={lotCode}
              lotName={lotName}
              floorNumber={0}
            />
          </div>
        );

        const outerWrapper = screen.getByTestId('outer-page-wrapper');
        outerWrapper.addEventListener('wheel', parentWheelSpy);

        const nonPassiveWheelCalls = addListenerSpy.mock.calls.filter(
          ([type, , options]) =>
            type === 'wheel' &&
            typeof options === 'object' &&
            options !== null &&
            (options as AddEventListenerOptions).passive === false
        );
        expect(nonPassiveWheelCalls.length).toBeGreaterThan(0);

        const svgEl = outerWrapper.querySelector('svg');
        expect(svgEl).toBeTruthy();
        expect(screen.getByText('100%')).toBeInTheDocument();

        const wheelUp = new WheelEvent('wheel', {
          deltaY: -120,
          cancelable: true,
          bubbles: true,
        });
        act(() => {
          svgEl!.dispatchEvent(wheelUp);
        });
        expect(wheelUp.defaultPrevented).toBe(true);
        expect(parentWheelSpy).not.toHaveBeenCalled();
        expect(screen.getByText(zoomInLabel)).toBeInTheDocument();

        const horizontalWheel = new WheelEvent('wheel', {
          deltaX: 80,
          deltaY: 0,
          cancelable: true,
          bubbles: true,
        });
        act(() => {
          svgEl!.dispatchEvent(horizontalWheel);
        });
        expect(horizontalWheel.defaultPrevented).toBe(true);
        expect(screen.getByText(zoomInLabel)).toBeInTheDocument();

        const wheelDown = new WheelEvent('wheel', {
          deltaY: 120,
          cancelable: true,
          bubbles: true,
        });
        act(() => {
          svgEl!.dispatchEvent(wheelDown);
        });
        expect(wheelDown.defaultPrevented).toBe(true);
        expect(parentWheelSpy).not.toHaveBeenCalled();
        expect(screen.getByText('100%')).toBeInTheDocument();

        // Further zoom-out at 100% remains clamped at 100%
        const extraWheelDown = new WheelEvent('wheel', {
          deltaY: 120,
          cancelable: true,
          bubbles: true,
        });
        act(() => {
          svgEl!.dispatchEvent(extraWheelDown);
        });
        expect(extraWheelDown.defaultPrevented).toBe(true);
        expect(screen.getByText('100%')).toBeInTheDocument();

        const outsideWheel = new WheelEvent('wheel', {
          deltaY: 120,
          cancelable: true,
          bubbles: true,
        });
        act(() => {
          outerWrapper.dispatchEvent(outsideWheel);
        });
        expect(outsideWheel.defaultPrevented).toBe(false);
        expect(parentWheelSpy).toHaveBeenCalledTimes(1);
      } finally {
        addListenerSpy.mockRestore();
      }
    }
  );

  it.each([
    {
      label: 'Building Lot A',
      lotId: '231528ca-7f0e-4ac2-a882-8a387824c932',
      lotCode: 'bai-xe-nguyen-hue',
      lotName: 'Bãi xe nhiều tầng A',
      apiSlotCode: 'G-A01',
      domSlotId: 'A01',
      shapeTag: 'rect',
    },
    {
      label: 'Outdoor Lot B',
      lotId: 'lot-outdoor',
      lotCode: 'lot-outdoor',
      lotName: 'Bãi xe ngoài trời B',
      apiSlotCode: 'A01',
      domSlotId: 'A01',
      shapeTag: 'rect',
    },
    {
      label: 'Underground Lot C',
      lotId: 'lot-underground',
      lotCode: 'lot-underground',
      lotName: 'Bãi xe ngầm C',
      apiSlotCode: 'B1-A01',
      domSlotId: 'A01',
      shapeTag: 'rect',
    },
    {
      label: 'Diagonal Lot D',
      lotId: 'lot-diagonal',
      lotCode: 'lot-diagonal',
      lotName: 'Bãi xe ngoài trời D',
      apiSlotCode: 'D01',
      domSlotId: 'D01',
      shapeTag: 'polygon',
    },
  ])(
    'renders deactivated slots on user view with grey stripes, a visible label, and no booking action for $label',
    async ({ lotId, lotCode, lotName, apiSlotCode, domSlotId, shapeTag }) => {
      vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue([
        { slotCode: apiSlotCode, status: 4, currentPlateNumber: null } as any,
      ]);

      const onSlotSelect = vi.fn();
      const { container, rerender } = render(
        <LotMapViewer
          viewMode="2d"
          lotId={lotId}
          lotCode={lotCode}
          lotName={lotName}
          floorNumber={0}
          isEditable={false}
          onSlotSelect={onSlotSelect}
        />
      );

      let ghostSlot: Element | null = null;
      await waitFor(() => {
        ghostSlot = container.querySelector(`[data-slot-id="${domSlotId}"][data-slot-status="unavailable"]`);
        expect(ghostSlot).not.toBeNull();
      });

      expect(ghostSlot!).not.toHaveAttribute('aria-hidden');
      expect(ghostSlot!).not.toHaveAttribute('role', 'button');
      expect(ghostSlot!).not.toHaveAttribute('tabindex');
      expect(ghostSlot!.querySelector('text')).toBeInTheDocument();
      expect(ghostSlot!.querySelector('title')).toBeInTheDocument();

      const shape = ghostSlot!.querySelector(shapeTag);
      expect(shape).not.toBeNull();
      expect(shape).toHaveAttribute('fill', expect.stringMatching(/^url\(#.*-unavailable\)$/));
      expect(shape).toHaveAttribute('fill-opacity', '1');
      expect(shape).toHaveAttribute('stroke', '#94a3b8');
      expect(shape).toHaveAttribute('stroke-dasharray', '0.6 0.6');

      fireEvent.click(ghostSlot!);
      fireEvent.keyDown(ghostSlot!, { key: 'Enter' });
      expect(onSlotSelect).not.toHaveBeenCalled();

      // Manager edit mode still renders number, background, and allows selection
      const adminSpot: LayoutGridSpot = {
        id: 'spot-1',
        code: apiSlotCode,
        zoneCode: 'A',
        type: 'car',
        lotState: 'unavailable',
        lotStatus: 'free',
        status: 'unavailable',
        positionX: 0,
        positionY: 0,
        positionZ: 0,
        rotationY: 0,
        row: 1,
        col: 1,
        orientation: 'vertical',
      };
      rerender(
        <LotMapViewer
          viewMode="2d"
          lotId={lotId}
          lotCode={lotCode}
          lotName={lotName}
          floorNumber={0}
          spots={[adminSpot]}
          isEditable={true}
          onSlotSelect={onSlotSelect}
        />
      );

      const editableSlot = container.querySelector(`[data-slot-id="${domSlotId}"]`);
      expect(editableSlot).not.toBeNull();
      expect(editableSlot!.querySelector('text')).not.toBeNull();
      const editableShape = editableSlot!.querySelector(shapeTag);
      expect(editableShape).not.toHaveAttribute('fill', 'none');

      fireEvent.click(editableSlot!);
      expect(onSlotSelect).toHaveBeenCalledTimes(1);
    }
  );

  it('pans zoomed 2D maps smoothly via direct transform, suppresses SVG hit-testing via data-panning, and cleans up on window mouseup', () => {
    const { container } = render(
      <LotMapViewer
        viewMode="2d"
        lotId="lot-diagonal"
        lotCode="lot-diagonal"
        lotName="Bãi xe ngoài trời D"
        floorNumber={0}
      />
    );

    const zoomInBtn = screen.getByRole('button', { name: 'Phóng to bản đồ' });
    fireEvent.click(zoomInBtn);

    const mapContainer = container.querySelector('.overscroll-contain') as HTMLElement;
    const transformWrapper = container.querySelector('svg[role="group"]')?.parentElement as HTMLElement;
    expect(mapContainer).not.toBeNull();
    expect(transformWrapper).not.toBeNull();
    expect(mapContainer.style.cursor).toBe('grab');

    fireEvent.mouseDown(mapContainer, { button: 0, clientX: 100, clientY: 100 });
    fireEvent.mouseMove(mapContainer, { clientX: 140, clientY: 160 });

    expect(transformWrapper.style.transform).toBe('translate(40px, 60px) scale(1.25)');
    expect(transformWrapper.style.transition).toBe('none');
    expect(transformWrapper).toHaveAttribute('data-panning', 'true');

    fireEvent(window, new MouseEvent('mouseup'));

    expect(transformWrapper).not.toHaveAttribute('data-panning');
    expect(transformWrapper.style.transform).toBe('translate(40px, 60px) scale(1.25)');
  });

  it('forwards 3D/sky onSlotSelect with resolved kind, handles empty className, null floorNumber, and lotId fallback', async () => {
    const onSlotSelect = vi.fn();
    const { rerender } = render(
      <LotMapViewer
        viewMode="sky"
        lotId="custom-lot-id"
        lotCode={null}
        lotName={null}
        floorNumber={null}
        className=""
        onSlotSelect={onSlotSelect}
      />
    );

    await screen.findByTestId('mock-parking-canvas');
    const latestCanvas = capturedCanvasProps[capturedCanvasProps.length - 1];
    expect(latestCanvas.lotId).toBe('custom-lot-id');
    latestCanvas.onSlotSelect({ id: 'A01' });
    expect(onSlotSelect).toHaveBeenCalledWith({ id: 'A01' }, 'building');

    // Null floorNumber in 2D mode for underground, outdoor, and building + empty className
    rerender(
      <LotMapViewer
        viewMode="2d"
        lotId="lot-underground"
        lotName="Bãi xe ngầm C"
        floorNumber={null}
        className=""
        onSlotSelect={onSlotSelect}
      />
    );
    expect(screen.getByText('ĐƯỜNG RAMP LÊN MẶT ĐẤT')).toBeInTheDocument();

    rerender(
      <LotMapViewer
        viewMode="2d"
        lotId="custom-building"
        floorNumber={null}
        className=""
        onSlotSelect={onSlotSelect}
      />
    );
    expect(screen.getByText('100%')).toBeInTheDocument();
  });

  it('normalizes negative underground floorNumber to 0-based index and shows 3D error card with Quay lại 2D fallback', async () => {
    const on3DError = vi.fn();
    const { rerender } = render(
      <LotMapViewer
        viewMode="3d"
        lotId="lot-underground"
        lotName="Bãi xe ngầm C"
        floorNumber={-2}
        on3DError={on3DError}
      />
    );

    const canvas = await screen.findByTestId('mock-parking-canvas');
    expect(canvas).toHaveAttribute('data-floor', '1');

    act(() => {
      capturedCanvasProps[capturedCanvasProps.length - 1].onLoadError('Trình duyệt đã mất ngữ cảnh WebGL.');
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('Trình duyệt đã mất ngữ cảnh WebGL.');
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại 2D' }));
    expect(on3DError).toHaveBeenCalledTimes(1);

    // Switching floor clears the 3D error card
    rerender(
      <LotMapViewer
        viewMode="3d"
        lotId="lot-underground"
        lotName="Bãi xe ngầm C"
        floorNumber={-1}
        on3DError={on3DError}
      />
    );
    const resetCanvas = await screen.findByTestId('mock-parking-canvas');
    expect(resetCanvas).toHaveAttribute('data-floor', '0');
  });

  it('supports Shift+drag box selection, Ctrl/Cmd+click, Escape clear, and preserves selection across 2D/3D', async () => {
    const onSlotSelect = vi.fn();
    const onBoxSelect = vi.fn();
    const onSelectionClear = vi.fn();
    const spots: LayoutGridSpot[] = [
      { id: 's1', code: 'A01', zoneCode: 'A', type: 'car', lotState: 'available', lotStatus: 'free', status: 'available', row: 1, col: 1, orientation: 'vertical' },
      { id: 's2', code: 'A02', zoneCode: 'A', type: 'ev', lotState: 'available', lotStatus: 'free', status: 'available', row: 1, col: 2, orientation: 'vertical' },
    ];

    const { container, rerender } = render(
      <LotMapViewer
        viewMode="2d"
        lotId="lot-diagonal"
        lotCode="lot-diagonal"
        lotName="Bãi xe ngoài trời D"
        spots={spots}
        batchSelectedSpotIds={['s1']}
        isEditable={true}
        onSlotSelect={onSlotSelect}
        onBoxSelect={onBoxSelect}
        onSelectionClear={onSelectionClear}
      />
    );

    const wrapper = container.firstElementChild as HTMLElement;
    wrapper.setPointerCapture = vi.fn();
    wrapper.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 400, right: 400, bottom: 400, x: 0, y: 0, toJSON: () => {} });
    const a01 = container.querySelector('[data-slot-id="A01"]') as HTMLElement;
    const a02 = container.querySelector('[data-slot-id="A02"]') as HTMLElement;
    a01.getBoundingClientRect = () => ({ left: 10, top: 10, width: 20, height: 20, right: 30, bottom: 30, x: 10, y: 10, toJSON: () => {} });
    a02.getBoundingClientRect = () => ({ left: 40, top: 10, width: 20, height: 20, right: 60, bottom: 30, x: 40, y: 10, toJSON: () => {} });

    fireEvent.pointerDown(wrapper, { button: 0, shiftKey: true, clientX: 0, clientY: 0, pointerId: 1 });
    fireEvent.pointerMove(wrapper, { clientX: 80, clientY: 80 });
    fireEvent.pointerUp(wrapper, { clientX: 80, clientY: 80 });
    expect(onBoxSelect).toHaveBeenCalledTimes(1);
    const boxed = onBoxSelect.mock.calls[0][0] as Set<string>;
    expect(boxed.has('A01')).toBe(true);
    expect(boxed.has('A02')).toBe(true);

    // Ctrl/Cmd + click passes additive = true
    fireEvent.click(a02, { ctrlKey: true });
    expect(onSlotSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: 's2' }), 'diagonal', true);

    // Escape triggers onSelectionClear
    fireEvent.keyDown(wrapper, { key: 'Escape' });
    expect(onSelectionClear).toHaveBeenCalledTimes(1);

    // Switching to 3D preserves selectedSlotCodes
    rerender(
      <LotMapViewer
        viewMode="3d"
        lotId="lot-diagonal"
        lotCode="lot-diagonal"
        lotName="Bãi xe ngoài trời D"
        spots={spots}
        batchSelectedSpotIds={['s1', 's2']}
        isEditable={true}
        onSlotSelect={onSlotSelect}
        onBoxSelect={onBoxSelect}
        onSelectionClear={onSelectionClear}
      />
    );
    await screen.findByTestId('mock-parking-canvas');
    expect(capturedCanvasProps[capturedCanvasProps.length - 1].selectedSlotCodes).toEqual(['A01', 'A02']);
  });

  it('shows Nhiều giá trị, pre-save busy slot notice, partial failure recovery, and floor-switch unsaved confirmation in ManagerLotPage', async () => {
    const lotGuid = '55555555-1111-2222-3333-444444444444';
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue({
      items: [
        {
          id: lotGuid,
          code: 'lot-diagonal',
          name: 'Bãi xe ngoài trời D',
          address: '1 Võ Văn Ngân',
          latitude: 10.85,
          longitude: 106.77,
          status: 'Open',
          isActive: true,
          totalFloors: 2,
          totalCapacity: 2,
          slots: { total: 2, available: 1, occupied: 1, reserved: 0, maintenance: 0 },
          updatedAt: new Date().toISOString(),
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
      totalPages: 1,
    } as any);
    vi.spyOn(ParkingLotService, 'getFloors').mockResolvedValue([
      { id: 'f1', floorNumber: 0, name: 'Tầng G', totalSlots: 2 },
      { id: 'f2', floorNumber: 1, name: 'Tầng 1', totalSlots: 2 },
    ] as any);
    vi.spyOn(ParkingLotService, 'getLotById').mockResolvedValue(null as any);
    vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue([
      { id: 'slot-1', slotCode: 'A01', status: 4, slotType: 'Standard', zoneCode: 'A', floorId: 'f1' } as any,
      { id: 'slot-2', slotCode: 'A02', status: 2, slotType: 'EV', zoneCode: 'A', floorId: 'f1', currentPlateNumber: '51A-111.11' } as any,
    ]);
    vi.spyOn(ParkingLotService, 'updateSelectedSlots').mockRejectedValueOnce(new Error('Batch failed'));
    vi.spyOn(ParkingLotService, 'updateSlot')
      .mockResolvedValueOnce({} as any)
      .mockRejectedValueOnce(new Error('Ô đang bận'));
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);

    render(
      <MemoryRouter initialEntries={[`/manager/lots?lotId=${lotGuid}`]}>
        <Toaster />
        <ManagerLotPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Đã chọn 1 ô')).toBeInTheDocument();
    });

    // Select unavailable Standard spot A01, then add occupied EV spot A02 using Ctrl/Cmd+click
    const a01El = await waitFor(() => {
      const el = document.querySelector('[data-slot-id="A01"]');
      expect(el).not.toBeNull();
      return el!;
    });
    const a02El = document.querySelector('[data-slot-id="A02"]')!;
    fireEvent.click(a01El);
    fireEvent.click(a02El, { ctrlKey: true });
    expect(screen.getByText('Đã chọn 2 ô')).toBeInTheDocument();

    // Mixed vehicle type and operational state show Nhiều giá trị
    expect(screen.getAllByText('Nhiều giá trị').length).toBeGreaterThanOrEqual(2);

    // Change batch state to Vô hiệu -> shows occupied A02 Safety Switch preview
    expect(screen.queryByRole('button', { name: 'Bảo trì' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Vô hiệu' }));
    expect(screen.getByTestId('batch-ineligible-preview')).toHaveTextContent('A02');

    // Switching floor while unsaved asks for confirmation and stays on Tầng G when cancelled
    fireEvent.click(screen.getByRole('button', { name: 'Tầng 1' }));
    expect(confirmSpy).toHaveBeenCalled();
    expect(screen.getByText('Đã chọn 2 ô')).toBeInTheDocument();

    // Clear state change, test vehicle-type partial save failure keeping failed A02 selected
    fireEvent.click(screen.getByRole('button', { name: 'Vô hiệu' })); // toggles back to keep
    fireEvent.click(screen.getByRole('button', { name: /Xe điện có trạm sạc/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => {
      expect(screen.getByTestId('batch-failed-slots')).toHaveTextContent('A02');
      expect(screen.getByText('Đã chọn 1 ô')).toBeInTheDocument();
    });

    confirmSpy.mockRestore();
  });

  it('immediately displays the Safety Switch notice and target state when clicking a slot armed on the server', async () => {
    const lotGuid = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue({
      items: [
        {
          id: lotGuid,
          code: 'lot-diagonal',
          name: 'Bãi xe ngoài trời D',
          address: '1 Võ Văn Ngân',
          latitude: 10.85,
          longitude: 106.77,
          status: 'Open',
          isActive: true,
          totalFloors: 1,
          totalCapacity: 2,
          slots: { total: 2, available: 1, occupied: 1, reserved: 0, maintenance: 0 },
          updatedAt: new Date().toISOString(),
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
      totalPages: 1,
    } as any);
    vi.spyOn(ParkingLotService, 'getFloors').mockResolvedValue([
      { id: 'f1', floorNumber: 0, name: 'Tầng G', totalSlots: 2 },
    ] as any);
    vi.spyOn(ParkingLotService, 'getLotById').mockResolvedValue(null as any);
    vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue([
      { id: 'slot-1', slotCode: 'A01', status: 'Available', slotType: 'Standard', zoneCode: 'A', floorId: 'f1' } as any,
      {
        id: 'slot-2',
        slotCode: 'A02',
        status: 'Reserved',
        pendingStatus: 'Maintenance',
        slotType: 'Standard',
        zoneCode: 'A',
        floorId: 'f1',
      } as any,
    ]);
    const batchSpy = vi.spyOn(ParkingLotService, 'updateSelectedSlots').mockResolvedValue({
      updatedCount: 1,
      safetySwitchArmedCount: 0,
    });

    render(
      <MemoryRouter initialEntries={[`/manager/lots?lotId=${lotGuid}`]}>
        <Toaster />
        <ManagerLotPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Chi tiết vị trí')).toBeInTheDocument();
    });

    const a02 = await waitFor(() => {
      const el = document.querySelector('[data-slot-id="A02"]');
      expect(el).not.toBeNull();
      return el!;
    });
    fireEvent.click(a02);

    // Banner and target status header badge appear right away without clicking Vô hiệu first
    expect(screen.getByText('Khóa an toàn → Vô hiệu')).toBeInTheDocument();
    expect(screen.getByText(/Khóa an toàn đang kích hoạt \(Safety Switch\)/i)).toBeInTheDocument();
    expect(screen.getByText(/tự động chuyển sang/i)).toBeInTheDocument();

    // Disarming with Hủy chờ and saving calls batch endpoint with status Available to keep reservation intact
    fireEvent.click(screen.getByRole('button', { name: 'Hủy chờ' }));
    fireEvent.click(screen.getByRole('button', { name: /Lưu Cập Nhật Ô Đỗ/i }));

    await waitFor(() => {
      expect(batchSpy).toHaveBeenCalledWith(lotGuid, {
        slotIds: ['slot-2'],
        status: 'Available',
      });
    });
  });
});
