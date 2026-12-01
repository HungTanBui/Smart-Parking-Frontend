import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ClockDialog from '../ClockDialog';
import { ShiftService } from '@/services/api/shift.service';
import { ApiError } from '@/services/api/apiClient';
import type { FaceChallenge, FacePoseCheck } from '@/domain/entities/shift.entity';
import { assignment, attendance } from './fixtures';

const FRONTAL = (yaw: number): FacePoseCheck => ({
  faceFound: true,
  issue: null,
  yaw,
  frontal: true,
  box: { x: 40, y: 30, width: 160, height: 200 },
  imageWidth: 480,
  imageHeight: 360,
});
const TURNED = (yaw: number): FacePoseCheck => ({ ...FRONTAL(yaw), frontal: false });
const NO_FACE: FacePoseCheck = {
  faceFound: false,
  issue: 'FACE_NOT_FOUND',
  yaw: null,
  frontal: false,
  box: null,
  imageWidth: 480,
  imageHeight: 360,
};

/** Three straight frames then two turned frames — enough for a verify capture. */
const CAPTURE_SEQUENCE = [NO_FACE, FRONTAL(0.01), FRONTAL(0.02), FRONTAL(0.03), TURNED(0.35), TURNED(0.36)];

let poseQueue: FacePoseCheck[] = [];
const stopTrack = vi.fn();

const openDialog = (props: Partial<React.ComponentProps<typeof ClockDialog>> = {}) => {
  const onClose = vi.fn();
  const onDone = vi.fn();
  const view = render(
    <ClockDialog
      assignment={assignment({ phase: 'Open', attendance: null })}
      action="clockIn"
      onClose={onClose}
      onDone={onDone}
      {...props}
    />,
  );
  return { onClose, onDone, view, dialog: screen.getByRole('dialog') };
};

const confirmShiftStep = (dialog: HTMLElement) => {
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận' }));
};

beforeEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  poseQueue = [...CAPTURE_SEQUENCE];

  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] }) },
  });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    strokeRect: vi.fn(),
    drawImage: vi.fn(),
    lineWidth: 0,
    strokeStyle: '',
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,frame');
  vi.spyOn(ShiftService, 'checkFacePose').mockImplementation(async () => poseQueue.shift() ?? TURNED(0.36));
  vi.spyOn(ShiftService, 'getFaceChallenge').mockResolvedValue('turnLeft');
});

afterEach(() => {
  vi.useRealTimers();
});

describe('ClockDialog – confirming shift time', () => {
  it('shows the scheduled hours and "Đúng giờ vào ca" when arriving on time, then proceeds to face capture on Xác nhận', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-03T01:00:20Z')); // 08:00 VN
    const { dialog } = openDialog();

    expect(within(dialog).getByText('Giờ ca đã sắp xếp')).toBeInTheDocument();
    expect(within(dialog).getByText('08:00 – 16:00')).toBeInTheDocument();
    expect(within(dialog).getByText('Đúng giờ vào ca')).toBeInTheDocument();
    expect(within(dialog).queryByText(/đến sớm|đến trễ/i)).not.toBeInTheDocument();
    expect(ShiftService.getFaceChallenge).not.toHaveBeenCalled();

    vi.useRealTimers();
    confirmShiftStep(dialog);
    expect(await within(dialog).findByText('Chụp khuôn mặt để vào ca')).toBeInTheDocument();
    expect(ShiftService.getFaceChallenge).toHaveBeenCalledTimes(1);
  });

  it('shows scheduled hours plus "Bạn đã đến sớm X phút" when arriving early', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-03T00:50:00Z')); // 07:50 VN (10 min early)
    const { dialog } = openDialog();

    expect(within(dialog).getByText('08:00 – 16:00')).toBeInTheDocument();
    expect(within(dialog).getByText('07:50')).toBeInTheDocument();
    expect(within(dialog).getByText('Bạn đã đến sớm 10 phút')).toBeInTheDocument();
  });

  it('shows scheduled hours plus "Bạn đã đến trễ X phút" when arriving late', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-03T01:12:00Z')); // 08:12 VN (12 min late)
    const { dialog } = openDialog();

    expect(within(dialog).getByText('08:00 – 16:00')).toBeInTheDocument();
    expect(within(dialog).getByText('08:12')).toBeInTheDocument();
    expect(within(dialog).getByText('Bạn đã đến trễ 12 phút')).toBeInTheDocument();
  });

  it('cancels on Huỷ in the confirm step without requesting a face challenge', () => {
    const { dialog, onClose } = openDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Huỷ' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(ShiftService.getFaceChallenge).not.toHaveBeenCalled();
  });

  it('shows early clock-out info before confirming clock-out', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-03T08:45:00Z')); // 15:45 VN (15 min early vs 16:00)
    const { dialog } = openDialog({
      assignment: assignment({ phase: 'Working', attendance: attendance({ clockOutAt: null }) }),
      action: 'clockOut',
    });

    expect(within(dialog).getByRole('heading', { name: 'Kết thúc ca' })).toBeInTheDocument();
    expect(within(dialog).getByText('08:00 – 16:00')).toBeInTheDocument();
    expect(within(dialog).getByText('Bạn đang kết thúc ca sớm 15 phút')).toBeInTheDocument();
  });
});

