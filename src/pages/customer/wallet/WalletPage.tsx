import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Wallet,
  ShieldAlert,
  KeyRound,
  AlertTriangle,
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
import { SetWalletPinModal } from './components/SetWalletPinModal';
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
  const [isSetPinOpen, setIsSetPinOpen] = useState(false);
  const [selectedTx, setSelectedTx] = useState<WalletTransaction | null>(null);

  useEffect(() => {
    fetchWallet();
    fetchTransactions();
  }, [fetchWallet, fetchTransactions]);

  // Tự động nhắc nhở và bật modal đặt mã PIN nếu ví chưa được thiết lập mã PIN
  useEffect(() => {
    if (wallet && !wallet.hasPin && !isLoading) {
      setIsSetPinOpen(true);
    }
  }, [wallet?.hasPin, isLoading]);

  // Hàm chặn thao tác ví nếu chưa tạo mã PIN
  const requirePin = (action: () => void) => {
    if (wallet && !wallet.hasPin) {
      toast.warning('Vui lòng thiết lập mã PIN bảo mật trước khi sử dụng tính năng này!');
      setIsSetPinOpen(true);
      return;
    }
    action();
  };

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
              <span>Ví điện tử SPACEIN PAY</span>
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {wallet && !wallet.hasPin && !isLoading && (
              <button
                type="button"
                onClick={() => setIsSetPinOpen(true)}
                className="px-3.5 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-500 text-xs font-bold flex items-center gap-1.5 hover:bg-amber-500/25 transition-colors cursor-pointer"
              >
                <KeyRound size={14} />
                <span>Chưa kích hoạt mã PIN</span>
              </button>
            )}

            {wallet?.status === 'locked' && (
              <div className="px-3.5 py-1.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-400 text-xs font-bold flex items-center gap-2">
                <ShieldAlert size={14} />
                <span>Ví đang tạm khóa</span>
              </div>
            )}
          </div>
        </div>

        {/* Security Warning Banner when PIN is not set */}
        {wallet && !wallet.hasPin && !isLoading && (
          <div className="mb-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in duration-300">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-500 shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-[var(--text-main)]">
                  Ví của bạn chưa thiết lập mã PIN bảo mật
                </h4>
                <p className="text-xs text-[var(--text-muted)]">
                  Vui lòng tạo mã PIN 6 số để kích hoạt ví và thực hiện các giao dịch an toàn (nạp, rút, chuyển tiền, thanh toán).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsSetPinOpen(true)}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-sm transition-all flex items-center gap-1.5 shrink-0 self-start sm:self-auto cursor-pointer"
            >
              <KeyRound size={15} />
              <span>Thiết lập mã PIN ngay</span>
            </button>
          </div>
        )}

        {/* Hàng trên: Card số dư được kéo dài + Các công cụ chính nằm kế bên ngang hàng */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch mb-6">
          {/* Cột trái: Card số dư Ví được kéo dài */}
          <div className="lg:col-span-7 flex flex-col">
            <VirtualWalletCard
              wallet={wallet}
              isLoading={isLoading}
              onToggleHideBalance={toggleHideBalance}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onOpenTopup={() => requirePin(() => setIsTopupOpen(true))}
              onOpenWithdraw={() => requirePin(() => setIsWithdrawOpen(true))}
            />
          </div>

          {/* Cột phải: Các công cụ Rút tiền, Chuyển tiền, Mã QR, Cài đặt nằm ngang hàng với card */}
          <div className="lg:col-span-5 flex flex-col">
            <WalletToolsPanel
              onOpenWithdraw={() => requirePin(() => setIsWithdrawOpen(true))}
              onOpenTransfer={() => requirePin(() => setIsTransferOpen(true))}
              onOpenQr={() => requirePin(() => setIsQrOpen(true))}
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
              onOpenScanQr={() => requirePin(() => setIsScanQrOpen(true))}
              onOpenMonthlyPass={() => requirePin(() => setIsMonthlyPassOpen(true))}
              onNavigateBooking={() => navigate('/find')}
              onOpenVouchers={() => setIsVoucherOpen(true)}
              onOpenRedeem={() => requirePin(() => setIsRedeemOpen(true))}
            />
          </div>

          {/* Cột phải: Thẻ Loyal Point kế bên */}
          <div className="lg:col-span-5 flex flex-col">
            <LoyaltyPointCard
              wallet={wallet}
              onRedeemPoints={() => requirePin(() => setIsRedeemOpen(true))}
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
          onOpenTopup={() => requirePin(() => setIsTopupOpen(true))}
        />
      </main>

      {/* Modals */}
      <SetWalletPinModal isOpen={isSetPinOpen} onClose={() => setIsSetPinOpen(false)} />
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
