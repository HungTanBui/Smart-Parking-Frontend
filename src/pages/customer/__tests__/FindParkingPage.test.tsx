import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import FindParkingPage from '../FindParkingPage';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('FindParkingPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render search bar, 2 parking lots, and header correctly', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Search bar
    expect(screen.getByPlaceholderText('Tìm bãi xe gần bạn')).toBeInTheDocument();

    // Section title
    expect(screen.getByText('Gần bạn')).toBeInTheDocument();
    expect(screen.getByText('2 bãi xe')).toBeInTheDocument();

    // 2 lots in sidebar
    expect(screen.getAllByText('Bãi xe Nguyễn Huệ').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Bãi xe ngoài trời B').length).toBeGreaterThan(0);

    // Check status preview button
    expect(screen.getByText('Quy chuẩn 4 trạng thái')).toBeInTheDocument();
  });

  it('should switch active lot when clicking on Bãi xe ngoài trời B', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    // Find card for Bãi xe ngoài trời B in sidebar
    const lotBCard = screen.getAllByText('Bãi xe ngoài trời B')[0];
    fireEvent.click(lotBCard);

    // Floating card should display Bãi xe ngoài trời B details
    expect(screen.getByText('Khuôn viên Công nghệ Cao, P. Long Thạnh Mỹ, TP. Thủ Đức')).toBeInTheDocument();
    expect(screen.getByText('68 chỗ khả dụng')).toBeInTheDocument();
  });

  it('should open and close the 4-status standard modal', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    const standardBtn = screen.getByText('Quy chuẩn 4 trạng thái');
    fireEvent.click(standardBtn);

    // Modal title appears
    expect(screen.getByText('Quy chuẩn 4 trạng thái chỗ đỗ')).toBeInTheDocument();

    // Click "Đã hiểu" to close
    const closeBtn = screen.getByText('Đã hiểu');
    fireEvent.click(closeBtn);

    expect(screen.queryByText('Quy chuẩn 4 trạng thái chỗ đỗ')).not.toBeInTheDocument();
  });

  it('should navigate to lot detail page when clicking "Xem chi tiết & Đặt chỗ"', () => {
    render(
      <MemoryRouter>
        <FindParkingPage />
      </MemoryRouter>
    );

    const ctaBtn = screen.getByText('Xem chi tiết & Đặt chỗ');
    fireEvent.click(ctaBtn);

    expect(mockNavigate).toHaveBeenCalledWith('/lots/lot-central');

    // Switch to outdoor lot and click CTA
    fireEvent.click(screen.getAllByText('Bãi xe ngoài trời B')[0]);
    fireEvent.click(screen.getByText('Xem chi tiết & Đặt chỗ'));

    expect(mockNavigate).toHaveBeenCalledWith('/lots/lot-outdoor');
  });
});