describe('ClockDialog – preparing', () => {
  it('shows the shift and asks for a face challenge before the camera opens', async () => {
    const { dialog } = openDialog();
    confirmShiftStep(dialog);
    expect(within(dialog).getByRole('heading', { name: 'Vào ca' })).toBeInTheDocument();
    expect(within(dialog).getByText('Ca sáng · Bãi xe Trung tâm')).toBeInTheDocument();
    expect(await within(dialog).findByText('Chụp khuôn mặt để vào ca')).toBeInTheDocument();
    expect(ShiftService.getFaceChallenge).toHaveBeenCalledTimes(1);
  });

  it('uses the shift title for a clock-out and falls back to "Bãi trực" without a lot', async () => {
    const { dialog } = openDialog({
      assignment: assignment({ phase: 'Working', lotName: null, attendance: attendance({ clockOutAt: null }) }),
      action: 'clockOut',
    });
    confirmShiftStep(dialog);
    expect(within(dialog).getByRole('heading', { name: 'Kết thúc ca' })).toBeInTheDocument();
    expect(within(dialog).getByText('Ca sáng · Bãi trực')).toBeInTheDocument();
    expect(await within(dialog).findByText('Chụp khuôn mặt để kết thúc ca')).toBeInTheDocument();
  });

  it('shows an error and offers a retry when the challenge cannot be loaded', async () => {
    vi.spyOn(ShiftService, 'getFaceChallenge')
      .mockRejectedValueOnce(new ApiError('Máy chủ bận.', 503))
      .mockResolvedValueOnce('turnRight');
    const { dialog } = openDialog();
    confirmShiftStep(dialog);

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Máy chủ bận.');
    expect(within(dialog).queryByText(/thử thách khuôn mặt/)).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Thử lại' }));
    expect(await within(dialog).findByText('Chụp khuôn mặt để vào ca')).toBeInTheDocument();
    expect(ShiftService.getFaceChallenge).toHaveBeenCalledTimes(2);
  });

  it('uses the fallback message for a challenge failure without a message', async () => {
    vi.spyOn(ShiftService, 'getFaceChallenge').mockRejectedValue(new Error(''));
    const { dialog } = openDialog();
    confirmShiftStep(dialog);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Không lấy được thử thách khuôn mặt.');
  });
});

