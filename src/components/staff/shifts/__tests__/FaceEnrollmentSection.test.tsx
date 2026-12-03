import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import FaceEnrollmentSection from '../FaceEnrollmentSection';
import { ShiftService } from '@/services/api/shift.service';
import { ApiError } from '@/services/api/apiClient';
import type { FaceEnrollmentInfo, FacePoseCheck } from '@/domain/entities/shift.entity';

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
const NO_FACE: FacePoseCheck = { ...FRONTAL(0), faceFound: false, issue: 'FACE_NOT_FOUND', box: null };

const enrollment = (overrides: Partial<FaceEnrollmentInfo> = {}): FaceEnrollmentInfo => ({
  id: 'face-1',
  status: 'PendingApproval',
  createdAt: '2026-11-01T03:00:00Z',
  reviewedAt: null,
  rejectReason: null,
  hasApprovedTemplate: false,
  ...overrides,
});

const approvedFace = () =>
  enrollment({
    status: 'Approved',
    reviewedAt: '2026-11-01T04:00:00Z',
    hasApprovedTemplate: true,
  });

let poseQueue: FacePoseCheck[] = [];
const stopTrack = vi.fn();

beforeEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  // Enrolment keeps three straight frames, so the loop needs three of them.
  poseQueue = [NO_FACE, FRONTAL(0), FRONTAL(0.01), FRONTAL(0.02), TURNED(0.35), TURNED(0.36)];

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
  vi.spyOn(ShiftService, 'getMyFace').mockResolvedValue(null);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('FaceEnrollmentSection – status', () => {
  it('shows the loading state, then that the face is not enrolled', async () => {
    render(<FaceEnrollmentSection />);
    expect(screen.getByText('Đang tải trạng thái…')).toBeInTheDocument();
    expect(await screen.findByText('Chưa đăng ký khuôn mặt')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đăng ký khuôn mặt' })).toBeEnabled();
  });

  it('shows only "Đã đăng ký" text when approved with template, with no action buttons', async () => {
    vi.spyOn(ShiftService, 'getMyFace').mockResolvedValue(approvedFace());
    render(<FaceEnrollmentSection />);

    expect(await screen.findByText('Đã đăng ký')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByText(/Gửi lúc/)).not.toBeInTheDocument();
  });

  it('locks editing and hides action buttons while pending approval', async () => {
    vi.spyOn(ShiftService, 'getMyFace').mockResolvedValue(enrollment());
    render(<FaceEnrollmentSection />);

    expect(await screen.findByText('Chờ quản lý duyệt')).toBeInTheDocument();
    expect(screen.getByText('Gửi lúc 10:00 · 01/11/2026')).toBeInTheDocument();
    expect(screen.getByText(/không thể thay đổi/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Đăng ký/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Thu hồi/ })).not.toBeInTheDocument();
  });

  it('shows a rejection with the reviewer reason and allows registering again', async () => {
    vi.spyOn(ShiftService, 'getMyFace').mockResolvedValue(
      enrollment({ status: 'Rejected', reviewedAt: '2026-11-02T02:00:00Z', rejectReason: 'Ảnh bị mờ' }),
    );
    render(<FaceEnrollmentSection />);

    expect(await screen.findByText('Từ chối')).toBeInTheDocument();
    expect(screen.getByText('Lý do từ chối: Ảnh bị mờ')).toBeInTheDocument();
    expect(screen.getByText('Gửi lúc 10:00 · 01/11/2026 · duyệt lúc 09:00 · 02/11/2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đăng ký khuôn mặt' })).toBeInTheDocument();
  });

  it('shows a revoked enrolment as not enrolled', async () => {
    vi.spyOn(ShiftService, 'getMyFace').mockResolvedValue(
      enrollment({ status: 'Revoked', hasApprovedTemplate: false }),
    );
    render(<FaceEnrollmentSection />);

    expect(await screen.findByText('Đã thu hồi')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đăng ký khuôn mặt' })).toBeInTheDocument();
  });

  it('shows a revoked record that still has an approved template as "Đã đăng ký"', async () => {
    vi.spyOn(ShiftService, 'getMyFace').mockResolvedValue(enrollment({ status: 'Revoked', hasApprovedTemplate: true }));
    render(<FaceEnrollmentSection />);
    expect(await screen.findByText('Đã đăng ký')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows an approved record without a separate flag as "Đã đăng ký"', async () => {
    vi.spyOn(ShiftService, 'getMyFace').mockResolvedValue(
      enrollment({ status: 'Approved', hasApprovedTemplate: false }),
    );
    render(<FaceEnrollmentSection />);
    expect(await screen.findByText('Đã đăng ký')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('keeps working when the server reports a status this build does not know', async () => {
    vi.spyOn(ShiftService, 'getMyFace').mockResolvedValue(enrollment({ status: 'Expired' as never }));
    render(<FaceEnrollmentSection />);

    expect(await screen.findByRole('button', { name: 'Đăng ký khuôn mặt' })).toBeInTheDocument();
    expect(screen.getByText('Gửi lúc 10:00 · 01/11/2026')).toBeInTheDocument();
  });

  it('shows the server error when the status cannot be loaded', async () => {
    vi.spyOn(ShiftService, 'getMyFace').mockRejectedValue(new ApiError('Máy chủ bận.', 503));
    render(<FaceEnrollmentSection />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Máy chủ bận.');
    expect(screen.queryByText('Đang tải trạng thái…')).not.toBeInTheDocument();
  });

  it('uses the fallback message when the load fails without a message', async () => {
    vi.spyOn(ShiftService, 'getMyFace').mockRejectedValue(new Error(''));
    render(<FaceEnrollmentSection />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được trạng thái khuôn mặt.');
  });
});

describe('FaceEnrollmentSection – enrolling with preview & lock', () => {
  const startEnrolment = async () => {
    render(<FaceEnrollmentSection />);
    await screen.findByText('Chưa đăng ký khuôn mặt');
    fireEvent.click(screen.getByRole('button', { name: 'Đăng ký khuôn mặt' }));
    return screen.getByRole('checkbox', { name: /Nghị định 13\/2023/ });
  };

  it('requires the consent checkbox before showing the camera', async () => {
    const consent = await startEnrolment();
    const continueButton = screen.getByRole('button', { name: 'Tiếp tục' });
    expect(continueButton).toBeDisabled();

    fireEvent.click(consent);
    expect(continueButton).toBeEnabled();
    expect(ShiftService.getFaceChallenge).not.toHaveBeenCalled();

    fireEvent.click(continueButton);
    expect(await screen.findByText('Chụp khuôn mặt để đăng ký')).toBeInTheDocument();
    expect(ShiftService.getFaceChallenge).toHaveBeenCalledTimes(1);
  });

  it('shows a spinner on the consent button while the challenge loads', async () => {
    let resolveChallenge: (value: 'turnLeft') => void = () => undefined;
    vi.spyOn(ShiftService, 'getFaceChallenge').mockImplementation(
      () => new Promise((resolve) => (resolveChallenge = resolve)),
    );
    await startEnrolment();
    fireEvent.click(screen.getByRole('checkbox', { name: /Nghị định 13\/2023/ }));
    const continueButton = screen.getByRole('button', { name: 'Tiếp tục' });
    fireEvent.click(continueButton);

    await waitFor(() => expect(continueButton).toBeDisabled());
    expect(continueButton.querySelector('svg')).not.toBeNull();
    resolveChallenge('turnLeft');
    expect(await screen.findByText('Chụp khuôn mặt để đăng ký')).toBeInTheDocument();
  });

  it('cancels the consent step', async () => {
    await startEnrolment();
    fireEvent.click(screen.getByRole('button', { name: 'Huỷ' }));
    expect(screen.queryByRole('checkbox', { name: /Nghị định 13\/2023/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đăng ký khuôn mặt' })).toBeInTheDocument();
  });

  it('shows the captured face preview inside the section, then locks after clicking Đăng ký', async () => {
    const enroll = vi
      .spyOn(ShiftService, 'enrollFace')
      .mockResolvedValue(enrollment({ status: 'PendingApproval', createdAt: '2026-11-04T02:00:00Z' }));
    await startEnrolment();
    fireEvent.click(screen.getByRole('checkbox', { name: /Nghị định 13\/2023/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));

    // Preview step appears first; enrollFace is not called until staff clicks Đăng ký.
    const previewImg = await screen.findByAltText('Xem trước khuôn mặt đã chụp', undefined, { timeout: 8000 });
    expect(previewImg).toHaveAttribute('src', 'data:image/jpeg;base64,frame');
    expect(screen.getByRole('button', { name: 'Chụp lại' })).toBeEnabled();
    expect(enroll).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Đăng ký' }));

    await waitFor(() => expect(enroll).toHaveBeenCalledTimes(1));
    const [images, challenge, consent] = enroll.mock.calls[0];
    expect(images).toHaveLength(5);
    expect(images.every((image) => image.startsWith('data:image/jpeg'))).toBe(true);
    expect(challenge).toBe('turnLeft');
    expect(consent).toBe(true);

    expect(
      await screen.findByText('Đã gửi đăng ký khuôn mặt. Vui lòng chờ quản lý duyệt.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Chờ quản lý duyệt')).toBeInTheDocument();
    expect(screen.getByAltText('Khuôn mặt đã gửi duyệt')).toBeInTheDocument();
    // Locked: no action buttons left while waiting for manager approval.
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('lets the staff retake their face before submitting', async () => {
    const enroll = vi.spyOn(ShiftService, 'enrollFace');
    await startEnrolment();
    fireEvent.click(screen.getByRole('checkbox', { name: /Nghị định 13\/2023/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));

    await screen.findByAltText('Xem trước khuôn mặt đã chụp', undefined, { timeout: 8000 });
    poseQueue = [NO_FACE, FRONTAL(0), FRONTAL(0.01), FRONTAL(0.02), TURNED(0.35), TURNED(0.36)];
    fireEvent.click(screen.getByRole('button', { name: 'Chụp lại' }));

    await waitFor(() => expect(ShiftService.getFaceChallenge).toHaveBeenCalledTimes(2));
    await screen.findByAltText('Xem trước khuôn mặt đã chụp', undefined, { timeout: 8000 });
    expect(enroll).not.toHaveBeenCalled();
  });

  it('says that the enrolment is being sent while the request runs', async () => {
    let resolveEnroll: (value: FaceEnrollmentInfo) => void = () => undefined;
    vi.spyOn(ShiftService, 'enrollFace').mockImplementation(() => new Promise((resolve) => (resolveEnroll = resolve)));
    await startEnrolment();
    fireEvent.click(screen.getByRole('checkbox', { name: /Nghị định 13\/2023/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));

    await screen.findByAltText('Xem trước khuôn mặt đã chụp', undefined, { timeout: 8000 });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng ký' }));

    expect(await screen.findByText('Đang gửi đăng ký khuôn mặt…')).toBeInTheDocument();
    expect(screen.queryByAltText('Xem trước khuôn mặt đã chụp')).not.toBeInTheDocument();

    resolveEnroll(enrollment());
    expect(await screen.findByText(/Đã gửi đăng ký khuôn mặt/)).toBeInTheDocument();
  });

  it('returns to the consent step when the server reports FACE_CONSENT_REQUIRED', async () => {
    vi.spyOn(ShiftService, 'enrollFace').mockRejectedValue(
      new ApiError('Ảnh không hợp lệ.', 400, undefined, 'FACE_CONSENT_REQUIRED'),
    );
    await startEnrolment();
    fireEvent.click(screen.getByRole('checkbox', { name: /Nghị định 13\/2023/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));

    await screen.findByAltText('Xem trước khuôn mặt đã chụp', undefined, { timeout: 8000 });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng ký' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Ảnh không hợp lệ.');
    expect(screen.getByText(/Bạn cần đánh dấu đồng ý/)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Nghị định 13\/2023/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tiếp tục' })).toBeEnabled();
  });

  it('stays on the preview step so staff can retry or retake on a transient server error', async () => {
    vi.spyOn(ShiftService, 'enrollFace').mockRejectedValue(
      new ApiError('Dịch vụ khuôn mặt bận.', 503, undefined, 'FACE_SERVICE_UNAVAILABLE'),
    );
    await startEnrolment();
    fireEvent.click(screen.getByRole('checkbox', { name: /Nghị định 13\/2023/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));

    await screen.findByAltText('Xem trước khuôn mặt đã chụp', undefined, { timeout: 8000 });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng ký' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Dịch vụ khuôn mặt bận.');
    expect(screen.getByAltText('Xem trước khuôn mặt đã chụp')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chụp lại' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Đăng ký' })).toBeEnabled();
  });

  it('shows an error when the challenge cannot be loaded', async () => {
    vi.spyOn(ShiftService, 'getFaceChallenge').mockRejectedValue(new Error(''));
    await startEnrolment();
    fireEvent.click(screen.getByRole('checkbox', { name: /Nghị định 13\/2023/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Không lấy được thử thách khuôn mặt.');
    expect(screen.getByRole('checkbox', { name: /Nghị định 13\/2023/ })).toBeInTheDocument();
  });

  it('goes back to the consent step when the camera step is cancelled', async () => {
    await startEnrolment();
    fireEvent.click(screen.getByRole('checkbox', { name: /Nghị định 13\/2023/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    await screen.findByText('Chụp khuôn mặt để đăng ký');

    vi.spyOn(ShiftService, 'checkFacePose').mockImplementation(() => new Promise(() => undefined));
    fireEvent.click(screen.getByRole('button', { name: 'Huỷ' }));

    expect(await screen.findByText(/Nghị định 13\/2023/)).toBeInTheDocument();
    expect(screen.queryByText('Chụp khuôn mặt để đăng ký')).not.toBeInTheDocument();
  });
});

describe('FaceEnrollmentSection – camera errors', () => {
  it('reports a camera that cannot be opened and retries', async () => {
    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce(new Error('Không có camera'))
      .mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] });
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });

    render(<FaceEnrollmentSection />);
    await screen.findByText('Chưa đăng ký khuôn mặt');
    fireEvent.click(screen.getByRole('button', { name: 'Đăng ký khuôn mặt' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Nghị định 13\/2023/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));

    const alert = await screen.findByRole('alert', undefined, { timeout: 8000 });
    expect(alert).toHaveTextContent('Không có camera');
    poseQueue = [NO_FACE, FRONTAL(0), FRONTAL(0.01), FRONTAL(0.02), TURNED(0.35), TURNED(0.36)];
    fireEvent.click(
      within(screen.getByText('Chụp khuôn mặt để đăng ký').closest('div')!).getByRole('button', { name: 'Thử lại' }),
    );
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
  });
});
