import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowRight, CalendarClock, CalendarDays, Clock3, X } from 'lucide-react';
import { formatLocalDateTime } from '@/services/api/booking.service';

export interface ParkingWindow { start: string; end: string }

const MINUTE = 60_000;

function localValue(date: Date) {
  const { date: day, time } = formatLocalDateTime(date.toISOString());
  return day + 'T' + time;
}

export function initialWindow(): ParkingWindow {
  const start = new Date(Math.ceil(Date.now() / (15 * MINUTE)) * 15 * MINUTE);
  return { start: localValue(start), end: localValue(new Date(+start + 3 * 60 * MINUTE)) };
}

export function rangeError(range: ParkingWindow) {
  const start = Date.parse(range.start);
  const end = Date.parse(range.end);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'Hãy chọn đủ ngày và giờ vào, ra.';
  if (start < Date.now() - MINUTE) return 'Giờ vào đã qua. Hãy chọn lại thời gian.';
  if (end <= start) return 'Giờ ra phải sau giờ vào.';
  if (end - start < 15 * MINUTE) return 'Thời gian đỗ tối thiểu là 15 phút.';
  return '';
}

export function durationLabel(range: ParkingWindow) {
  const minutes = Math.round((Date.parse(range.end) - Date.parse(range.start)) / MINUTE);
  if (!Number.isFinite(minutes) || minutes <= 0) return '';
  const hours = Math.floor(minutes / 60);
  return [hours ? hours + ' giờ' : '', minutes % 60 ? minutes % 60 + ' phút' : ''].filter(Boolean).join(' ');
}

export function timeLabel(value: string) {
  const day = value.slice(0, 10);
  const today = localValue(new Date()).slice(0, 10);
  return (day === today ? 'Hôm nay' : day.slice(8) + '/' + day.slice(5, 7)) + ', ' + value.slice(11);
}

export function lotTimeQuery(range: ParkingWindow) {
  const [startDate, startTime] = range.start.split('T');
  const [endDate, endTime] = range.end.split('T');
  return new URLSearchParams({ startDate, startTime, endDate, endTime }).toString();
}

const timeOptions = Array.from({ length: 96 }, (_, index) => {
  const hours = String(Math.floor(index / 4)).padStart(2, '0');
  const minutes = String(index % 4 * 15).padStart(2, '0');
  return hours + ':' + minutes;
});

function TimeWheel({ label, value, onChange }: { label: string; value: string; onChange: (time: string) => void }) {
  const wheel = useRef<HTMLDivElement>(null);
  const scrollSelection = useRef(-1);
  const [hours, minutes] = value.split(':').map(Number);
  const index = hours * 4 + Math.floor(minutes / 15);

  useEffect(() => {
    const element = wheel.current;
    if (!element || scrollSelection.current === index) return;
    scrollSelection.current = index;
    element.scrollTop = index * (element.firstElementChild?.clientHeight ?? 0);
  }, [index]);

  function select(nextIndex: number) {
    const boundedIndex = Math.max(0, Math.min(timeOptions.length - 1, nextIndex));
    if (boundedIndex !== index) onChange(timeOptions[boundedIndex]);
  }

  function onKeyDown(event: KeyboardEvent) {
    const targets: Record<string, number> = {
      ArrowUp: index - 1, ArrowDown: index + 1, PageUp: index - 4, PageDown: index + 4,
      Home: 0, End: timeOptions.length - 1,
    };
    const target = targets[event.key];
    if (typeof target !== 'number') return;
    event.preventDefault();
    select(target);
  }

  return <div className="time-wheel-frame">
    <div ref={wheel} className="time-wheel" tabIndex={0} role="spinbutton" aria-label={label}
      aria-valuemin={0} aria-valuemax={timeOptions.length - 1} aria-valuenow={index} aria-valuetext={value}
      onKeyDown={onKeyDown} onScroll={({ currentTarget }) => {
        const rowHeight = currentTarget.firstElementChild?.clientHeight ?? 0;
        if (!rowHeight) return;
        const nextIndex = Math.round(currentTarget.scrollTop / rowHeight);
        if (scrollSelection.current === nextIndex) return;
        scrollSelection.current = nextIndex;
        select(nextIndex);
      }}>
      {timeOptions.map((time, optionIndex) =>
        <div key={time} aria-hidden="true" className={optionIndex === index ? 'selected' : undefined}
          onClick={() => select(optionIndex)}>{optionIndex === index ? value : time}</div>
      )}
    </div>
  </div>;
}

export function ParkingTimePicker({ value, onApply, onClose }: {
  value: ParkingWindow; onApply: (value: ParkingWindow) => void; onClose: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const [today] = useState(() => localValue(new Date()).slice(0, 10));
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const error = rangeError(draft);
  return <dialog ref={dialog} className="parking-time-dialog" aria-labelledby="parking-time-title"
    onCancel={onClose} onClick={event => { if (event.target === dialog.current) onClose(); }}>
    <div className="time-sheet">
      <div className="sheet-heading"><CalendarClock /><h2 id="parking-time-title">Thời gian đỗ xe</h2>
        <button type="button" className="home-icon-btn" aria-label="Đóng" onClick={onClose}><X /></button>
      </div>
      <p>Chọn giờ vào và giờ ra để kiểm tra ô trống.</p>
      <div className="time-editors">{(['start', 'end'] as const).map(key => {
        const label = key === 'start' ? 'Giờ vào' : 'Giờ ra';
        const [date, time] = draft[key].split('T');
        return <div className="time-editor" key={key}>
          <div className="time-editor-title"><CalendarDays size={15} />{label}</div>
          <input type="date" aria-label={key === 'start' ? 'Ngày vào' : 'Ngày ra'} value={date} min={today} required
            onChange={event => setDraft({ ...draft, [key]: event.target.value + 'T' + time })} />
          <TimeWheel label={label} value={time}
            onChange={nextTime => setDraft(current => ({ ...current, [key]: current[key].split('T')[0] + 'T' + nextTime }))} />
        </div>;
      })}</div>
      <div className="time-summary" aria-live="polite" data-invalid={!!error}>
        <Clock3 size={16} />{error || 'Thời gian đỗ: ' + durationLabel(draft)}
      </div>
      <button type="button" className="home-primary" disabled={!!error} onClick={() => onApply(draft)}>
        Áp dụng thời gian <ArrowRight size={17} />
      </button>
    </div>
  </dialog>;
}