describe('ClockDialog – location', () => {
  it('does not ask for the location when the geofence is off', async () => {
    const getPosition = vi.fn();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: getPosition },
    });
    const { dialog } = openDialog();
    confirmShiftStep(dialog);

    await within(dialog).findByText('Chụp khuôn mặt để vào ca');
    expect(getPosition).not.toHaveBeenCalled();
    expect(within(dialog).queryByText(/vị trí/i)).not.toBeInTheDocument();
    Reflect.deleteProperty(navigator, 'geolocation');
  });

  it('says it is asking for the position, then shows the coordinates and sends them', async () => {
    vi.stubEnv('VITE_ATTENDANCE_GEOFENCE_ENABLED', 'true');
    let answer: PositionCallback | null = null;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: vi.fn((success: PositionCallback) => {
          answer = success;
        }),
      },
    });
    const clockIn = vi.spyOn(ShiftService, 'clockIn').mockResolvedValue(assignment({ phase: 'Working' }));
    const { dialog } = openDialog();
    confirmShiftStep(dialog);

    expect(within(dialog).getByText('Đang hỏi vị trí…')).toBeInTheDocument();
    answer!({ coords: { latitude: 10.77691, longitude: 106.70092 } } as GeolocationPosition);

    expect(await within(dialog).findByText('Đã lấy vị trí (10.77691, 106.70092).')).toBeInTheDocument();
    await waitFor(() => expect(clockIn).toHaveBeenCalledTimes(1), { timeout: 8000 });
    expect(clockIn.mock.calls[0][1]).toMatchObject({ latitude: 10.77691, longitude: 106.70092 });
    Reflect.deleteProperty(navigator, 'geolocation');
  });

  it('continues without coordinates when the user refuses the location', async () => {
    vi.stubEnv('VITE_ATTENDANCE_GEOFENCE_ENABLED', 'true');
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: vi.fn((_success: PositionCallback, failure: PositionErrorCallback) =>
          failure({ code: 1, message: 'denied' } as GeolocationPositionError),
        ),
      },
    });
    const clockIn = vi.spyOn(ShiftService, 'clockIn').mockResolvedValue(assignment({ phase: 'Working' }));
    const { dialog } = openDialog();
    confirmShiftStep(dialog);

    expect(await within(dialog).findByRole('status')).toHaveTextContent(/Không lấy được vị trí/);
    await waitFor(() => expect(clockIn).toHaveBeenCalledTimes(1), { timeout: 8000 });
    expect(clockIn.mock.calls[0][1]?.latitude).toBeUndefined();
    expect(clockIn.mock.calls[0][1]?.longitude).toBeUndefined();
    Reflect.deleteProperty(navigator, 'geolocation');
  });
});

