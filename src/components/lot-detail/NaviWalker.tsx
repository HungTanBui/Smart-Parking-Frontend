import React, { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import type { NaviFacing, NaviState } from '@/components/mascot/navi/Navi';
import { dist, naviSizeFor, routeSteps, stepAlong, walkDuration, walkFacing, type Pt } from './naviRoute';

// Shared by every 2D map: each map only supplies its own route.
const loadNavi = () => import('@/components/mascot/navi/Navi');
const Navi = lazy(loadNavi);

// Fetch the 3D chunk while the map page is idle, so the first slot click does not stall on the download.
if (typeof window !== 'undefined') {
  const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1500));
  idle(() => void loadNavi().catch(() => undefined));
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// NaviGuide and NaviWalker are siblings in each map and only share the path ref, so arrival is keyed by that ref.
const arrivedPaths = new WeakSet<object>();
const arrivalListeners = new Set<() => void>();
const setArrived = (key: object, arrived: boolean) => {
  if (arrivedPaths.has(key) === arrived) return;
  if (arrived) arrivedPaths.add(key);
  else arrivedPaths.delete(key);
  arrivalListeners.forEach((l) => l());
};
const subscribeArrival = (l: () => void) => {
  arrivalListeners.add(l);
  return () => {
    arrivalListeners.delete(l);
  };
};

// Casing under the line keeps >= 3:1 contrast on any map background; the dark theme gets a lighter line.
// The light colour stays a presentation attribute (#0284c7 = sky-600) that the maps' tests select on; the class overrides it in dark.
const ROUTE_COLOR = '#0284c7';
const ROUTE_LINE_DARK = 'dark:stroke-sky-400';
const ROUTE_CASING = 'stroke-white dark:stroke-slate-950';
const ARROW_PX = 12;
// Screen pixels per map unit until the svg is measured (lot A at ~800 px wide)
const DEFAULT_PX_PER_UNIT = 8;

/** Guide line drawn inside the map's <svg>; the hidden full path is what Navi walks along. */
export const NaviGuide: React.FC<{
  route: Pt[];
  slotLength: number;
  pathRef: React.RefObject<SVGPathElement | null>;
  /** Slot code read out in the text directions, e.g. "A20". */
  slotLabel?: string;
}> = ({ route, slotLength, pathRef, slotLabel }) => {
  const groupRef = useRef<SVGGElement>(null);
  const markerId = `navi-arrow-${useId().replace(/[^\w-]/g, '')}`;
  const [pxPerUnit, setPxPerUnit] = useState(DEFAULT_PX_PER_UNIT);
  const arrived = useSyncExternalStore(subscribeArrival, () => arrivedPaths.has(pathRef));
  const reduced = prefersReducedMotion();

  // Arrow heads are sized in map units, so measure how many pixels one unit takes on this screen.
  useLayoutEffect(() => {
    const measure = () => {
      const a = groupRef.current?.ownerSVGElement?.getScreenCTM?.()?.a;
      if (a && a > 0) setPxPerUnit(a);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const toD = (pts: Pt[]) => `M ${pts.map((p) => p.join(' ')).join(' L ')}`;
  // The drawn line stops at the slot edge so it never covers the slot label
  const [from, to] = route.slice(-2);
  const k = Math.max(0, 1 - (slotLength || 5) / 2 / (dist(from, to) || 1));
  const visible: Pt[] = [...route.slice(0, -1), [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]];

  // One arrow just after each corner, pointing along the new direction (a marker-mid on the corner itself
  // points along the bisector, i.e. diagonally on a right-angle turn).
  const arrow = ARROW_PX / pxPerUnit;
  const turnArrows = route.slice(1, -2).map((p, i) => {
    const next = route[i + 2];
    const len = dist(p, next) || 1;
    const t = Math.min(arrow * 1.6, len / 2) / len;
    return toD([p, [p[0] + (next[0] - p[0]) * t, p[1] + (next[1] - p[1]) * t]]);
  });

  // Live regions announce changes, not their initial content, so the text is filled in after the region mounts.
  const steps = routeSteps(route, slotLabel).join('. ');
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setAnnouncement(`Navi dẫn đường: ${steps}.`), 150);
    return () => window.clearTimeout(t);
  }, [steps]);

  return (
    <g ref={groupRef} pointerEvents="none" data-testid="navi-guide">
      <defs>
        <marker
          id={markerId}
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerUnits="userSpaceOnUse"
          markerWidth={arrow}
          markerHeight={arrow}
          orient="auto"
          overflow="visible"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill={ROUTE_COLOR} className={`dark:fill-sky-400 ${ROUTE_CASING}`} strokeWidth="1.5" strokeLinejoin="round" />
        </marker>
      </defs>
      <path ref={pathRef} d={toD(route)} fill="none" stroke="none" />
      <path d={toD(visible)} fill="none" className={ROUTE_CASING} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <path
        d={toD(visible)}
        fill="none"
        stroke={ROUTE_COLOR}
        className={ROUTE_LINE_DARK}
        strokeWidth="3"
        strokeDasharray="8 6"
        strokeLinecap="butt"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        markerEnd={`url(#${markerId})`}
        data-testid="navi-route-line"
      >
        {/* Marching dashes only while Navi walks: WCAG 2.2.2 forbids endless motion, and reduced motion means none */}
        {!reduced && !arrived && <animate attributeName="stroke-dashoffset" from="14" to="0" dur="0.8s" repeatCount="indefinite" />}
      </path>
      {turnArrows.map((d) => (
        <path key={d} d={d} fill="none" stroke="none" markerEnd={`url(#${markerId})`} data-testid="navi-turn-arrow" />
      ))}
      {typeof document !== 'undefined' &&
        createPortal(
          <div role="status" aria-live="polite" className="sr-only">
            {announcement}
          </div>,
          document.body,
        )}
    </g>
  );
};

