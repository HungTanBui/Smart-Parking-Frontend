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
});
