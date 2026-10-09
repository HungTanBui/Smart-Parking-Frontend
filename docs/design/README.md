# SPACEIN - UI/UX Design Specification

Tài liệu và hình ảnh thiết kế giao diện **Landing Page** và **Hệ thống Xác thực (Authentication - Login/Register)** dành cho dự án **SPACEIN Smart Parking**.

---

## 1. Thông tin tổng quan (Design Overview)

- **Sản phẩm:** SPACEIN - Hệ Thống Quản Lý Bãi Đỗ Xe Thông Minh
- **Nguồn thiết kế:** Google Stitch Design (`stitch_smart_parking_landing_page.zip`)
- **Đối tượng sử dụng:** Khách hàng cá nhân (Drivers), Khách vãng lai, Doanh nghiệp & Ban quản trị bãi xe.
- **Phong cách thiết kế:** Hiện đại, Tối giản, Công nghệ cao (Clean Tech, Dark/Light mode, Smooth Micro-animations).

---

## 2. Hệ thống nhận diện & Thiết kế (Design Tokens)

### Bảng màu chủ đạo (Color Palette)
- **Primary Color:** `#10B981` / `#00875A` (Xanh ngọc lục bảo Emerald - đại diện cho sự thông minh, thân thiện và sẵn sàng phục vụ).
- **Secondary & Accent:** `#00E676` (Xanh Neon dạ quang công nghệ) / `#34D399`.
- **Background (Dark Mode):** `#0B0E0C` / `#0B0F17` (Tone carbon slate sang trọng, chiều sâu kiến trúc).
- **Background (Light Mode):** `#F8FAFC` / `#FFFFFF` (Trắng tinh khiết, viền slate mảnh `#E2E8F0`).
- **Semantic Status:**
  - `Available` (Chỗ trống): `#22C55E` / `#10B981` (Xanh lá)
  - `Occupied` (Đã có xe): `#EF4444` (Đỏ)
  - `Reserved` (Đã đặt trước): `#F59E0B` (Vàng hổ phách)

### Typography (Phông chữ)
- **Chính (Body & Headings):** `Be Vietnam Pro` (Chuẩn tiếng Việt, nét chữ sắc sảo, hiện đại).
- **Phụ (Numbers & Tech stats):** `Inter`, `JetBrains Mono` (Hiển thị biển số xe, mã ô đỗ, giá cước, thời gian).

---

## 3. Các phân hệ màn hình chính (Screens & Components)

### 3.1. Landing Page (`/` hoặc `/landing`)
1. **Header / Navbar:**
   - Logo thương hiệu SPACEIN và biểu tượng icon.
   - Menu điều hướng nhanh: Tính năng, Cách hoạt động, Bảng giá, Câu hỏi thường gặp (FAQ).
   - Nút chuyển đổi giao diện Sáng / Tối (Dark / Light Theme).
   - Nút Đăng nhập / Bắt đầu ngay (mở Auth Modal).
2. **Hero Section:**
   - Tiêu đề chính, slogan thông minh, nút CTA: *Tìm chỗ đỗ ngay* & *Khám phá bản đồ 3D*.
   - Khung hình ảnh mô phỏng không gian bãi đỗ xe và linh vật P-Bot.
3. **Metrics Bar (Số liệu ấn tượng):**
   - 99.8% Tỷ lệ đỗ xe thành công, 15s Thời gian nhận diện biển số, 50k+ Lượt đỗ an toàn.
4. **Features Section (Tính năng cốt lõi):**
   - Mô hình 3D Digital Twin thời gian thực (Three.js).
   - Đặt chỗ trước không lo hết chỗ (Real-time Reservation).
   - AI nhận diện biển số xe tự động (ANPR/LPR) và thanh toán một chạm.
5. **How It Works (Quy trình 3 bước):**
   - Bước 1: Tra cứu & Chọn vị trí đỗ tối ưu trên bản đồ.
   - Bước 2: Giữ chỗ trực tuyến và nhận mã QR Check-in.
   - Bước 3: Di chuyển vào bãi, barie tự động mở theo biển số.
6. **Pricing Section (Bảng giá minh bạch):**
   - Gói gửi xe theo lượt, theo ngày và thẻ tháng tiết kiệm.
7. **Linh vật P-Bot (Smart Assistant):**
   - Robot trợ lý ảo điều hướng và giải đáp thắc mắc trực tuyến.

### 3.2. Authentication System (Đăng nhập & Đăng ký)
1. **Đăng nhập (Sign In):**
   - Đăng nhập bằng Email / Tên tài khoản & Mật khẩu.
   - Ghi nhớ đăng nhập (Remember me) & Quên mật khẩu.
   - **Đăng nhập nhanh bằng Google (Google OAuth SSO).**
2. **Đăng ký (Sign Up):**
   - Nhập thông tin: Họ tên, Email, Mật khẩu với kiểm tra độ mạnh mật khẩu (Password Strength Indicator).
   - Xác thực mã OTP bảo mật.
3. **Các chế độ hiển thị:**
   - **Modal Pop-up:** Tích hợp trực tiếp trên Landing Page cho thao tác nhanh.
   - **Dedicated Pages:** Trang chuyên dụng chuẩn responsive tại `/login` và `/register`.

---

## 4. Hình ảnh thiết kế (Design Preview)

Dưới đây là bản thiết kế mockup trích xuất từ file Stitch Design:

![Stitch Landing Page Design](landing-page-stitch.png)

---

## 5. Tệp đính kèm (Attachments)
- File nguồn nén: [`stitch_smart_parking_landing_page.zip`](stitch_smart_parking_landing_page.zip)
