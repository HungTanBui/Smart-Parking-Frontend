import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Wallet,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import { useWalletStore } from '@/stores/useWalletStore';
import { useUserStore } from '@/stores/useUserStore';
import { WalletTransaction } from '@/domain/entities/wallet.entity';
import { VirtualWalletCard } from './components/VirtualWalletCard';
import { WalletToolsPanel } from './components/WalletToolsPanel';
import { WalletUtilitiesGrid } from './components/WalletUtilitiesGrid';
import { LoyaltyPointCard } from './components/LoyaltyPointCard';
import { RedeemConfirmModal } from './components/RedeemConfirmModal';
import { LoyaltyPointHistoryModal } from './components/LoyaltyPointHistoryModal';
import { TopupModal } from './components/TopupModal';
import { WithdrawModal } from './components/WithdrawModal';
import { TransferModal } from './components/TransferModal';
import { WalletQrModal } from './components/WalletQrModal';
import { WalletSettingsModal } from './components/WalletSettingsModal';
import { TransactionReceiptModal } from './components/TransactionReceiptModal';
import { MonthlyPassModal } from './components/MonthlyPassModal';
import { VoucherModal } from './components/VoucherModal';
import { ScanQrModal } from './components/ScanQrModal';
import { TransactionHistoryList } from './components/TransactionHistoryList';

