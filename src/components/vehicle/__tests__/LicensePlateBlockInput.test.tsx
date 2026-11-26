import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LicensePlateBlockInput } from '../LicensePlateBlockInput';

describe('LicensePlateBlockInput', () => {
  const getInputs = () => ({
    province: screen.getByPlaceholderText('51') as HTMLInputElement,
    series: screen.getByPlaceholderText('F1') as HTMLInputElement,
    numbers: screen.getByPlaceholderText('876.56') as HTMLInputElement,
  });

  it('parses initial value into 3 blocks and syncs when parent value updates', () => {
    const onChange = vi.fn();
    const { rerender } = render(<LicensePlateBlockInput value="51H-123.45" onChange={onChange} />);

    const { province, series, numbers } = getInputs();
    expect(province.value).toBe('51');
    expect(series.value).toBe('H');
    expect(numbers.value).toBe('123.45');
    expect(screen.getByText('Hợp lệ')).toBeInTheDocument();

    rerender(<LicensePlateBlockInput value="66-F1 876.56" onChange={onChange} />);
    expect(province.value).toBe('66');
    expect(series.value).toBe('F1');
    expect(numbers.value).toBe('876.56');
  });

  it('sanitizes input, auto-advances focus, and formats 5-digit numbers', () => {
    const onChange = vi.fn();
    render(<LicensePlateBlockInput value="" onChange={onChange} />);
    const { province, series, numbers } = getInputs();

    fireEvent.focus(province);
    fireEvent.change(province, { target: { value: '5a1b' } });
    expect(province.value).toBe('51');
    expect(document.activeElement).toBe(series);
    expect(onChange).toHaveBeenLastCalledWith('51');

    fireEvent.focus(series);
    fireEvent.change(series, { target: { value: 'f1' } });
    expect(series.value).toBe('F1');
    expect(document.activeElement).toBe(numbers);
    expect(onChange).toHaveBeenLastCalledWith('51-F1');

    fireEvent.focus(numbers);
    fireEvent.change(numbers, { target: { value: '87656' } });
    expect(numbers.value).toBe('876.56');
    expect(onChange).toHaveBeenLastCalledWith('51-F1 876.56');
    expect(screen.getByText('Hợp lệ')).toBeInTheDocument();
  });

  it('routes extra digit typed in completed series block to numbers block', () => {
    const onChange = vi.fn();
    render(<LicensePlateBlockInput value="51-F1" onChange={onChange} />);
    const { series, numbers } = getInputs();

    fireEvent.change(series, { target: { value: 'F19' } });
    expect(numbers.value).toBe('9');
    expect(document.activeElement).toBe(numbers);
    expect(onChange).toHaveBeenLastCalledWith('51-F1 9');
  });

  it('supports keyboard navigation (Enter, -, space, arrows, Backspace)', () => {
    const onChange = vi.fn();
    render(<LicensePlateBlockInput value="51H" onChange={onChange} />);
    const { province, series, numbers } = getInputs();

    fireEvent.keyDown(province, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(series);

    fireEvent.keyDown(series, { key: 'Enter' });
    expect(document.activeElement).toBe(numbers);

    fireEvent.keyDown(numbers, { key: 'Backspace' });
    expect(document.activeElement).toBe(series);

    fireEvent.change(series, { target: { value: '' } });
    fireEvent.keyDown(series, { key: 'Backspace' });
    expect(document.activeElement).toBe(province);

    fireEvent.keyDown(province, { key: '-' });
    expect(document.activeElement).toBe(series);

    fireEvent.keyDown(series, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(numbers);

    fireEvent.keyDown(numbers, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(series);
  });

  it('parses full license plate on paste and shows invalid province error', () => {
    const onChange = vi.fn();
    render(<LicensePlateBlockInput value="" onChange={onChange} />);
    const { province, series, numbers } = getInputs();

    fireEvent.paste(province, { clipboardData: { getData: () => '00H-123.45' } });
    expect(province.value).toBe('00');
    expect(series.value).toBe('H');
    expect(numbers.value).toBe('123.45');
    expect(onChange).toHaveBeenLastCalledWith('00H-123.45');
    expect(screen.getByText(/Mã tỉnh 00 không tồn tại/)).toBeInTheDocument();

    fireEvent.blur(numbers);
    fireEvent.paste(province, { clipboardData: { getData: () => '' } });
    expect(province.value).toBe('00');
  });
});
