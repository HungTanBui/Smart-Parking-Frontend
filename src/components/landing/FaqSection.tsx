import React, { useState, useRef } from 'react';
import { ChevronDown, ArrowRight } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { AnimatedMascot } from '../mascot/AnimatedMascot';

gsap.registerPlugin(ScrollTrigger);

interface FaqItem {
  question: string;
  answer: string;
}

const FAQS: FaqItem[] = [
  {
    question: 'Khách gửi xe vãng lai (không có app) có vào đỗ được không?',
    answer: 'Hoàn toàn được! Bất kỳ ai cũng có thể gửi xe dễ dàng: bạn sẽ nhận vé giấy in mã QR hoặc thẻ từ tự động tại làn vào. Khi ra về, hệ thống quét mã và bạn có thể thanh toán nhanh bằng tiền mặt, quét VietQR hoặc quẹt thẻ ngân hàng mà không bắt buộc phải cài đặt ứng dụng trước.',
  },
  {
    question: 'Hệ thống nhận diện biển số tự động hoạt động chính xác không?',
    answer: 'Rất chính xác và tức thì! Camera AI thông minh đọc chuẩn xác 99.8% các loại biển số xe máy và ô tô chỉ trong 0.2 giây. Kể cả khi trời mưa bão hay ban đêm chói đèn pha, hệ thống vẫn nhận diện chuẩn xác để mở barrier đón bạn mà không cần dừng xe hạ kính.',
  },
  {
    question: 'Quyền lợi giữ chỗ trước 15 phút hoạt động như thế nào?',
    answer: 'Khi bạn chọn vị trí và bấm giữ chỗ trên ứng dụng hoặc website, ô đỗ đó sẽ được bảo lưu độc quyền cho riêng bạn trong 15 phút để đảm bảo không ai khác chiếm mất. Nếu quá 15 phút bạn chưa tới hoặc thay đổi lịch trình, hệ thống sẽ tự động giải phóng vị trí cho tài xế khác hoàn toàn miễn phí, không phát sinh bất kỳ khoản phạt nào.',
  },
  {
    question: 'Mạng lưới SPACEIN hiện có mặt ở những khu vực nào?',
    answer: 'SPACEIN hiện kết nối hơn 50 bãi đỗ xe trung tâm thương mại, cao ốc văn phòng và sân bay khắp TP.HCM (Quận 1, Quận 3, Bình Thạnh, Phú Nhuận, Tân Bình,...). Bạn có thể tra cứu số chỗ trống theo thời gian thực và đặt chỗ tại bất kỳ bãi xe nào trong mạng lưới.',
  },
  {
    question: 'Thông tin cá nhân và phương tiện của tôi có an toàn không?',
    answer: 'Tuyệt đối an toàn. Mọi dữ liệu về tài khoản, biển số và lịch sử đỗ xe đều được mã hóa đa tầng theo tiêu chuẩn bảo mật dữ liệu cao cấp. Hệ thống chỉ sử dụng dữ liệu để đối soát thời gian đỗ xe thực tế và phục vụ việc xuất hóa đơn điện tử minh bạch cho bạn.',
  },
  {
    question: 'Trợ lý Navi AI hỗ trợ những gì trên ứng dụng?',
    answer: 'Navi là bạn đồng hành thông minh giúp bạn tìm bãi xe gần nhất bằng giọng nói, kiểm tra số chỗ trống trực tiếp, dẫn đường tới bãi đỗ tối ưu tránh kẹt xe và sẵn sàng giải đáp mọi thắc mắc của bạn 24/7.',
  },
];

export const FaqSection: React.FC = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    gsap.fromTo(
      '.faq-card',
      { y: 40, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.75,
        stagger: 0.1,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top 80%',
          once: true,
        },
      }
    );
  }, { scope: containerRef });

  const toggleFaq = (index: number) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <section
      ref={containerRef}
      id="hoi-dap"
      className="py-24 px-4 sm:px-6 bg-[#f7fdf9] border-b border-[#d1fae5] font-['Be_Vietnam_Pro',sans-serif]"
    >
      <div className="max-w-[860px] mx-auto">

        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-16 space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-[9999px] bg-white border border-[#c6f6d5] text-[#10b981] text-xs font-bold uppercase tracking-wider shadow-xs">
            CÂU HỎI THƯỜNG GẶP
          </div>

          <h2 className="text-3xl sm:text-3xl lg:text-[45px] font-extrabold tracking-tight text-[#0b3b2c] leading-tight">
            Giải đáp thắc mắc thường gặp
          </h2>

          <p className="text-base sm:text-lg text-[#64748b] font-normal leading-relaxed">
            Tất cả những gì bạn cần biết khi tìm kiếm, đặt chỗ và gửi xe trong mạng lưới SPACEIN toàn thành phố.
          </p>
        </div>

        {/* Accordion List */}
        <div className="space-y-3.5">
          {FAQS.map((faq, idx) => {
            const isOpen = openIndex === idx;

            return (
              <div
                key={idx}
                className={`faq-card rounded-[12px] border transition-all duration-200 overflow-hidden ${isOpen
                  ? 'bg-white border-[#10b981] shadow-[0px_4px_20px_rgba(16,185,129,0.1)]'
                  : 'bg-white border-[#d1fae5] hover:border-[#10b981]/50 shadow-xs'
                  }`}
              >
                <button
                  type="button"
                  onClick={() => toggleFaq(idx)}
                  className="w-full py-4.5 px-6 flex items-center justify-between text-left gap-4 cursor-pointer"
                >
                  <span className={`text-base font-bold transition-colors ${isOpen ? 'text-[#10b981]' : 'text-[#0b3b2c]'
                    }`}>
                    {faq.question}
                  </span>
                  <div className={`w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0 border transition-all duration-300 ${isOpen
                    ? 'border-[#10b981] bg-[#e8f7ee] text-[#10b981] rotate-180'
                    : 'border-[#d1fae5] bg-[#f7fdf9] text-[#64748b] rotate-0'
                    }`}>
                    <ChevronDown size={16} />
                  </div>
                </button>

                {/* Animated Answer Body */}
                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                    }`}
                >
                  <div className="overflow-hidden">
                    <p className="px-6 pb-5 pt-1 text-sm text-[#64748b] leading-relaxed font-normal border-t border-[#f0fbf5]">
                      {faq.answer}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Support Banner with Large Prominent Navi Mascot */}
        <div className="mt-12 p-6 sm:p-8 rounded-[16px] bg-white border border-[#c6f6d5] shadow-sm flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="w-28 shrink-0 flex justify-center">
              <AnimatedMascot type="guide_sign" size={120} floatDuration={3.6} floatDistance={6} />
            </div>
            <div>
              <h4 className="text-base sm:text-lg font-bold text-[#0b3b2c]">Cần trợ giúp trực tiếp từ Trợ lý Navi?</h4>
              <p className="text-xs sm:text-sm text-[#64748b] mt-1 leading-relaxed">
                Trợ lý Navi và đội ngũ kỹ thuật vận hành túc trực 24/7 để hỗ trợ bạn tra cứu bãi đỗ và kiểm tra vị trí giữ chỗ.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('open-navi-chat'))}
            className="btn-landing-sweep px-6 py-3 rounded-[10px] font-bold text-xs sm:text-sm shrink-0 flex items-center gap-2 cursor-pointer group"
          >
            <span>Chat cùng Trợ lý Navi</span>
            <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>

      </div>
    </section>
  );
};

export default FaqSection;
