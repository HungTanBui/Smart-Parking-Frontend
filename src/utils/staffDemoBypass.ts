export const STAFF_SHIFT_GATE_DEMO_KEY = 'spacein_staff_shift_gate_demo_bypass';
export const DEMO_SHIFT_BYPASS_HEADER = 'X-Demo-Shift-Bypass';

export const isStaffDemoBypassEnabled = (): boolean => {
  try {
    return typeof window !== 'undefined' && window.sessionStorage.getItem(STAFF_SHIFT_GATE_DEMO_KEY) === 'true';
  } catch {
    return false;
  }
};

export const setStaffDemoBypassEnabled = (enabled: boolean): void => {
  try {
    if (typeof window === 'undefined') return;
    if (enabled) {
      window.sessionStorage.setItem(STAFF_SHIFT_GATE_DEMO_KEY, 'true');
    } else {
      window.sessionStorage.removeItem(STAFF_SHIFT_GATE_DEMO_KEY);
    }
  } catch {
    // Bỏ qua khi trình duyệt chặn sessionStorage.
  }
};
