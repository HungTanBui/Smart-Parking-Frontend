import React, { useEffect, useState, useCallback, useMemo, startTransition } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  Layers,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
  ArrowLeft,
  Check,
  Lock,
  Tag,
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
import { bookingService, BookableSlotDto } from '@/services/api/booking.service';
import { parkingPolicyService } from '@/services/api/parking-policy.service';
import { POLICY_ERROR_CODES, type CustomerLotPolicy } from '@/domain/entities/parking-policy.entity';
import { ParkingPolicyContent, DEFAULT_PARKING_POLICY } from '@/components/booking/ParkingPolicyContent';
import { MonthlySubscriptionPayment } from '@/components/booking/MonthlySubscriptionPayment';
import type { CheckoutPaymentMethod } from '@/components/booking/CheckoutPaymentMethods';
import { MonthlyCheckoutMobileBar, MonthlyCheckoutSummary, formatCheckoutAmount } from '@/components/booking/MonthlyCheckoutSummary';
import { BookingVehiclePicker } from '@/components/booking/BookingVehiclePicker';
import { FixedSubscriptionSlotMap } from '@/components/booking/FixedSubscriptionSlotMap';
import { VerifiedProfileContactCard } from '@/components/booking/VerifiedProfileContactCard';
import { ThemedDatePicker } from '@/components/common/ThemedDatePicker';
import AddVehicleModal from '@/components/vehicle/AddVehicleModal';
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
  return d.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });
};

/** Formats an ISO timestamp as date + time (`HH:mm dd/MM/yyyy`) using Vietnamese locale. */
const formatDateTimeVi = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

