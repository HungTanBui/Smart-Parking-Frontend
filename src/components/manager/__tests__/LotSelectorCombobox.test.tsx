import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import LotSelectorCombobox, { type LotSelectorOption } from '../LotSelectorCombobox';

const SAMPLE_LOTS: LotSelectorOption[] = [
  { id: 'lot-1', name: 'Bãi Trung Tâm', code: 'LOT-01', address: 'Quận 1', isActive: true },
  { id: 'lot-2', name: 'Bãi Ngoài Trời', code: 'LOT-02', address: 'Bình Thạnh', isActive: true },
  { id: 'lot-3', name: 'Bãi Công Nghệ', code: 'LOT-03', address: 'Thủ Đức', isActive: false },
  { id: 'lot-4', name: 'Bãi Sân Bay', code: 'LOT-04', address: 'Tân Bình', isActive: true },
];

describe('LotSelectorCombobox', () => {
  it('opens dropdown, filters by search when >= 4 lots, and selects option', () => {
    const onChange = vi.fn();
    render(<LotSelectorCombobox lots={SAMPLE_LOTS} value="lot-1" onChange={onChange} />);

    // Synchronized select preserves getByLabelText('Chọn bãi') compatibility
    expect(screen.getByLabelText('Chọn bãi')).toHaveValue('lot-1');

    const trigger = screen.getByRole('button', { name: /Bãi Trung Tâm/i });
    fireEvent.click(trigger);

    const listbox = screen.getByRole('listbox', { name: 'Chọn bãi' });
    expect(listbox).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Tìm tên hoặc địa chỉ/i);
    fireEvent.change(searchInput, { target: { value: 'Thủ Đức' } });

    expect(screen.queryByText('LOT-01')).not.toBeInTheDocument();
    expect(within(listbox).queryByRole('button', { name: /Bãi Trung Tâm/ })).not.toBeInTheDocument();
    const targetOption = within(listbox).getByRole('button', { name: /Bãi Công Nghệ/ });
    fireEvent.click(targetOption);

    expect(onChange).toHaveBeenCalledWith('lot-3');
    expect(screen.queryByRole('listbox', { name: 'Chọn bãi' })).not.toBeInTheDocument();
  });

  it('closes popup on Escape and supports allOptionLabel', () => {
    const onChange = vi.fn();
    render(
      <LotSelectorCombobox
        lots={SAMPLE_LOTS.slice(0, 2)}
        value="all"
        onChange={onChange}
        label="Lọc theo bãi"
        allOptionLabel="Tất cả bãi của tôi"
      />
    );

    const trigger = screen.getByRole('button', { name: /Tất cả bãi của tôi/i });
    fireEvent.click(trigger);
    expect(screen.getByRole('listbox', { name: 'Lọc theo bãi' })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('listbox', { name: 'Lọc theo bãi' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Lọc theo bãi'), { target: { value: 'lot-2' } });
    expect(onChange).toHaveBeenCalledWith('lot-2');
  });

  it('supports keyboard ArrowDown + Enter selection and align="right"', () => {
    const onChange = vi.fn();
    const { container } = render(
      <LotSelectorCombobox lots={SAMPLE_LOTS} value="lot-1" onChange={onChange} align="right" />
    );

    const trigger = screen.getByRole('button', { name: /Bãi Trung Tâm/i });
    fireEvent.click(trigger);

    const popup = container.querySelector('.right-0.left-auto');
    expect(popup).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Tìm tên hoặc địa chỉ/i);
    fireEvent.keyDown(searchInput, { key: 'ArrowDown' });
    fireEvent.keyDown(searchInput, { key: 'Enter' });

    expect(onChange).toHaveBeenCalledWith('lot-2');
    expect(screen.queryByRole('listbox', { name: 'Chọn bãi' })).not.toBeInTheDocument();
  });

  it('handles outside click, Escape on root, ArrowUp/ArrowDown from closed state, inactive lot, and empty search results', () => {
    const onChange = vi.fn();
    render(
      <div>
        <div data-testid="outside">Outside</div>
        <LotSelectorCombobox
          lots={[
            { id: 'lot-inactive', name: 'Bãi Đóng', code: 'INACT-1', isActive: false },
            { id: 'lot-bare', name: 'Bãi Đơn Giản' },
            { id: 'lot-3', name: 'Bãi 3', address: 'Quận 3' },
            { id: 'lot-4', name: 'Bãi 4', code: 'L4', address: 'Quận 4' },
          ]}
          value="lot-inactive"
          onChange={onChange}
          allOptionLabel="Tất cả"
        />
      </div>
    );

    const trigger = screen.getByRole('button', { name: /Bãi Đóng/i });
    expect(trigger).toHaveTextContent('INACT-1 · Ngừng hoạt động');

    // Non-arrow key while closed is ignored
    fireEvent.keyDown(trigger, { key: 'a' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    // ArrowDown while closed opens popup
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    // Escape on root element closes popup and focuses trigger
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    // ArrowUp while closed opens popup too
    fireEvent.keyDown(trigger, { key: 'ArrowUp' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    // Navigate with ArrowUp while open to highlight "Tất cả" (index 0)
    fireEvent.keyDown(trigger, { key: 'ArrowUp' });
    const allBtn = within(screen.getByRole('listbox')).getByRole('button', { name: 'Tất cả' });
    fireEvent.click(allBtn);
    expect(onChange).toHaveBeenCalledWith('all');

    // Reopen via click, inside mousedown keeps open, outside mousedown closes
    fireEvent.click(trigger);
    fireEvent.mouseDown(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    // Toggle open and closed via button click
    fireEvent.click(trigger);
    fireEvent.click(trigger);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('handles unmatched value fallback and empty selectableIds on search with no allOptionLabel', () => {
    const onChange = vi.fn();
    render(<LotSelectorCombobox lots={SAMPLE_LOTS} value="missing-lot" onChange={onChange} />);

    const trigger = screen.getByRole('button', { name: /Chọn bãi đỗ/i });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });

    const searchInput = screen.getByPlaceholderText(/Tìm tên, mã hoặc địa chỉ/i);
    // Search by code match
    fireEvent.change(searchInput, { target: { value: 'LOT-02' } });
    expect(within(screen.getByRole('listbox')).getByRole('button', { name: /Bãi Ngoài Trời/i })).toBeInTheDocument();

    // Search with zero matches -> selectableIds is empty
    fireEvent.change(searchInput, { target: { value: 'zzz-no-match' } });
    expect(screen.getByText('Không tìm thấy bãi đỗ phù hợp.')).toBeInTheDocument();
    fireEvent.keyDown(searchInput, { key: 'ArrowDown' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('supports Enter on trigger when fewer than 4 lots (no search box)', () => {
    const onChange = vi.fn();
    render(<LotSelectorCombobox lots={SAMPLE_LOTS.slice(0, 2)} value="missing" onChange={onChange} />);

    const trigger = screen.getByRole('button', { name: /Chọn bãi đỗ/i });
    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('lot-1');
  });
});
