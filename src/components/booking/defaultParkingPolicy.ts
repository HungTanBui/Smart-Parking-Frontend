import type { LotPolicy } from '@/domain/entities/parking-policy.entity';

/**
 * SPACEIN default policy shown while the lot policy loads or when the Parking API cannot be reached.
 * Same text as the default version seeded by the backend. It has no real version id, so the booking
 * page never posts a consent for it and never blocks the customer because of it.
 */
export const DEFAULT_PARKING_POLICY: LotPolicy = {
  policyVersionId: '',
  lotId: null,
  isDefault: true,
  versionNumber: 1,
  title: 'Quy định bãi đỗ xe & Chính sách SPACEIN',
  publishedAt: null,
  clauses: [
    {
      title: 'Tốc độ di chuyển & Đèn khẩn cấp',
      body: 'Di chuyển **dưới 5 km/h** trong khuôn viên bãi đỗ xe và luôn bật **đèn cảnh báo nguy hiểm (hazard)** khi di chuyển tìm ô hoặc chuẩn bị lùi đỗ.',
    },
    {
      title: 'Khu vực đỗ xe & Phân bổ tự động',
      body: 'Đỗ xe đúng tại **khu vực được chỉ định**. Vị trí ô đỗ cụ thể được hệ thống camera AI **tự động phân bổ tại barrier** khi xe check-in vào bãi.',
    },
    {
      title: 'An toàn phòng cháy chữa cháy & Hàng cấm',
      body: '**Nghiêm cấm tuyệt đối** mang theo chất dễ cháy nổ, vũ khí, hóa chất nguy hiểm hoặc hàng cấm trong xe khi gửi tại bãi.',
    },
    {
      title: 'Thời gian giữ chỗ & Quy tắc hủy tự động',
      body: 'Cho phép check-in sớm tối đa **15 phút**. Đơn đặt chỗ được bảo lưu tối đa **30 phút** kể từ giờ hẹn; quá thời gian này, hệ thống sẽ **tự động hủy và KHÔNG hoàn tiền**.',
    },
    {
      title: 'Phụ phí phạt quá giờ',
      body: 'Phương tiện đỗ quá khung giờ đã đặt trước sẽ bị tính **phí phạt quá giờ (gấp 2 lần giá giờ gốc)** tính theo block 60 phút và thanh toán tại barrier cổng ra.',
    },
    {
      title: 'Chính sách hủy đơn & Hoàn tiền',
      body: 'Áp dụng cho cả đặt chỗ theo giờ và vé tháng. Hủy trước giờ bắt đầu **hơn 60 phút** sẽ được **hoàn 100% tiền** vào ví SPACEIN (thanh toán tiền mặt hoàn tại quầy). Hủy trong khoảng **15 đến 60 phút** trước giờ bắt đầu vẫn được hủy nhưng **không hoàn tiền (0%)**. **Không thể hủy** trong vòng **15 phút** trước giờ bắt đầu, sau giờ bắt đầu hoặc sau khi xe đã vào bãi.',
    },
    {
      title: 'Tính năng Khóa xe thông minh (Lock Vehicle)',
      body: "Để bảo vệ an toàn tối đa, bạn có thể bật tính năng **'Khóa xe' (Lock Vehicle)** trên app sau khi đỗ. Barrier cổng xuất sẽ **khóa giữ xe** cho đến khi bạn mở khóa trên ứng dụng.",
    },
    {
      title: 'Quy định chống spam đặt giữ chỗ',
      body: 'Nếu tài khoản hủy đơn đặt chỗ (chưa thanh toán) **quá 3 lần trong một ngày**, hệ thống sẽ kích hoạt cảnh báo vi phạm và **khóa tính năng đặt chỗ trong 24 giờ**.',
    },
  ],
};
