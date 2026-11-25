import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ExitCodeField, LostTicketDialog, needsExitCode } from '../ExitCodeCheck';

describe('ExitCodeCheck (US-5.5)', () => {
  it('asks a walk-in or a monthly pass car for a code, never a booked car', () => {
    expect(needsExitCode('Vãng lai')).toBe(true);
    expect(needsExitCode('Vé tháng')).toBe(true);
    expect(needsExitCode('Đặt trước')).toBe(false);
    expect(needsExitCode(undefined)).toBe(false);
  });

  it('labels the field by ticket type, hides it for a booked car, and opens the lost-ticket action', () => {
    const onChange = vi.fn();
    const onLostTicket = vi.fn();
    const { rerender, container } = render(<ExitCodeField ticketType="Vãng lai" value="" onChange={onChange} onLostTicket={onLostTicket} />);

    expect(screen.getByLabelText(/Số vé/)).toHaveAttribute('placeholder', '6 ký tự cuối của vé gửi xe (SES-...)');
    fireEvent.change(screen.getByLabelText(/Số vé/), { target: { value: 'a1b2c3' } });
    expect(onChange).toHaveBeenCalledWith('a1b2c3');
    fireEvent.click(screen.getByRole('button', { name: 'Khách mất vé' }));
    expect(onLostTicket).toHaveBeenCalled();

    rerender(<ExitCodeField ticketType="Vé tháng" value="" onChange={onChange} onLostTicket={onLostTicket} />);
    expect(screen.getByLabelText(/Mã vé tháng/)).toHaveAttribute('placeholder', '6 số cuối của mã vé tháng (SUB-...)');

    rerender(<ExitCodeField value="" onChange={onChange} onLostTicket={onLostTicket} />);
    expect(screen.getByLabelText(/Số vé \/ Mã vé tháng/)).toHaveAttribute('placeholder', '6 ký tự cuối của vé gửi xe / mã vé tháng');

    rerender(<ExitCodeField ticketType="Đặt trước" value="" onChange={onChange} onLostTicket={onLostTicket} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lets the car out only with a reason, sent trimmed', () => {
    const onConfirm = vi.fn();
    render(<LostTicketDialog plate="51K-882.99" onConfirm={onConfirm} onClose={vi.fn()} />);
    const confirm = screen.getByRole('button', { name: 'Cho xe ra' });

    expect(screen.getByText('51K-882.99')).toBeInTheDocument();
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: '   ' } });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: '  Đã xem CCCD và cà vẹt  ' } });
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith('Đã xem CCCD và cà vẹt');
  });

  it('triggers in-lane ticket lookup on Enter without rendering a redundant search button, renders spinner/errors, and separates lostTicketDisabled', () => {
    const onLookupTicket = vi.fn();
    const { rerender } = render(
      <ExitCodeField
        value="a1b2c3"
        onChange={vi.fn()}
        onLostTicket={vi.fn()}
        onLookupTicket={onLookupTicket}
        lostTicketDisabled
      />
    );

    expect(screen.queryByRole('button', { name: /Tìm/ })).toBeNull();
    const lostBtn = screen.getByRole('button', { name: 'Khách mất vé' });
    expect(lostBtn).toBeDisabled();

    fireEvent.keyDown(screen.getByLabelText(/Số vé \/ Mã vé tháng/), { key: 'Enter' });
    expect(onLookupTicket).toHaveBeenCalledTimes(1);

    rerender(
      <ExitCodeField
        value="zzzzzz"
        onChange={vi.fn()}
        onLostTicket={vi.fn()}
        onLookupTicket={onLookupTicket}
        lookingUp
        lookupError="Không có xe nào đang gửi với số vé này."
      />
    );
    expect(screen.getByLabelText('Đang tìm xe theo số vé')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Không có xe nào đang gửi với số vé này.');
  });
});
