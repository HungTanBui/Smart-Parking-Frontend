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
});
