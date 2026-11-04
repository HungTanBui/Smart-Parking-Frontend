import React from 'react';
import AdminHeader from '@/components/admin/AdminHeader';

/** Ca & chấm công của Manager – trang thật được làm ở bước F2. */
const ManagerShiftsPage: React.FC = () => (
  <div className="min-h-screen bg-[var(--bg-page)]">
    <AdminHeader activeTab="shifts" />
  </div>
);

export default ManagerShiftsPage;