const toSubscriptionStart = (date: string) => {
  const now = new Date();
  const chosen = new Date(`${date}T00:00:00`);
  return (chosen > now ? chosen : now).toISOString();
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

function MonthlyReviewCard({ title, icon: Icon, children }: { title: string; icon: typeof Clock; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-4 shadow-xs sm:p-5">
      <div className="flex items-center gap-2 border-b border-[var(--border-main)] pb-2.5">
        <span className="grid size-7 shrink-0 place-items-center"><Icon className="size-4" aria-hidden="true" /></span>
        <h2 className="text-sm font-semibold sm:text-base">{title}</h2>
      </div>
      {children}
    </section>
  );
}

export const MonthlySubscriptionsPage: React.FC = () => {
  const { wallet, fetchWallet } = useWalletStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'register' ? 'register' : 'list';
  const requestedLot = activeTab === 'register' ? searchParams.get('lotId')?.trim() || '' : '';
  const requestedSlot = requestedLot ? searchParams.get('slotId')?.trim() || '' : '';
  const setActiveTab = (tab: 'list' | 'register') => {
    startTransition(() => {
      setPayingOrder(null);
      setSearchParams(tab === 'register' ? { tab } : {});
    });
  };
  const [statusFilter, setStatusFilter] = useState<SubscriptionStatus | 'ALL'>('ALL');
  const [expandedSubId, setExpandedSubId] = useState<string | null>(null);

  // Master data
  const [lots, setLots] = useState<ParkingLot[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [isLoadingVehicles, setIsLoadingVehicles] = useState(true);
  const [isAddVehicleModalOpen, setIsAddVehicleModalOpen] = useState(false);
  const [availableSlots, setAvailableSlots] = useState<BookableSlotDto[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  // Registration form
  const [selectedLotId, setSelectedLotId] = useState<string>('');
  const [planType, setPlanType] = useState<SubscriptionPlanType>(() => requestedSlot ? 'Fixed' : 'Random');
  const [selectedSlotId, setSelectedSlotId] = useState<string>(requestedSlot);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const selectedVehicle = vehicles.find((vehicle) => vehicle.id === selectedVehicleId);
  const plateNumber = selectedVehicle?.licensePlate ?? '';
  const [startDate, setStartDate] = useState<string>(() => toLocalDateInput(new Date()));
  const [months, setMonths] = useState<number>(1);
  const [quote, setQuote] = useState<SubscriptionQuoteDto | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // My subscriptions
  const [subscriptions, setSubscriptions] = useState<SubscriptionDto[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  // Checkout for new subscriptions, renewals and existing unpaid orders.
  const [payingOrder, setPayingOrder] = useState<{
    orderId: string;
    amount: number;
    title: string;
    lotName?: string | null;
    lotAddress?: string;
    orderCode: string;
    plateNumber?: string;
    planLabel?: string;
    startDate?: string;
    endDate?: string;
    months?: number;
    monthlyFee?: number;
  } | null>(null);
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

  const startIsoUtc = useMemo(() => toSubscriptionStart(startDate), [startDate]);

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

  const loadVehicles = useCallback(async () => {
    setIsLoadingVehicles(true);
    try {
      const response = await vehicleService.getMyVehicles();
      const vehicleList = Array.isArray(response) ? response : response?.vehicles || [];
      setVehicles(vehicleList);
      setSelectedVehicleId((previous) => vehicleList.some((vehicle) => vehicle.id === previous) ? previous : vehicleList[0]?.id || '');
    } catch {
      setVehicles([]);
    } finally {
      setIsLoadingVehicles(false);
    }
  }, []);

  useEffect(() => {
    void fetchWallet();
    void loadVehicles();
  }, [fetchWallet, loadVehicles]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const lotResp = await ParkingLotService.getParkingLots({ pageSize: 50 });
        const lotList = lotResp.items || [];
        const lotKey = requestedLot.toLowerCase();
        let requested = lotList.find((lot) => lot.id.toLowerCase() === lotKey || lot.code?.toLowerCase() === lotKey);
        if (requestedLot && !requested) {
          requested = await ParkingLotService.resolveLotId(requestedLot)
            .then((id) => ParkingLotService.getLotById(id))
            .then((lot) => lot ?? undefined)
            .catch(() => undefined);
        }
        if (cancelled) return;
        setLots(requested && !lotList.some((lot) => lot.id === requested.id) ? [requested, ...lotList] : lotList);
        setSelectedLotId((previous) => requestedLot ? requested?.id || '' : previous || lotList[0]?.id || '');
        if (requestedLot) {
          setPlanType(requested && requestedSlot ? 'Fixed' : 'Random');
          setSelectedSlotId(requested ? requestedSlot : '');
          if (!requested) toast.error('Không tìm thấy bãi từ liên kết. Vui lòng chọn bãi đỗ xe.');
        }
      } catch {
        if (!cancelled) toast.error('Không tải được danh sách bãi đỗ xe.');
      }
    })();
    return () => { cancelled = true; };
  }, [requestedLot, requestedSlot]);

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
    setLotPolicy(null);
    setPolicyChecked(false);
    if (!selectedLotId) {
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
    setQuote(null);
    setQuoteError(null);
    if (!selectedLotId || !startDate) {
      setLoadingQuote(false);
      return;
    }
    let cancelled = false;
    setLoadingQuote(true);
    const timer = window.setTimeout(() => {
      subscriptionService
        .getQuote(selectedLotId, planType, startIsoUtc, months)
        .then((res) => {
          if (cancelled) return;
          if (res.success && res.data && res.data.monthlyFee > 0) {
            setQuote(res.data);
            setQuoteError(null);
          } else {
            setQuote(null);
            setQuoteError('Chưa thể tải báo giá vé tháng hiện hành cho bãi đỗ này. Vui lòng thử lại sau.');
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setQuote(null);
            setQuoteError(
              err instanceof ApiError
                ? err.message
                : 'Không thể kết nối dịch vụ báo giá vé tháng. Vui lòng thử lại.'
            );
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingQuote(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [selectedLotId, planType, startIsoUtc, months, startDate]);

  useEffect(() => {
    if (!selectedLotId || planType !== 'Fixed') {
      setAvailableSlots([]);
      setSelectedSlotId('');
      setLoadingSlots(false);
      return;
    }
    if (loadingQuote || !quote) {
      setAvailableSlots([]);
      setLoadingSlots(loadingQuote);
      return;
    }
    let cancelled = false;
    setLoadingSlots(true);

    bookingService
      .getAvailability(selectedLotId, startIsoUtc, quote.endDate)
      .then((slots: BookableSlotDto[]) => {
        if (!cancelled) {
          setAvailableSlots(slots);
          setSelectedSlotId((previous) => slots.some((slot) => slot.id === previous) ? previous : '');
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
  }, [selectedLotId, planType, startIsoUtc, quote, loadingQuote]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || loadingQuote || (planType === 'Fixed' && loadingSlots)) return;
    if (!selectedLotId) {
      toast.error('Vui lòng chọn bãi đỗ xe.');
      return;
    }
    if (!plateNumber.trim()) {
      toast.error('Vui lòng chọn phương tiện đã đăng ký.');
      return;
    }
    if (planType === 'Fixed' && !availableSlots.some((slot) => slot.id === selectedSlotId)) {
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
    if (!quote || quoteError) {
      toast.error(quoteError || 'Chưa có báo giá vé tháng hợp lệ cho bãi đỗ này. Vui lòng thử lại sau.');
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
        vehicleType: selectedVehicle?.vehicleType || 'car4',
        startDate: toSubscriptionStart(startDate),
        months,
      });

      if (res.success && res.data) {
        toast.success(res.message || 'Tạo đơn đăng ký vé tháng thành công!');
        if (res.data.pendingOrderId) {
          setPayingOrder({
            orderId: res.data.pendingOrderId,
            amount: res.data.totalAmount,
            title: `Thanh toán vé tháng ${res.data.subscriptionCode}`,
            orderCode: res.data.subscriptionCode,
            lotName: res.data.parkingLotName || selectedLot?.name,
            lotAddress: selectedLot?.address,
            plateNumber: res.data.plateNumber || plateNumber.trim().toUpperCase(),
            planLabel,
            startDate: res.data.startDate || startIsoUtc,
            endDate: res.data.endDate,
            months: res.data.totalMonths ?? months,
            monthlyFee: res.data.monthlyFee ?? quote.monthlyFee,
          });
        } else {
          setActiveTab('list');
        }
        void loadSubscriptions();
      } else {
        toast.error(res.message || 'Đăng ký vé tháng thất bại.');
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Đăng ký vé tháng thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayWithWallet = async (pin: string) => {
    if (!payingOrder || payingAction) return;
    setPayingAction(true);
    try {
      const res = await walletService.apiPayBooking({
        bookingId: payingOrder.orderId,
        pin: pin || undefined,
        note: payingOrder.title,
      });
      if (res.success) {
        const isConfirming = String(res.data?.status || '').toLowerCase() === 'confirming';
        if (isConfirming) {
          toast.info('Đã trừ tiền ví và đang xác nhận vé tháng. Trạng thái sẽ tự động cập nhật trong giây lát.');
        } else {
          toast.success('Thanh toán vé tháng qua ví thành công!');
        }
        setActiveTab('list');
        await Promise.all([fetchWallet({ force: true }), loadSubscriptions()]);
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
    if (!payingOrder || payingAction) return;
    setPayingAction(true);
    try {
      const context = {
        orderReferenceId: payingOrder.orderId,
        paymentType: PaymentType.MonthlySubscription,
        redirectAfterSuccess: '/subscriptions',
        sourceTitle: 'Vé tháng của tôi',
      };
      if (method === 'vnpay') {
        const res = await paymentService.createVnpayPaymentUrl({
          orderReferenceId: payingOrder.orderId,
          amount: payingOrder.amount,
          orderInfo: payingOrder.title,
          paymentType: PaymentType.MonthlySubscription,
          returnUrl: `${window.location.origin}/payment/vnpay-return`,
        });
        const url = res.data?.paymentUrl;
        if (url) {
          sessionStorage.setItem('payment_context', JSON.stringify(context));
          window.location.href = url;
          return;
        }
      } else {
        const res = await paymentService.createPayosPaymentUrl({
          orderReferenceId: payingOrder.orderId,
          amount: payingOrder.amount,
          orderInfo: payingOrder.title.slice(0, 25),
          paymentType: PaymentType.MonthlySubscription,
          returnUrl: `${window.location.origin}/payment/payos-return`,
          cancelUrl: `${window.location.origin}/payment/payos-return?status=CANCELLED`,
        });
        const url = res.data?.paymentUrl;
        if (url) {
          sessionStorage.setItem('payment_context', JSON.stringify({ ...context, payosOrderCode: res.data?.orderCode }));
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

  const handleCheckout = (method: CheckoutPaymentMethod, pin: string) =>
    method === 'wallet' ? handlePayWithWallet(pin) : handlePayWithGateway(method);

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
          orderCode: renewTarget.subscriptionCode,
          lotName: renewTarget.parkingLotName,
          plateNumber: renewTarget.plateNumber,
          endDate: order.newEndDate,
          months: order.months,
          monthlyFee: order.unitMonthlyFee,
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

  const selectedLot = lots.find((lot) => lot.id === selectedLotId);
  const selectedSlot = availableSlots.find((slot) => slot.id === selectedSlotId);
  const isCheckout = Boolean(payingOrder || activeTab === 'register');
  const planLabel = planType === 'Random' ? 'Chỗ linh hoạt' : selectedSlot ? `Ô ${selectedSlot.slotCode}` : 'Chỗ cố định';
  const totalLabel = loadingQuote ? 'Đang tính…' : quote ? formatCheckoutAmount(quote.totalAmount) : 'Chưa có báo giá';
  const canOrder = Boolean(selectedLotId && selectedVehicle && !isLoadingVehicles && startDate && quote && !quoteError &&
    !loadingQuote && !submitting && (planType === 'Random' || (!loadingSlots && selectedSlot)) &&
    (!lotPolicy || lotPolicy.accepted || policyChecked));

  return (
    <div data-monthly-checkout={isCheckout ? '' : undefined} className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] font-sans transition-colors">
      <LotDetailHeader activeTab="subscriptions" hideCenterNav={isCheckout} />

      <main className={`mx-auto w-full flex-1 px-4 sm:px-6 lg:px-8 ${isCheckout
        ? 'max-w-[1440px] space-y-4 py-4 pb-28 sm:pt-5 lg:pb-8'
        : 'max-w-[1200px] space-y-6 py-6 pb-24 lg:pb-10'}`}>
        {isCheckout ? (
          <div className="flex flex-col gap-3 border-b border-[var(--border-main)] pb-3 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 items-start gap-2.5">
              <button
                type="button"
                onClick={() => { setActiveTab('list'); void loadSubscriptions(); }}
                disabled={submitting || payingAction}
                className="mt-0.5 flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] px-2.5 py-1.5 text-xs font-semibold hover:bg-[var(--bg-surface-hover)] disabled:opacity-50"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" /> Vé tháng của tôi
              </button>
              <div className="min-w-0">
                <h1 className="text-sm font-bold sm:text-base">{payingOrder ? 'Thanh toán vé tháng' : 'Đặt vé tháng'}</h1>
                <p className="truncate text-[11px] text-[var(--text-muted)] sm:text-xs">
                  {payingOrder?.lotName || selectedLot?.name || 'Chọn bãi đỗ xe'}
                  {selectedLot?.address && !payingOrder ? ` · ${selectedLot.address}` : ''}
                </p>
              </div>
            </div>
            <nav aria-label="Các bước đặt vé tháng" className="flex shrink-0 flex-wrap items-center gap-2 text-xs font-semibold sm:gap-3">
              <span aria-current={payingOrder ? undefined : 'step'} className={`flex items-center gap-1.5 ${payingOrder ? 'text-[var(--text-muted)]' : 'text-[var(--primary)]'}`}>
                <span className="grid size-5 place-items-center rounded-full bg-[var(--primary)] font-bold text-[var(--on-primary)]">
                  {payingOrder ? <Check className="size-3 stroke-[3]" aria-hidden="true" /> : '1'}
                </span>
                Xem lại
              </span>
              <span className="text-[var(--text-muted)]" aria-hidden="true">──</span>
              <button
                type="submit"
                form="monthly-subscription-review"
                aria-current={payingOrder ? 'step' : undefined}
                disabled={Boolean(payingOrder) || !canOrder}
                className={`flex items-center gap-1.5 ${payingOrder ? 'font-bold text-[var(--primary)]' : 'text-[var(--text-muted)] enabled:cursor-pointer enabled:hover:text-[var(--primary)]'}`}
              >
                <span className={`grid size-5 place-items-center rounded-full font-bold ${payingOrder ? 'bg-[var(--primary)] text-[var(--on-primary)] ring-2 ring-[var(--primary)]/20' : 'bg-[var(--bg-surface-2)]'}`}>2</span>
                Thanh toán
              </button>
            </nav>
          </div>
        ) : (
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--border-main)]">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-[var(--text-main)] flex items-center gap-2.5">
              <CalendarCheck className="size-6 text-[var(--primary)]" />
              Vé tháng của tôi
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
              Theo dõi vé, thanh toán các đơn đang chờ và gia hạn trực tuyến.
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)] p-1">
            <button
              type="button"
              disabled={submitting || payingAction}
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
              disabled={submitting || payingAction}
              onClick={() => { if (activeTab !== 'register' || payingOrder) setActiveTab('register'); }}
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
        )}

        {payingOrder ? (
          <MonthlySubscriptionPayment
            key={payingOrder.orderId}
            summary={{
              orderCode: payingOrder.orderCode,
              lotName: payingOrder.lotName || undefined,
              lotAddress: payingOrder.lotAddress,
              planLabel: payingOrder.planLabel,
              plateNumber: payingOrder.plateNumber,
              startDate: payingOrder.startDate ? formatDateVi(payingOrder.startDate) : undefined,
              endDate: payingOrder.endDate ? formatDateVi(payingOrder.endDate) : undefined,
              months: payingOrder.months,
            }}
            amount={payingOrder.amount}
            monthlyFee={payingOrder.monthlyFee}
            wallet={wallet}
            submitting={payingAction}
            onPay={(method, pin) => void handleCheckout(method, pin)}
          />
        ) : activeTab === 'list' ? (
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
                                  orderCode: sub.subscriptionCode,
                                  lotName: sub.parkingLotName,
                                  plateNumber: sub.plateNumber,
                                  planLabel: sub.slotCode ? `Ô ${sub.slotCode}` : sub.planType === 'Fixed' ? 'Chỗ cố định' : 'Chỗ linh hoạt',
                                  startDate: pendingOrd?.orderType === 'Renewal' ? undefined : sub.startDate,
                                  endDate: pendingOrd?.newEndDate || sub.endDate,
                                  months: pendingOrd?.months ?? sub.totalMonths,
                                  monthlyFee: pendingOrd?.unitMonthlyFee ?? sub.monthlyFee,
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
          <form id="monthly-subscription-review" onSubmit={handleRegister} className="flex flex-col items-start gap-4 lg:grid lg:grid-cols-12 lg:gap-5">
            <fieldset disabled={submitting} className="order-2 w-full min-w-0 space-y-4 lg:order-1 lg:col-span-8">
              <legend className="sr-only">Thông tin đặt vé tháng</legend>
              <VerifiedProfileContactCard walletTier={wallet?.tier} mode="subscription" />
              <MonthlyReviewCard title="Bãi đỗ và loại vé" icon={Layers}>
                <div>
                  <label htmlFor="monthly-parking-lot" className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
                    <MapPin className="size-4 text-[var(--primary)]" />
                    Chọn bãi đỗ xe
                  </label>
                  <select
                    id="monthly-parking-lot"
                    value={selectedLotId}
                    onChange={(e) => { setSelectedLotId(e.target.value); setSelectedSlotId(''); }}
                    className="w-full rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--primary)]"
                    required
                  >
                    <option value="" disabled>Chọn bãi đỗ xe</option>
                    {lots.map((lot) => (
                      <option key={lot.id} value={lot.id}>
                        {lot.name} — {lot.address}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
                    <Layers className="size-4 text-[var(--primary)]" />
                    Loại gói vé tháng
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setPlanType('Random')}
                      aria-pressed={planType === 'Random'}
                      className={`p-4 rounded-xl border text-left transition cursor-pointer ${
                        planType === 'Random'
                          ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                          : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:border-[var(--text-muted)]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm">Chỗ linh hoạt</span>
                        <Sparkles className="size-4 text-[var(--primary)]" />
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-1">
                        Bãi phân ô còn trống khi xe vào.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPlanType('Fixed')}
                      aria-pressed={planType === 'Fixed'}
                      className={`p-4 rounded-xl border text-left transition cursor-pointer ${
                        planType === 'Fixed'
                          ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                          : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:border-[var(--text-muted)]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm">Chỗ cố định</span>
                        <ShieldCheck className="size-4 text-[var(--primary)]" />
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-1">
                        Giữ một ô riêng trong suốt thời hạn vé.
                      </p>
                    </button>
                  </div>
                </div>

                {planType === 'Fixed' && selectedLotId && (
                  <FixedSubscriptionSlotMap
                    key={selectedLotId}
                    lotId={selectedLotId}
                    lotCode={selectedLot?.code}
                    lotName={selectedLot?.name}
                    availableSlots={availableSlots}
                    selectedSlotId={selectedSlotId}
                    loading={loadingSlots || loadingQuote}
                    onSelect={setSelectedSlotId}
                  />
                )}
              </MonthlyReviewCard>
              <MonthlyReviewCard title="Thời gian hiệu lực" icon={Clock}>
                <div>
                  <label htmlFor="monthly-start-date" className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
                    <Clock className="size-4 text-[var(--primary)]" />
                    Ngày bắt đầu
                  </label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <ThemedDatePicker
                      id="monthly-start-date"
                      value={startDate}
                      min={toLocalDateInput(new Date())}
                      enforceMinOnChange={true}
                      inputAriaLabel="Ngày bắt đầu"
                      buttonAriaLabel="Chọn ngày bắt đầu"
                      inputClassName="w-full min-w-0 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] pl-3 pr-10 py-2.5 text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] cursor-pointer"
                      buttonClassName="absolute right-1.5 h-7 w-7 rounded-lg flex items-center justify-center bg-white text-black dark:bg-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 cursor-pointer"
                      iconClassName="size-4 text-black"
                      dropdownTestId="monthly-start-date-dropdown"
                      onChange={(nextDate) => setStartDate(nextDate)}
                    />
                    <select
                      aria-label="Thời hạn vé tháng"
                      value={months}
                      onChange={(e) => setMonths(Number(e.target.value))}
                      className="w-full min-w-0 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] px-3 py-2.5 text-sm"
                    >
                      {[1, 2, 3, 6, 9, 12].map((m) => (
                        <option key={m} value={m}>
                          {m} tháng
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </MonthlyReviewCard>
              <BookingVehiclePicker
                vehicles={vehicles}
                selectedVehicleId={selectedVehicleId}
                isLoadingVehicles={isLoadingVehicles}
                onSelect={setSelectedVehicleId}
                onAddVehicle={() => setIsAddVehicleModalOpen(true)}
              />
              <MonthlyReviewCard title="Quy định bãi đỗ" icon={ShieldCheck}>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/40 p-3">
                  {lotPolicy?.accepted ? (
                    <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--status-avail-text)]">
                      <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" /> Đã đồng ý chính sách bãi đỗ
                    </p>
                  ) : (
                    <label className="flex cursor-pointer items-center gap-2 text-xs">
                      <input type="checkbox" checked={policyChecked} onChange={(event) => setPolicyChecked(event.target.checked)} className="size-4 shrink-0 accent-[var(--primary)]" />
                      Tôi đã đọc và đồng ý với chính sách bãi đỗ.
                    </label>
                  )}
                  <button type="button" onClick={() => setIsPolicyModalOpen(true)} className="cursor-pointer text-xs font-semibold text-[var(--primary)] hover:underline">
                    Xem chính sách
                  </button>
                </div>
              </MonthlyReviewCard>
            </fieldset>

            <aside className="contents lg:sticky lg:top-20 lg:order-2 lg:col-span-4 lg:block lg:space-y-4" aria-label="Thông tin và giá vé tháng">
              <div className="order-1 w-full overflow-hidden rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
                <MonthlyCheckoutSummary
                  lotName={selectedLot?.name}
                  lotAddress={selectedLot?.address}
                  planLabel={planLabel}
                  plateNumber={plateNumber}
                  startDate={startDate ? formatDateVi(startIsoUtc) : undefined}
                  endDate={quote ? formatDateVi(quote.endDate) : undefined}
                  months={months}
                />
                <div className="mx-4 mb-4 flex items-start gap-2 border-t border-[var(--border-main)] pt-3 text-[11px] leading-relaxed text-[var(--status-avail-text)]">
                  <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Huỷ trước giờ bắt đầu hơn 1 giờ: hoàn 100% (tiền mặt hoàn tại quầy). Dưới 1 giờ: không hoàn. Dưới 15 phút: không huỷ được.
                  </span>
                </div>
              </div>
              <div className="order-3 w-full overflow-hidden rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
                <details open className="group p-3.5 sm:p-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-bold [&::-webkit-details-marker]:hidden">
                    <span className="flex items-center gap-2"><Tag className="size-4" aria-hidden="true" /> Chi tiết giá</span>
                    <ChevronDown className="size-4 text-[var(--primary)] group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  {quote && (
                    <dl className="mt-2.5 space-y-2 text-xs text-[var(--text-muted)]">
                      <div className="flex justify-between gap-2">
                        <dt>Đơn giá mỗi tháng</dt>
                        <dd className="font-semibold tabular-nums text-[var(--text-main)]">{formatCheckoutAmount(quote.monthlyFee)}</dd>
                      </div>
                      {planType === 'Random' && quote.remainingRandomQuota != null && (
                        <div className="flex justify-between gap-2">
                          <dt>Số suất còn lại</dt>
                          <dd className="font-semibold text-[var(--primary)]">{quote.remainingRandomQuota} suất</dd>
                        </div>
                      )}
                    </dl>
                  )}
                </details>
                <div aria-live="polite" className="flex flex-wrap items-center justify-between gap-2 bg-[var(--primary)]/5 px-4 py-3">
                  <div>
                    <span className="block text-xs font-bold sm:text-sm">Tổng cộng</span>
                    <span className="text-[11px] text-[var(--text-muted)]">1 vé · {months} tháng</span>
                  </div>
                  <strong className="text-lg font-extrabold tabular-nums text-[var(--checkout-price)] sm:text-xl">{totalLabel}</strong>
                </div>
                <div className="space-y-2.5 p-3.5 sm:p-4">
                  <button
                    type="submit"
                    disabled={!canOrder}
                    aria-label="Tiếp tục thanh toán"
                    className="hidden w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--primary)] px-5 py-3 text-sm font-bold text-[var(--on-primary)] shadow-sm hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50 lg:flex"
                  >
                    {submitting ? <><RefreshCw className="size-4 animate-spin" aria-hidden="true" /> Đang tạo đơn…</> : 'Tiếp tục'}
                  </button>
                  {quoteError && <p role="alert" className="text-center text-xs text-[var(--danger-text)]">{quoteError}</p>}
                  <p className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-[var(--status-avail-text)]">
                    <Lock className="size-3" aria-hidden="true" /> Thanh toán an toàn
                  </p>
                </div>
              </div>
            </aside>
            <MonthlyCheckoutMobileBar total={totalLabel} action={submitting ? 'Đang tạo đơn…' : 'Tiếp tục'} disabled={!canOrder} />
          </form>
        )}
      </main>

      {isAddVehicleModalOpen && (
        <AddVehicleModal
          isOpen={isAddVehicleModalOpen}
          onClose={() => setIsAddVehicleModalOpen(false)}
          onSubmit={async (dto) => {
            const result = await vehicleService.registerVehicle(vehicles, dto);
            if (!result.success) {
              toast.error(result.error || 'Không thể đăng ký xe.');
              return;
            }
            toast.success('Đăng ký xe thành công!');
            if (result.imageError) toast.warning(result.imageError);
            setIsAddVehicleModalOpen(false);
            void loadVehicles();
          }}
        />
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
