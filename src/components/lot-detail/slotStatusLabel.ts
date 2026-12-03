const LABELS: Record<string, string> = {
  available: 'còn trống',
  occupied: 'đã có xe',
  reserved: 'đã đặt trước',
  maintenance: 'vô hiệu',
  unavailable: 'vô hiệu',
  penalty: 'khu phạt',
};

/** Vietnamese slot status for screen readers; unknown values pass through untouched. */
export const slotStatusLabel = (status?: string | null) => LABELS[String(status ?? 'available').toLowerCase()] ?? String(status);
