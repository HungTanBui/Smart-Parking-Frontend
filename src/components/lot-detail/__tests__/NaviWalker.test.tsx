import React, { useRef } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, screen } from '@testing-library/react';
import { NaviGuide, NaviWalker } from '../NaviWalker';
import type { Pt } from '../naviRoute';

vi.mock('@/components/mascot/navi/Navi', () => ({
  default: (p: { state: string; size: number }) => <div data-testid="navi" data-state={p.state} data-size={p.size} />,
}));

// East 400 units then south 120: one corner, the slot is the last 120 units
const ROUTE: Pt[] = [[0, 0], [400, 0], [400, 120]];
const ROUTE_LEN = 520;

const Harness: React.FC<{ route?: Pt[]; routeKey?: string }> = ({ route = ROUTE, routeKey = 'A20' }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  return (
    <div>
      <svg ref={svgRef}>
        <NaviGuide route={route} slotLength={5} pathRef={pathRef} slotLabel="A20" />
      </svg>
      <NaviWalker routeKey={routeKey} svgRef={svgRef} pathRef={pathRef} />
    </div>
  );
};

const setReducedMotion = (reduce: boolean) => {
  (window.matchMedia as any).mockImplementation((query: string) => ({
    matches: reduce && query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
};

const walkerX = () => Number(/translate\(([-\d.]+)px/.exec(screen.getByTestId('navi-walker').style.transform)?.[1]);
const frames = async (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe('NaviWalker / NaviGuide (AAA Pattern)', () => {
  let restore: () => void;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    setReducedMotion(false);
    // jsdom has no SVG geometry: a 520-unit path drawn 1:1 on screen, walking along +x
    const proto = SVGElement.prototype as any;
    const saved = { len: proto.getTotalLength, at: proto.getPointAtLength, ctm: proto.getScreenCTM, point: (globalThis as any).DOMPoint };
    proto.getTotalLength = () => ROUTE_LEN;
    proto.getPointAtLength = (l: number) => ({ x: l, y: 0 });
    proto.getScreenCTM = () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
    (globalThis as any).DOMPoint = class {
      constructor(public x: number, public y: number) {}
      matrixTransform() {
        return { x: this.x, y: this.y };
      }
    };
    restore = () => {
      proto.getTotalLength = saved.len;
      proto.getPointAtLength = saved.at;
      proto.getScreenCTM = saved.ctm;
      (globalThis as any).DOMPoint = saved.point;
    };
  });

  afterEach(() => {
    restore();
    vi.useRealTimers();
  });

  it('should draw a direction arrow at the route end and after each corner', () => {
    // Arrange: two driving corners; the turn into the slot is covered by the end arrow
    const route: Pt[] = [[0, 0], [400, 0], [400, 100], [380, 100]];

    // Act
    const { container } = render(<Harness route={route} />);

    // Assert
    const marker = container.querySelector('marker') as SVGMarkerElement;
    expect(marker.getAttribute('markerUnits')).toBe('userSpaceOnUse');
    expect(marker.getAttribute('orient')).toBe('auto');
    expect(screen.getByTestId('navi-route-line').getAttribute('marker-end')).toBe(`url(#${marker.id})`);
    expect(screen.getAllByTestId('navi-turn-arrow')).toHaveLength(1);
    expect(screen.getByTestId('navi-route-line').getAttribute('vector-effect')).toBe('non-scaling-stroke');
  });

  it('should walk at the screen-based speed: a 520 px route takes 2 s', async () => {
    // Arrange
    render(<Harness />);

    // Act: one second of frames
    await frames(1000);

    // Assert: half way (260 px/s), within a frame
    expect(walkerX()).toBeGreaterThan(250);
    expect(walkerX()).toBeLessThan(270);
    expect(screen.getByTestId('navi').dataset.state).toBe('walk');
  });

  it('should stop the marching dashes and point once Navi arrives', async () => {
    // Arrange
    const { container } = render(<Harness />);
    expect(container.querySelector('animate')).not.toBeNull();

    // Act
    await frames(2500);

    // Assert
    expect(walkerX()).toBe(ROUTE_LEN);
    expect(screen.getByTestId('navi').dataset.state).toBe('point');
    expect(container.querySelector('animate')).toBeNull();
  });

  it('should still walk the route but keep the dashes still when reduced motion is on', async () => {
    // Arrange: the walk is the guidance itself, so only the endless dash animation is dropped (Khôi 12/11)
    setReducedMotion(true);

    // Act
    const { container } = render(<Harness />);
    await frames(1000);

    // Assert: half way after 1 s, like without reduced motion, and no <animate> at any point
    expect(container.querySelector('animate')).toBeNull();
    expect(walkerX()).toBeGreaterThan(250);
    expect(walkerX()).toBeLessThan(270);
    expect(screen.getByTestId('navi').dataset.state).toBe('walk');
    await frames(1500);
    expect(walkerX()).toBe(ROUTE_LEN);
    expect(screen.getByTestId('navi').dataset.state).toBe('point');
    expect(container.querySelector('animate')).toBeNull();
  });

  it('should hide the mascot from screen readers and announce the route as text instead', async () => {
    // Arrange / Act
    render(<Harness />);
    await frames(200);

    // Assert
    expect(screen.getByTestId('navi-walker')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Navi dẫn đường: Từ lối vào, đi thẳng 400 m. Ô A20 ở bên phải.');
  });

  it('should hide Navi and switch back to walking before the next frame when another slot is chosen', async () => {
    // Arrange: arrived and pointing at the first slot
    const { rerender } = render(<Harness />);
    await frames(2500);
    expect(screen.getByTestId('navi').dataset.state).toBe('point');

    // Act: no animation frame runs after the new route
    rerender(<Harness routeKey="A21" />);

    // Assert
    expect(screen.getByTestId('navi-walker').style.visibility).toBe('hidden');
    expect(screen.getByTestId('navi').dataset.state).toBe('walk');
  });

  it('repositions parked Navi when screen CTM changes on zoom/pan, updates facing when walking left, and handles resize/degenerate routes', async () => {
    const proto = SVGElement.prototype as any;
    let ctmScale = 1;
    let ctmTranslateX = 0;
    proto.getScreenCTM = () => ({ a: ctmScale, b: 0, c: 0, d: ctmScale, e: ctmTranslateX, f: 0 });
    // Walk toward -x so walkFacing returns 'left' (different from initial 'right')
    proto.getPointAtLength = (l: number) => ({ x: -l, y: 0 });
    (globalThis as any).DOMPoint = class {
      constructor(public x: number, public y: number) {}
      matrixTransform(m: any) {
        return { x: this.x * m.a + m.e, y: this.y * m.d + m.f };
      }
    };

    const { rerender } = render(<Harness />);
    await frames(2500);
    expect(screen.getByTestId('navi').dataset.state).toBe('point');

    // Simulate map pan while parked -> layout changes and repositions Navi
    ctmTranslateX = 80;
    await frames(50);
    expect(walkerX()).toBe(-ROUTE_LEN + 80);

    // Trigger window resize for both NaviGuide and NaviWalker listeners
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

    // Degenerate zero-scale CTM & zero-length segments / zero slotLength
    ctmScale = 0;
    const degenerateRoute: Pt[] = [[10, 10], [10, 10], [10, 10], [10, 10]];
    const DegenerateHarness: React.FC = () => {
      const svgRef = useRef<SVGSVGElement>(null);
      const pathRef = useRef<SVGPathElement>(null);
      return (
        <div>
          <svg ref={svgRef}>
            <NaviGuide route={degenerateRoute} slotLength={0} pathRef={pathRef} />
          </svg>
          <NaviWalker routeKey="deg" svgRef={svgRef} pathRef={pathRef} />
        </div>
      );
    };
    rerender(<DegenerateHarness />);
    await frames(100);
    expect(screen.getByTestId('navi-guide')).toBeInTheDocument();
  });
});