// Heading is measured between points this far behind and ahead of Navi (SVG units), so a corner turns once, not back and forth
const HEADING_SPAN = 1.2;

/**
 * Navi walking the guide path. Rendered outside the <svg> (and outside any CSS zoom wrapper) so it keeps its size;
 * getScreenCTM() maps the path into screen space, CSS transforms of the map included.
 */
export const NaviWalker: React.FC<{
  routeKey: string;
  svgRef: React.RefObject<SVGSVGElement | null>;
  pathRef: React.RefObject<SVGPathElement | null>;
}> = ({ routeKey, svgRef, pathRef }) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const [pose, setPose] = useState<{ state: NaviState; facing: NaviFacing }>({ state: 'walk', facing: 'right' });
  // A new route starts in the walk pose in the same render (not after paint), so Navi never points at the old slot
  const [poseRoute, setPoseRoute] = useState(routeKey);
  if (poseRoute !== routeKey) {
    setPoseRoute(routeKey);
    setPose({ state: 'walk', facing: 'right' });
  }
  // Navi rebuilds its WebGL scene whenever size changes, so the size is known before it first mounts.
  const [size, setSize] = useState<number | null>(null);

  useLayoutEffect(() => {
    const host = boxRef.current?.parentElement;
    if (!host) return;
    const update = () => setSize(naviSizeFor(host.getBoundingClientRect().width));
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // Layout effect: on a new route Navi is hidden before the browser paints, until the first tick places it at the gate.
  useLayoutEffect(() => {
    if (boxRef.current) boxRef.current.style.visibility = 'hidden';
    // The walk plays even under reduced motion (Khôi 12/11): it is short, user-triggered and is the guidance itself
    let facing: NaviFacing = 'right';
    let arrived = false;
    let raf = 0;
    let started = false;
    let along = 0;
    let speed = 0;
    let last = 0;
    let end: DOMPoint | null = null;
    let lastLayout = '';
    setArrived(pathRef, false);

    const place = (x: number, y: number, host: DOMRect, box: HTMLDivElement) => {
      box.style.transform = `translate(${x - host.left}px, ${y - host.top}px) translate(-50%, -88%)`;
      box.style.visibility = 'visible';
    };

    const tick = (now: number) => {
      const path = pathRef.current;
      const ctm = svgRef.current?.getScreenCTM?.();
      const box = boxRef.current;
      const hostEl = box?.parentElement;
      if (path && box && hostEl && ctm) {
        const host = hostEl.getBoundingClientRect();
        if (arrived && end) {
          // Parked: keep following zoom/pan, but only touch the DOM when the map actually moved.
          const layout = `${ctm.a},${ctm.b},${ctm.c},${ctm.d},${ctm.e},${ctm.f},${host.left},${host.top}`;
          if (layout !== lastLayout) {
            lastLayout = layout;
            const screen = end.matrixTransform(ctm);
            place(screen.x, screen.y, host, box);
          }
        } else {
          const len = path.getTotalLength();
          if (!started) {
            // The clock starts on the first frame that can draw, not at mount, so start-up stalls never count as walked distance.
            started = true;
            last = now;
            speed = len / walkDuration(len * Math.abs(ctm.a || 1));
          }
          along = stepAlong(along, now - last, speed, len, Math.abs(ctm.a || 1));
          last = now;
          const p = path.getPointAtLength(along);
          const screen = new DOMPoint(p.x, p.y).matrixTransform(ctm);
          place(screen.x, screen.y, host, box);

          const behind = path.getPointAtLength(Math.max(0, along - HEADING_SPAN));
          const ahead = path.getPointAtLength(Math.min(len, along + HEADING_SPAN));
          const a = new DOMPoint(behind.x, behind.y).matrixTransform(ctm);
          const b = new DOMPoint(ahead.x, ahead.y).matrixTransform(ctm);
          const next = walkFacing(b.x - a.x, b.y - a.y);
          if (next && next !== facing) {
            facing = next;
            setPose((s) => ({ ...s, facing }));
          }
          if (along >= len) {
            arrived = true;
            end = new DOMPoint(p.x, p.y);
            lastLayout = `${ctm.a},${ctm.b},${ctm.c},${ctm.d},${ctm.e},${ctm.f},${host.left},${host.top}`;
            setPose({ state: 'point', facing: 'right' });
            setArrived(pathRef, true);
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      setArrived(pathRef, false);
    };
  }, [routeKey, svgRef, pathRef]);

  const px = size ?? 0;
  return (
    // Decorative: the route is announced as text by NaviGuide's status region.
    <div ref={boxRef} aria-hidden="true" data-testid="navi-walker" className="absolute left-0 top-0 z-10 pointer-events-none" style={{ visibility: 'hidden' }}>
      <div
        style={{
          transform: pose.state === 'point' ? `translate(${-px * 0.49}px, ${px * 0.44}px)` : 'none',
          // Only ease into the pointing offset; snapping back keeps a new walk from sliding in from the old slot
          transition: pose.state === 'point' ? 'transform 0.4s ease-out' : 'none',
        }}
      >
        {size !== null && (
          <Suspense fallback={<img src="/mascot/pbot_pointing.png" alt="" style={{ width: size * 0.8 }} />}>
            <Navi state={pose.state} facing={pose.facing} size={size} fidget={false} placeholder="/mascot/pbot_pointing.png" />
          </Suspense>
        )}
      </div>
    </div>
  );
};
