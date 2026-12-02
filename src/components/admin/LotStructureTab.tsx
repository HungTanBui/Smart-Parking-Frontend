import React, { useState } from 'react';
import { ArrowUpDown, ListPlus, Plus } from 'lucide-react';
import { toast } from 'sonner';
import {
  SLOT_STATUS_COLORS,
  SLOT_STATUS_LABELS,
  SLOT_TYPE_LABELS,
  floorLabel,
  type LotFloor,
  type LotSlot,
  type LotZone,
  type SlotStatusName,
} from '@/domain/entities/parking-lot-management.entity';
import { parkingLotAdminService } from '@/services/api/parking-lot.service';
import { Card, ConfirmDialog, IconButton, Notice, PrimaryButton, SecondaryButton, Spinner } from './AdminUi';
import { toApiErrorInfo, useApiQuery } from './adminHelpers';
import { BulkSlotsModal, FloorFormModal, SlotFormModal, ZoneFormModal } from './StructureModals';
import PenaltyAreaWarningBanner from './PenaltyAreaWarningBanner';

type Dialog =
  | { kind: 'floor'; floor: LotFloor | null }
  | { kind: 'zone'; zone: LotZone | null }
  | { kind: 'bulk' }
  | { kind: 'slot'; slot: LotSlot }
  | { kind: 'deleteFloor'; floor: LotFloor }
  | { kind: 'deleteZone'; zone: LotZone }
  | { kind: 'deleteSlot'; slot: LotSlot }
  | null;

const SLOT_STATUSES = Object.keys(SLOT_STATUS_LABELS) as SlotStatusName[];

const fetchFloors = (lotId: string) => parkingLotAdminService.getFloors(lotId);
const fetchZones = (lotId: string, floorId: string) => parkingLotAdminService.getZones(lotId, floorId);
const fetchZoneSlots = (lotId: string, zoneId: string) => parkingLotAdminService.getZoneSlots(lotId, zoneId);

interface LotStructureTabProps {
  lotId: string;
  canManage: boolean;
  /** Penalty slot count from the BE: 0 shows the red warning, undefined shows nothing. */
  penaltySlotCount?: number | null;
  /** Gọi sau mỗi thay đổi để trang cha tải lại thống kê / tổng chỗ. */
  onChanged: () => void;
}

