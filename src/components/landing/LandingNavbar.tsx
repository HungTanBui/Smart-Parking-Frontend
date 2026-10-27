import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useUserStore } from '@/stores/useUserStore';

export const LandingNavbar: React.FC = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const navigate = useNavigate();
  const { isLoggedIn, role } = useUserStore();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 w-full h-14 sm:h-[58px] flex items-stretch justify-between ${isScrolled
        ? 'bg-white/95 backdrop-blur-md shadow-sm'
        : 'bg-white'
        }`}
    >
      {/* Left: Brand Logo */}
      <div className="flex items-center pl-4 sm:pl-6 lg:pl-10 h-full">
        <Link to={isLoggedIn && (role === 'admin' || role === 'manager') ? '/admin' : isLoggedIn && role === 'staff' ? '/check-in-out' : '/'} className="flex items-center gap-3 group shrink-0">
          <img
            src="/landing/spacein-logo.png"
            alt="SPACEIN"
            className="h-3.5 sm:h-4 w-auto object-contain transition-transform"
          />
        </Link>
      </div>

      {/* Center: Navigation Links (Chuyển qua ở giữa) */}
      <nav className="hidden md:flex items-center gap-6 lg:gap-8 text-[15px] font-semibold absolute left-1/2 -translate-x-1/2 h-full">
        <button
          onClick={() => scrollToSection('nang-luc-mang-luoi')}
          className="hover:text-[#144718] transition-colors cursor-pointer"
        >
          Tính năng
        </button>
        <button
          onClick={() => scrollToSection('mo-phong-live')}
          className="hover:text-[#144718] transition-colors cursor-pointer"
        >
          Hướng dẫn
        </button>
        <button
          onClick={() => scrollToSection('bang-gia')}
          className="hover:text-[#10b981] transition-colors cursor-pointer"
        >
          Giá cả
        </button>
        <button
          onClick={() => scrollToSection('tai-ung-dung')}
          className="hover:text-[#10b981] transition-colors cursor-pointer"
        >
          Tải ứng dụng
        </button>
      </nav>

      {/* Right Actions: When logged in, 'Đăng ký' button becomes 'Trang chủ' (docked right flush). No logout button. */}
      <div className="flex items-stretch h-full">
        {isLoggedIn ? (
          <button
            onClick={() => navigate((role === 'admin' || role === 'manager') ? '/admin' : role === 'staff' ? '/check-in-out' : '/lots/lot-central')}
            className="btn-landing-green-sweep-white self-stretch px-6 sm:px-8 rounded-none font-bold text-xs sm:text-sm flex items-center justify-center cursor-pointer group shadow-none"
            style={{ border: 'none', height: 'calc(100%)', marginBottom: '-2px' }}
          >
            <span>Trang chủ</span>
          </button>
        ) : (
          <>
            {/* Login Text (no background, hover text only) */}
            <button
              onClick={() => navigate('/login')}
              className="self-center text-sm font-semibold text-gray-700 hover:text-[#1b5e20] transition-colors px-3 sm:px-4 py-2 mr-2 sm:mr-3 cursor-pointer"
            >
              Đăng nhập
            </button>

            {/* Register Button: Docked flush right, top, and bottom with 0 white margin or bottom seam */}
            <button
              onClick={() => navigate('/register')}
              className="btn-landing-green-sweep-white self-stretch px-6 sm:px-8 rounded-none font-bold text-xs sm:text-sm flex items-center justify-center cursor-pointer group shadow-none"
              style={{ border: 'none', height: 'calc(100%)', marginBottom: '-2px' }}
            >
              <span>Đăng ký</span>
            </button>
          </>
        )}
      </div>
    </header>
  );
};

export default LandingNavbar;
