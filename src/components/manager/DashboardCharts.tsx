import React, { useState } from 'react';
import { formatNumber } from './dashboardData';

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

/** Biểu đồ donut phân bổ chỗ đỗ kèm chú giải tương tác; hỗ trợ chế độ `compact` khi xếp 3 cột trên cùng một hàng. */
export const DonutChart: React.FC<{
  segments: Segment[];
  centerValue: string;
  centerLabel: string;
  surface: string;
  compact?: boolean;
}> = ({
  segments,
  centerValue,
  centerLabel,
  surface,
  compact = false,
}) => {
  const [hover, setHover] = useState<string | null>(null);
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const r = 70;
  const c = 2 * Math.PI * r;
  const visible = segments.filter((s) => s.value > 0);
  const gap = visible.length > 1 ? 2 : 0;
  let offset = 0;
  const active = segments.find((s) => s.key === hover);

  return (
    <div className={compact ? 'flex flex-col items-center gap-3.5' : 'flex flex-col sm:flex-row items-center gap-5'}>
      <div className={compact ? 'relative w-36 h-36 shrink-0' : 'relative w-44 h-44 shrink-0'}>
        <svg viewBox="0 0 180 180" className="w-full h-full -rotate-90" role="img" aria-label={`${centerLabel} ${centerValue}`}>
          <circle cx="90" cy="90" r={r} fill="none" stroke="var(--bg-surface-2)" strokeWidth="20" />
          {total > 0 &&
            visible.map((s) => {
              const len = (s.value / total) * c;
              const dash = Math.max(len - gap, 0.5);
              const el = (
                <circle
                  key={s.key}
                  cx="90"
                  cy="90"
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={hover === s.key ? 24 : 20}
                  strokeDasharray={`${dash} ${c - dash}`}
                  strokeDashoffset={-offset}
                  onMouseEnter={() => setHover(s.key)}
                  onMouseLeave={() => setHover(null)}
                  style={{ transition: 'stroke-width 120ms' }}
                >
                  <title>{`${s.label}: ${formatNumber(s.value)}`}</title>
                </circle>
              );
              offset += len;
              return el;
            })}
          <circle cx="90" cy="90" r="59" fill={surface} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className={`${compact ? 'text-2xl' : 'text-3xl'} font-bold leading-none tabular-nums`}>
            {active ? formatNumber(active.value) : centerValue}
          </span>
          <span className="text-xs text-[var(--text-muted)] mt-1">{active ? active.label : centerLabel}</span>
        </div>
      </div>
      <ul className={`flex-1 w-full ${compact ? 'space-y-1.5 text-xs' : 'space-y-2 text-sm'}`}>
        {segments.map((s) => (
          <li
            key={s.key}
            className={`flex items-center justify-between gap-3 px-2 py-1 rounded-lg ${hover === s.key ? 'bg-[var(--bg-surface-2)]' : ''}`}
            onMouseEnter={() => setHover(s.key)}
            onMouseLeave={() => setHover(null)}
          >
            <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
              <Swatch color={s.color} />
              {s.label}
            </span>
            <span className="font-semibold tabular-nums">
              {formatNumber(s.value)}
              <span className="ml-2 text-xs text-[var(--text-muted)] font-normal">{total > 0 ? Math.round((s.value / total) * 100) : 0}%</span>
            </span>
          </li>
        ))}
      </ul>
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
const YAxis: React.FC<{ max: number }> = ({ max }) => (
  <>
    {[0, 1, 2, 3, 4].map((i) => {
      const v = (max / 4) * i;
      const y = H - PAD.bottom - ((H - PAD.top - PAD.bottom) * i) / 4;
      return (
        <g key={i}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} stroke="var(--border-main)" strokeWidth="1" strokeDasharray={i === 0 ? undefined : '2 4'} />
          <text x={PAD.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill="var(--text-muted)">
            {formatNumber(Math.round(v))}
          </text>
        </g>
      );
    })}
  </>
);

/** Mỗi nhãn trục x cách nhau ít nhất `every` điểm để không chồng chữ. */
const labelEvery = (count: number, maxLabels: number) => Math.max(1, Math.ceil(count / maxLabels));

/** Biểu đồ cột đôi so sánh 2 chuỗi giá trị (ví dụ Lượt vào / Lượt ra theo giờ). */
export const PairedBarChart: React.FC<{ data: PairPoint[]; colors: [string, string]; names: [string, string]; ariaLabel: string }> = ({
  data,
  colors,
  names,
  ariaLabel,
}) => {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...data.map((d) => Math.max(d.a, d.b))));
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const band = plotW / Math.max(data.length, 1);
  const barW = Math.max(2, Math.min(14, (band - 6) / 2));
  const every = labelEvery(data.length, 12);
  const yOf = (v: number) => H - PAD.bottom - (v / max) * plotH;

  const bar = (x: number, v: number, color: string) => {
    const h = (v / max) * plotH;
    if (h <= 0) return null;
    const rr = Math.min(4, barW / 2, h);
    const y = H - PAD.bottom - h;
    // Bo góc 4px ở đầu cột, chân cột vuông trên trục
    return (
      <path
        d={`M${x},${H - PAD.bottom} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + barW - rr} Q${x + barW},${y} ${x + barW},${y + rr} V${H - PAD.bottom} Z`}
        fill={color}
      />
    );
  };

  const point = hover === null ? null : data[hover];

  return (
    <div className="px-2 sm:px-3">
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={ariaLabel}>
          <YAxis max={max} />
          {data.map((d, i) => {
            const cx = PAD.left + band * i + band / 2;
            return (
              <g key={`${d.label}-${i}`} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <rect x={cx - band / 2} y={PAD.top} width={band} height={plotH} fill={hover === i ? 'var(--bg-surface-2)' : 'transparent'} />
                {bar(cx - barW - 1, d.a, colors[0])}
                {bar(cx + 1, d.b, colors[1])}
                {i % every === 0 && (
                  <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--text-muted)">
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

/** Biểu đồ đường đôi theo ngày; tự vẽ điểm tròn cố định khi chỉ có 1 ngày và bảo vệ hover khi rỗng. */
export const PairedLineChart: React.FC<{ data: PairPoint[]; colors: [string, string]; names: [string, string]; ariaLabel: string; surface: string }> = ({
  data,
  colors,
  names,
  ariaLabel,
  surface,
}) => {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...data.map((d) => Math.max(d.a, d.b))));
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const step = data.length > 1 ? plotW / (data.length - 1) : 0;
  const xOf = (i: number) => (data.length > 1 ? PAD.left + step * i : PAD.left + plotW / 2);
  const yOf = (v: number) => H - PAD.bottom - (v / max) * plotH;
  const path = (key: 'a' | 'b') => data.map((d, i) => `${i === 0 ? 'M' : 'L'}${xOf(i)},${yOf(d[key])}`).join(' ');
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
          <YAxis max={max} />
          {hover !== null && data.length > 0 && (
            <line x1={xOf(hover)} x2={xOf(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--text-muted)" strokeWidth="1" strokeDasharray="3 3" />
          )}
          <path d={path('a')} fill="none" stroke={colors[0]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          <path d={path('b')} fill="none" stroke={colors[1]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {data.length === 1 && hover === null && (
            <>
              <circle cx={xOf(0)} cy={yOf(data[0].a)} r="3.5" fill={colors[0]} stroke={surface} strokeWidth="1.5" />
              <circle cx={xOf(0)} cy={yOf(data[0].b)} r="3.5" fill={colors[1]} stroke={surface} strokeWidth="1.5" />
            </>
          )}
          {point && hover !== null && (
            <>
              <circle cx={xOf(hover)} cy={yOf(point.a)} r="4.5" fill={colors[0]} stroke={surface} strokeWidth="2" />
              <circle cx={xOf(hover)} cy={yOf(point.b)} r="4.5" fill={colors[1]} stroke={surface} strokeWidth="2" />
            </>
          )}
          {data.map((d, i) => {
            const isLast = i === data.length - 1;
            const showLabel = isLast || (i % every === 0 && data.length - 1 - i >= Math.ceil(every / 2));
            return showLabel ? (
              <text key={`${d.label}-${i}`} x={xOf(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--text-muted)">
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
