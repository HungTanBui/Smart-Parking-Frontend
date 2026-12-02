import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { VehicleInfoForm } from '../VehicleInfoForm';
import type { RecognitionResult } from '@/services/api/checkin.service';

const baseData = (overrides: Partial<RecognitionResult> = {}): RecognitionResult => ({
  sessionId: 'sess-1',
  licensePlate: '51G-123.45',
  entryLicensePlate: '51G-123.45',
  confidence: 92,
  fullImageUrl: 'blob:full',
  croppedPlateUrl: 'blob:crop',
  checkInDate: '15-05-2026',
  checkInTime: '08:30:00',
  assignedSlot: 'A-01',
  ticketType: 'walk-in',
  checkOutDate: '15-05-2026',
  checkOutTime: '10:30:00',
  totalDuration: '02h 00m',
  estimatedFee: 30000,
  status: 'valid',
  ...overrides,
});

describe('VehicleInfoForm', () => {
  it('renders checkin toolbar buttons, status banners, confidence variants, and field edits', () => {
    const onChange = vi.fn();
    const onReprocess = vi.fn();
    const onSelectNew = vi.fn();
    const onClear = vi.fn();
    const onViewEarly = vi.fn();

    // 1. Empty state
    const { rerender } = render(
      <VehicleInfoForm
        mode="checkin"
        uiState="empty"
        data={baseData({ licensePlate: '', confidence: 0 })}
        onChange={onChange}
        onReprocess={onReprocess}
        onSelectNew={onSelectNew}
        onClear={onClear}
      />
    );
    expect(screen.getByText('Chờ xe...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xử lý/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Xóa/i })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Chọn lại/i }));
    expect(onSelectNew).toHaveBeenCalledTimes(1);

    // Edit plate while empty -> status becomes 'needs_review'
    fireEvent.change(screen.getByLabelText('Biển Số Xe Vào'), { target: { value: '59a-111.22' } });
    expect(onChange).toHaveBeenCalledWith({
      licensePlate: '59A-111.22',
      entryLicensePlate: '59A-111.22',
      status: 'needs_review',
    });

    // 2. Processing state
    rerender(
      <VehicleInfoForm
        mode="checkin"
        uiState="processing"
        data={baseData()}
        onChange={onChange}
      />
    );
    expect(screen.getByText('Đang đọc...')).toBeInTheDocument();

    // 3. Error state
    rerender(
      <VehicleInfoForm
        mode="checkin"
        uiState="error"
        data={baseData({ licensePlate: '', confidence: 0 })}
        onChange={onChange}
      />
    );
    expect(screen.getByText('Lỗi đọc biển')).toBeInTheDocument();
    expect(screen.getByLabelText('Lỗi biển số')).toBeInTheDocument();

    // 4. Parked in other lot (with name and without name)
    rerender(
      <VehicleInfoForm
        mode="checkin"
        uiState="success"
        data={baseData({ isParkedInOtherLot: true, activeLotName: 'Bãi Lê Lợi' })}
        onChange={onChange}
      />
    );
    expect(screen.getByText('Đang ở Bãi Lê Lợi')).toBeInTheDocument();

    rerender(
      <VehicleInfoForm
        mode="checkin"
        uiState="success"
        data={baseData({ isParkedInOtherLot: true, activeLotName: '' })}
        onChange={onChange}
      />
    );
    expect(screen.getByText('Đang ở bãi khác')).toBeInTheDocument();

    // 5. Too early booking (with time+date, time only, and no regex match)
    rerender(
      <VehicleInfoForm
        mode="checkin"
        uiState="success"
        data={baseData({
          ticketType: 'booking',
          bookingMessage: 'Xe chỉ được vào sớm 15 phút, bắt đầu lúc 14:30 20/05/2026',
        })}
        onChange={onChange}
        onViewEarlyBookingDetail={onViewEarly}
      />
    );
    expect(screen.getByText('Chưa đến giờ đã đặt: 14:30 20/05/2026')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'chi tiết' }));
    expect(onViewEarly).toHaveBeenCalledTimes(1);

    rerender(
      <VehicleInfoForm
        mode="checkin"
        uiState="success"
        data={baseData({
          bookingWarningCode: 'TOO_EARLY',
          bookingMessage: 'Lượt đặt bắt đầu lúc 09:15',
        })}
        onChange={onChange}
      />
    );
    expect(screen.getByText('Chưa đến giờ đã đặt: 09:15')).toBeInTheDocument();

    rerender(
      <VehicleInfoForm
        mode="checkin"
        uiState="success"
        data={baseData({
          bookingWarningCode: 'TOO_EARLY',
          bookingMessage: 'Xe vào quá sớm',
        })}
        onChange={onChange}
      />
    );
    expect(screen.getByText('Chưa đến giờ đã đặt')).toBeInTheDocument();

    // 6. Low confidence + confidence 0 manual review vs auto-accepted
    rerender(
      <VehicleInfoForm
        mode="checkin"
        uiState="low_confidence"
        data={baseData({ confidence: 0, autoAccepted: false, status: 'needs_review', ticketType: 'monthly' })}
        onChange={onChange}
      />
    );
    expect(screen.getByText('Cần kiểm tra')).toBeInTheDocument();
    expect(screen.getByText('Cần duyệt tay')).toBeInTheDocument();

    rerender(
      <VehicleInfoForm
        mode="checkin"
        uiState="success"
        isAlreadyInLot
        data={baseData({ confidence: 0, autoAccepted: true, status: 'valid' })}
        onChange={onChange}
      />
    );
    expect(screen.getByText('Đã ở trong bãi')).toBeInTheDocument();
    expect(screen.getByText('Tự động chấp nhận')).toBeInTheDocument();

    // 7. Barrier opened / barrier warning / default Mời Xe Vào + field edits
    rerender(
      <VehicleInfoForm
        mode="checkin"
        uiState="success"
        data={baseData({ barrierOpened: true, barrierMessage: '' })}
        onChange={onChange}
        onReprocess={onReprocess}
        onClear={onClear}
      />
    );
    expect(screen.getByText('Đã mở barrier')).toBeInTheDocument();

    rerender(
      <VehicleInfoForm
        mode="checkin"
        uiState="success"
        data={baseData({ barrierOpened: false, barrierMessage: 'Barrier đang bận' })}
        onChange={onChange}
        onReprocess={onReprocess}
        onClear={onClear}
      />
    );
    expect(screen.getByText('Barrier đang bận')).toBeInTheDocument();

    rerender(
      <VehicleInfoForm
        mode="checkin"
        uiState="success"
        data={baseData({ ticketType: '', reservationId: 'r-1' })}
        onChange={onChange}
        onReprocess={onReprocess}
        onClear={onClear}
      />
    );
    expect(screen.getByText('Mời Xe Vào')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Xử lý/i }));
    expect(onReprocess).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /Xóa/i }));
    expect(onClear).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText('Biển Số Xe Vào'), { target: { value: '   ' } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ status: 'needs_review' }));

    fireEvent.change(screen.getByLabelText('Biển Số Xe Vào'), { target: { value: '30h-999.99' } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ status: 'valid', licensePlate: '30H-999.99' }));

    fireEvent.change(screen.getByLabelText('Ngày vào checkin'), { target: { value: '16-05-2026' } });
    expect(onChange).toHaveBeenCalledWith({ checkInDate: '16-05-2026' });

    fireEvent.change(screen.getByLabelText('Slot checkin'), { target: { value: 'b-05' } });
    expect(onChange).toHaveBeenCalledWith({ assignedSlot: 'B-05' });

    fireEvent.change(screen.getByLabelText('Giờ vào checkin'), { target: { value: '09:00:00' } });
    expect(onChange).toHaveBeenCalledWith({ checkInTime: '09:00:00' });
  });

  it('renders checkout plate comparison states, unresolved ticket type, and date/time edits', () => {
    const onChange = vi.fn();

    // Mismatched plates in checkout
    const { rerender } = render(
      <VehicleInfoForm
        mode="checkout"
        uiState="success"
        data={baseData({
          sessionId: '',
          entryLicensePlate: '51G-123.45',
          licensePlate: '51G-999.99',
          estimatedFee: 0,
        })}
        onChange={onChange}
      />
    );
    expect(screen.getByText('Sai lệch biển số')).toBeInTheDocument();
    expect(screen.getByLabelText('Biển số không khớp')).toBeInTheDocument();

    // Error / missing exit plate in checkout
    rerender(
      <VehicleInfoForm
        mode="checkout"
        uiState="error"
        data={baseData({ licensePlate: '' })}
        onChange={onChange}
      />
    );
    expect(screen.getByLabelText('Lỗi biển số')).toBeInTheDocument();

    // Matched checkout + edit entry/exit plates & checkout dates/times
    rerender(
      <VehicleInfoForm
        mode="checkout"
        uiState="success"
        data={baseData({ ticketType: 'hourly' })}
        onChange={onChange}
      />
    );
    expect(screen.getByText('Mời Xe Ra')).toBeInTheDocument();
    expect(screen.getByLabelText('Khớp biển số')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Biển Số Xe Vào'), { target: { value: '51g-000.01' } });
    expect(onChange).toHaveBeenCalledWith({ entryLicensePlate: '51G-000.01' });

    fireEvent.change(screen.getByLabelText('Biển Số Xe Ra'), { target: { value: '51g-000.01' } });
    expect(onChange).toHaveBeenCalledWith({ licensePlate: '51G-000.01', status: 'valid' });

    fireEvent.change(screen.getByLabelText('Biển Số Xe Ra'), { target: { value: ' ' } });
    expect(onChange).toHaveBeenCalledWith({ licensePlate: ' ', status: 'needs_review' });

    fireEvent.change(screen.getByLabelText('Ngày ra checkout'), { target: { value: '16-05-2026' } });
    expect(onChange).toHaveBeenCalledWith({ checkOutDate: '16-05-2026' });

    fireEvent.change(screen.getByLabelText('Giờ ra checkout'), { target: { value: '11:45:00' } });
    expect(onChange).toHaveBeenCalledWith({ checkOutTime: '11:45:00' });

    // Edit exit plate while checkout is empty
    rerender(
      <VehicleInfoForm
        mode="checkout"
        uiState="empty"
        data={baseData({ licensePlate: '', entryLicensePlate: '' })}
        onChange={onChange}
      />
    );
    fireEvent.change(screen.getByLabelText('Biển Số Xe Ra'), { target: { value: '51k-222.33' } });
    expect(onChange).toHaveBeenCalledWith({ licensePlate: '51K-222.33', status: 'needs_review' });
  });

  it('renders checkout penalty fee line in fee detail popover only when penaltySurchargeVnd > 0', () => {
    const { rerender } = render(
      <VehicleInfoForm
        mode="checkout"
        uiState="success"
        data={baseData({
          estimatedFee: 110000,
          penaltySurchargeVnd: 60000,
          penaltyStartUtc: '2026-10-28T08:30:00Z',
        })}
        onChange={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Chi tiết phí gửi xe' }));
    const penaltyRow = screen.getByTestId('checkout-penalty-surcharge');
    expect(penaltyRow).toHaveTextContent('Phí phạt (×2 từ 15:30)');
    expect(penaltyRow).toHaveTextContent('60.000 ₫');

    rerender(
      <VehicleInfoForm
        mode="checkout"
        uiState="success"
        data={baseData({
          estimatedFee: 30000,
          penaltySurchargeVnd: 0,
          penaltyStartUtc: null,
        })}
        onChange={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Chi tiết phí gửi xe' }));
    expect(screen.queryByTestId('checkout-penalty-surcharge')).not.toBeInTheDocument();
  });
});
