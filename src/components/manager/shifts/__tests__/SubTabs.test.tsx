import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SubTabs } from '../SubTabs';

describe('SubTabs', () => {
  it('renders tabs with optional count badges and handles selection', () => {
    const onChange = vi.fn();
    render(
      <SubTabs<'a' | 'b'>
        label="Nhóm tab"
        value="a"
        onChange={onChange}
        options={[
          { id: 'a', label: 'Mục A', count: 3 },
          { id: 'b', label: 'Mục B', count: 0 },
        ]}
      />,
    );

    expect(screen.getByLabelText('3 đang chờ')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Mục A/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('tab', { name: 'Mục B' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });
});
