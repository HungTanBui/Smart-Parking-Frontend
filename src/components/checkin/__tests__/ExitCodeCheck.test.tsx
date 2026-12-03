import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  ExitCodeField,
  LOST_TICKET_MAX_FILE_BYTES,
  LostTicketDialog,
  needsExitCode,
} from '../ExitCodeCheck';

const makeImage = (name: string, size = 1024, type = 'image/jpeg') => {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
};

describe('ExitCodeCheck (US-5.5)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks a walk-in or a monthly pass car for a code, never a booked car', () => {
    expect(needsExitCode('Vãng lai')).toBe(true);
    expect(needsExitCode('Vé tháng')).toBe(true);
    expect(needsExitCode('Đặt trước')).toBe(false);
    expect(needsExitCode(undefined)).toBe(false);
  });

  it('shows the lost-ticket button for walk-ins and hides it for monthly pass and booked cars', () => {
    const onChange = vi.fn();
    const onLostTicket = vi.fn();
    const { rerender, container } = render(
      <ExitCodeField ticketType="Vãng lai" value="" onChange={onChange} onLostTicket={onLostTicket} />
    );

    expect(screen.getByLabelText(/Số vé/)).toHaveAttribute('placeholder', '6 ký tự cuối của vé gửi xe (SES-...)');
    fireEvent.change(screen.getByLabelText(/Số vé/), { target: { value: 'a1b2c3' } });
    expect(onChange).toHaveBeenCalledWith('a1b2c3');
    fireEvent.click(screen.getByRole('button', { name: 'Khách mất vé' }));
    expect(onLostTicket).toHaveBeenCalled();

    rerender(<ExitCodeField ticketType="Vé tháng" value="" onChange={onChange} onLostTicket={onLostTicket} />);
    expect(screen.getByLabelText(/Mã vé tháng/)).toHaveAttribute('placeholder', '6 số cuối của mã vé tháng (SUB-...)');
    expect(screen.queryByRole('button', { name: 'Khách mất vé' })).toBeNull();

    rerender(<ExitCodeField value="" onChange={onChange} onLostTicket={onLostTicket} />);
    expect(screen.getByLabelText(/Số vé \/ Mã vé tháng/)).toHaveAttribute('placeholder', '6 ký tự cuối của vé gửi xe / mã vé tháng');
    expect(screen.getByRole('button', { name: 'Khách mất vé' })).toBeInTheDocument();

    rerender(<ExitCodeField ticketType="Đặt trước" value="" onChange={onChange} onLostTicket={onLostTicket} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('keeps confirm disabled until both a reason and at least one photo are given, then passes them on confirm', () => {
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:cccd-1');
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const onConfirm = vi.fn();
    const { unmount } = render(<LostTicketDialog plate="51K-882.99" onConfirm={onConfirm} onClose={vi.fn()} />);

    const confirm = screen.getByRole('button', { name: 'Cho xe ra' });
    const fileInput = screen.getByLabelText(/Ảnh CCCD \/ cà vẹt/) as HTMLInputElement;

    expect(screen.getByText('Khách mất vé · 51K-882.99')).toBeInTheDocument();
    expect(fileInput).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp');
    expect(fileInput).toHaveAttribute('multiple');
    expect(fileInput).toHaveAttribute('capture', 'environment');
    expect(
      fileInput.compareDocumentPosition(screen.getByLabelText('Lý do')) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: '   ' } });
    expect(confirm).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: '  Đã xem CCCD và cà vẹt  ' } });
    expect(confirm).toBeDisabled();

    const docFile = makeImage('cccd.jpg', 2048, 'image/jpeg');
    fireEvent.change(fileInput, { target: { files: [docFile] } });
    expect(createUrl).toHaveBeenCalledWith(docFile);
    expect(screen.getByAltText('Ảnh giấy tờ cccd.jpg')).toHaveAttribute('src', 'blob:cccd-1');
    expect(confirm).not.toBeDisabled();

    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith('Đã xem CCCD và cà vẹt', [docFile]);

    unmount();
    expect(revokeUrl).toHaveBeenCalledWith('blob:cccd-1');
  });

  it('rejects a 4th file, files over 5 MB, and unsupported file types with Vietnamese error text', () => {
    let urlIndex = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:doc-${++urlIndex}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    render(<LostTicketDialog plate="51K-882.99" onConfirm={vi.fn()} onClose={vi.fn()} />);

    const fileInput = screen.getByLabelText(/Ảnh CCCD \/ cà vẹt/) as HTMLInputElement;

    const oversized = makeImage('big.jpg', LOST_TICKET_MAX_FILE_BYTES + 1, 'image/jpeg');
    fireEvent.change(fileInput, { target: { files: [oversized] } });
    expect(screen.getByRole('alert')).toHaveTextContent('5 MB');
    expect(screen.queryByAltText('Ảnh giấy tờ big.jpg')).toBeNull();

    const pdf = makeImage('scan.pdf', 1024, 'application/pdf');
    fireEvent.change(fileInput, { target: { files: [pdf] } });
    expect(screen.getByRole('alert')).toHaveTextContent('JPEG, PNG hoặc WebP');

    const threeFiles = [
      makeImage('1.jpg', 1024, 'image/jpeg'),
      makeImage('2.png', 1024, 'image/png'),
      makeImage('3.webp', 1024, 'image/webp'),
    ];
    fireEvent.change(fileInput, { target: { files: threeFiles } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getAllByRole('img')).toHaveLength(3);

    const fourth = makeImage('4.jpg', 1024, 'image/jpeg');
    fireEvent.change(fileInput, { target: { files: [fourth] } });
    expect(screen.getByRole('alert')).toHaveTextContent('tối đa 3 ảnh');
    expect(screen.getAllByRole('img')).toHaveLength(3);
  });

  it('revokes object URLs when a photo is removed and when the dialog closes', () => {
    let urlIndex = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:preview-${++urlIndex}`);
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const onClose = vi.fn();

    render(
      <LostTicketDialog
        plate="51K-882.99"
        error="Tải ảnh thất bại."
        onConfirm={vi.fn()}
        onClose={onClose}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Tải ảnh thất bại.');

    const fileInput = screen.getByLabelText(/Ảnh CCCD \/ cà vẹt/) as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [makeImage('front.jpg'), makeImage('back.png', 1024, '')] },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Xóa ảnh front.jpg' }));
    expect(revokeUrl).toHaveBeenCalledWith('blob:preview-1');
    expect(screen.queryByAltText('Ảnh giấy tờ front.jpg')).toBeNull();
    expect(screen.getByAltText('Ảnh giấy tờ back.png')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(revokeUrl).toHaveBeenCalledWith('blob:preview-2');
    expect(onClose).toHaveBeenCalledTimes(1);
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
