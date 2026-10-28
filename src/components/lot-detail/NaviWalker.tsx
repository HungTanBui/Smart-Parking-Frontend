import React, { useEffect, useRef, useState, lazy, Suspense } from 'react';
import type { NaviFacing, NaviState } from '@/components/mascot/navi/Navi';
import { dist, walkFacing, type Pt } from './naviRoute';

// Shared by the lot A and lot B 2D maps: each map only supplies its own route.
const Navi = lazy(() => import('@/components/mascot/navi/Navi'));

/** Dashed guide line drawn inside the map's <svg>; the hidden full path is what Navi walks along. */
export const NaviGuide: React.FC<{ route: Pt[]; slotLength: number; pathRef: React.RefObject<SVGPathElement | null> }> = ({
  route,
  slotLength,
  pathRef,
}) => {
  const toD = (pts: Pt[]) => `M ${pts.map((p) => p.join(' ')).join(' L ')}`;
  // The drawn line stops at the slot edge so it never covers the slot label
  const [from, to] = route.slice(-2);
  const k = Math.max(0, 1 - (slotLength || 5) / 2 / (dist(from, to) || 1));
  const visible: Pt[] = [...route.slice(0, -1), [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]];

  return (
    <g pointerEvents="none">
      <path ref={pathRef} d={toD(route)} fill="none" stroke="none" />
      <path d={toD(visible)} fill="none" stroke="#0284c7" strokeWidth="0.45" strokeDasharray="1.2 0.8" strokeLinecap="round" strokeLinejoin="round" opacity="0.85">
        <animate attributeName="stroke-dashoffset" from="2" to="0" dur="0.6s" repeatCount="indefinite" />
      </path>
    </g>
  );
};

const NAVI_SIZE = 72;
const WALK_SPEED = 12;
const FINGER_DX = NAVI_SIZE * 0.49;
const FINGER_DY = NAVI_SIZE * 0.44;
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

  useEffect(() => {
    const t0 = performance.now();
    let facing: NaviFacing = 'right';
    let arrived = false;
    let raf = 0;
    let started = false;

    const tick = () => {
      if (!started) {
        started = true;
        setPose({ state: 'walk', facing });
      }
      const path = pathRef.current;
      const svg = svgRef.current;
      const box = boxRef.current;
      const ctm = svg?.getScreenCTM();
      if (path && box?.parentElement && ctm) {
        const len = path.getTotalLength();
        const along = Math.min(len, ((performance.now() - t0) / 1000) * WALK_SPEED);
        const p = path.getPointAtLength(along);
        const screen = new DOMPoint(p.x, p.y).matrixTransform(ctm);
        const host = box.parentElement.getBoundingClientRect();
        box.style.transform = `translate(${screen.x - host.left}px, ${screen.y - host.top}px) translate(-50%, -88%)`;
        box.style.visibility = 'visible';

        if (!arrived) {
          const behind = path.getPointAtLength(Math.max(0, along - HEADING_SPAN));
          const ahead = path.getPointAtLength(Math.min(len, along + HEADING_SPAN));
          const from = new DOMPoint(behind.x, behind.y).matrixTransform(ctm);
          const to = new DOMPoint(ahead.x, ahead.y).matrixTransform(ctm);
          const next = walkFacing(to.x - from.x, to.y - from.y);
          if (next && next !== facing) {
            facing = next;
            setPose((s) => ({ ...s, facing }));
          }
        }
        if (!arrived && along >= len) {
          arrived = true;
          setPose({ state: 'point', facing: 'right' });
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [routeKey, svgRef, pathRef]);

  return (
    <div ref={boxRef} className="absolute left-0 top-0 z-10 pointer-events-none" style={{ visibility: 'hidden' }}>
      <div
        style={{
          transform: pose.state === 'point' ? `translate(${-FINGER_DX}px, ${FINGER_DY}px)` : 'none',
          transition: 'transform 0.4s ease-out',
        }}
      >
        <Suspense fallback={<img src="/mascot/pbot_pointing.png" alt="" style={{ width: NAVI_SIZE * 0.8 }} />}>
          <Navi state={pose.state} facing={pose.facing} size={NAVI_SIZE} fidget={false} />
        </Suspense>
      </div>
    </div>
  );
};