describe('ClockDialog – sending', () => {
  it('sends the challenge and the captured frames, then reports the result', async () => {
    const result = assignment({ phase: 'Working', attendance: attendance({ clockOutAt: null }) });
    const clockIn = vi.spyOn(ShiftService, 'clockIn').mockResolvedValue(result);
    const { dialog, onDone } = openDialog();
    confirmShiftStep(dialog);

    await waitFor(() => expect(clockIn).toHaveBeenCalledTimes(1), { timeout: 8000 });
    const [assignmentId, body] = clockIn.mock.calls[0];
    expect(assignmentId).toBe('asg-1');
    expect(body?.challenge).toBe('turnLeft');
    // One most-frontal frame plus the two turned frames.
    expect(body?.faceImages).toEqual([
      'data:image/jpeg;base64,frame',
      'data:image/jpeg;base64,frame',
      'data:image/jpeg;base64,frame',
    ]);
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(result));
  });

  it('calls clock-out when the action ends the shift', async () => {
    const result = assignment({ phase: 'Finished' });
    const clockOut = vi.spyOn(ShiftService, 'clockOut').mockResolvedValue(result);
    const clockIn = vi.spyOn(ShiftService, 'clockIn');
    const { dialog, onDone } = openDialog({
      assignment: assignment({ phase: 'Working', attendance: attendance({ clockOutAt: null }) }),
      action: 'clockOut',
    });
    confirmShiftStep(dialog);

    await waitFor(() => expect(clockOut).toHaveBeenCalledTimes(1), { timeout: 8000 });
    expect(clockOut.mock.calls[0][0]).toBe('asg-1');
    expect(clockIn).not.toHaveBeenCalled();
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(result));
  });

  it('shows the server error, its hint and a retry for a non-terminal error', async () => {
    vi.spyOn(ShiftService, 'getFaceChallenge').mockResolvedValueOnce('turnLeft');
    const clockIn = vi
      .spyOn(ShiftService, 'clockIn')
      .mockRejectedValueOnce(
        new ApiError('Dịch vụ khuôn mặt đang bảo trì.', 503, undefined, 'FACE_SERVICE_UNAVAILABLE'),
      )
      .mockResolvedValueOnce(assignment({ phase: 'Working' }));
    const { dialog, onDone } = openDialog();
    confirmShiftStep(dialog);

    const alert = await within(dialog).findByRole('alert', undefined, { timeout: 8000 });
    expect(alert).toHaveTextContent('Dịch vụ khuôn mặt đang bảo trì.');
    expect(within(dialog).getByText(/Thử lại sau ít phút/)).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();

    // The hint carries the error code for support.
    expect(within(dialog).getByText(/Thử lại sau ít phút/)).toHaveAttribute(
      'data-error-code',
      'FACE_SERVICE_UNAVAILABLE',
    );

    poseQueue = [...CAPTURE_SEQUENCE];
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(clockIn).toHaveBeenCalledTimes(2), { timeout: 8000 });
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  });

  it('hides the retry for an error that retrying cannot fix, and closes', async () => {
    vi.spyOn(ShiftService, 'clockIn').mockRejectedValue(
      new ApiError('Đã quá giờ vào ca.', 400, undefined, 'ATTENDANCE_OUTSIDE_WINDOW'),
    );
    const { dialog, onClose } = openDialog();
    confirmShiftStep(dialog);

    const alert = await within(dialog).findByRole('alert', undefined, { timeout: 8000 });
    expect(alert).toHaveTextContent('Đã quá giờ vào ca.');
    expect(within(dialog).getByText(/Ngoài khung giờ chấm công/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument();

    // Two close buttons: the header icon and the error footer button.
    const closeButtons = within(dialog).getAllByRole('button', { name: 'Đóng' });
    expect(closeButtons).toHaveLength(2);
    fireEvent.click(closeButtons[1]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows a generic message when the server returns no result', async () => {
    vi.spyOn(ShiftService, 'clockIn').mockResolvedValue(null);
    const { dialog, onDone } = openDialog();
    confirmShiftStep(dialog);

    expect(await within(dialog).findByRole('alert', undefined, { timeout: 8000 })).toHaveTextContent(
      'Máy chủ không trả về kết quả chấm công.',
    );
    expect(onDone).not.toHaveBeenCalled();
  });

  it('shows a generic message for a network failure', async () => {
    vi.spyOn(ShiftService, 'clockIn').mockRejectedValue(new TypeError('Failed to fetch'));
    const { dialog } = openDialog();
    confirmShiftStep(dialog);
    expect(await within(dialog).findByRole('alert', undefined, { timeout: 8000 })).toHaveTextContent('Failed to fetch');
  });
});

describe('ClockDialog – closing', () => {
  it('closes from the close button, Escape and the backdrop', async () => {
    const { onClose, dialog } = openDialog();
    confirmShiftStep(dialog);
    await within(dialog).findByText('Chụp khuôn mặt để vào ca');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);

    // The backdrop is the presentation element around the dialog.
    fireEvent.click(dialog.parentElement as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('does not close on Escape while the result is being sent', async () => {
    vi.spyOn(ShiftService, 'clockIn').mockImplementation(() => new Promise(() => undefined));
    const { onClose, dialog } = openDialog();
    confirmShiftStep(dialog);

    expect(
      await within(dialog).findByText('Đang gửi kết quả chấm công…', undefined, { timeout: 8000 }),
    ).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('button', { name: 'Đóng' })).toBeDisabled();
    fireEvent.click(dialog.parentElement as HTMLElement);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes from the capture camera Huỷ button', async () => {
    const { onClose, dialog } = openDialog();
    confirmShiftStep(dialog);
    await within(dialog).findByText('Chụp khuôn mặt để vào ca');
    // Stop the capture loop before it finishes so the dialog stays on the camera step.
    poseQueue = [];
    vi.spyOn(ShiftService, 'checkFacePose').mockImplementation(() => new Promise(() => undefined));

    fireEvent.click(within(dialog).getByRole('button', { name: 'Huỷ' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('ClockDialog – camera', () => {
  it('shows the camera error and retries when the camera cannot be opened', async () => {
    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce(new Error('Camera bị chiếm'))
      .mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });
    const { dialog } = openDialog();
    confirmShiftStep(dialog);

    expect(await within(dialog).findByRole('alert', undefined, { timeout: 8000 })).toHaveTextContent('Camera bị chiếm');
    expect(within(dialog).getByText('Không mở được camera – thử lại')).toBeInTheDocument();

    poseQueue = [...CAPTURE_SEQUENCE];
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    expect(await within(dialog).findByText(/Giữ yên/)).toBeInTheDocument();
  });

  it('explains a face-check failure after repeated errors', async () => {
    vi.spyOn(ShiftService, 'checkFacePose').mockRejectedValue(new ApiError('Vision sập.', 500));
    const { dialog } = openDialog();
    confirmShiftStep(dialog);

    expect(await within(dialog).findByRole('alert', undefined, { timeout: 8000 })).toHaveTextContent('Vision sập.');
    expect(within(dialog).getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
  });

  it('stops the camera and the loop when the dialog is unmounted mid-capture', async () => {
    let resolvePose: (check: FacePoseCheck) => void = () => undefined;
    vi.spyOn(ShiftService, 'checkFacePose').mockImplementation(() => new Promise((resolve) => (resolvePose = resolve)));
    const clockIn = vi.spyOn(ShiftService, 'clockIn');
    const { dialog, view } = openDialog();
    confirmShiftStep(dialog);

    await within(dialog).findByText('Đang mở camera…', undefined, { timeout: 8000 });
    expect(stopTrack).not.toHaveBeenCalled();

    view.unmount();
    expect(stopTrack).toHaveBeenCalled();

    // A late pose answer after closing must not continue the flow.
    resolvePose(FRONTAL(0.01));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(clockIn).not.toHaveBeenCalled();
  });
});

describe('ClockDialog – unmounted while preparing', () => {
  it('ignores a face challenge that resolves after the dialog was unmounted', async () => {
    let resolveChallenge: (value: FaceChallenge) => void = () => undefined;
    vi.spyOn(ShiftService, 'getFaceChallenge').mockImplementation(
      () => new Promise((resolve) => (resolveChallenge = resolve)),
    );
    const { dialog, view } = openDialog();
    confirmShiftStep(dialog);
    expect(within(dialog).getByText('Đang chuẩn bị camera và thử thách…')).toBeInTheDocument();

    view.unmount();
    resolveChallenge('turnLeft');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(ShiftService.checkFacePose).not.toHaveBeenCalled();
  });

  it('ignores a challenge failure that arrives after the dialog was unmounted', async () => {
    let rejectChallenge: (reason: Error) => void = () => undefined;
    vi.spyOn(ShiftService, 'getFaceChallenge').mockImplementation(
      () => new Promise((_resolve, reject) => (rejectChallenge = reject)),
    );
    const { dialog, view } = openDialog();
    confirmShiftStep(dialog);
    expect(within(dialog).getByText('Đang chuẩn bị camera và thử thách…')).toBeInTheDocument();

    view.unmount();
    rejectChallenge(new Error('Mất mạng'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(ShiftService.checkFacePose).not.toHaveBeenCalled();
  });
});

describe('ClockDialog – challenge types', () => {
  it.each<[FaceChallenge, number]>([
    ['turnLeft', 0.35],
    ['turnRight', -0.35],
  ])('finishes the capture when the user turns as asked for %s', async (challenge, turnedYaw) => {
    vi.spyOn(ShiftService, 'getFaceChallenge').mockResolvedValue(challenge);
    poseQueue = [NO_FACE, FRONTAL(0), FRONTAL(0.01), FRONTAL(0.02), TURNED(turnedYaw), TURNED(turnedYaw + 0.01)];
    const clockIn = vi.spyOn(ShiftService, 'clockIn').mockResolvedValue(assignment({ phase: 'Working' }));
    const { dialog } = openDialog();
    confirmShiftStep(dialog);

    await waitFor(() => expect(clockIn).toHaveBeenCalledTimes(1), { timeout: 8000 });
    expect(clockIn.mock.calls[0][1]?.challenge).toBe(challenge);
  });

  it('keeps the frames of the best straight pose and the two turned poses', async () => {
    poseQueue = [FRONTAL(0.1), FRONTAL(0.02), FRONTAL(0.08), TURNED(0.35), TURNED(0.36)];
    const clockIn = vi.spyOn(ShiftService, 'clockIn').mockResolvedValue(assignment({ phase: 'Working' }));
    const { dialog } = openDialog();
    confirmShiftStep(dialog);

    await waitFor(() => expect(clockIn).toHaveBeenCalledTimes(1), { timeout: 8000 });
    expect(clockIn.mock.calls[0][1]?.faceImages).toHaveLength(3);
  });
});
