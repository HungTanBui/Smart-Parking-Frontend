import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { pageOf, useAvailableHeight, useFitRows } from '../useFitRows';

describe('pagination and fitting rows', () => {
  it('clamps the requested page to the available pages', () => {
    expect(pageOf([1, 2, 3], 9, 2)).toEqual({ items: [3], page: 2, totalPages: 2, totalCount: 3 });
    expect(pageOf([], -1, 2)).toEqual({ items: [], page: 1, totalPages: 1, totalCount: 0 });
  });
  it('measures available rows and height and updates on resize', () => {
    const previous = window.innerHeight;
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 600 });
    function Example() {
      const rows = useFitRows({ fallbackRow: 50, reserve: 100, perRow: 2 });
      const height = useAvailableHeight(100, 240);
      return (
        <>
          <div ref={rows.ref}>Rows: {rows.count}</div>
          <div ref={height.ref}>Height: {height.height}</div>
        </>
      );
    }
    const view = render(<Example />);
    expect(screen.getByText('Rows: 20')).toBeInTheDocument();
    expect(screen.getByText('Height: 500')).toBeInTheDocument();
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 300 });
    fireEvent(window, new Event('resize'));
    expect(screen.getByText('Rows: 8')).toBeInTheDocument();
    expect(screen.getByText('Height: 240')).toBeInTheDocument();
    view.unmount();
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: previous });
  });
});
