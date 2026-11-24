import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  CalendarCheck,
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  Layers,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
  XCircle,
  ArrowRight,
  AlertCircle,
  Plus,
  ChevronDown,
  ChevronUp,
  FileText,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import { ConfirmDialog } from '@/components/admin/AdminUi';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ParkingLot } from '@/domain/entities/parking-lot.entity';
import { vehicleService } from '@/services/api/vehicle.service';
import { Vehicle, canVehicleUseEvSlot } from '@/domain/entities/vehicle.entity';
import { SLOT_TYPE_LABELS, type SlotTypeName } from '@/domain/entities/parking-lot-management.entity';
import { bookingService, BookableSlotDto } from '@/services/api/booking.service';
import { parkingPolicyService } from '@/services/api/parking-policy.service';
import { POLICY_ERROR_CODES, type CustomerLotPolicy } from '@/domain/entities/parking-policy.entity';
import { ParkingPolicyContent, DEFAULT_PARKING_POLICY } from '@/components/booking/ParkingPolicyContent';
import {
  subscriptionService,
  SubscriptionDto,
  SubscriptionOrderDto,
  SubscriptionPlanType,
  SubscriptionQuoteDto,
  SubscriptionStatus,
  getSubscriptionCancelRefundRule,
  isActiveSubscriptionCancellable,
  getPaidSubscriptionCancellationRefundOutcome,
} from '@/services/api/subscription.service';
import { walletService } from '@/services/api/wallet.service';
import { paymentService, PaymentType } from '@/services/api/payment.service';
import { useWalletStore } from '@/stores/useWalletStore';
import { ApiError } from '@/services/api/apiClient';

const toLocalDateInput = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const formatDateVi = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

/** Formats an ISO timestamp as date + time (`HH:mm dd/MM/yyyy`) using Vietnamese locale. */
const formatDateTimeVi = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

const getRemainingDaysInfo = (startIso: string, endIso: string, status: string) => {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  const now = Date.now();
  const totalMs = Math.max(1, end - start);
  const remainingMs = end - now;
  const remainingDays = Math.ceil(remainingMs / (1000 * 60 * 60 * 24));
  const elapsedPercent = Math.min(100, Math.max(0, ((now - start) / totalMs) * 100));
  const isExpiringSoon = status === 'Active' && remainingDays > 0 && remainingDays <= 7;
  return { remainingDays, elapsedPercent, isExpiringSoon };
};

const STATUS_LABEL: Record<string, string> = {
  Pending: 'Chờ thanh toán',
  Active: 'Đang hiệu lực',
  Expired: 'Hết hạn',
  Cancelled: 'Đã hủy',
  Failed: 'Thất bại',
};

const STATUS_CLASS: Record<string, string> = {
  Pending: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
  Active: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
  Expired: 'bg-rose-500/15 text-rose-500 border-rose-500/30',
  Cancelled: 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]',
  Failed: 'bg-rose-500/15 text-rose-500 border-rose-500/30',
};