export const WalletPage: React.FC = () => {
  const navigate = useNavigate();
  const { userName } = useUserStore();
  const {
    wallet,
    transactions,
    isLoading,
    fetchWallet,
    fetchTransactions,
    toggleHideBalance,
    redeemPoints,
    adjustPoints,
    setPoints,
  } = useWalletStore();

  const [isTopupOpen, setIsTopupOpen] = useState(false);
  const [isWithdrawOpen, setIsWithdrawOpen] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMonthlyPassOpen, setIsMonthlyPassOpen] = useState(false);
  const [isVoucherOpen, setIsVoucherOpen] = useState(false);
  const [isScanQrOpen, setIsScanQrOpen] = useState(false);
  const [isRedeemOpen, setIsRedeemOpen] = useState(false);
  const [isPointHistoryOpen, setIsPointHistoryOpen] = useState(false);
  const [selectedTx, setSelectedTx] = useState<WalletTransaction | null>(null);

  useEffect(() => {
    fetchWallet();
    fetchTransactions();
  }, [fetchWallet, fetchTransactions]);

  // Tính tổng chi tiêu trong tháng hiện tại
  const monthlySpent = useMemo(() => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    return transactions
      .filter((t) => {
        const d = new Date(t.timestamp);
        return (
          d.getMonth() === currentMonth &&
          d.getFullYear() === currentYear &&
          t.amount < 0 &&
          t.type !== 'withdraw'
        );
      })
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);
  }, [transactions]);

  const handleRedeemPoints = async () => {
    if (!wallet || wallet.points < 100) {
      toast.error('Bạn cần tối thiểu 100 điểm để đổi voucher đỗ xe');
      return;
    }

    const success = await redeemPoints(100);
    if (success) {
      toast.success('Đổi 100 điểm lấy 10.000 ₫ tiền thưởng thành công!');
    } else {
      toast.error('Đổi điểm thưởng thất bại');
    }
  };

  const handleOpenVat = () => {
    const vatTx = transactions.find((t) => t.vat);
    if (vatTx) {
      setSelectedTx(vatTx);
      toast.info('Hiển thị thông tin hóa đơn GTGT điện tử gần nhất');
    } else {
      toast.info('Tất cả giao dịch đỗ xe đều tự động phát hành hóa đơn GTGT điện tử.');
    }
  };

  const handleFilterMonthlySpent = () => {
    toast.info(`Tổng chi tiêu tháng này: ${monthlySpent.toLocaleString('vi-VN')} ₫`);
  };

  const handleOpenSupport = () => {
    toast.info('Tổng đài hỗ trợ SPACEIN 24/7: 1900 6868 (Miễn phí cuộc gọi)');
  };

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] transition-colors duration-300">
      <LotDetailHeader activeTab="profile" />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-12">
        {/* Page Title & Status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-[var(--text-main)] flex items-center gap-2.5">

              <span>Ví điện tử SPACEIN</span>
            </h1>

          </div>

          {wallet?.status === 'locked' && (
            <div className="px-3.5 py-1.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs font-bold flex items-center gap-2">
              <ShieldAlert size={14} />
              <span>Ví đang tạm khóa</span>
            </div>
          )}
        </div>

        {/* Hàng trên: Card số dư được kéo dài + Các công cụ chính nằm kế bên ngang hàng */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch mb-6">
          {/* Cột trái: Card số dư Ví được kéo dài */}
          <div className="lg:col-span-7 flex flex-col">
            <VirtualWalletCard
              wallet={wallet}
              isLoading={isLoading}
              onToggleHideBalance={toggleHideBalance}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onOpenTopup={() => setIsTopupOpen(true)}
              onOpenWithdraw={() => setIsWithdrawOpen(true)}
            />
          </div>

          {/* Cột phải: Các công cụ Rút tiền, Chuyển tiền, Mã QR, Cài đặt nằm ngang hàng với card */}
          <div className="lg:col-span-5 flex flex-col">
            <WalletToolsPanel
              onOpenWithdraw={() => setIsWithdrawOpen(true)}
              onOpenTransfer={() => setIsTransferOpen(true)}
              onOpenQr={() => setIsQrOpen(true)}
              onOpenSettings={() => setIsSettingsOpen(true)}
              isLocked={wallet?.status === 'locked'}
            />
          </div>
        </div>

        {/* Hàng dưới: Tiện ích + Thẻ Loyal Point nằm kế bên ngang hàng, đồng bộ chiều cao */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start mb-8">
          {/* Cột trái: Tiện ích (Quét mã QR thanh toán, Vé tháng, Đặt chỗ, Voucher, Đổi điểm) */}
          <div className="lg:col-span-7 flex flex-col">
            <WalletUtilitiesGrid
              onOpenScanQr={() => setIsScanQrOpen(true)}
              onOpenMonthlyPass={() => setIsMonthlyPassOpen(true)}
              onNavigateBooking={() => navigate('/find')}
              onOpenVouchers={() => setIsVoucherOpen(true)}
              onOpenRedeem={() => setIsRedeemOpen(true)}
            />
          </div>

          {/* Cột phải: Thẻ Loyal Point kế bên */}
          <div className="lg:col-span-5 flex flex-col">
            <LoyaltyPointCard
              wallet={wallet}
              onRedeemPoints={() => setIsRedeemOpen(true)}
              onViewHistory={() => setIsPointHistoryOpen(true)}
              onAdjustPoints={adjustPoints}
              onSetPoints={setPoints}
            />
          </div>
        </div>

        {/* Bottom Section: Transaction History */}
        <TransactionHistoryList
          transactions={transactions}
          isLoading={isLoading}
          onSelectTransaction={(tx) => setSelectedTx(tx)}
          onOpenTopup={() => setIsTopupOpen(true)}
        />
      </main>

      {/* Modals */}
      <TopupModal isOpen={isTopupOpen} onClose={() => setIsTopupOpen(false)} />
      <WithdrawModal isOpen={isWithdrawOpen} onClose={() => setIsWithdrawOpen(false)} />
      <TransferModal isOpen={isTransferOpen} onClose={() => setIsTransferOpen(false)} />
      <WalletQrModal
        isOpen={isQrOpen}
        onClose={() => setIsQrOpen(false)}
        wallet={wallet}
        userName={userName || 'Khách hàng SPACEIN'}
      />
      <WalletSettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      <MonthlyPassModal isOpen={isMonthlyPassOpen} onClose={() => setIsMonthlyPassOpen(false)} />
      <VoucherModal isOpen={isVoucherOpen} onClose={() => setIsVoucherOpen(false)} />
      <ScanQrModal isOpen={isScanQrOpen} onClose={() => setIsScanQrOpen(false)} />
      <TransactionReceiptModal transaction={selectedTx} onClose={() => setSelectedTx(null)} />
      <RedeemConfirmModal isOpen={isRedeemOpen} onClose={() => setIsRedeemOpen(false)} />
      <LoyaltyPointHistoryModal isOpen={isPointHistoryOpen} onClose={() => setIsPointHistoryOpen(false)} />
    </div>
  );
};

export default WalletPage;
