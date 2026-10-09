import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Send,
  Sparkles,
  MapPin,
  CreditCard,
  ShieldCheck,
  ChevronRight,
  Maximize2,
  Minimize2,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface Message {
  id: string;
  sender: 'navi' | 'user';
  text: string;
  timestamp: string;
  quickAction?: {
    label: string;
    path: string;
  };
}

const INITIAL_MESSAGES: Message[] = [
  {
    id: '1',
    sender: 'navi',
    text: 'Xin chào! Mình là Navi 🤖 — Trợ lý thông minh của SPACEIN. Bạn cần mình hỗ trợ tìm bãi đỗ xe, kiểm tra giá hay giữ chỗ trước không?',
    timestamp: 'Vừa xong',
  },
];

const SUGGESTED_QUESTIONS = [
  { label: '📍 Tìm bãi đỗ Quận 1', query: 'Tìm bãi đỗ xe gần Quận 1' },
  { label: '💰 Biểu phí gửi xe', query: 'Biểu phí gửi xe tính thế nào?' },
  { label: '⏱️ Cách giữ chỗ 15 phút', query: 'Quyền lợi giữ chỗ 15 phút hoạt động ra sao?' },
  { label: '🚗 Khách vãng lai gửi xe', query: 'Khách không có app có vào gửi xe được không?' },
];

