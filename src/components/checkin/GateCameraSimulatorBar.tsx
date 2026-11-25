import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Camera, ChevronDown, Shuffle, LogIn, LogOut, AlertTriangle, RefreshCw } from 'lucide-react';
import { BookingReservation } from '@/domain/entities/booking.entity';
import { bookingService, toBooking } from '@/services/api/booking.service';
import { checkinService, SessionHistoryItem } from '@/services/api/checkin.service';
import {
  CameraClarity,
  generateMismatchedPlate,
  generatePlateSnapshotFile,
  generateRandomWalkInPlate,
  normalizeDemoPlate,
} from '@/utils/plateSnapshotGenerator';

export interface GateCameraSimulatorBarProps {
  lotId?: string;
  lotName?: string;
  activePlatesInLot?: string[];
  refreshTrigger?: number;
  isBusyIn?: boolean;
  isBusyOut?: boolean;
  onSimulateCheckInFile: (file: File) => void | Promise<void>;
  onSimulateCheckOutFile: (file: File) => void | Promise<void>;
}

export const GateCameraSimulatorBar: React.FC<GateCameraSimulatorBarProps> = ({
  lotId,
  lotName,
  activePlatesInLot = [],
  refreshTrigger = 0,
  isBusyIn = false,
  isBusyOut = false,
  onSimulateCheckInFile,
  onSimulateCheckOutFile,
}) => {
  const [open, setOpen] = useState(false);
  const [entryPlate, setEntryPlate] = useState(() => generateRandomWalkInPlate(activePlatesInLot));
  const [clarity, setClarity] = useState<CameraClarity>('high');
  const [activeSessions, setActiveSessions] = useState<SessionHistoryItem[]>([]);
  const [pendingBookings, setPendingBookings] = useState<BookingReservation[]>([]);
  const [selectedExitPlate, setSelectedExitPlate] = useState('');
  const [selectedBookingPlate, setSelectedBookingPlate] = useState('');
  const [loadingLists, setLoadingLists] = useState(false);
  const [generatingIn, setGeneratingIn] = useState(false);
  const [generatingOut, setGeneratingOut] = useState(false);

  const loadLotContext = useCallback(async () => {
    if (!lotId) return;
    setLoadingLists(true);
    try {
      const [historyRes, bookingRes] = await Promise.all([
        checkinService.getSessionHistory({ lotId, status: 'Active', page: 1, pageSize: 20 }).catch(() => null),
        bookingService.getStaffReservations(lotId, 1, '').catch(() => null),
      ]);

      if (historyRes?.items) {
        setActiveSessions(historyRes.items);
      }
      if (bookingRes?.items) {
        const mapped = bookingRes.items
          .map((item) => toBooking(item))
          .filter((b) => (b.status === 'confirmed' || b.status === 'active') && b.paymentStatus === 'paid');
        setPendingBookings(mapped);
        if (mapped.length > 0 && !selectedBookingPlate) {
          setSelectedBookingPlate(mapped[0].licensePlate);
        }
      }
    } finally {
      setLoadingLists(false);
    }
  }, [lotId, selectedBookingPlate]);

  useEffect(() => {
    if (open && lotId) {
      void loadLotContext();
    }
  }, [open, lotId, refreshTrigger, loadLotContext]);

  const exitCandidates = useMemo(() => {
    const map = new Map<string, { plate: string; slotCode?: string }>();
    for (const s of activeSessions) {
      const norm = normalizeDemoPlate(s.entryLicensePlate);
      if (norm) map.set(norm, { plate: s.entryLicensePlate, slotCode: s.slotCode });
    }
    for (const p of activePlatesInLot) {
      const norm = normalizeDemoPlate(p);
      if (norm && !map.has(norm)) map.set(norm, { plate: p });
    }
    return Array.from(map.values());
  }, [activeSessions, activePlatesInLot]);

  useEffect(() => {
    if (exitCandidates.length > 0 && !exitCandidates.some((c) => c.plate === selectedExitPlate)) {
      setSelectedExitPlate(exitCandidates[0].plate);
    }
  }, [exitCandidates, selectedExitPlate]);

  const handleTriggerEntrySim = async (overridePlate?: string, overrideSlot?: string) => {
    const plateToUse = normalizeDemoPlate(overridePlate ?? entryPlate);
    if (!plateToUse) return;
    setGeneratingIn(true);
    try {
      const file = await generatePlateSnapshotFile({
        plate: plateToUse,
        lane: 'checkin',
        clarity,
        lotName,
        slotCode: overrideSlot,
      });
      await onSimulateCheckInFile(file);
    } finally {
      setGeneratingIn(false);
    }
  };

  const handleTriggerExitSim = async (mismatch = false) => {
    const basePlate = normalizeDemoPlate(selectedExitPlate);
    if (!basePlate) return;
    const plateToScan = mismatch ? generateMismatchedPlate(basePlate) : basePlate;
    const candidate = exitCandidates.find((c) => normalizeDemoPlate(c.plate) === basePlate);

    setGeneratingOut(true);
    try {
      const file = await generatePlateSnapshotFile({
        plate: plateToScan,
        lane: 'checkout',
        clarity: 'high',
        lotName,
        slotCode: candidate?.slotCode,
      });
      await onSimulateCheckOutFile(file);
    } finally {
      setGeneratingOut(false);
    }
  };

  return (
    <section
      aria-label="Bộ giả lập Camera Xe Vào Ra Demo"
      className="shrink-0 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)]"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="gate-camera-simulator-body"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
      >
        <span className="inline-flex items-center gap-1.5 text-[var(--primary)]">
          <Camera className="size-3.5" aria-hidden="true" />
          Giả lập Camera Xe Vào / Ra (Demo)
        </span>
        <ChevronDown
          className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id="gate-camera-simulator-body"
          className="px-3 pb-3 pt-1.5 border-t border-[var(--border-main)] grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs"
        >
          {/* Left: Entry Gate Simulator */}
          <div className="p-2.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[var(--text-main)] flex items-center gap-1.5">
                <LogIn className="size-3.5 text-emerald-500" />
                Giả lập Cổng Vào (Check-in)
              </span>
              <button
                type="button"
                onClick={() => setEntryPlate(generateRandomWalkInPlate([...activePlatesInLot, ...exitCandidates.map((c) => c.plate)]))}
                className="px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-main)] text-[11px] font-semibold inline-flex items-center gap-1 hover:border-[var(--primary)] cursor-pointer"
              >
                <Shuffle className="size-3" />
                <span>Đổi biển</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                aria-label="Biển số giả lập làn vào"
                value={entryPlate}
                onChange={(e) => setEntryPlate(e.target.value.toUpperCase())}
                placeholder="VD: 51K-882.99"
                className="h-8 px-2 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] font-semibold uppercase text-[var(--text-main)]"
              />
              <select
                aria-label="Độ nét camera giả lập"
                value={clarity}
                onChange={(e) => setClarity(e.target.value as CameraClarity)}
                className="h-8 px-2 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] font-medium text-[var(--text-main)]"
              >
                <option value="high">Rõ nét (96% - Mở barrier)</option>
                <option value="low">Camera mờ (65% - Duyệt tay)</option>
                <option value="unreadable">Không đọc được (0%)</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusyIn || generatingIn || !entryPlate.trim()}
                onClick={() => void handleTriggerEntrySim()}
                className="px-3 py-1.5 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold cursor-pointer disabled:opacity-40"
              >
                {generatingIn ? 'Đang tạo ảnh...' : 'Giả lập Xe Vào Cổng'}
              </button>

              {pendingBookings.length > 0 && (
                <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                  <select
                    aria-label="Chọn vé đặt trước vào cổng"
                    value={selectedBookingPlate}
                    onChange={(e) => setSelectedBookingPlate(e.target.value)}
                    className="flex-1 h-8 px-2 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] text-[11px] font-medium"
                  >
                    {pendingBookings.map((b) => (
                      <option key={b.id} value={b.licensePlate}>
                        {b.bookingCode} · {b.licensePlate} · Ô {b.slotCode}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={isBusyIn || generatingIn || !selectedBookingPlate}
                    onClick={() => {
                      const matched = pendingBookings.find((b) => b.licensePlate === selectedBookingPlate);
                      if (matched) {
                        setEntryPlate(matched.licensePlate);
                        void handleTriggerEntrySim(matched.licensePlate, matched.slotCode);
                      }
                    }}
                    className="px-2.5 h-8 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-40 shrink-0"
                  >
                    Vào theo vé
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right: Exit Gate Simulator */}
          <div className="p-2.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[var(--text-main)] flex items-center gap-1.5">
                <LogOut className="size-3.5 text-sky-500" />
                Giả lập Cổng Ra (Check-out)
              </span>
              <button
                type="button"
                disabled={loadingLists || !lotId}
                onClick={() => void loadLotContext()}
                className="px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-main)] text-[11px] font-semibold inline-flex items-center gap-1 hover:border-[var(--primary)] cursor-pointer disabled:opacity-40"
              >
                <RefreshCw className={`size-3 ${loadingLists ? 'animate-spin' : ''}`} />
                <span>Tải xe trong bãi</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {exitCandidates.length > 0 ? (
                <select
                  aria-label="Chọn xe đang đỗ ra cổng"
                  value={selectedExitPlate}
                  onChange={(e) => setSelectedExitPlate(e.target.value)}
                  className="flex-1 h-8 px-2 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] font-semibold text-[var(--text-main)]"
                >
                  {exitCandidates.map((c) => (
                    <option key={c.plate} value={c.plate}>
                      {c.plate}
                      {c.slotCode ? ` · Ô ${c.slotCode}` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  aria-label="Biển số xe ra cổng"
                  value={selectedExitPlate}
                  onChange={(e) => setSelectedExitPlate(e.target.value.toUpperCase())}
                  placeholder="Chưa có xe active — nhập biển số"
                  className="flex-1 h-8 px-2 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] font-semibold uppercase text-[var(--text-main)]"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusyOut || generatingOut || !selectedExitPlate.trim()}
                onClick={() => void handleTriggerExitSim(false)}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold cursor-pointer disabled:opacity-40"
              >
                {generatingOut ? 'Đang tạo ảnh...' : 'Giả lập Xe Ra Cổng'}
              </button>
              <button
                type="button"
                disabled={isBusyOut || generatingOut || !selectedExitPlate.trim()}
                onClick={() => void handleTriggerExitSim(true)}
                className="px-2.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-amber-500/20 disabled:opacity-40"
              >
                <AlertTriangle className="size-3.5" />
                <span>Giả lập Sai Biển Số</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default GateCameraSimulatorBar;