/** Tab "Tầng / Khu / Ô đỗ": chọn tầng → khu → xem/sửa ô. Xóa là xóa mềm (backend giữ lịch sử). */
export const LotStructureTab: React.FC<LotStructureTabProps> = ({
  lotId,
  canManage,
  penaltySlotCount,
  onChanged,
}) => {
  const [reloadCount, setReloadCount] = useState(0);
  const [selectedFloorId, setSelectedFloorId] = useState<string | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  

  const floors = useApiQuery([lotId], fetchFloors, reloadCount, 'Không tải được danh sách tầng.');

  const floorList = floors.data ?? [];
  const floor = floorList.find((f) => f.id === selectedFloorId) ?? floorList[0] ?? null;

  const floorId = floor?.id ?? null;
  const zones = useApiQuery(floorId ? [lotId, floorId] : null, fetchZones, reloadCount, 'Không tải được danh sách khu.');

  const zoneList = floor ? (zones.data ?? []).filter((z) => z.floorId === floor.id) : [];
  const zone = zoneList.find((z) => z.id === selectedZoneId) ?? zoneList[0] ?? null;

  const zoneId = zone?.id ?? null;
  const slots = useApiQuery(zoneId ? [lotId, zoneId] : null, fetchZoneSlots, reloadCount, 'Không tải được danh sách ô.');
  const slotList = zone ? (slots.data ?? []).filter((s) => s.zoneId === zone.id) : [];

  const closeDialog = () => {
    setDialog(null);
    setConfirmError(null);
  };

  const done = (text: string) => {
    closeDialog();
    toast.success(text);
    setReloadCount((c) => c + 1);
    onChanged();
  };

  const confirmDelete = async (action: () => Promise<void>, text: string) => {
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      await action();
      done(text);
    } catch (error) {
      setConfirmError(toApiErrorInfo(error, 'Không xóa được.').message);
      // Trạng thái ô có thể đã đổi từ nơi khác (vd ô vừa có xe): tải lại để hiển thị đúng
      setReloadCount((c) => c + 1);
    } finally {
      setConfirmBusy(false);
    }
  };

  if (floors.loading && !floors.data) return <Spinner />;

  return (
    <div className="slot-status-palette flex flex-col gap-4">
      <PenaltyAreaWarningBanner penaltySlotCount={penaltySlotCount} />
      {floors.error && <Notice type="error" text={floors.error} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Tầng */}
        <Card className="lg:col-span-3 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold">Tầng ({floorList.length})</h3>
            {canManage && (
              <SecondaryButton onClick={() => setDialog({ kind: 'floor', floor: null })}>
                <Plus className="size-[18px]" aria-hidden="true" />Thêm tầng
              </SecondaryButton>
            )}
          </div>
          {floorList.length === 0 && <p className="text-sm text-[var(--text-muted)]">Bãi chưa có tầng nào.</p>}
          <ul className="flex flex-col gap-2" aria-label="Danh sách tầng">
            {floorList.map((f) => (
              <li key={f.id}>
                <div
                  className={`w-full p-3 rounded-xl border flex items-center justify-between gap-2 ${
                    floor?.id === f.id ? 'border-[var(--primary)] bg-[var(--primary-soft)]' : 'border-[var(--border-main)] hover:bg-[var(--bg-surface-2)]'
                  }`}
                >
                  <button
                    type="button"
                    className="flex-1 text-left cursor-pointer"
                    onClick={() => {
                      setSelectedFloorId(f.id);
                      setSelectedZoneId(null);
                    }}
                  >
                    <div className="font-semibold text-sm">{f.name}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {floorLabel(f.floorNumber)} · tiền tố {f.slotPrefix} · {f.zoneCount} khu · {f.slotCount} ô
                    </div>
                  </button>
                  {canManage && (
                    <div className="flex">
                      <IconButton icon="edit" label={`Sửa ${f.name}`} onClick={() => setDialog({ kind: 'floor', floor: f })} />
                      <IconButton icon="delete" danger label={`Xóa ${f.name}`} onClick={() => setDialog({ kind: 'deleteFloor', floor: f })} />
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>

        {/* Khu */}
        <Card className="lg:col-span-3 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold">Khu {floor ? `(${zoneList.length})` : ''}</h3>
            {canManage && floor && (
              <SecondaryButton onClick={() => setDialog({ kind: 'zone', zone: null })}>
                <Plus className="size-[18px]" aria-hidden="true" />Thêm khu
              </SecondaryButton>
            )}
          </div>
          {!floor && <p className="text-sm text-[var(--text-muted)]">Chọn hoặc thêm một tầng.</p>}
          {zones.error && <Notice type="error" text={zones.error} />}
          {floor && zoneList.length === 0 && !zones.loading && <p className="text-sm text-[var(--text-muted)]">Tầng chưa có khu nào.</p>}
          <ul className="flex flex-col gap-2" aria-label="Danh sách khu">
            {zoneList.map((z) => (
              <li key={z.id}>
                <div
                  className={`w-full p-3 rounded-xl border flex items-center justify-between gap-2 ${
                    zone?.id === z.id ? 'border-[var(--primary)] bg-[var(--primary-soft)]' : 'border-[var(--border-main)] hover:bg-[var(--bg-surface-2)]'
                  }`}
                >
                  <button type="button" className="flex-1 text-left cursor-pointer" onClick={() => setSelectedZoneId(z.id)}>
                    <div className="font-semibold text-sm flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold">{z.zoneCode}</span>
                      <span>{z.zoneName}</span>
                      {z.isPenaltyZone && (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-[var(--bg-surface-2)] text-[var(--status-penalty-text)] border border-[var(--status-penalty)]">
                          Khu phạt
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">{z.slotCount} ô{z.description ? ` · ${z.description}` : ''}</div>
                  </button>
                  {canManage && (
                    <div className="flex">
                      <IconButton icon="edit" label={`Sửa khu ${z.zoneCode}`} onClick={() => setDialog({ kind: 'zone', zone: z })} />
                      <IconButton icon="delete" danger label={`Xóa khu ${z.zoneCode}`} onClick={() => setDialog({ kind: 'deleteZone', zone: z })} />
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>

        {/* Ô đỗ */}
        <Card className="lg:col-span-6 p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">Ô đỗ {zone ? `– khu ${zone.zoneCode} (${slotList.length})` : ''}</h3>
            {canManage && zone && (
              <PrimaryButton onClick={() => setDialog({ kind: 'bulk' })}>
                <ListPlus className="size-[18px]" aria-hidden="true" />Tạo ô hàng loạt
              </PrimaryButton>
            )}
          </div>
          <div className="flex flex-wrap gap-3 text-xs text-[var(--text-muted)]">
            {SLOT_STATUSES.map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm" style={{ background: SLOT_STATUS_COLORS[s] }} />
                {SLOT_STATUS_LABELS[s]}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm" style={{ background: 'var(--status-penalty)' }} />
              Khu phạt
            </span>
          </div>
          {!zone && <p className="text-sm text-[var(--text-muted)]">Chọn hoặc thêm một khu.</p>}
          {slots.error && <Notice type="error" text={slots.error} />}
          {zone && slotList.length === 0 && !slots.loading && <p className="text-sm text-[var(--text-muted)]">Khu chưa có ô nào.</p>}
          <ul className="grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-6 gap-2" aria-label="Danh sách ô đỗ">
            {slotList.map((s) => {
              const isPenalty = Boolean(zone?.isPenaltyZone || s.isPenaltySlot || s.isPenaltyZone);
              const accentColor = isPenalty ? 'var(--status-penalty)' : SLOT_STATUS_COLORS[s.status];
              return (
              <li
                key={s.id}
                data-testid={`slot-${s.slotCode}`}
                data-penalty-slot={isPenalty ? 'true' : undefined}
                className="relative p-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] flex flex-col gap-0.5"
                style={{ borderLeft: `4px solid ${accentColor}` }}
                title={`${s.slotCode} – ${SLOT_STATUS_LABELS[s.status]} – ${SLOT_TYPE_LABELS[s.slotType]}${isPenalty ? ' – Khu phạt' : ''}`}
              >
                <span className="text-xs font-bold">{s.slotCode}</span>
                <span className="text-[11px] text-[var(--text-muted)]">{SLOT_STATUS_LABELS[s.status]}</span>
                {isPenalty && (
                  <span className="text-[10px] font-bold text-[var(--status-penalty-text)]">Khu phạt</span>
                )}
                <span className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                  {SLOT_TYPE_LABELS[s.slotType]}
                  {s.isNearElevator && (
                    <span title="Gần thang máy" className="inline-flex">
                      <ArrowUpDown className="size-[14px]" aria-label="Gần thang máy" />
                    </span>
                  )}
                </span>
                {canManage && (
                  <div className="flex justify-end -mb-1">
                    <IconButton icon="edit" label={`Sửa ô ${s.slotCode}`} onClick={() => setDialog({ kind: 'slot', slot: s })} />
                    <IconButton icon="delete" danger label={`Xóa ô ${s.slotCode}`} onClick={() => setDialog({ kind: 'deleteSlot', slot: s })} />
                  </div>
                )}
              </li>
              );
            })}
          </ul>
        </Card>
      </div>

      {/* Hộp thoại */}
      {dialog?.kind === 'floor' && (
        <FloorFormModal
          floor={dialog.floor}
          onClose={closeDialog}
          onSubmit={async (values) => {
            if (dialog.floor) {
              const f = await parkingLotAdminService.updateFloor(lotId, dialog.floor.id, values);
              done(`Đã cập nhật ${f.name}.`);
            } else {
              const f = await parkingLotAdminService.createFloor(lotId, values);
              setSelectedFloorId(f.id);
              setSelectedZoneId(null);
              done(`Đã thêm ${f.name} (tiền tố mã ô ${f.slotPrefix}).`);
            }
          }}
        />
      )}
      {dialog?.kind === 'zone' && floor && (
        <ZoneFormModal
          zone={dialog.zone}
          floor={floor}
          onClose={closeDialog}
          onSubmit={async (values) => {
            if (dialog.zone) {
              const z = await parkingLotAdminService.updateZone(lotId, dialog.zone.id, values);
              done(`Đã cập nhật khu ${z.zoneCode}.`);
            } else {
              const z = await parkingLotAdminService.createZone(lotId, floor.id, values);
              setSelectedZoneId(z.id);
              done(`Đã thêm khu ${z.zoneCode}.`);
            }
          }}
        />
      )}
      {dialog?.kind === 'bulk' && floor && zone && (
        <BulkSlotsModal
          floor={floor}
          zone={zone}
          onClose={closeDialog}
          onSubmit={async (values) => {
            const result = await parkingLotAdminService.bulkCreateSlots(lotId, zone.id, values);
            const codes = result.slots.map((s) => s.slotCode);
            done(`Đã tạo ${codes.length} ô (${codes[0]} → ${codes[codes.length - 1]}). Tổng chỗ của bãi: ${result.totalCapacity}.`);
          }}
        />
      )}
      {dialog?.kind === 'slot' && (
        <SlotFormModal
          slot={dialog.slot}
          onClose={closeDialog}
          onSubmit={async (values) => {
            const s = await parkingLotAdminService.updateSlot(lotId, dialog.slot.id, values);
            done(`Đã cập nhật ô ${s.slotCode}.`);
          }}
        />
      )}
      {dialog?.kind === 'deleteFloor' && (
        <ConfirmDialog
          title="Xóa tầng"
          message={<>Xóa <strong>{dialog.floor.name}</strong> và các khu trong tầng? Chỉ xóa được khi tầng không còn ô đang hoạt động.</>}
          confirmLabel="Xóa tầng"
          danger
          busy={confirmBusy}
          error={confirmError}
          onClose={closeDialog}
          onConfirm={() => confirmDelete(() => parkingLotAdminService.deleteFloor(lotId, dialog.floor.id), `Đã xóa ${dialog.floor.name}.`)}
        />
      )}
      {dialog?.kind === 'deleteZone' && (
        <ConfirmDialog
          title="Xóa khu"
          message={<>Xóa khu <strong>{dialog.zone.zoneCode}</strong>? Chỉ xóa được khi khu không còn ô đang hoạt động.</>}
          confirmLabel="Xóa khu"
          danger
          busy={confirmBusy}
          error={confirmError}
          onClose={closeDialog}
          onConfirm={() => confirmDelete(() => parkingLotAdminService.deleteZone(lotId, dialog.zone.id), `Đã xóa khu ${dialog.zone.zoneCode}.`)}
        />
      )}
      {dialog?.kind === 'deleteSlot' && (
        <ConfirmDialog
          title="Xóa ô đỗ"
          message={
            <>
              Xóa ô <strong>{dialog.slot.slotCode}</strong>? Ô sẽ bị ẩn khỏi bản đồ và thống kê, lịch sử vẫn được giữ.
              Không xóa được ô đang có xe đỗ hoặc đã được đặt trước.
            </>
          }
          confirmLabel="Xóa ô"
          danger
          busy={confirmBusy}
          error={confirmError}
          onClose={closeDialog}
          onConfirm={() => confirmDelete(() => parkingLotAdminService.deleteSlot(lotId, dialog.slot.id), `Đã xóa ô ${dialog.slot.slotCode}.`)}
        />
      )}
    </div>
  );
};

export default LotStructureTab;