export const NaviChatbot: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>(INITIAL_MESSAGES);
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    // Listen for custom event to open chatbot from anywhere
    const handleOpenChat = () => setIsOpen(true);
    window.addEventListener('open-navi-chat', handleOpenChat);
    return () => window.removeEventListener('open-navi-chat', handleOpenChat);
  }, []);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isTyping]);

  const handleSend = (textToSend?: string) => {
    const query = (textToSend || input).trim();
    if (!query) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput('');
    setIsTyping(true);

    setTimeout(() => {
      let replyText = '';
      let quickAction: Message['quickAction'] | undefined = undefined;

      const lower = query.toLowerCase();
      if (lower.includes('quận 1') || lower.includes('tìm bãi') || lower.includes('nguyễn huệ') || lower.includes('vincom')) {
        replyText = 'SPACEIN hiện có Nguyễn Huệ Tower (12 chỗ trống) và Vincom Center Đồng Khởi (38 chỗ trống) tại Quận 1. Cả hai bãi đều hỗ trợ camera nhận diện biển số tự động và sơ đồ 3D dẫn đường.';
        quickAction = { label: 'Xem sơ đồ 3D Nguyễn Huệ Tower', path: '/lots/lot-central' };
      } else if (lower.includes('giá') || lower.includes('phí') || lower.includes('bao nhiêu')) {
        replyText = 'Biểu phí được tính minh bạch theo block 15 phút. Bạn được MIỄN PHÍ 15 phút đầu tiên để đón trả khách nhanh. Sau đó giá dao động từ 25.000 đ – 30.000 đ / giờ tùy bãi đỗ.';
      } else if (lower.includes('giữ chỗ') || lower.includes('15 phút') || lower.includes('đặt trước')) {
        replyText = 'Khi bạn chọn vị trí ô đỗ trên ứng dụng, Navi sẽ khóa độc quyền ô đó cho biển số của bạn trong 15 phút. Không ai có thể chiếm chỗ! Nếu quá 15 phút chưa đến, ô sẽ tự động mở lại miễn phí 100%.';
        quickAction = { label: 'Thử đặt chỗ trước', path: '/lots/lot-central' };
      } else if (lower.includes('vãng lai') || lower.includes('không có app') || lower.includes('thẻ')) {
        replyText = 'Khách vãng lai vào bãi hoàn toàn bình thường! Bạn nhận vé in mã QR hoặc thẻ từ tại cổng. Khi ra bãi, bạn có thể quét VietQR, quẹt thẻ POS hoặc trả tiền mặt trực tiếp.';
      } else {
        replyText = `Navi đã ghi nhận câu hỏi: "${query}". Bạn có thể tra cứu sơ đồ 3D trực tiếp hoặc đặt trước vị trí đỗ ngay bây giờ!`;
        quickAction = { label: 'Mở bản đồ đỗ xe', path: '/lots/lot-central' };
      }

      const botMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'navi',
        text: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        quickAction,
      };

      setIsTyping(false);
      setMessages((prev) => [...prev, botMsg]);
    }, 800);
  };

  const handleClearHistory = () => {
    setMessages(INITIAL_MESSAGES);
  };

  return (
    <div className="font-['Be_Vietnam_Pro',sans-serif]">
      {/* Floating Navi Avatar Trigger (Bottom-Right) */}
      {!isOpen && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="fixed bottom-6 right-6 z-40 flex items-center gap-3"
        >
          {/* Subtle invitation speech balloon */}
          <motion.div
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.5, duration: 0.4 }}
            onClick={() => setIsOpen(true)}
            className="hidden md:flex items-center gap-2 px-3.5 py-2 rounded-full bg-white border border-[#c6f6d5] shadow-lg text-xs font-bold text-[#0b3b2c] cursor-pointer hover:border-[#10b981] transition-all"
          >
            <span className="w-2 h-2 rounded-full bg-[#10b981] animate-pulse" />
            <span>Chat cùng Trợ lý Navi</span>
          </motion.div>

          {/* Trigger Button with Navi Mascot Icon */}
          <button
            onClick={() => setIsOpen(true)}
            className="relative w-15 h-15 rounded-full bg-gradient-to-b from-[#10b981] to-[#059669] hover:from-[#059669] hover:to-[#047857] p-1.5 shadow-[0_8px_30px_rgba(16,185,129,0.35)] hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer group"
            title="Mở Trợ lý ảo Navi"
          >
            <img
              src="/mascot/pbot_waving.png"
              alt="Navi Chatbot"
              className="w-11 h-11 object-contain drop-shadow-md select-none group-hover:rotate-6 transition-transform"
            />
            {/* Live Green Online Ping */}
            <span className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-emerald-300 border-2 border-white animate-pulse" />
          </button>
        </motion.div>
      )}

      {/* Interactive Chat Window Modal */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 25, transformOrigin: 'bottom right' }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 25 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            className="fixed bottom-6 right-6 z-50 w-[92vw] sm:w-[410px] h-[580px] max-h-[85vh] bg-white rounded-[24px] border border-emerald-500/25 shadow-[0_20px_60px_rgba(6,35,25,0.22)] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="bg-[#062319] p-4 sm:px-5 flex items-center justify-between text-white border-b border-emerald-500/30">
              <div className="flex items-center gap-3">
                <div className="relative w-10 h-10 rounded-full bg-emerald-950 border border-emerald-500/40 p-1 flex items-center justify-center">
                  <img
                    src="/mascot/pbot_waving.png"
                    alt="Navi"
                    className="w-8 h-8 object-contain"
                  />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#10b981] border border-[#062319]" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5 leading-none">
                    <h4 className="font-extrabold text-sm text-white">Trợ lý ảo Navi</h4>
                    <span className="text-[9px] font-bold uppercase tracking-wider text-[#6ee7b7] bg-emerald-900/80 px-1.5 py-0.5 rounded border border-emerald-500/30">
                      AI 24/7
                    </span>
                  </div>
                  <span className="text-[11px] text-[#a7f3d0]/80">Hỗ trợ tìm bãi & giải đáp dịch vụ</span>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={handleClearHistory}
                  title="Xóa đoạn chat"
                  className="p-1.5 rounded-lg text-emerald-200/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Trash2 size={15} />
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  title="Đóng chat"
                  className="p-1.5 rounded-lg text-emerald-200/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Messages Scroll Area */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3.5 bg-[#f7fdf9]">
              {messages.map((msg) => {
                const isNavi = msg.sender === 'navi';
                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2.5 ${isNavi ? 'justify-start' : 'justify-end'}`}
                  >
                    {isNavi && (
                      <div className="w-7 h-7 rounded-full bg-[#e8f7ee] border border-[#c6f6d5] p-0.5 shrink-0 flex items-center justify-center mt-0.5">
                        <img
                          src="/mascot/pbot_waving.png"
                          alt="Navi"
                          className="w-5 h-5 object-contain"
                        />
                      </div>
                    )}

                    <div className={`max-w-[82%] space-y-1.5 ${isNavi ? 'text-left' : 'text-right'}`}>
                      <div
                        className={`p-3.5 rounded-[16px] text-xs sm:text-[13px] leading-relaxed shadow-xs ${isNavi
                            ? 'bg-white text-[#0b3b2c] border border-[#d1fae5] rounded-tl-sm'
                            : 'bg-gradient-to-r from-[#10b981] to-[#059669] text-white rounded-tr-sm font-medium'
                          }`}
                      >
                        {msg.text}

                        {/* Quick CTA button attached to message */}
                        {msg.quickAction && (
                          <div className="pt-2.5 mt-2 border-t border-[#f0fbf5]">
                            <button
                              onClick={() => {
                                setIsOpen(false);
                                navigate(msg.quickAction!.path);
                              }}
                              className="px-3 py-1.5 rounded-[8px] bg-[#10b981] hover:bg-[#059669] text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                            >
                              <span>{msg.quickAction.label}</span>
                              <ChevronRight size={14} />
                            </button>
                          </div>
                        )}
                      </div>

                      <span className="text-[10px] text-gray-400 px-1 inline-block">
                        {msg.timestamp}
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* Typing indicator */}
              {isTyping && (
                <div className="flex items-center gap-2 text-xs text-[#64748b] pl-9">
                  <div className="flex items-center gap-1 bg-white border border-[#d1fae5] py-2 px-3 rounded-full shadow-xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10b981] animate-bounce" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10b981] animate-bounce [animation-delay:0.2s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10b981] animate-bounce [animation-delay:0.4s]" />
                  </div>
                  <span className="text-[11px]">Navi đang soạn câu trả lời...</span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Quick Suggestions Chips */}
            <div className="px-3 pt-2 pb-1.5 bg-white border-t border-[#e8f7ee] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {SUGGESTED_QUESTIONS.map((item, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSend(item.query)}
                  className="px-2.5 py-1 rounded-full bg-[#e8f7ee] hover:bg-[#10b981] text-[#0b3b2c] hover:text-white border border-[#c6f6d5] text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer shrink-0"
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Message Input Box */}
            <div className="p-3 bg-white border-t border-[#d1fae5]">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Hỏi Navi bất cứ điều gì về bãi đỗ..."
                  className="flex-1 px-3.5 py-2.5 rounded-[12px] bg-[#f8fefb] border border-[#d1fae5] focus:border-[#10b981] focus:bg-white text-xs sm:text-sm text-[#0b3b2c] placeholder-gray-400 outline-none transition-all"
                />
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="w-10 h-10 rounded-[12px] bg-gradient-to-b from-[#10b981] to-[#059669] hover:from-[#059669] hover:to-[#047857] disabled:opacity-40 text-white flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-xs"
                >
                  <Send size={16} />
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default NaviChatbot;
