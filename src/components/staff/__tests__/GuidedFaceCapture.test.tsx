import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import GuidedFaceCapture from '../GuidedFaceCapture';
import { ShiftService } from '@/services/api/shift.service';
import type { FacePoseCheck } from '@/domain/entities/shift.entity';

const BOX = { x: 40, y: 30, width: 160, height: 200 };

const noFace = (): FacePoseCheck => ({
  faceFound: false,
  issue: 'FACE_NOT_FOUND',
  yaw: null,
  frontal: false,
  box: null,
  imageWidth: 480,
  imageHeight: 360,
});

const frontal = (yaw = 0.02): FacePoseCheck => ({
  faceFound: true,
  issue: null,
  yaw,
  frontal: true,
  box: BOX,
  imageWidth: 480,
  imageHeight: 360,
});

const turned = (yaw: number): FacePoseCheck => ({
  faceFound: true,
  issue: null,
  yaw,
  frontal: false,
  box: BOX,
  imageWidth: 480,
  imageHeight: 360,
});

let poseQueue: FacePoseCheck[] = [];
let imageCounter = 0;

const stopTrack = vi.fn();
const getTrack = vi.fn(() => ({ stop: stopTrack }));

const installBrowserMocks = () => {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn().mockResolvedValue({
        getTracks: () => [getTrack()],
      }),
    },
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
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(() => {
    imageCounter += 1;
    return `data:image/jpeg;base64,frame-${imageCounter}`;
  });
};

const advance = async (ms = 250) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

/** Chạy vòng lặp tới khi onDone được gọi (tối đa `maxFrames` khung). */
const advanceUntilDone = async (onDone: ReturnType<typeof vi.fn>, maxFrames = 40) => {
  for (let i = 0; i < maxFrames; i += 1) {
    if (onDone.mock.calls.length > 0) return;
    await advance();
  }
};

const renderCapture = (props?: Partial<React.ComponentProps<typeof GuidedFaceCapture>>) => {
  const onDone = vi.fn();
  const onCancel = vi.fn();
  const view = render(
    <GuidedFaceCapture mode="enroll" challenge="turnLeft" onDone={onDone} onCancel={onCancel} {...props} />
  );
  return { view, onDone, onCancel };
};

