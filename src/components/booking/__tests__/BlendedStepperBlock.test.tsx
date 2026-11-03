import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import React from 'react';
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
});

