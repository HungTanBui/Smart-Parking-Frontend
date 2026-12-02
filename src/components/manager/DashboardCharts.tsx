import React, { useId, useState } from 'react';
import { formatNumber, formatVnd, formatVndCompact } from './dashboardData';

// Biểu đồ SVG nhỏ cho dashboard chủ bãi (không dùng thư viện). Màu lấy từ CSS tokens của SPACEIN;
// chữ luôn dùng màu chữ của giao diện để đảm bảo độ tương phản ở cả chế độ sáng và tối.

export interface Segment {
  key: string;
  label: string;
  value: number;
  color: string;
}

/** Tính mốc trên "đẹp" cho trục y chia 4 vạch (182 → 0..200, 41 → 0..60, 7 → 0..8). */
const niceMax = (value: number): number => {
  if (value <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(value / 4));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * pow * 4 >= value) ?? 10;
  return step * pow * 4;
};

/** Tooltip nổi khi di chuột trên điểm/cột dữ liệu; tự giới hạn vị trí ngang [12%, 88%] để không tràn khung. */
const Tooltip: React.FC<{ x: number; y: number; children: React.ReactNode }> = ({ x, y, children }) => {
  const safeX = Math.min(88, Math.max(12, x));
  const safeY = Math.max(14, y);
  return (
    <div
      role="tooltip"
      className="absolute z-10 pointer-events-none -translate-x-1/2 -translate-y-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-lg text-xs whitespace-nowrap"
      style={{ left: `${safeX}%`, top: `${safeY}%` }}
    >
      {children}
    </div>
  );
};

/** Ô/vạch màu nhỏ đi kèm chú giải hoặc tooltip. */
const Swatch: React.FC<{ color: string; line?: boolean }> = ({ color, line }) => (
  <span className={`inline-block shrink-0 ${line ? 'w-3 h-0.5' : 'w-2.5 h-2.5 rounded-sm'}`} style={{ backgroundColor: color }} />
);

/** Danh sách chú giải màu sắc cho chuỗi dữ liệu biểu đồ. */
export const Legend: React.FC<{ items: { label: string; color: string; value?: string }[]; line?: boolean }> = ({ items, line }) => (
  <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
    {items.map((i) => (
      <li key={i.label} className="inline-flex items-center gap-1.5">
        <Swatch color={i.color} line={line} />
        <span>{i.label}</span>
        {i.value !== undefined && <strong className="text-[var(--text-main)] font-semibold">{i.value}</strong>}
      </li>
    ))}
  </ul>
);

// ── Vòng tròn tỉ lệ ────────────────────────────────────────────────────

