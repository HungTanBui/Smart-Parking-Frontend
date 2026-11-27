import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { BlendedStepperBlock } from '../BlendedStepperBlock';

describe('BlendedStepperBlock', () => {
  it('renders label, formatted value, and up/down buttons', () => {
    render(
      <BlendedStepperBlock
        label="Giờ"
        value="09"
        onIncrement={vi.fn()}
        onDecrement={vi.fn()}
        onChangeRaw={vi.fn()}
        ariaLabel="Giờ"
      />
    );

    expect(screen.getByText('Giờ')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tăng Giờ/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Giảm Giờ/i })).toBeInTheDocument();
    expect(screen.getByLabelText('Giờ')).toHaveValue('09');
  });

  it('calls onIncrement when up button is clicked', () => {
    const handleIncrement = vi.fn();
    render(
      <BlendedStepperBlock
        label="Giờ"
        value="09"
        onIncrement={handleIncrement}
        onDecrement={vi.fn()}
        onChangeRaw={vi.fn()}
        ariaLabel="Giờ"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Tăng Giờ/i }));
    expect(handleIncrement).toHaveBeenCalledTimes(1);
  });

  it('calls onDecrement when down button is clicked and canDecrement is true', () => {
    const handleDecrement = vi.fn();
    render(
      <BlendedStepperBlock
        label="Giờ"
        value="09"
        onIncrement={vi.fn()}
        onDecrement={handleDecrement}
        onChangeRaw={vi.fn()}
        canDecrement={true}
        ariaLabel="Giờ"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Giảm Giờ/i }));
    expect(handleDecrement).toHaveBeenCalledTimes(1);
  });

  it('disables and blocks down button when canDecrement is false', () => {
    const handleDecrement = vi.fn();
    render(
      <BlendedStepperBlock
        label="Giờ"
        value="09"
        onIncrement={vi.fn()}
        onDecrement={handleDecrement}
        onChangeRaw={vi.fn()}
        canDecrement={false}
        ariaLabel="Giờ"
      />
    );

    const downBtn = screen.getByRole('button', { name: /Giảm Giờ/i });
    expect(downBtn).toBeDisabled();
    fireEvent.click(downBtn);
    expect(handleDecrement).not.toHaveBeenCalled();
  });

  it('allows direct typing in input', () => {
    const handleChange = vi.fn();
    render(
      <BlendedStepperBlock
        label="Giờ"
        value="09"
        onIncrement={vi.fn()}
        onDecrement={vi.fn()}
        onChangeRaw={handleChange}
        ariaLabel="Giờ"
      />
    );

    const input = screen.getByLabelText('Giờ');
    fireEvent.change(input, { target: { value: '14' } });
    expect(handleChange).toHaveBeenCalledWith('14');
  });

  it('steps up and down via mouse wheel once threshold is reached and respects canIncrement/canDecrement/disabled', () => {
    const onIncrement = vi.fn();
    const onDecrement = vi.fn();
    const onBlur = vi.fn();

    const { rerender } = render(
      <BlendedStepperBlock
        label="Phút"
        stepNote="15'"
        value="30"
        onIncrement={onIncrement}
        onDecrement={onDecrement}
        onChangeRaw={vi.fn()}
        onBlur={onBlur}
        ariaLabel="Phút"
        className="custom-stepper"
      />
    );

    expect(screen.getByText("(15')")).toBeInTheDocument();
    const input = screen.getByLabelText('Phút');
    const wrapper = input.closest('.custom-stepper')!;

    // Below threshold (|15| < 30): accumulates without firing yet
    fireEvent.wheel(wrapper, { deltaY: -15 });
    expect(onIncrement).not.toHaveBeenCalled();

    // Crosses -30 threshold -> increments
    fireEvent.wheel(wrapper, { deltaY: -20 });
    expect(onIncrement).toHaveBeenCalledTimes(1);

    // Positive delta >= 30 -> decrements
    fireEvent.wheel(wrapper, { deltaY: 35 });
    expect(onDecrement).toHaveBeenCalledTimes(1);

    fireEvent.blur(input);
    expect(onBlur).toHaveBeenCalledTimes(1);

    // When canIncrement=false and canDecrement=false, wheel events do not invoke handlers
    rerender(
      <BlendedStepperBlock
        label="Phút"
        value="30"
        onIncrement={onIncrement}
        onDecrement={onDecrement}
        onChangeRaw={vi.fn()}
        canIncrement={false}
        canDecrement={false}
        ariaLabel="Phút"
        className="custom-stepper"
      />
    );
    expect(screen.getByRole('button', { name: /Tăng Phút/i })).toBeDisabled();
    fireEvent.wheel(wrapper, { deltaY: -40 });
    fireEvent.wheel(wrapper, { deltaY: 40 });
    expect(onIncrement).toHaveBeenCalledTimes(1);
    expect(onDecrement).toHaveBeenCalledTimes(1);

    // When disabled=true, wheel events return early
    rerender(
      <BlendedStepperBlock
        label="Phút"
        value="30"
        onIncrement={onIncrement}
        onDecrement={onDecrement}
        onChangeRaw={vi.fn()}
        disabled={true}
        ariaLabel="Phút"
        className="custom-stepper"
      />
    );
    fireEvent.wheel(wrapper, { deltaY: -40 });
    expect(onIncrement).toHaveBeenCalledTimes(1);
  });
});

