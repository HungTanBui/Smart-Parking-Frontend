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

  it('covers remaining series/number routing, cursor-aware ArrowLeft, separator keys, and non-province paste', () => {
    const onChange = vi.fn();
    render(<LicensePlateBlockInput value="5" onChange={onChange} />);
    const { province, series, numbers } = getInputs();

    // Province ArrowRight when length < 2 does not advance; Enter/space advances
    province.focus();
    fireEvent.keyDown(province, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(province);
    fireEvent.keyDown(province, { key: 'a' });
    fireEvent.keyDown(province, { key: 'Enter' });
    expect(document.activeElement).toBe(series);

    fireEvent.focus(province);
    fireEvent.keyDown(province, { key: ' ' });
    expect(document.activeElement).toBe(series);
    fireEvent.blur(province);

    // 2-letter car series ('LD') does not auto-advance until separator or extra digit
    fireEvent.change(province, { target: { value: '29' } });
    fireEvent.change(series, { target: { value: 'LD' } });
    expect(series.value).toBe('LD');

    // ArrowLeft at selectionStart=1 stays in series; at selectionStart=0 moves to province
    series.focus();
    series.setSelectionRange(1, 1);
    fireEvent.keyDown(series, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(series);

    series.setSelectionRange(0, 0);
    fireEvent.keyDown(series, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(province);

    // Series '-' and ' ' advance to numbers, unrelated key stays
    series.focus();
    fireEvent.keyDown(series, { key: 'x' });
    fireEvent.keyDown(series, { key: '-' });
    expect(document.activeElement).toBe(numbers);
    series.focus();
    fireEvent.keyDown(series, { key: ' ' });
    expect(document.activeElement).toBe(numbers);
    fireEvent.blur(series);

    // Pre-fill 4 digits in numbers, then typing digit in 2-char series formats 5-digit numbers
    fireEvent.change(numbers, { target: { value: '1234' } });
    fireEvent.change(series, { target: { value: 'LD9' } });
    expect(numbers.value).toBe('912.34');

    // Numeric 1-char series ('1') + extra digit routes to numbers
    fireEvent.change(series, { target: { value: '' } });
    fireEvent.change(series, { target: { value: '1' } });
    fireEvent.change(series, { target: { value: '18' } });
    expect(numbers.value).toBe('891.23');

    // Numbers ArrowLeft at non-zero selection stays; at 0 moves to series
    numbers.focus();
    numbers.setSelectionRange(2, 2);
    fireEvent.keyDown(numbers, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(numbers);
    fireEvent.keyDown(numbers, { key: 'a' });

    numbers.setSelectionRange(0, 0);
    fireEvent.keyDown(numbers, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(series);

    // Paste with no parseable province is ignored
    fireEvent.paste(province, { clipboardData: { getData: () => '---' } });
    expect(province.value).toBe('29');
  });
});