export const MonthlySubscriptionsPage: React.FC = () => {
  const { wallet, fetchWallet } = useWalletStore();
  const [activeTab, setActiveTab] = useState<'list' | 'register'>('list');
  const [statusFilter, setStatusFilter] = useState<SubscriptionStatus | 'ALL'>('ALL');
  const [expandedSubId, setExpandedSubId] = useState<string | null>(null);

  // Master data
  const [lots, setLots] = useState<ParkingLot[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [availableSlots, setAvailableSlots] = useState<BookableSlotDto[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  // Registration form
  const [selectedLotId, setSelectedLotId] = useState<string>('');
  const [planType, setPlanType] = useState<SubscriptionPlanType>('Random');
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [plateNumber, setPlateNumber] = useState<string>('');
  const [vehicleType, setVehicleType] = useState<string>('car4');
  const [startDate, setStartDate] = useState<string>(() => toLocalDateInput(new Date()));
  const [months, setMonths] = useState<number>(1);
  const [quote, setQuote] = useState<SubscriptionQuoteDto | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // My subscriptions
  const [subscriptions, setSubscriptions] = useState<SubscriptionDto[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  // Payment modal state
  const [payingOrder, setPayingOrder] = useState<{
    orderId: string;
    amount: number;
    title: string;
  } | null>(null);
  const [walletPin, setWalletPin] = useState('');
  const [payingAction, setPayingAction] = useState(false);

  // Renewal modal state
  const [renewTarget, setRenewTarget] = useState<SubscriptionDto | null>(null);
  const [renewMonths, setRenewMonths] = useState<number>(1);
  const [renewSubmitting, setRenewSubmitting] = useState(false);

  // Parking policy consent
  const [lotPolicy, setLotPolicy] = useState<CustomerLotPolicy | null>(null);
  const [policyChecked, setPolicyChecked] = useState(false);
  const [isPolicyModalOpen, setIsPolicyModalOpen] = useState(false);

  // Paid subscription cancellation & refund dialog state
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [cancelTarget, setCancelTarget] = useState<SubscriptionDto | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelNotice, setCancelNotice] = useState<string | null>(null);

  const startIsoUtc = useMemo(() => {
    const [y, m, d] = startDate.split('-').map(Number);
    if (!y || !m || !d) return new Date().toISOString();
    const now = new Date();
    const chosen = new Date(y, m - 1, d, now.getHours(), now.getMinutes(), 0);
    return chosen < now ? now.toISOString() : chosen.toISOString();
  }, [startDate]);

  const loadSubscriptions = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await subscriptionService.getMySubscriptions(
        1,
        30,
        statusFilter === 'ALL' ? undefined : statusFilter
      );
      if (res.success && res.data) {
        setSubscriptions(res.data.items);
        setNowMs(Date.now());
      }
    } catch {
      toast.error('Không tải được danh sách vé tháng.');
    } finally {
      setLoadingList(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchWallet();
    (async () => {
      try {
        const [lotResp, vehicleResp] = await Promise.all([
          ParkingLotService.getParkingLots({ pageSize: 50 }),
          vehicleService.getMyVehicles().catch(() => [] as Vehicle[]),
        ]);
        const lotList = lotResp.items || [];
        setLots(lotList);
        if (lotList.length > 0) {
          setSelectedLotId((prev) => prev || lotList[0].id);
        }
        const vehicleList = Array.isArray(vehicleResp) ? vehicleResp : (vehicleResp?.vehicles || []);
        setVehicles(vehicleList);
        if (vehicleList.length > 0) {
          const def = vehicleList[0];
          setPlateNumber((prev) => prev || def.licensePlate);
          setVehicleType(def.vehicleType || 'car4');
        }
      } catch {
        toast.error('Không tải được danh sách bãi đỗ xe.');
      }
    })();
  }, [fetchWallet]);

  useEffect(() => {
    loadSubscriptions();
  }, [loadSubscriptions]);

  const hasUpcomingActiveSubscription = useMemo(
    () =>
      subscriptions.some(
        (s) =>
          s.status === 'Active' &&
          Number.isFinite(Date.parse(s.startDate)) &&
          Date.parse(s.startDate) > nowMs
      ),
    [subscriptions, nowMs]
  );

  useEffect(() => {
    if (!hasUpcomingActiveSubscription) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [hasUpcomingActiveSubscription]);

  useEffect(() => {
    if (!selectedLotId) {
      setLotPolicy(null);
      setPolicyChecked(false);
      return;
    }
    let cancelled = false;
    parkingPolicyService
      .getLotPolicy(selectedLotId)
      .then((policy) => {
        if (!cancelled) {
          setLotPolicy(policy);
          setPolicyChecked(Boolean(policy.accepted));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLotPolicy(null);
          setPolicyChecked(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedLotId]);

  useEffect(() => {
    if (!selectedLotId) return;
    let cancelled = false;
    setLoadingQuote(true);
    subscriptionService
      .getQuote(selectedLotId, planType, startIsoUtc, months)
      .then((res) => {
        if (!cancelled && res.success && res.data) {
          setQuote(res.data);
        }
      })
      .catch(() => {
        if (!cancelled) setQuote(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingQuote(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedLotId, planType, startIsoUtc, months]);

  useEffect(() => {
    if (!selectedLotId || planType !== 'Fixed') {
      setAvailableSlots([]);
      setSelectedSlotId('');
      return;
    }
    let cancelled = false;
    setLoadingSlots(true);
    const startDt = new Date(startIsoUtc);
    const endDt = new Date(startDt);
    endDt.setMonth(endDt.getMonth() + months);

    bookingService
      .getAvailability(selectedLotId, startDt.toISOString(), endDt.toISOString())
      .then((slots: BookableSlotDto[]) => {
        if (!cancelled) {
          setAvailableSlots(slots);
          setSelectedSlotId(slots[0]?.id || '');
        }
      })
      .catch(() => {
        if (!cancelled) setAvailableSlots([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedLotId, planType, startIsoUtc, months]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLotId) {
      toast.error('Vui lòng chọn bãi đỗ xe.');
      return;
    }
    if (!plateNumber.trim()) {
      toast.error('Vui lòng nhập biển số xe.');
      return;
    }
    if (planType === 'Fixed' && !selectedSlotId) {
      toast.error('Vui lòng chọn ô đỗ cố định.');
      return;
    }
    if (planType === 'Fixed') {
      const chosenSlot = availableSlots.find((s) => s.id === selectedSlotId);
      const isEvFixedSlot = Boolean(chosenSlot && chosenSlot.slotType?.toLowerCase() === 'ev');
      const matchedVehicle = vehicles.find(
        (v) => v.licensePlate.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() === plateNumber.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
      );
      if (isEvFixedSlot && matchedVehicle && !canVehicleUseEvSlot(matchedVehicle)) {
        toast.error('Ô đỗ sạc điện (EV) chỉ dành cho xe điện (EV) hoặc xe Hybrid. Vui lòng chọn xe phù hợp hoặc đổi sang ô tiêu chuẩn.');
        return;
      }
    }
    if (lotPolicy && !lotPolicy.accepted && !policyChecked) {
      toast.error('Vui lòng đọc và đồng ý chính sách bãi đỗ trước khi đăng ký.');
      return;
    }

    setSubmitting(true);
    try {
      if (lotPolicy && !lotPolicy.accepted) {
        try {
          const accepted = await parkingPolicyService.acceptLotPolicy(selectedLotId, lotPolicy.policyVersionId);
          setLotPolicy((prev) => (prev ? { ...prev, accepted: true, acceptedAt: accepted.acceptedAt ?? new Date().toISOString() } : prev));
        } catch (policyErr) {
          if (policyErr instanceof ApiError && policyErr.code === POLICY_ERROR_CODES.versionOutdated) {
            const refreshed = await parkingPolicyService.getLotPolicy(selectedLotId);
            setLotPolicy(refreshed);
            setPolicyChecked(Boolean(refreshed.accepted));
            toast.error('Chính sách bãi đỗ vừa được cập nhật. Vui lòng đọc và xác nhận lại.');
            setSubmitting(false);
            return;
          }
          throw policyErr;
        }
      }

      const res = await subscriptionService.createSubscription({
        parkingLotId: selectedLotId,
        planType,
        slotId: planType === 'Fixed' ? selectedSlotId : null,
        plateNumber: plateNumber.trim().toUpperCase(),
        vehicleType,
        startDate: startIsoUtc,
        months,
      });

      if (res.success && res.data) {
        toast.success(res.message || 'Tạo đơn đăng ký vé tháng thành công!');
        await loadSubscriptions();
        setActiveTab('list');
        if (res.data.pendingOrderId) {
          setPayingOrder({
            orderId: res.data.pendingOrderId,
            amount: res.data.totalAmount,
            title: `Thanh toán vé tháng ${res.data.subscriptionCode}`,
          });
        }
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Đăng ký vé tháng thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayWithWallet = async () => {
    if (!payingOrder) return;
    setPayingAction(true);
    try {
      const res = await walletService.apiPayBooking({
        bookingId: payingOrder.orderId,
        pin: walletPin.trim() || undefined,
        note: payingOrder.title,
      });
      if (res.success) {
        toast.success('Thanh toán vé tháng qua ví thành công!');
        setPayingOrder(null);
        setWalletPin('');
        await Promise.all([fetchWallet(), loadSubscriptions()]);
      } else {
        toast.error(res.message || 'Thanh toán thất bại.');
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Thanh toán qua ví thất bại.');
    } finally {
      setPayingAction(false);
    }
  };

  const handlePayWithGateway = async (method: 'vnpay' | 'payos') => {
    if (!payingOrder) return;
    setPayingAction(true);
    try {
      if (method === 'vnpay') {
        const res = await paymentService.createVnpayPaymentUrl({
          orderReferenceId: payingOrder.orderId,
          amount: payingOrder.amount,
          orderInfo: payingOrder.title,
          paymentType: PaymentType.MonthlySubscription,
        });
        const url = res.data?.paymentUrl;
        if (url) {
          window.location.href = url;
          return;
        }
      } else {
        const res = await paymentService.createPayosPaymentUrl({
          orderReferenceId: payingOrder.orderId,
          amount: payingOrder.amount,
          orderInfo: payingOrder.title.slice(0, 25),
          paymentType: PaymentType.MonthlySubscription,
        });
        const url = res.data?.paymentUrl;
        if (url) {
          window.location.href = url;
          return;
        }
      }
      toast.error('Không lấy được liên kết thanh toán.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Khởi tạo thanh toán thất bại.');
    } finally {
      setPayingAction(false);
    }
  };

  const handleRenewSubmit = async () => {
    if (!renewTarget) return;
    setRenewSubmitting(true);
    try {
      const res = await subscriptionService.renewSubscription(renewTarget.id, renewMonths);
      if (res.success && res.data) {
        const order: SubscriptionOrderDto = res.data;
        toast.success('Tạo đơn gia hạn thành công. Vui lòng thanh toán để kích hoạt.');
        setRenewTarget(null);
        await loadSubscriptions();
        setPayingOrder({
          orderId: order.id,
          amount: order.amount,
          title: `Gia hạn vé tháng ${renewTarget.subscriptionCode} (+${order.months} tháng)`,
        });
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Gia hạn vé tháng thất bại.');
    } finally {
      setRenewSubmitting(false);
    }
  };

  /** Refreshes wallet balance and transaction history without blocking cancellation UX on transient failures. */
  const refreshWalletState = useCallback(() => {
    Promise.resolve(fetchWallet?.()).catch(() => {});
    Promise.resolve(useWalletStore.getState?.()?.fetchTransactions?.()).catch(() => {});
  }, [fetchWallet]);

  /** Cancels a Pending monthly subscription and handles any concurrent payment refund. */
  const handleCancelUnpaid = async (sub: SubscriptionDto) => {
    try {
      const res = await subscriptionService.cancelSubscription(sub.id);
      if (res.success) {
        const cancelled = res.data;
        if ((cancelled?.refundAmount ?? 0) > 0) {
          const amountText = cancelled!.refundAmount!.toLocaleString('vi-VN');
          const msg =
            cancelled!.refundChannel === 'CashCounter'
              ? `Đã hủy vé tháng ${sub.subscriptionCode}. Đã tạo yêu cầu hoàn tiền mặt ${amountText} đ tại quầy.`
              : `Đã hủy vé tháng ${sub.subscriptionCode}. ${amountText} đ đã được hoàn vào ví SPACEIN.`;
          setCancelNotice(msg);
          toast.success(msg);
          refreshWalletState();
        } else {
          toast.success('Đã hủy vé tháng.');
        }
        await loadSubscriptions();
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không thể hủy vé tháng.');
    }
  };

  /** Cancels a paid Active subscription using hourly-booking parity (100% > 1h before start, else 0%). */
  const handleCancelPaid = async () => {
    if (!cancelTarget) return;
    const { refundPercent } = getSubscriptionCancelRefundRule(cancelTarget, nowMs);
    setCancelBusy(true);
    setCancelError(null);
    try {
      const res = await subscriptionService.cancelSubscription(cancelTarget.id);
      const cancelled = res.data;
      const actualPercent = cancelled?.cancellationRefundPercent ?? refundPercent;
      const actualAmount = cancelled?.refundAmount;
      const actualChannel = cancelled?.refundChannel;
      const amountText = (actualAmount ?? cancelTarget.totalAmount).toLocaleString('vi-VN');

      let note: string;
      if (actualPercent === 0) {
        note = `Đã huỷ vé tháng ${cancelTarget.subscriptionCode}. Huỷ trong vòng 1 giờ trước giờ bắt đầu nên không được hoàn tiền.`;
      } else if (actualChannel === 'Wallet' && (actualAmount ?? 0) > 0) {
        note = `Đã huỷ vé tháng ${cancelTarget.subscriptionCode}. ${amountText} đ đã được hoàn vào ví SPACEIN.`;
      } else if (actualChannel === 'CashCounter' && (actualAmount ?? 0) > 0) {
        note = `Đã huỷ vé tháng ${cancelTarget.subscriptionCode}. Đã tạo yêu cầu hoàn tiền mặt ${amountText} đ tại quầy.`;
      } else if (actualChannel === 'WalletAndCash' && (actualAmount ?? 0) > 0) {
        note = `Đã huỷ vé tháng ${cancelTarget.subscriptionCode}. Đã hoàn ${amountText} đ vào ví và quầy thu ngân.`;
      } else {
        note = `Đã huỷ vé tháng ${cancelTarget.subscriptionCode}. ${cancelTarget.totalAmount.toLocaleString('vi-VN')} đ sẽ được hoàn vào ví trong vài giây (nếu bạn trả tiền mặt, nhận lại tại quầy).`;
      }

      setCancelNotice(note);
      toast.success(note);
      setCancelTarget(null);
      if (actualPercent > 0 || (actualAmount ?? 0) > 0) {
        refreshWalletState();
      }
      await loadSubscriptions();
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể hủy vé tháng.';
      setCancelError(msg);
      await loadSubscriptions();
    } finally {
      setCancelBusy(false);
    }
  };

  const projectedRenewEnd = useMemo(() => {
    if (!renewTarget) return '';
    const end = new Date(renewTarget.endDate);
    const now = new Date();
    const base = end > now ? end : now;
    const next = new Date(base);
    next.setMonth(next.getMonth() + renewMonths);
    return formatDateVi(next.toISOString());
  }, [renewTarget, renewMonths]);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] font-sans transition-colors">
      <LotDetailHeader activeTab="subscriptions" />

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 space-y-6">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--border-main)]">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-[var(--text-main)] flex items-center gap-2.5">
              <CalendarCheck className="size-6 text-[var(--primary)]" />
              Quản lý Vé tháng
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
              Đăng ký gói chỗ cố định hoặc chỗ ngẫu nhiên, theo dõi thời hạn hiệu lực và gia hạn trực tuyến
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)] p-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('list');
                loadSubscriptions();
              }}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'list'
                  ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              <span>Vé tháng của tôi</span>
              {subscriptions.length > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] rounded-full bg-black/15 tabular-nums">
                  {subscriptions.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('register')}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'register'
                  ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              <Plus className="size-4" />
              <span>Đặt vé tháng</span>
            </button>
          </div>
        </div>

        {activeTab === 'list' ? (
          <div className="space-y-4">
            {/* Filter bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'ALL', label: 'Tất cả' },
                    { id: 'Active', label: 'Đang hiệu lực' },
                    { id: 'Pending', label: 'Chờ thanh toán' },
                    { id: 'Expired', label: 'Hết hạn' },
                    { id: 'Cancelled', label: 'Đã hủy' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStatusFilter(item.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                      statusFilter === item.id
                        ? 'bg-[var(--primary)]/15 text-[var(--primary)] border-[var(--primary)]/40 font-semibold'
                        : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={loadSubscriptions}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`size-3.5 ${loadingList ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </button>
            </div>

            {cancelNotice && (
              <div
                role="status"
                className="px-4 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center justify-between gap-2"
              >
                <span>{cancelNotice}</span>
                <button
                  type="button"
                  onClick={() => setCancelNotice(null)}
                  className="p-0.5 rounded-md hover:bg-emerald-500/15 transition-colors shrink-0 cursor-pointer"
                  aria-label="Đóng thông báo"
                  title="Đóng thông báo"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}

            {loadingList ? (
              <div className="p-10 text-center text-sm text-[var(--text-muted)] rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)]">
                Đang tải danh sách vé tháng...
              </div>
            ) : subscriptions.length === 0 ? (
              <div className="p-12 text-center rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] space-y-3">
                <CalendarCheck className="size-10 mx-auto text-[var(--text-muted)]" />
                <p className="text-sm text-[var(--text-muted)]">
                  Chưa có vé tháng nào phù hợp bộ lọc hiện tại.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('register')}
                  className="px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-sm font-semibold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Plus className="size-4" />
                  <span>Đặt vé tháng ngay</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {subscriptions.map((sub) => {
                  const { remainingDays, elapsedPercent, isExpiringSoon } = getRemainingDaysInfo(
                    sub.startDate,
                    sub.endDate,
                    sub.status
                  );
                  const isExpanded = expandedSubId === sub.id;
                  const canCancelPaid = isActiveSubscriptionCancellable(sub, nowMs);
                  const { refundPercent } = getSubscriptionCancelRefundRule(sub, nowMs);
                  const paidCancelOutcome =
                    sub.status === 'Cancelled'
                      ? getPaidSubscriptionCancellationRefundOutcome(sub)
                      : null;

                  return (
                    <div
                      key={sub.id}
                      className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] p-5 space-y-4 flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs text-[var(--text-muted)] tabular-nums">
                              {sub.subscriptionCode}
                            </div>
                            <h3 className="font-semibold text-base mt-0.5">
                              {sub.parkingLotName || 'Bãi đỗ xe SPACEIN'}
                            </h3>
                          </div>
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <span
                              className={`px-2.5 py-1 rounded-full text-xs font-medium border shrink-0 ${
                                STATUS_CLASS[sub.status] || STATUS_CLASS.Cancelled
                              }`}
                            >
                              {STATUS_LABEL[sub.status] || sub.status}
                            </span>
                            {paidCancelOutcome === 'refunded' && (
                              <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                Đã hủy vé (đã hoàn tiền)
                              </span>
                            )}
                            {paidCancelOutcome === 'no_refund' && (
                              <span className="text-[11px] font-medium">
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  Đã hủy vé{' '}
                                </span>
                                <span className="text-rose-600 dark:text-rose-400">
                                  (không hoàn tiền)
                                </span>
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Metadata */}
                        <div className="grid grid-cols-2 gap-2.5 text-xs bg-[var(--bg-surface-2)] rounded-xl p-3">
                          <div>
                            <span className="text-[var(--text-muted)]">Gói:</span>{' '}
                            <span className="font-semibold">
                              {sub.planType === 'Fixed'
                                ? `Cố định (${sub.slotCode || '-'})`
                                : 'Ngẫu nhiên'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[var(--text-muted)]">Biển số:</span>{' '}
                            <span className="font-semibold tabular-nums">{sub.plateNumber}</span>
                          </div>
                          <div>
                            <span className="text-[var(--text-muted)]">Hiệu lực từ:</span>{' '}
                            <span className="tabular-nums">{formatDateTimeVi(sub.startDate)}</span>
                          </div>
                          <div>
                            <span className="text-[var(--text-muted)]">Hết hạn:</span>{' '}
                            <span className="font-semibold tabular-nums">{formatDateVi(sub.endDate)}</span>
                          </div>
                        </div>

                        {/* Validity Progress / Remaining Days */}
                        {sub.status === 'Active' && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-[var(--text-muted)]">Thời hạn sử dụng</span>
                              <span
                                className={`font-semibold tabular-nums ${
                                  isExpiringSoon ? 'text-amber-500' : 'text-[var(--primary)]'
                                }`}
                              >
                                {remainingDays > 0
                                  ? `Còn ${remainingDays} ngày`
                                  : 'Hết hạn hôm nay'}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  isExpiringSoon ? 'bg-amber-500' : 'bg-[var(--primary)]'
                                }`}
                                style={{ width: `${elapsedPercent}%` }}
                              />
                            </div>
                          </div>
                        )}

                        {/* Expandable Order History */}
                        {sub.orders && sub.orders.length > 0 && (
                          <div>
                            <button
                              type="button"
                              onClick={() => setExpandedSubId(isExpanded ? null : sub.id)}
                              className="text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] flex items-center gap-1 cursor-pointer"
                            >
                              {isExpanded ? (
                                <ChevronUp className="size-3.5" />
                              ) : (
                                <ChevronDown className="size-3.5" />
                              )}
                              <span>Lịch sử đăng ký / gia hạn ({sub.orders.length})</span>
                            </button>
                            {isExpanded && (
                              <div className="mt-2 space-y-1.5 border-t border-[var(--border-main)] pt-2">
                                {sub.orders.map((ord) => (
                                  <div
                                    key={ord.id}
                                    className="flex items-center justify-between text-xs bg-[var(--bg-surface-2)] rounded-lg px-2.5 py-1.5"
                                  >
                                    <div>
                                      <span className="font-medium">
                                        {ord.orderType === 'Renewal' ? 'Gia hạn' : 'Đăng ký'} +{ord.months} tháng
                                      </span>
                                      <span className="text-[var(--text-muted)] ml-1.5 tabular-nums">
                                        ({ord.orderCode})
                                      </span>
                                    </div>
                                    <div className="text-right tabular-nums">
                                      <span className="font-semibold">
                                        {ord.amount.toLocaleString('vi-VN')} VND
                                      </span>
                                      <span className="text-[var(--text-muted)] ml-1.5">
                                        • {ord.status}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Actions & Refund Policy Hint */}
                      <div className="space-y-2 pt-3 border-t border-[var(--border-main)]">
                        {canCancelPaid && (
                          <div className="text-[11px] font-medium">
                            {refundPercent === 100 ? (
                              <span className="text-emerald-600 dark:text-emerald-400">
                                Hoàn 100% nếu huỷ sớm trước 1h
                              </span>
                            ) : (
                              <span className="text-amber-600 dark:text-amber-400">
                                Huỷ trong vòng 1 giờ trước giờ bắt đầu: không hoàn tiền (0%)
                              </span>
                            )}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {sub.pendingOrderId && (
                            <button
                              type="button"
                              onClick={() => {
                                const pendingOrd = sub.orders?.find((o) => o.id === sub.pendingOrderId);
                                setPayingOrder({
                                  orderId: sub.pendingOrderId!,
                                  amount: pendingOrd?.amount ?? sub.totalAmount,
                                  title: `Thanh toán vé tháng ${sub.subscriptionCode}`,
                                });
                              }}
                              className="flex-1 py-2 px-3 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--on-primary)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <CreditCard className="size-3.5" /> Thanh toán ngay
                            </button>
                          )}

                          {(sub.status === 'Active' || (sub.status === 'Expired' && sub.activatedAt)) &&
                            !sub.pendingOrderId && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRenewTarget(sub);
                                  setRenewMonths(1);
                                }}
                                className="flex-1 py-2 px-3 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--on-primary)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <RefreshCw className="size-3.5" /> Gia hạn vé tháng
                              </button>
                            )}

                          {sub.status === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => handleCancelUnpaid(sub)}
                              aria-label={`Hủy vé tháng ${sub.subscriptionCode}`}
                              className="py-2 px-3 rounded-xl border border-[var(--border-main)] hover:bg-[var(--bg-surface-2)] text-xs font-medium flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="size-3.5" /> Hủy
                            </button>
                          )}

                          {canCancelPaid && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelError(null);
                                setCancelTarget(sub);
                              }}
                              aria-label={`Huỷ vé ${sub.subscriptionCode}`}
                              className="py-2 px-3 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="size-3.5" /> Huỷ vé
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* Registration Form */
          <form onSubmit={handleRegister} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] p-5 sm:p-6">
              <div>
                <label className="block text-sm font-medium mb-2 flex items-center gap-1.5">
                  <MapPin className="size-4 text-[var(--primary)]" />
                  Chọn bãi đỗ xe
                </label>
                <select
                  value={selectedLotId}
                  onChange={(e) => setSelectedLotId(e.target.value)}
                  className="w-full rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--primary)]"
                >
                  {lots.map((lot) => (
                    <option key={lot.id} value={lot.id}>
                      {lot.name} — {lot.address}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2 flex items-center gap-1.5">
                  <Layers className="size-4 text-[var(--primary)]" />
                  Loại gói vé tháng
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPlanType('Random')}
                    className={`p-4 rounded-xl border text-left transition cursor-pointer ${
                      planType === 'Random'
                        ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                        : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:border-[var(--text-muted)]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">Chỗ ngẫu nhiên (Random)</span>
                      <Sparkles className="size-4 text-[var(--primary)]" />
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Không khóa cứng 1 ô. Đỗ vào bất kỳ ô trống nào trong bãi khi vào cổng.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPlanType('Fixed')}
                    className={`p-4 rounded-xl border text-left transition cursor-pointer ${
                      planType === 'Fixed'
                        ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                        : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:border-[var(--text-muted)]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">Chỗ cố định (Fixed)</span>
                      <ShieldCheck className="size-4 text-[var(--primary)]" />
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Khóa cứng riêng 1 vị trí đỗ 24/7 suốt thời hạn gói vé tháng.
                    </p>
                  </button>
                </div>
              </div>

              {planType === 'Fixed' && (
                <div>
                  <label className="block text-sm font-medium mb-2">Chọn ô đỗ cố định</label>
                  {loadingSlots ? (
                    <div className="text-xs text-[var(--text-muted)] flex items-center gap-2 py-2">
                      <RefreshCw className="size-3.5 animate-spin" /> Đang tải danh sách ô đỗ trống...
                    </div>
                  ) : availableSlots.length === 0 ? (
                    <div className="text-xs text-rose-500 flex items-center gap-1.5 py-2">
                      <AlertCircle className="size-4" /> Không có ô đỗ trống khả dụng trong khoảng thời gian này.
                    </div>
                  ) : (
                    <select
                      value={selectedSlotId}
                      onChange={(e) => setSelectedSlotId(e.target.value)}
                      className="w-full rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--primary)]"
                    >
                      {availableSlots.map((slot) => (
                        <option key={slot.id} value={slot.id}>
                          Ô {slot.slotCode} (Tầng {slot.floorNumber} • {slot.zoneName} • {SLOT_TYPE_LABELS[slot.slotType as SlotTypeName] ?? slot.slotType})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-2 flex items-center gap-1.5">
                    <Car className="size-4 text-[var(--primary)]" />
                    Biển số xe
                  </label>
                  {vehicles.length > 0 && (
                    <select
                      value={vehicles.some((v) => v.licensePlate === plateNumber) ? plateNumber : ''}
                      onChange={(e) => {
                        const found = vehicles.find((v) => v.licensePlate === e.target.value);
                        if (found) {
                          setPlateNumber(found.licensePlate);
                          setVehicleType(found.vehicleType || 'car4');
                        }
                      }}
                      className="w-full mb-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] px-3.5 py-2 text-sm"
                    >
                      <option value="">-- Chọn xe đã lưu hoặc nhập bên dưới --</option>
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.licensePlate}>
                          {v.licensePlate} ({v.brand} {v.model})
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    value={plateNumber}
                    onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                    placeholder="VD: 51A-12345"
                    className="w-full rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] px-3.5 py-2.5 text-sm uppercase tabular-nums focus:outline-none focus:border-[var(--primary)]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2 flex items-center gap-1.5">
                    <Clock className="size-4 text-[var(--primary)]" />
                    Ngày bắt đầu & Thời hạn
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={startDate}
                      min={toLocalDateInput(new Date())}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] px-3 py-2.5 text-sm"
                    />
                    <select
                      value={months}
                      onChange={(e) => setMonths(Number(e.target.value))}
                      className="rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] px-3 py-2.5 text-sm"
                    >
                      {[1, 2, 3, 6, 9, 12].map((m) => (
                        <option key={m} value={m}>
                          {m} tháng
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] p-5 sm:p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <h2 className="text-base font-semibold">Chi tiết gói vé tháng</h2>
                <div className="space-y-2 text-sm border-t border-[var(--border-main)] pt-3">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Hình thức:</span>
                    <span className="font-medium">
                      {planType === 'Fixed' ? 'Chỗ cố định' : 'Chỗ ngẫu nhiên'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Thời hạn:</span>
                    <span className="font-medium tabular-nums">{months} tháng</span>
                  </div>
                  {quote && (
                    <>
                      <div className="flex justify-between">
                        <span className="text-[var(--text-muted)]">Hiệu lực đến:</span>
                        <span className="font-medium tabular-nums">{formatDateVi(quote.endDate)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--text-muted)]">Đơn giá/tháng:</span>
                        <span className="font-medium tabular-nums">
                          {quote.monthlyFee.toLocaleString('vi-VN')} VND
                        </span>
                      </div>
                      {planType === 'Random' &&
                        quote.remainingRandomQuota !== null &&
                        quote.remainingRandomQuota !== undefined && (
                          <div className="flex justify-between">
                            <span className="text-[var(--text-muted)]">Hạn mức còn lại:</span>
                            <span className="font-semibold text-[var(--primary)] tabular-nums">
                              {quote.remainingRandomQuota} suất
                            </span>
                          </div>
                        )}
                    </>
                  )}
                </div>

                <div className="border-t border-[var(--border-main)] pt-3 flex items-center justify-between">
                  <span className="text-sm font-semibold">Tổng thanh toán</span>
                  <span className="text-xl font-bold text-[var(--primary)] tabular-nums">
                    {loadingQuote
                      ? '...'
                      : quote
                        ? `${quote.totalAmount.toLocaleString('vi-VN')} VND`
                        : '--'}
                  </span>
                </div>

                {/* Parking Policy Consent */}
                <div className="rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] p-3 space-y-2">
                  {lotPolicy?.accepted ? (
                    <div className="flex items-center justify-between gap-2 text-xs text-emerald-500">
                      <span className="flex items-center gap-1.5 font-medium">
                        <CheckCircle2 className="size-4 shrink-0" />
                        Đã đồng ý chính sách bãi đỗ
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsPolicyModalOpen(true)}
                        className="text-[var(--primary)] hover:underline font-medium cursor-pointer shrink-0"
                      >
                        Xem lại
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <label className="flex items-start gap-2 text-xs cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={policyChecked}
                          onChange={(e) => setPolicyChecked(e.target.checked)}
                          className="mt-0.5 rounded border-[var(--border-main)] accent-[var(--primary)] cursor-pointer"
                        />
                        <span className="text-[var(--text-main)] leading-relaxed">
                          Tôi đã đọc và đồng ý với{' '}
                          <button
                            type="button"
                            onClick={() => setIsPolicyModalOpen(true)}
                            className="text-[var(--primary)] font-semibold hover:underline cursor-pointer"
                          >
                            Chính sách bãi đỗ xe
                          </button>
                        </span>
                      </label>
                    </div>
                  )}
                </div>

                <div className="flex items-start gap-2 text-[11px] text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="size-3.5 shrink-0 mt-0.5" />
                  <span>
                    Huỷ trước giờ bắt đầu hơn 1 giờ: hoàn 100% (tiền mặt hoàn tại quầy). Dưới 1 giờ: không hoàn. Dưới 15 phút: không huỷ được.
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || loadingQuote || (Boolean(lotPolicy && !lotPolicy.accepted) && !policyChecked)}
                className="w-full py-3 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--on-primary)] font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="size-4 animate-spin" /> Đang tạo đơn...
                  </>
                ) : (
                  <>
                    Đăng ký vé tháng <ArrowRight className="size-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </main>

      {/* Payment Modal */}
      {payingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-base flex items-center gap-2">
                <CheckCircle2 className="size-5 text-[var(--primary)]" />
                Thanh toán vé tháng
              </h3>
              <button
                type="button"
                onClick={() => setPayingOrder(null)}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                Đóng
              </button>
            </div>

            <div className="rounded-xl bg-[var(--bg-surface-2)] p-3.5 space-y-1 text-sm">
              <div className="text-xs text-[var(--text-muted)]">{payingOrder.title}</div>
              <div className="text-lg font-bold text-[var(--primary)] tabular-nums">
                {payingOrder.amount.toLocaleString('vi-VN')} VND
              </div>
              {wallet && (
                <div className="text-xs text-[var(--text-muted)]">
                  Số dư ví SPACEIN:{' '}
                  <span className="font-medium tabular-nums">
                    {wallet.balance.toLocaleString('vi-VN')} VND
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-xs text-[var(--text-muted)]">
                Mã PIN ví (nếu vượt hạn mức miễn PIN)
              </label>
              <input
                type="password"
                value={walletPin}
                onChange={(e) => setWalletPin(e.target.value)}
                placeholder="Nhập mã PIN ví..."
                className="w-full rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] px-3 py-2 text-sm"
              />
              <button
                type="button"
                disabled={payingAction}
                onClick={handlePayWithWallet}
                className="w-full py-2.5 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--on-primary)] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Wallet className="size-4" /> Thanh toán bằng Ví SPACEIN
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-main)]">
              <button
                type="button"
                disabled={payingAction}
                onClick={() => handlePayWithGateway('vnpay')}
                className="py-2 rounded-xl border border-[var(--border-main)] hover:bg-[var(--bg-surface-2)] text-xs font-medium cursor-pointer"
              >
                VNPay Sandbox
              </button>
              <button
                type="button"
                disabled={payingAction}
                onClick={() => handlePayWithGateway('payos')}
                className="py-2 rounded-xl border border-[var(--border-main)] hover:bg-[var(--bg-surface-2)] text-xs font-medium cursor-pointer"
              >
                PayOS / VietQR
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Renewal Modal */}
      {renewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] p-6 space-y-4 shadow-2xl">
            <h3 className="font-semibold text-base">
              Gia hạn vé tháng {renewTarget.subscriptionCode}
            </h3>
            <div className="rounded-xl bg-[var(--bg-surface-2)] p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Hạn hiện tại:</span>
                <span className="font-medium tabular-nums">{formatDateVi(renewTarget.endDate)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Hạn mới dự kiến:</span>
                <span className="font-semibold text-[var(--primary)] tabular-nums">
                  {projectedRenewEnd}
                </span>
              </div>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1.5">
                Chọn số tháng gia hạn thêm
              </label>
              <select
                value={renewMonths}
                onChange={(e) => setRenewMonths(Number(e.target.value))}
                className="w-full rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] px-3 py-2.5 text-sm"
              >
                {[1, 2, 3, 6, 9, 12].map((m) => (
                  <option key={m} value={m}>
                    +{m} tháng
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRenewTarget(null)}
                className="flex-1 py-2.5 rounded-xl border border-[var(--border-main)] text-sm cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={renewSubmitting}
                onClick={handleRenewSubmit}
                className="flex-1 py-2.5 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--on-primary)] text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {renewSubmitting ? 'Đang tạo...' : 'Tiếp tục thanh toán'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Parking Policy Modal */}
      {isPolicyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-xl max-h-[85vh] rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 sm:p-5 border-b border-[var(--border-main)] flex items-center justify-between">
              <h3 className="font-semibold text-base flex items-center gap-2">
                <FileText className="size-5 text-[var(--primary)]" />
                {lotPolicy?.title || 'Chính sách bãi đỗ xe SPACEIN'}
              </h3>
              <button
                type="button"
                onClick={() => setIsPolicyModalOpen(false)}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                Đóng
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto flex-1">
              <ParkingPolicyContent
                clauses={lotPolicy?.clauses?.length ? lotPolicy.clauses : DEFAULT_PARKING_POLICY.clauses}
              />
            </div>

            <div className="p-4 border-t border-[var(--border-main)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setPolicyChecked(true);
                  setIsPolicyModalOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--on-primary)] text-sm font-semibold cursor-pointer"
              >
                Đã đọc & Đồng ý
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Paid Subscription Cancellation Dialog */}
      {cancelTarget && (
        <ConfirmDialog
          title={`Huỷ vé tháng ${cancelTarget.subscriptionCode}`}
          confirmLabel="Xác nhận huỷ vé"
          danger
          busy={cancelBusy}
          error={cancelError}
          onConfirm={handleCancelPaid}
          onClose={() => setCancelTarget(null)}
          message={
            <>
              <p>
                {getSubscriptionCancelRefundRule(cancelTarget, nowMs).refundPercent === 100
                  ? 'Huỷ trước giờ bắt đầu hơn 1 giờ: bạn được hoàn 100% vào ví.'
                  : 'Huỷ trong vòng 1 giờ trước giờ bắt đầu: bạn không được hoàn tiền (0%).'}
              </p>
              <p className="mt-2 text-[var(--text-muted)]">Tiền mặt được hoàn tại quầy.</p>
            </>
          }
        />
      )}
    </div>
  );
};

export default MonthlySubscriptionsPage;