describe('GuidedFaceCapture', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    poseQueue = [];
    imageCounter = 0;
    stopTrack.mockClear();
    getTrack.mockClear();
    installBrowserMocks();
    vi.spyOn(ShiftService, 'checkFacePose').mockImplementation(async () => poseQueue.shift() ?? noFace());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('drives FIND → FRONTAL x3 → TURN x2 and returns 5 captured images', async () => {
    poseQueue = [
      noFace(),
      frontal(0.01),
      frontal(0.02),
      frontal(0.03),
      turned(0.25),
      turned(0.27),
    ];
    const { onDone } = renderCapture();

    await act(async () => {}); // getUserMedia ra khỏi trạng thái chờ
    await advanceUntilDone(onDone);

    expect(onDone).toHaveBeenCalledTimes(1);
    const images = onDone.mock.calls[0][0] as string[];
    expect(images).toHaveLength(5);
    // 3 ảnh nhìn thẳng + 2 ảnh quay đầu, mỗi ảnh là một data URL riêng.
    expect(new Set(images).size).toBe(5);
    images.forEach((image) => expect(image.startsWith('data:image/jpeg')).toBe(true));
  });

  it('returns only the most frontal frame plus the two turned frames in verify mode', async () => {
    // yaw trung bình 0,0733 → quay trái 0,35 / 0,36 vượt ngưỡng 0,2.
    poseQueue = [frontal(0.12), frontal(0.01), frontal(0.09), turned(0.35), turned(0.36)];
    const { onDone } = renderCapture({ mode: 'verify' });

    await act(async () => {});
    await advanceUntilDone(onDone);

    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone.mock.calls[0][0]).toHaveLength(3);
  });

  it('hints "Quay sang bên kia" when the head turns the wrong way', async () => {
    poseQueue = [
      frontal(0.01),
      frontal(0.02),
      frontal(0.02),
      ...Array.from({ length: 20 }, () => turned(-0.35)),
    ];
    renderCapture();

    await act(async () => {});
    for (let i = 0; i < 8; i += 1) await advance();

    expect(screen.getByText(/Quay sang bên kia/)).toBeInTheDocument();
  });

  it('shows the timeout hint and a retry button after 20 seconds on one step', async () => {
    poseQueue = Array.from({ length: 200 }, () => noFace());
    const { onDone } = renderCapture();

    await act(async () => {});
    for (let i = 0; i < 90; i += 1) await advance();

    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByText('Hết thời gian – thử lại')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Thử lại/ })).toBeInTheDocument();
  });

  it('stops the camera when Huỷ is pressed', async () => {
    poseQueue = Array.from({ length: 50 }, () => noFace());
    const { onCancel, onDone } = renderCapture();

    await act(async () => {});
    await advance();
    fireEvent.click(screen.getByRole('button', { name: /Huỷ/ }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(stopTrack).toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('stops the camera when the component unmounts', async () => {
    poseQueue = Array.from({ length: 50 }, () => noFace());
    const { view } = renderCapture();

    await act(async () => {});
    await advance();
    view.unmount();

    expect(stopTrack).toHaveBeenCalled();
  });

  it('handles turnRight challenge, non-frontal frame during FRONTAL, partial turn, and >1s face loss during TURN', async () => {
    const darkFace: FacePoseCheck = {
      faceFound: true,
      issue: 'TOO_DARK' as never,
      yaw: null,
      frontal: false,
      box: null,
      imageWidth: 480,
      imageHeight: 360,
    };
    const unknownIssueFace: FacePoseCheck = {
      faceFound: true,
      issue: 'SOMETHING_NEW' as never,
      yaw: null,
      frontal: false,
      box: null,
      imageWidth: 480,
      imageHeight: 360,
    };

    poseQueue = [
      darkFace,
      unknownIssueFace,
      // Usable face but not frontal yet -> prompts "Nhìn thẳng vào camera"
      turned(-0.25),
      // 3 frontal frames (including yaw: null)
      { ...frontal(0), yaw: null },
      frontal(0),
      frontal(0),
      // In TURN (turnRight): partial turn first (0 < ratio < 1), then >1s face loss triggers restart()
      turned(-0.1),
      noFace(),
      noFace(),
      noFace(),
      noFace(),
      noFace(),
      noFace(),
      // After restart: 3 frontals + 2 right turns (-0.25) -> completes!
      frontal(0),
      frontal(0),
      frontal(0),
      turned(-0.25),
      turned(-0.26),
    ];

    const { onDone } = renderCapture({ challenge: 'turnRight' });
    await act(async () => {});
    await advanceUntilDone(onDone, 60);

    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone.mock.calls[0][0]).toHaveLength(5);
  });

  it('recovers from transient checkFacePose errors, surfaces 5 consecutive errors, and retries cleanly', async () => {
    let calls = 0;
    vi.spyOn(ShiftService, 'checkFacePose').mockImplementation(async () => {
      calls += 1;
      if (calls <= 5) {
        throw new Error(calls === 5 ? 'Vision bận' : '');
      }
      return poseQueue.shift() ?? frontal(0);
    });

    const { onDone } = renderCapture();
    await act(async () => {});
    for (let i = 0; i < 12; i += 1) await advance(450);

    expect(screen.getByRole('alert')).toHaveTextContent('Vision bận');
    expect(screen.getByText('Không kiểm tra được khung hình – thử lại')).toBeInTheDocument();

    // Retry succeeds even with 1 transient error first
    let retryCalls = 0;
    poseQueue = [frontal(0.01), frontal(0.01), frontal(0.01), turned(0.25), turned(0.26)];
    vi.spyOn(ShiftService, 'checkFacePose').mockImplementation(async () => {
      retryCalls += 1;
      if (retryCalls === 1) throw new Error('temp');
      return poseQueue.shift() ?? noFace();
    });

    fireEvent.click(screen.getByRole('button', { name: /Thử lại/ }));
    await act(async () => {});
    await advanceUntilDone(onDone, 40);

    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('shows camera error when mediaDevices is unsupported or getUserMedia rejects, and stops stale streams', async () => {
    // 1. Missing mediaDevices
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: undefined,
    });

    const first = renderCapture();
    await act(async () => {});
    expect(screen.getByRole('alert')).toHaveTextContent('Thiết bị/trình duyệt không hỗ trợ camera.');
    first.view.unmount();

    // 2. getUserMedia rejects with non-Error object, then rejects with Error on retry
    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce({})
      .mockRejectedValueOnce(new Error('Người dùng từ chối quyền camera'));
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia },
    });

    const second = renderCapture();
    await act(async () => {});
    expect(screen.getByRole('alert')).toHaveTextContent('Không mở được camera.');

    fireEvent.click(screen.getByRole('button', { name: /Thử lại/ }));
    await act(async () => {});
    expect(screen.getByRole('alert')).toHaveTextContent('Người dùng từ chối quyền camera');
    second.view.unmount();

    // 3. Unmount while getUserMedia is still pending -> stops tracks immediately upon resolution
    let resolveStream!: (s: { getTracks: () => Array<{ stop: () => void }> }) => void;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockReturnValueOnce(
          new Promise((res) => {
            resolveStream = res;
          })
        ),
      },
    });

    const third = renderCapture();
    third.view.unmount();
    await act(async () => {
      resolveStream({ getTracks: () => [getTrack()] });
    });
    expect(stopTrack).toHaveBeenCalled();
  });

  it('handles null canvas 2d context, dpr/play fallbacks, empty-message check errors, and mid-sleep cancellations', async () => {
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 0 });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockReturnValue(undefined as unknown as Promise<void>);

    // 1. 5 consecutive empty-message errors + null 2d context -> fallback error text
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(ShiftService, 'checkFacePose').mockRejectedValue(new Error(''));

    const errRun = renderCapture();
    await act(async () => {});
    for (let i = 0; i < 10; i += 1) await advance(450);
    expect(screen.getByRole('alert')).toHaveTextContent('Không kiểm tra được khung hình.');
    errRun.view.unmount();

    // Restore 2d context for cancellation paths
    installBrowserMocks();

    // 2. Cancel while checkFacePose is in flight
    let resolvePose!: (p: FacePoseCheck) => void;
    vi.spyOn(ShiftService, 'checkFacePose').mockReturnValueOnce(
      new Promise((res) => {
        resolvePose = res;
      })
    );
    const inFlight = renderCapture();
    await act(async () => {});
    inFlight.view.unmount();
    await act(async () => {
      resolvePose(noFace());
    });
    expect(inFlight.onDone).not.toHaveBeenCalled();

    // 3. Cancel during 300ms post-frontal sleep (also hits flash timer after unmount)
    poseQueue = [frontal(0), frontal(0), frontal(0)];
    vi.spyOn(ShiftService, 'checkFacePose').mockImplementation(async () => poseQueue.shift() ?? noFace());
    const midFrontal = renderCapture();
    await act(async () => {});
    await advance(250);
    await advance(250);
    // 3rd frontal just resolved and started sleep(300) + setTimeout(120)
    midFrontal.view.unmount();
    await advance(350);
    expect(midFrontal.onDone).not.toHaveBeenCalled();

    // 4. Cancel during final 300ms post-turn sleep (and yaw: null during TURN)
    poseQueue = [
      frontal(0),
      frontal(0),
      frontal(0),
      { ...turned(0), yaw: null },
      turned(0.25),
      turned(0.26),
    ];
    const midTurn = renderCapture();
    await act(async () => {});
    // Advance through 3 frontals + 300ms transition + null-yaw turn + 2 valid turns (enters final 300ms sleep)
    for (let i = 0; i < 6; i += 1) await advance(260);
    midTurn.view.unmount();
    await advance(350);
    expect(midTurn.onDone).not.toHaveBeenCalled();
  });
});
