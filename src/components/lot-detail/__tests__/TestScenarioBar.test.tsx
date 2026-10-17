import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TestScenarioBar, ScenarioType } from '../TestScenarioBar';

describe('TestScenarioBar', () => {
  it('should render all scenario buttons and call onScenarioChange when clicked', () => {
    // Arrange
    const currentScenario: ScenarioType = 'default';
    const onScenarioChange = vi.fn();

    // Act
    render(
      <TestScenarioBar
        currentScenario={currentScenario}
        onScenarioChange={onScenarioChange}
      />
    );

    // Assert
    expect(screen.getByText(/TRỰC TIẾP/i)).toBeInTheDocument();
    expect(screen.getByText(/1. Mặc định/i)).toBeInTheDocument();
    expect(screen.getByText(/2. Tầng B1 Đầy/i)).toBeInTheDocument();

    // Act: Click B1 full scenario
    const b1Btn = screen.getByText(/2. Tầng B1 Đầy/i);
    fireEvent.click(b1Btn);

    // Assert
    expect(onScenarioChange).toHaveBeenCalledWith('b1_full');
  });
});