/** Biểu đồ donut phân bổ chỗ đỗ hoặc phương thức thanh toán kèm chú giải tương tác. */
export const DonutChart: React.FC<{
  segments: Segment[];
  centerValue: string;
  centerLabel: string;
  surface: string;
  compact?: boolean;
  valueFormatter?: (value: number) => string;
  hideLegend?: boolean;
  subLabel?: string;
}> = ({
  segments,
  centerValue,
  centerLabel,
  surface,
  compact = false,
  valueFormatter = formatNumber,
  hideLegend = false,
  subLabel,
}) => {
  const [hover, setHover] = useState<string | null>(null);
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const r = 70;
  const c = 2 * Math.PI * r;
  const visible = segments.filter((s) => s.value > 0);
  const gap = visible.length > 1 ? 3 : 0;
  let offset = 0;
  const active = segments.find((s) => s.key === hover);
  const activePercent = active && total > 0 ? Math.round((active.value / total) * 100) : null;

  return (
    <div className={compact ? 'flex flex-col items-center gap-3.5' : 'flex flex-col sm:flex-row items-center gap-5'}>
      <div className={compact ? 'relative w-36 h-36 shrink-0' : 'relative w-44 h-44 shrink-0'}>
        <svg viewBox="0 0 180 180" className="w-full h-full -rotate-90 drop-shadow-xs" role="img" aria-label={`${centerLabel} ${centerValue}`}>
          <circle cx="90" cy="90" r={r} fill="none" stroke="var(--bg-surface-2)" strokeWidth="20" />
          {total > 0 &&
            visible.map((s) => {
              const len = (s.value / total) * c;
              const dash = Math.max(len - gap, 0.5);
              const isHovered = hover === s.key;
              const el = (
                <circle
                  key={s.key}
                  cx="90"
                  cy="90"
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={isHovered ? 24 : 20}
                  strokeLinecap={visible.length > 1 ? 'round' : 'butt'}
                  strokeDasharray={`${dash} ${c - dash}`}
                  strokeDashoffset={-offset}
                  opacity={hover && !isHovered ? 0.45 : 1}
                  onMouseEnter={() => setHover(s.key)}
                  onMouseLeave={() => setHover(null)}
                  style={{ transition: 'stroke-width 150ms ease, opacity 150ms ease', cursor: 'pointer' }}
                >
                  <title>{`${s.label}: ${valueFormatter(s.value)}`}</title>
                </circle>
              );
              offset += len;
              return el;
            })}
          <circle cx="90" cy="90" r="57" fill={surface} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-3 text-center">
          <span className={`${compact ? 'text-2xl' : 'text-3xl'} font-bold leading-none tabular-nums max-w-full truncate`}>
            {active ? valueFormatter(active.value) : centerValue}
          </span>
          <span className="text-xs text-[var(--text-muted)] mt-1 max-w-full truncate">
            {active ? `${active.label}${activePercent !== null ? ` · ${activePercent}%` : ''}` : centerLabel}
          </span>
          {!active && subLabel && (
            <span className="text-[10px] text-[var(--text-dim)] mt-0.5">{subLabel}</span>
          )}
        </div>
      </div>
      {!hideLegend && (
        <ul className={`flex-1 w-full ${compact ? 'space-y-1.5 text-xs' : 'space-y-2 text-sm'}`}>
          {segments.map((s) => (
            <li
              key={s.key}
              className={`flex items-center justify-between gap-3 px-2 py-1 rounded-lg transition-colors ${hover === s.key ? 'bg-[var(--bg-surface-2)]' : ''}`}
              onMouseEnter={() => setHover(s.key)}
              onMouseLeave={() => setHover(null)}
            >
              <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                <Swatch color={s.color} />
                {s.label}
              </span>
              <span className="font-semibold tabular-nums">
                {valueFormatter(s.value)}
                <span className="ml-2 text-xs text-[var(--text-muted)] font-normal">{total > 0 ? Math.round((s.value / total) * 100) : 0}%</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/** Biểu đồ tròn đặc (Pie chart) hiển thị % trực tiếp trên từng phần kèm chú giải ngang bên dưới. */
export const PieChart: React.FC<{
  segments: Segment[];
  surface: string;
  ariaLabel: string;
  valueFormatter?: (value: number) => string;
  hideLegend?: boolean;
}> = ({
  segments,
  surface,
  ariaLabel,
  valueFormatter = formatNumber,
  hideLegend = false,
}) => {
  const [hover, setHover] = useState<string | null>(null);
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const visible = segments.filter((s) => s.value > 0);
  const cx = 110;
  const cy = 110;
  const r = 92;

  const slices = (() => {
    if (total <= 0 || visible.length === 0) return [];
    let angle = -Math.PI / 2;
    return visible.map((s) => {
      const fraction = s.value / total;
      const sweep = fraction * Math.PI * 2;
      const startAngle = angle;
      const endAngle = angle + sweep;
      const midAngle = startAngle + sweep / 2;
      angle = endAngle;
      const x1 = cx + r * Math.cos(startAngle);
      const y1 = cy + r * Math.sin(startAngle);
      const x2 = cx + r * Math.cos(endAngle);
      const y2 = cy + r * Math.sin(endAngle);
      const largeArc = sweep > Math.PI ? 1 : 0;
      const d = `M${cx},${cy} L${x1.toFixed(2)},${y1.toFixed(2)} A${r},${r} 0 ${largeArc} 1 ${x2.toFixed(2)},${y2.toFixed(2)} Z`;
      const pct = Math.round(fraction * 100);
      const labelR = visible.length === 1 ? 0 : r * 0.62;
      const lx = cx + labelR * Math.cos(midAngle);
      const ly = cy + labelR * Math.sin(midAngle);
      return { segment: s, d, pct, lx, ly };
    });
  })();

  const active = hover ? slices.find((item) => item.segment.key === hover) : null;

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative w-48 h-48 shrink-0">
        <svg viewBox="0 0 220 220" className="w-full h-full overflow-visible" role="img" aria-label={ariaLabel}>
          {total <= 0 || slices.length === 0 ? (
            <circle cx={cx} cy={cy} r={r} fill="var(--bg-surface-2)" />
          ) : visible.length === 1 ? (
            <g
              onMouseEnter={() => setHover(visible[0].key)}
              onMouseLeave={() => setHover(null)}
              style={{ cursor: 'pointer' }}
            >
              <circle cx={cx} cy={cy} r={r} fill={visible[0].color} stroke={surface} strokeWidth="2.5" />
              <text
                x={cx}
                y={cy}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize="13"
                fontWeight="700"
                fill="#ffffff"
                style={{ paintOrder: 'stroke', stroke: 'rgba(15, 23, 42, 0.45)', strokeWidth: 3 }}
              >
                100%
              </text>
              <title>{`${visible[0].label}: ${valueFormatter(visible[0].value)} (100%)`}</title>
            </g>
          ) : (
            slices.map(({ segment: s, d, pct, lx, ly }) => {
              const isHovered = hover === s.key;
              return (
                <g
                  key={s.key}
                  onMouseEnter={() => setHover(s.key)}
                  onMouseLeave={() => setHover(null)}
                  style={{
                    transform: isHovered ? 'scale(1.03)' : 'scale(1)',
                    transformOrigin: `${cx}px ${cy}px`,
                    opacity: hover && !isHovered ? 0.55 : 1,
                    transition: 'transform 140ms ease, opacity 140ms ease',
                    cursor: 'pointer',
                  }}
                >
                  <path d={d} fill={s.color} stroke={surface} strokeWidth="2.5" strokeLinejoin="round" />
                  {pct >= 5 && (
                    <text
                      x={lx}
                      y={ly}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="12"
                      fontWeight="700"
                      fill="#ffffff"
                      pointerEvents="none"
                      style={{ paintOrder: 'stroke', stroke: 'rgba(15, 23, 42, 0.48)', strokeWidth: 3 }}
                    >
                      {pct}%
                    </text>
                  )}
                  <title>{`${s.label}: ${valueFormatter(s.value)} (${pct}%)`}</title>
                </g>
              );
            })
          )}
        </svg>
        {active && (
          <div
            role="tooltip"
            className="pointer-events-none absolute left-1/2 -top-1 -translate-x-1/2 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-lg text-[11px] whitespace-nowrap z-10"
          >
            <span className="font-semibold text-[var(--text-main)]">{active.segment.label}:</span>{' '}
            <strong className="text-[var(--primary)] tabular-nums">{valueFormatter(active.segment.value)}</strong>{' '}
            <span className="text-[var(--text-muted)]">({active.pct}%)</span>
          </div>
        )}
      </div>

      {!hideLegend && segments.length > 0 && (
        <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-[var(--text-muted)]">
          {segments.map((s) => (
            <li
              key={s.key}
              className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded transition-colors cursor-pointer ${hover === s.key ? 'bg-[var(--bg-surface-2)] text-[var(--text-main)]' : ''}`}
              onMouseEnter={() => setHover(s.key)}
              onMouseLeave={() => setHover(null)}
            >
              <Swatch color={s.color} />
              <span>{s.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

// ── Cột đôi (vào / ra) ──────────────────────────────────────────────────

export interface PairPoint {
  label: string;
  /** Nhãn đầy đủ trong tooltip (mặc định = label). */
  title?: string;
  a: number;
  b: number;
}

const W = 640;
const H = 220;
const PAD = { top: 12, right: 28, bottom: 26, left: 42 };

/** Trục y chia 4 khoảng đều cùng lưới ngang nét đứt cho biểu đồ cột/đường. */
const YAxis: React.FC<{ max: number; leftPad?: number; formatter?: (v: number) => string }> = ({
  max,
  leftPad = PAD.left,
  formatter = (v) => formatNumber(Math.round(v)),
}) => (
  <>
    {[0, 1, 2, 3, 4].map((i) => {
      const v = (max / 4) * i;
      const y = H - PAD.bottom - ((H - PAD.top - PAD.bottom) * i) / 4;
      return (
        <g key={i}>
          <line
            x1={leftPad}
            x2={W - PAD.right}
            y1={y}
            y2={y}
            stroke="var(--border-main)"
            strokeWidth="1"
            strokeOpacity={i === 0 ? '0.9' : '0.55'}
            strokeDasharray={i === 0 ? undefined : '3 4'}
          />
          <text x={leftPad - 8} y={y + 4} textAnchor="end" fontSize="11" fill="var(--text-muted)">
            {formatter(v)}
          </text>
        </g>
      );
    })}
  </>
);

/** Mỗi nhãn trục x cách nhau ít nhất `every` điểm để không chồng chữ. */
const labelEvery = (count: number, maxLabels: number) => Math.max(1, Math.ceil(count / maxLabels));

/** Đường cong mượt qua danh sách điểm (clamped theo trục y để không bị vọt khỏi vùng vẽ). */
const buildSmoothPath = (pts: { x: number; y: number }[], minY: number, maxY: number): string => {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M${pts[0].x},${pts[0].y}`;
  const clampY = (y: number) => Math.min(maxY, Math.max(minY, y));
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);
    d += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
};

/** Biểu đồ cột đôi so sánh 2 chuỗi giá trị (ví dụ Lượt vào / Lượt ra theo giờ). */
export const PairedBarChart: React.FC<{ data: PairPoint[]; colors: [string, string]; names: [string, string]; ariaLabel: string }> = ({
  data,
  colors,
  names,
  ariaLabel,
}) => {
  const gradId = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...data.map((d) => Math.max(d.a, d.b))));
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const band = plotW / Math.max(data.length, 1);
  const barW = Math.max(2.5, Math.min(14, (band - 6) / 2));
  const every = labelEvery(data.length, 12);
  const yOf = (v: number) => H - PAD.bottom - (v / max) * plotH;

  const bar = (x: number, v: number, fillId: string, isDimmed: boolean) => {
    const h = (v / max) * plotH;
    if (h <= 0) return null;
    const rr = Math.min(4.5, barW / 2, h);
    const y = H - PAD.bottom - h;
    return (
      <path
        d={`M${x},${H - PAD.bottom} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + barW - rr} Q${x + barW},${y} ${x + barW},${y + rr} V${H - PAD.bottom} Z`}
        fill={`url(#${fillId})`}
        opacity={isDimmed ? 0.45 : 1}
        style={{ transition: 'opacity 140ms ease' }}
      />
    );
  };

  const point = hover === null ? null : data[hover];

  return (
    <div className="px-2 sm:px-3">
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={ariaLabel}>
          <defs>
            <linearGradient id={`${gradId}-a`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={colors[0]} stopOpacity="1" />
              <stop offset="100%" stopColor={colors[0]} stopOpacity="0.62" />
            </linearGradient>
            <linearGradient id={`${gradId}-b`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={colors[1]} stopOpacity="1" />
              <stop offset="100%" stopColor={colors[1]} stopOpacity="0.62" />
            </linearGradient>
          </defs>
          <YAxis max={max} />
          {data.map((d, i) => {
            const cx = PAD.left + band * i + band / 2;
            const isDimmed = hover !== null && hover !== i;
            return (
              <g key={`${d.label}-${i}`} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className="cursor-pointer">
                <rect x={cx - band / 2} y={PAD.top} width={band} height={plotH} rx="6" fill={hover === i ? 'var(--bg-surface-2)' : 'transparent'} opacity={hover === i ? 0.75 : 1} />
                {bar(cx - barW - 1, d.a, `${gradId}-a`, isDimmed)}
                {bar(cx + 1, d.b, `${gradId}-b`, isDimmed)}
                {i % every === 0 && (
                  <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill={hover === i ? 'var(--text-main)' : 'var(--text-muted)'} fontWeight={hover === i ? '600' : '400'}>
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {point && hover !== null && (
          <Tooltip x={((PAD.left + band * hover + band / 2) / W) * 100} y={(yOf(Math.max(point.a, point.b)) / H) * 100}>
            <div className="font-semibold mb-0.5">{point.title ?? point.label}</div>
            <div className="flex items-center gap-1.5"><Swatch color={colors[0]} />{names[0]}: <strong>{formatNumber(point.a)}</strong></div>
            <div className="flex items-center gap-1.5"><Swatch color={colors[1]} />{names[1]}: <strong>{formatNumber(point.b)}</strong></div>
          </Tooltip>
        )}
      </div>
    </div>
  );
};

// ── Đường (theo ngày) ──────────────────────────────────────────────────

/** Biểu đồ đường đôi mượt kèm vùng tô gradient theo ngày; tự vẽ điểm tròn cố định khi chỉ có 1 ngày và bảo vệ hover khi rỗng. */
export const PairedLineChart: React.FC<{ data: PairPoint[]; colors: [string, string]; names: [string, string]; ariaLabel: string; surface: string }> = ({
  data,
  colors,
  names,
  ariaLabel,
  surface,
}) => {
  const areaId = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...data.map((d) => Math.max(d.a, d.b))));
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const step = data.length > 1 ? plotW / (data.length - 1) : 0;
  const xOf = (i: number) => (data.length > 1 ? PAD.left + step * i : PAD.left + plotW / 2);
  const yOf = (v: number) => H - PAD.bottom - (v / max) * plotH;
  const ptsA = data.map((d, i) => ({ x: xOf(i), y: yOf(d.a) }));
  const ptsB = data.map((d, i) => ({ x: xOf(i), y: yOf(d.b) }));
  const lineA = buildSmoothPath(ptsA, PAD.top, H - PAD.bottom);
  const lineB = buildSmoothPath(ptsB, PAD.top, H - PAD.bottom);
  const areaPath = (pts: { x: number; y: number }[], lineD: string) =>
    pts.length > 1
      ? `${lineD} L${pts[pts.length - 1].x.toFixed(1)},${H - PAD.bottom} L${pts[0].x.toFixed(1)},${H - PAD.bottom} Z`
      : '';
  const every = labelEvery(data.length, 10);
  const point = hover === null ? null : data[hover];

  return (
    <div className="px-2 sm:px-3">
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto"
          role="img"
          aria-label={ariaLabel}
          onMouseLeave={() => setHover(null)}
          onMouseMove={(e) => {
            if (data.length === 0) return;
            const box = e.currentTarget.getBoundingClientRect();
            if (box.width <= 0) return;
            const x = ((e.clientX - box.left) / box.width) * W;
            const i = step > 0 ? Math.round((x - PAD.left) / step) : 0;
            setHover(Math.min(Math.max(i, 0), data.length - 1));
          }}
        >
          <defs>
            <linearGradient id={`${areaId}-a`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={colors[0]} stopOpacity="0.22" />
              <stop offset="100%" stopColor={colors[0]} stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`${areaId}-b`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={colors[1]} stopOpacity="0.18" />
              <stop offset="100%" stopColor={colors[1]} stopOpacity="0" />
            </linearGradient>
          </defs>
          <YAxis max={max} />
          {hover !== null && data.length > 0 && (
            <line x1={xOf(hover)} x2={xOf(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--text-muted)" strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.7" />
          )}
          {ptsA.length > 1 && <path d={areaPath(ptsA, lineA)} fill={`url(#${areaId}-a)`} />}
          {ptsB.length > 1 && <path d={areaPath(ptsB, lineB)} fill={`url(#${areaId}-b)`} />}
          {lineA && <path d={lineA} fill="none" stroke={colors[0]} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
          {lineB && <path d={lineB} fill="none" stroke={colors[1]} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
          {data.length === 1 && hover === null && (
            <>
              <circle cx={xOf(0)} cy={yOf(data[0].a)} r="3.5" fill={colors[0]} stroke={surface} strokeWidth="1.5" />
              <circle cx={xOf(0)} cy={yOf(data[0].b)} r="3.5" fill={colors[1]} stroke={surface} strokeWidth="1.5" />
            </>
          )}
          {point && hover !== null && (
            <>
              <circle cx={xOf(hover)} cy={yOf(point.a)} r="5" fill={colors[0]} stroke={surface} strokeWidth="2" />
              <circle cx={xOf(hover)} cy={yOf(point.b)} r="5" fill={colors[1]} stroke={surface} strokeWidth="2" />
            </>
          )}
          {data.map((d, i) => {
            const isLast = i === data.length - 1;
            const showLabel = isLast || (i % every === 0 && data.length - 1 - i >= Math.ceil(every / 2));
            return showLabel ? (
              <text key={`${d.label}-${i}`} x={xOf(i)} y={H - 8} textAnchor="middle" fontSize="11" fill={hover === i ? 'var(--text-main)' : 'var(--text-muted)'}>
                {d.label}
              </text>
            ) : null;
          })}
        </svg>
        {point && hover !== null && (
          <Tooltip x={(xOf(hover) / W) * 100} y={(yOf(Math.max(point.a, point.b)) / H) * 100 - 3}>
            <div className="font-semibold mb-0.5">{point.title ?? point.label}</div>
            <div className="flex items-center gap-1.5"><Swatch color={colors[0]} />{names[0]}: <strong>{formatNumber(point.a)}</strong></div>
            <div className="flex items-center gap-1.5"><Swatch color={colors[1]} />{names[1]}: <strong>{formatNumber(point.b)}</strong></div>
          </Tooltip>
        )}
      </div>
    </div>
  );
};

// ── Thanh xếp chồng (theo tầng) ────────────────────────────────────────

/** Thanh phân bổ xếp chồng nhiều phân đoạn theo tỷ lệ (dùng cho bảng theo tầng). */
export const StackedBar: React.FC<{ segments: Segment[]; label: string }> = ({ segments, label }) => {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const visible = segments.filter((s) => s.value > 0);
  return (
    <div className="flex h-3 w-full gap-[2px] rounded-full overflow-hidden bg-[var(--bg-surface-2)]" role="img" aria-label={label}>
      {total > 0 &&
        visible.map((s) => (
          <div key={s.key} style={{ width: `${(s.value / total) * 100}%`, backgroundColor: s.color }} title={`${s.label}: ${formatNumber(s.value)}`} />
        ))}
    </div>
  );
};

/** Thanh tiến độ chuẩn ARIA `role="meter"`; kẹp phần trăm trong [0%, 100%]. */
export const Meter: React.FC<{ value: number; total: number; color: string; label: string }> = ({ value, total, color, label }) => {
  const pct = total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : 0;
  return (
    <div
      className="h-2 w-full rounded-full bg-[var(--bg-surface-2)] overflow-hidden"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={value}
    >
      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
    </div>
  );
};

// ── Xu hướng doanh thu theo ngày ───────────────────────────────────────

export interface RevenuePoint {
  label: string;
  title?: string;
  netRevenue: number;
  refundedAmount: number;
  transactionCount: number;
}

/** Biểu đồ cột kết hợp đường xu hướng doanh thu thuần theo ngày (VND). */
export const RevenueTrendChart: React.FC<{
  data: RevenuePoint[];
  color: string;
  surface: string;
  ariaLabel: string;
}> = ({ data, color, surface, ariaLabel }) => {
  const gradId = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const leftPad = 54;
  const maxVal = Math.max(0, ...data.map((d) => d.netRevenue));
  const max = maxVal <= 0 ? 40_000 : niceMax(maxVal);
  const plotW = W - leftPad - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const band = plotW / Math.max(data.length, 1);
  const barW = Math.max(2, Math.min(26, band * 0.62));
  const every = labelEvery(data.length, 10);
  const yOf = (v: number) => H - PAD.bottom - (v / max) * plotH;
  const pts = data.map((d, i) => ({ x: leftPad + band * i + band / 2, y: yOf(d.netRevenue) }));
  const trendPath = pts.length > 1 ? buildSmoothPath(pts, PAD.top, H - PAD.bottom) : '';
  const active = hover === null ? null : data[hover];

  return (
    <div className="px-1 sm:px-2">
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={ariaLabel}>
          <defs>
            <linearGradient id={`${gradId}-rev`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={color} stopOpacity="0.92" />
              <stop offset="100%" stopColor={color} stopOpacity="0.35" />
            </linearGradient>
          </defs>
          <YAxis max={max} leftPad={leftPad} formatter={formatVndCompact} />
          {data.map((d, i) => {
            const cx = leftPad + band * i + band / 2;
            const h = (d.netRevenue / max) * plotH;
            const y = H - PAD.bottom - h;
            const rr = Math.min(5, barW / 2, h);
            const isDimmed = hover !== null && hover !== i;
            const isLast = i === data.length - 1;
            const showLabel = isLast || (i % every === 0 && data.length - 1 - i >= Math.ceil(every / 2));
            return (
              <g
                key={`${d.label}-${i}`}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                className="cursor-pointer"
              >
                <rect
                  x={cx - band / 2}
                  y={PAD.top}
                  width={band}
                  height={plotH}
                  rx="6"
                  fill={hover === i ? 'var(--bg-surface-2)' : 'transparent'}
                  opacity={hover === i ? 0.65 : 1}
                />
                {h > 0 && (
                  <path
                    d={`M${cx - barW / 2},${H - PAD.bottom} V${y + rr} Q${cx - barW / 2},${y} ${cx - barW / 2 + rr},${y} H${cx + barW / 2 - rr} Q${cx + barW / 2},${y} ${cx + barW / 2},${y + rr} V${H - PAD.bottom} Z`}
                    fill={`url(#${gradId}-rev)`}
                    opacity={isDimmed ? 0.45 : 1}
                    style={{ transition: 'opacity 140ms ease' }}
                  />
                )}
                {showLabel && (
                  <text
                    x={cx}
                    y={H - 8}
                    textAnchor="middle"
                    fontSize="11"
                    fill={hover === i ? 'var(--text-main)' : 'var(--text-muted)'}
                    fontWeight={hover === i ? '600' : '400'}
                  >
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}
          {trendPath && (
            <path
              d={trendPath}
              fill="none"
              stroke={color}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />
          )}
          {data.length === 1 && (
            <circle cx={pts[0].x} cy={pts[0].y} r="4" fill={color} stroke={surface} strokeWidth="2" pointerEvents="none" />
          )}
          {active && hover !== null && (
            <circle cx={pts[hover].x} cy={pts[hover].y} r="5" fill={color} stroke={surface} strokeWidth="2" pointerEvents="none" />
          )}
        </svg>
        {active && hover !== null && (
          <Tooltip x={((leftPad + band * hover + band / 2) / W) * 100} y={(yOf(active.netRevenue) / H) * 100 - 2}>
            <div className="font-semibold mb-0.5">{active.title ?? active.label}</div>
            <div className="flex items-center gap-1.5">
              <Swatch color={color} />
              Doanh thu: <strong>{formatVnd(active.netRevenue)}</strong>
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {formatNumber(active.transactionCount)} giao dịch
              {active.refundedAmount > 0 ? ` · Hoàn ${formatVnd(active.refundedAmount)}` : ''}
            </div>
          </Tooltip>
        )}
      </div>
    </div>
  );
};

// ── Biểu đồ thanh ngang (Cơ cấu loại dịch vụ / So sánh tầng) ───────────

export interface HorizontalBarItem {
  key: string;
  label: string;
  value: number;
  maxValue?: number;
  subLabel?: string;
  color: string;
  badge?: string;
}

/** Biểu đồ thanh ngang gọn nhẹ dùng chuẩn `Meter` để so sánh loại dịch vụ hoặc tải công suất theo tầng/khu. */
export const HorizontalBarChart: React.FC<{
  items: HorizontalBarItem[];
  valueFormatter?: (value: number) => string;
  ariaLabel: string;
  emptyText?: string;
}> = ({ items, valueFormatter = formatNumber, ariaLabel, emptyText = 'Chưa có dữ liệu.' }) => {
  if (items.length === 0) {
    return <p className="text-xs text-[var(--text-muted)] py-4 text-center">{emptyText}</p>;
  }

  const totalValue = items.reduce((sum, item) => sum + Math.max(0, item.value), 0);

  return (
    <ul className="space-y-3" aria-label={ariaLabel}>
      {items.map((item) => {
        const denominator = item.maxValue ?? Math.max(totalValue, 1);
        return (
          <li key={item.key}>
            <div className="flex items-center justify-between gap-2 text-xs mb-1">
              <span className="inline-flex items-center gap-1.5 min-w-0 font-semibold text-[var(--text-main)]">
                <Swatch color={item.color} />
                <span className="truncate">{item.label}</span>
                {item.badge && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25 shrink-0">
                    {item.badge}
                  </span>
                )}
              </span>
              <span className="font-bold tabular-nums shrink-0">
                {valueFormatter(item.value)}
                {item.subLabel ? (
                  <span className="ml-1.5 text-[11px] font-normal text-[var(--text-muted)]">{item.subLabel}</span>
                ) : null}
              </span>
            </div>
            <Meter value={Math.max(0, item.value)} total={denominator} color={item.color} label={`${item.label}: ${valueFormatter(item.value)}`} />
          </li>
        );
      })}
    </ul>
  );
};
