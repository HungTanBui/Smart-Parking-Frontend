import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ScheduleTab } from '../ScheduleTab';
import { ShiftService } from '@/services/api/shift.service';
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-16T00:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
describe('ScheduleTab', () => {
  it('shows an empty schedule and navigates weeks', async () => {
    const get = vi
      .spyOn(ShiftService, 'getSchedule')
      .mockResolvedValue({ from: '2026-11-16', to: '2026-11-22', staff: [], assignments: [] });
    vi.spyOn(ShiftService, 'getShifts').mockResolvedValue([]);
    vi.spyOn(ShiftService, 'getPositions').mockResolvedValue([]);
    render(<ScheduleTab lotId="lot" version={0} onChanged={vi.fn()} />);
    expect(await screen.findByText('Bãi chưa có nhân viên nào đang trực.')).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('lot', '2026-11-16', '2026-11-22');
    fireEvent.click(screen.getByRole('button', { name: 'Tuần sau' }));
    await waitFor(() => expect(get).toHaveBeenCalledWith('lot', '2026-11-23', '2026-11-29'));
  });
});

describe('schedule interactions', () => {
  it('opens assignment details and switches to the staff view', async () => {
    const shift = {
      id: 's1',
      name: 'Sáng',
      startTime: '06:00',
      endTime: '14:00',
      breakMinutes: 0,
      breakStartTime: null,
      breakEndTime: null,
      isOvernight: false,
      paidMinutes: 480,
      isActive: true,
    };
    const assignment = {
      id: 'a1',
      shiftId: 's1',
      shiftName: 'Sáng',
      staffUserId: 'u1',
      workDate: '2026-11-16',
      positionId: 'p1',
      position: 'Cổng',
      note: null,
      startsAt: '2026-11-15T23:00:00Z',
      endsAt: '2026-11-16T07:00:00Z',
      breakMinutes: 0,
      breakStartsAt: null,
      breakEndsAt: null,
      lotId: 'lot',
      lotName: null,
      attendance: null,
      phase: 'Upcoming' as const,
      isLate: false,
      lateMinutes: 0,
      isEarlyLeave: false,
      earlyLeaveMinutes: 0,
    };
    vi.spyOn(ShiftService, 'getSchedule').mockResolvedValue({
      from: '2026-11-16',
      to: '2026-11-22',
      staff: [{ staffUserId: 'u1', fullName: 'An' }],
      assignments: [assignment],
    });
    vi.spyOn(ShiftService, 'getShifts').mockResolvedValue([
      shift,
      { ...shift, id: 's2', name: 'Later', startTime: '15:00' },
    ]);
    const remove = vi.spyOn(ShiftService, 'removeAssignment').mockResolvedValue(undefined);
    vi.spyOn(ShiftService, 'getPositions').mockResolvedValue([
      { id: 'p1', name: 'Cổng', sortOrder: 10, isActive: true },
    ]);
    render(<ScheduleTab lotId="lot" version={0} onChanged={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sáng 06:00–14:00 Cổng ngày 16/11/2026 của An' }));
    expect(screen.getByRole('dialog', { name: 'Chi tiết phân công' })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Đóng' })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Tuần trước/ }));
    fireEvent.click(screen.getByRole('button', { name: /Tuần này/ }));
    fireEvent.change(screen.getByLabelText(/Làm nổi bật/), { target: { value: 'u1' } });
    fireEvent.change(screen.getByLabelText('Cách xem lịch'), { target: { value: 'staff' } });
    expect(screen.getByRole('table', { name: 'Lịch phân công ca theo nhân viên và ngày' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Phân công cho An ngày 17/11/2026' }));
    expect(screen.getByRole('dialog', { name: 'Phân công ca' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Hủy$/ }));
    fireEvent.click(screen.getByRole('button', { name: /Sáng 06:00.*Cổng ngày 16/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Bỏ phân công$/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Bỏ phân công$/ }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith('lot', 'a1'));
  });
});

it('opens a grouped schedule cell and its assignment', async () => {
  const shift = {
    id: 's1',
    name: 'Sáng',
    startTime: '06:00',
    endTime: '14:00',
    breakMinutes: 0,
    breakStartTime: null,
    breakEndTime: null,
    isOvernight: false,
    paidMinutes: 480,
    isActive: true,
  };
  const assignment = {
    id: 'a1',
    shiftId: 's1',
    shiftName: 'Sáng',
    staffUserId: 'u1',
    workDate: '2026-11-16',
    positionId: 'p1',
    position: 'Cổng',
    note: null,
    startsAt: '2026-11-15T23:00:00Z',
    endsAt: '2026-11-16T07:00:00Z',
    breakMinutes: 0,
    breakStartsAt: null,
    breakEndsAt: null,
    lotId: 'lot',
    lotName: null,
    attendance: null,
    phase: 'Upcoming' as const,
    isLate: false,
    lateMinutes: 0,
    isEarlyLeave: false,
    earlyLeaveMinutes: 0,
  };
  vi.spyOn(ShiftService, 'getSchedule').mockResolvedValue({
    from: '2026-11-16',
    to: '2026-11-22',
    staff: [
      { staffUserId: 'u1', fullName: 'An' },
      { staffUserId: 'u2', fullName: 'Bob' },
      { staffUserId: 'u3', fullName: 'Carol' },
    ],
    assignments: [
      assignment,
      { ...assignment, id: 'a2', staffUserId: 'u2' },
      { ...assignment, id: 'a3', shiftId: 'archived', shiftName: 'Archived' },
    ],
  });
  vi.spyOn(ShiftService, 'getShifts').mockResolvedValue([shift]);
  vi.spyOn(ShiftService, 'getPositions').mockResolvedValue([{ id: 'p1', name: 'Gate', sortOrder: 10, isActive: true }]);
  const assign = vi.spyOn(ShiftService, 'assignShifts').mockResolvedValue([assignment]);
  render(<ScheduleTab lotId="lot" version={0} onChanged={vi.fn()} />);
  await screen.findByRole('option', { name: 'Carol' });
  fireEvent.change(screen.getByLabelText(/Làm nổi bật/), { target: { value: 'u3' } });
  const cell = await screen.findByRole('button', { name: /Sáng ngày 16\/11\/2026: 2/ });
  fireEvent.click(cell);
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: /^\u0110.ng$/ })[1]);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/Làm nổi bật/), { target: { value: '' } });
  fireEvent.click(cell);
  fireEvent.click(screen.getByRole('button', { name: /Phân công thêm/ }));
  fireEvent.click(screen.getAllByRole('button', { name: /^Phân công$/ }).at(-1)!);
  await waitFor(() => expect(assign).toHaveBeenCalled());
  fireEvent.click(cell);
  fireEvent.click(screen.getByRole('button', { name: /Sáng 06:00.*An/ }));
  expect(screen.getByRole('dialog', { name: /Chi tiết phân công/ })).toBeInTheDocument();
});

describe('vacancies, late marks and replacement flow', () => {
  const shift = {
    id: 's1',
    name: 'Sáng',
    startTime: '06:00',
    endTime: '14:00',
    breakMinutes: 0,
    breakStartTime: null,
    breakEndTime: null,
    isOvernight: false,
    paidMinutes: 480,
    isActive: true,
  };

  const baseAssignment = {
    id: 'a1',
    shiftId: 's1',
    shiftName: 'Sáng',
    staffUserId: 'u1',
    workDate: '2026-11-18',
    positionId: 'p1',
    position: 'Cổng',
    note: null,
    startsAt: '2026-11-17T23:00:00Z',
    endsAt: '2026-11-18T07:00:00Z',
    breakMinutes: 0,
    breakStartsAt: null,
    breakEndsAt: null,
    lotId: 'lot',
    lotName: null,
    attendance: null,
    phase: 'Upcoming' as const,
    isLate: false,
    lateMinutes: 0,
    isEarlyLeave: false,
    earlyLeaveMinutes: 0,
  };

  it('renders vacancy chip, day badge, and resolves a vacancy via VacancyDialog', async () => {
    const getSchedule = vi.spyOn(ShiftService, 'getSchedule').mockResolvedValue({
      from: '2026-11-16',
      to: '2026-11-22',
      staff: [
        { staffUserId: 'u1', fullName: 'Nguyễn An' },
        { staffUserId: 'u2', fullName: 'Trần Bình' },
      ],
      assignments: [],
      vacancies: [
        {
          id: 'vac-1',
          shiftId: 's1',
          shiftName: 'Sáng',
          workDate: '2026-11-18',
          startsAt: '2026-11-17T23:00:00Z',
          endsAt: '2026-11-18T07:00:00Z',
          positionId: 'p1',
          positionName: 'Cổng',
          formerStaffUserId: 'u1',
          formerStaffName: 'Nguyễn An',
          reason: 'Leave',
          reasonText: 'nghỉ phép',
        },
      ],
    });
    vi.spyOn(ShiftService, 'getShifts').mockResolvedValue([shift]);
    vi.spyOn(ShiftService, 'getPositions').mockResolvedValue([{ id: 'p1', name: 'Cổng', sortOrder: 10, isActive: true }]);
    vi.spyOn(ShiftService, 'getVacancyCandidates').mockResolvedValue([
      { staffUserId: 'u2', fullName: 'Trần Bình', available: true, reason: null },
    ]);
    const fillSpy = vi.spyOn(ShiftService, 'fillVacancy').mockResolvedValue(baseAssignment);
    const onChanged = vi.fn();

    render(<ScheduleTab lotId="lot" version={0} onChanged={onChanged} />);

    expect(await screen.findByText('1 ca thiếu người')).toBeInTheDocument();
    expect(screen.getByText('Thiếu 1 người')).toBeInTheDocument();
    expect(screen.getByText('Lý do: nghỉ phép (Nguyễn An)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Ca trống Sáng ngày 18\/11\/2026/ }));
    expect(screen.getByRole('dialog', { name: 'Ca thiếu người' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('radio', { name: /Trần Bình/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Xếp người này' }));

    await waitFor(() => expect(fillSpy).toHaveBeenCalledWith('lot', 'vac-1', 'u2'));
    expect(onChanged).toHaveBeenCalledWith('Đã xếp Trần Bình vào Sáng ngày 18/11/2026.');
    await waitFor(() => expect(getSchedule).toHaveBeenCalledTimes(2));
  });

  it('renders late without clock-in chips while keeping Absent chips separate, and replaces unstarted assignment', async () => {
    const getSchedule = vi.spyOn(ShiftService, 'getSchedule').mockResolvedValue({
      from: '2026-11-16',
      to: '2026-11-22',
      staff: [
        { staffUserId: 'u1', fullName: 'Nguyễn An' },
        { staffUserId: 'u2', fullName: 'Trần Bình' },
        { staffUserId: 'u3', fullName: 'Lê Chi' },
      ],
      assignments: [
        { ...baseAssignment, id: 'a-late', staffUserId: 'u1', workDate: '2026-11-16', phase: 'Open', isMissingClockIn: true, lateMinutes: 20 },
        { ...baseAssignment, id: 'a-absent', staffUserId: 'u2', workDate: '2026-11-17', phase: 'Absent', isMissingClockIn: true, lateMinutes: 0 },
        { ...baseAssignment, id: 'a-future', staffUserId: 'u1', workDate: '2026-11-18', phase: 'Upcoming', isLate: false, lateMinutes: 0 },
      ],
      vacancies: [],
    });
    vi.spyOn(ShiftService, 'getShifts').mockResolvedValue([shift]);
    vi.spyOn(ShiftService, 'getPositions').mockResolvedValue([{ id: 'p1', name: 'Cổng', sortOrder: 10, isActive: true }]);
    vi.spyOn(ShiftService, 'getReplacements').mockResolvedValue([
      { staffUserId: 'u3', fullName: 'Lê Chi', available: true, reason: null },
    ]);
    const replaceSpy = vi.spyOn(ShiftService, 'replaceStaff').mockResolvedValue({ ...baseAssignment, staffUserId: 'u3' });
    const onChanged = vi.fn();

    render(<ScheduleTab lotId="lot" version={0} onChanged={onChanged} />);

    expect(await screen.findByText('Chưa chấm công (20 phút)')).toBeInTheDocument();
    expect(screen.getAllByText(/^Chưa chấm công \(/)).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Sáng 06:00–14:00 Cổng ngày 18/11/2026 của Nguyễn An' }));
    fireEvent.click(screen.getByRole('button', { name: 'Đổi người' }));
    expect(screen.getByRole('dialog', { name: 'Đổi người trực' })).toBeInTheDocument();

    fireEvent.click(await screen.findByRole('radio', { name: /Lê Chi/ }));
    fireEvent.change(screen.getByLabelText(/Lý do đổi/), { target: { value: 'Bận việc riêng' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đổi' }));

    await waitFor(() => expect(replaceSpy).toHaveBeenCalledWith('lot', 'a-future', 'u3', 'Bận việc riêng'));
    expect(onChanged).toHaveBeenCalledWith('Đã đổi Nguyễn An sang Lê Chi');
    await waitFor(() => expect(getSchedule).toHaveBeenCalledTimes(2));
  });

  it('renders archived shift vacancies, warnings, errors, and closes replace/vacancy dialogs', async () => {
    vi.spyOn(ShiftService, 'getSchedule')
      .mockRejectedValueOnce(new Error('Lỗi tải lịch'))
      .mockResolvedValue({
        from: '2026-11-16',
        to: '2026-11-22',
        staff: [
          { staffUserId: 'u1', fullName: 'Nguyễn An' },
          { staffUserId: 'u2', fullName: null },
        ],
        assignments: [
          {
            ...baseAssignment,
            id: 'a-late',
            staffUserId: 'u1',
            workDate: '2026-11-16',
            phase: 'Open',
            isMissingClockIn: true,
            lateMinutes: 15,
            breakStartsAt: '2026-11-16T02:00:00Z',
            breakEndsAt: '2026-11-16T02:30:00Z',
            breakMinutes: 30,
          },
          {
            ...baseAssignment,
            id: 'a-upcoming',
            staffUserId: 'u2',
            workDate: '2026-11-17',
            phase: 'Upcoming',
          },
        ],
        vacancies: [
          {
            id: 'vac-arch',
            shiftId: 's-archived',
            shiftName: 'Ca đêm cũ',
            workDate: '2026-11-18',
            startsAt: '2026-11-18T15:00:00Z',
            endsAt: '2026-11-18T23:00:00Z',
            positionId: 'p1',
            positionName: 'Cổng',
            formerStaffUserId: 'u1',
            formerStaffName: null,
            reason: 'Leave',
            reasonText: 'nghỉ phép',
          },
        ],
        warnings: [{ staffUserId: 'u1', code: 'OVER_WEEKLY_HOURS', date: '2026-11-16', message: 'Vượt 48 giờ' }],
      });
    vi.spyOn(ShiftService, 'getShifts').mockResolvedValue([shift]);
    vi.spyOn(ShiftService, 'getPositions').mockResolvedValue([{ id: 'p1', name: 'Cổng', sortOrder: 10, isActive: true }]);
    vi.spyOn(ShiftService, 'getVacancyCandidates').mockResolvedValue([]);
    vi.spyOn(ShiftService, 'getReplacements').mockResolvedValue([]);

    render(<ScheduleTab lotId="lot" version={0} onChanged={vi.fn()} />);
    expect(await screen.findByText('Lỗi tải lịch')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByText(/Lịch tuần này vi phạm thời giờ làm việc/)).toBeInTheDocument();
    expect(screen.getByText('Ca đêm cũ')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Ca trống Ca đêm cũ/ }));
    expect(screen.getByRole('dialog', { name: 'Ca thiếu người' })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Đóng' })[0]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sáng 06:00–14:00 Cổng ngày 17\/11\/2026 của Không rõ tên/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Đổi người' }));
    expect(screen.getByRole('dialog', { name: 'Đổi người trực' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('removes assignments with keepVacancy checked, shows staff break/late chips, and opens assign dialogs', async () => {
    vi.spyOn(ShiftService, 'getSchedule').mockResolvedValue({
      from: '2026-11-16',
      to: '2026-11-22',
      staff: [
        { staffUserId: 'u1', fullName: 'Nguyễn An' },
        { staffUserId: 'u2', fullName: null },
      ],
      assignments: [
        {
          ...baseAssignment,
          id: 'a-late',
          staffUserId: 'u1',
          workDate: '2026-11-16',
          phase: 'Open',
          isMissingClockIn: true,
          lateMinutes: 15,
          breakStartsAt: '2026-11-16T02:00:00Z',
          breakEndsAt: '2026-11-16T02:30:00Z',
          breakMinutes: 30,
        },
        {
          ...baseAssignment,
          id: 'a-upcoming',
          staffUserId: 'u2',
          workDate: '2026-11-17',
          phase: 'Upcoming',
        },
      ],
      vacancies: [],
    });
    vi.spyOn(ShiftService, 'getShifts').mockResolvedValue([shift]);
    vi.spyOn(ShiftService, 'getPositions').mockResolvedValue([{ id: 'p1', name: 'Cổng', sortOrder: 10, isActive: true }]);
    const removeSpy = vi.spyOn(ShiftService, 'removeAssignment').mockResolvedValue(undefined);

    render(<ScheduleTab lotId="lot" version={0} onChanged={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: /Sáng 06:00–14:00 Cổng ngày 17\/11\/2026 của Không rõ tên/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Bỏ phân công$/ }));
    const keepVacCheckbox = screen.getByRole('checkbox', { name: 'Giữ ô trống để tìm người thay' });
    fireEvent.click(keepVacCheckbox);
    expect(keepVacCheckbox).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: /^Bỏ phân công$/ }));
    await waitFor(() => expect(removeSpy).toHaveBeenCalledWith('lot', 'a-upcoming', true));

    fireEvent.click(screen.getByRole('button', { name: /^Phân công$/ }));
    expect(screen.getByRole('dialog', { name: 'Phân công ca' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));

    fireEvent.click(screen.getByRole('button', { name: 'Phân công Sáng ngày 19/11/2026' }));
    expect(screen.getByRole('dialog', { name: 'Phân công ca' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));

    fireEvent.change(screen.getByLabelText('Cách xem lịch'), { target: { value: 'staff' } });
    expect(screen.getByText(/nghỉ 09:00–09:30/)).toBeInTheDocument();
    expect(screen.getByText(/Chưa chấm công \(15 phút\)/)).toBeInTheDocument();
  });

  it('shows shiftsQuery error and closes grouped openCell dialog via Escape', async () => {
    vi.spyOn(ShiftService, 'getSchedule').mockResolvedValue({
      from: '2026-11-16',
      to: '2026-11-22',
      staff: [
        { staffUserId: 'u1', fullName: 'An' },
        { staffUserId: 'u2', fullName: 'Bình' },
      ],
      assignments: [
        { ...baseAssignment, id: 'a1', staffUserId: 'u1', workDate: '2026-11-16', phase: 'Open', isMissingClockIn: true, lateMinutes: 10 },
        { ...baseAssignment, id: 'a2', staffUserId: 'u2', workDate: '2026-11-16' },
      ],
      vacancies: [],
    });
    vi.spyOn(ShiftService, 'getShifts').mockRejectedValue(new Error('Lỗi tải ca'));
    vi.spyOn(ShiftService, 'getPositions').mockResolvedValue([]);

    render(<ScheduleTab lotId="lot" version={0} onChanged={vi.fn()} />);
    expect(await screen.findByText('Lỗi tải ca')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sáng ngày 16\/11\/2026: 2/ }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
