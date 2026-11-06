import React from 'react';
import { Navigate } from 'react-router-dom';

/**
 * Đã hợp nhất trang lịch sử đặt chỗ vào tab Lịch sử trong trang Đặt chỗ (/booking?tab=history).
 * Trang này chuyển hướng tự động người dùng tới /booking?tab=history.
 */
export const BookingHistoryPage: React.FC = () => {
  return <Navigate to="/booking?tab=history" replace />;
};

export default BookingHistoryPage;
