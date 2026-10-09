import React, { useState, useEffect, useRef } from 'react';
import { profileService, UserData } from '../../../services/profileService';

export const PersonalInfoTab: React.FC<{ isActive: boolean }> = ({ isActive }) => {
  const [data, setData] = useState<UserData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);

  // Avatar states
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  // Form states for editable fields
  const [name, setName] = useState('');
  const [dob, setDob] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<{ name?: string; dob?: string; phone?: string }>({});

  useEffect(() => {
    if (isActive && !hasFetched) {
      setIsLoading(true);
      profileService.getSectionData('personal-info').then(res => {
        setData(res);
        setName(res.name || '');
        setDob(res.dob || '');
        setPhone(res.phone || res.phone || '');
        setHasFetched(true);
      }).finally(() => setIsLoading(false));
    }
  }, [isActive, hasFetched]);

  if (!isActive) return null;

  // Date regex validation: DD/MM/YYYY (e.g. 14/11/1992)
  const DATE_REGEX = /^(0[1-9]|[12][0-9]|3[01])\/(0[1-9]|1[0-2])\/(19|20)\d{2}$/;
  // Phone regex validation (supports VN phone format or masked format)
  const PHONE_REGEX = /^(0|\+84)[\d\s*]{8,14}$/;

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const MAX_SIZE = 1 * 1024 * 1024; // 1MB
    if (file.size > MAX_SIZE) {
      setAvatarError('Dung lượng ảnh vượt quá 1MB. Vui lòng chọn ảnh nhỏ hơn 1MB.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setAvatarError(null);
    const reader = new FileReader();
    reader.onload = (event) => {
      setAvatarUrl(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    setAvatarUrl(null);
    setAvatarError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const validate = () => {
    const newErrors: { name?: string; dob?: string; phone?: string } = {};

    if (!name.trim()) {
      newErrors.name = 'Họ và tên không được để trống.';
    }

    if (!dob.trim()) {
      newErrors.dob = 'Ngày sinh không được để trống.';
    } else if (!DATE_REGEX.test(dob.trim())) {
      newErrors.dob = 'Ngày sinh không hợp lệ (định dạng đúng: DD/MM/YYYY, ví dụ: 14/11/1992).';
    }

    if (!phone.trim()) {
      newErrors.phone = 'Số điện thoại không được để trống.';
    } else if (!PHONE_REGEX.test(phone.trim())) {
      newErrors.phone = 'Số điện thoại không hợp lệ (ví dụ: 0912345678).';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = () => {
    if (!validate()) {
      return;
    }

    setErrors({});
    const updatedName = name.trim();
    const updatedDob = dob.trim();
    const updatedPhone = phone.trim();

    profileService.updateProfile({
      name: updatedName,
      dob: updatedDob,
      phone: updatedPhone
    }).then(res => {
      setData({ ...res });
      alert('Cập nhật thông tin hồ sơ thành công!');
    });
  };

  const isNameChanged = data ? name.trim() !== (data.name || '').trim() : false;
  const isDobChanged = data ? dob.trim() !== (data.dob || '').trim() : false;
  const isPhoneChanged = data ? phone.trim() !== (data.phone || data.phone || '').trim() : false;
  const isAvatarChanged = avatarUrl !== null;
  const unsavedCount = [isNameChanged, isDobChanged, isPhoneChanged, isAvatarChanged].filter(Boolean).length;

  return (
    <section className={`content-section flex-col gap-space-lg ${isActive ? 'flex' : 'hidden'}`} id="section-personal-info">
      {isLoading ? (
        <div className="flex items-center justify-center p-12">
          <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin"></div>
        </div>
      ) : data ? (
        <>
          <div className="bg-[var(--bg-surface)] p-5 rounded-2xl border border-[var(--border-main)] shadow-xs">
            <h2 className="text-lg font-bold text-[var(--text-main)]">Thông tin cá nhân &amp; Liên hệ</h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Cập nhật hồ sơ tài xế và số điện thoại nhận thông báo, mã OTP hoặc biên lai SMS khi đỗ xe qua trạm.
            </p>
          </div>
          <div className="bg-[var(--bg-surface)] p-6 rounded-2xl border border-[var(--border-main)] shadow-xs flex flex-col gap-5">
            {/* Avatar Upload Area */}
            <div className="flex items-center gap-5 pb-5 border-b border-[var(--border-main)]">
              <div
                className="w-20 h-20 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-center text-[var(--primary)] font-bold text-2xl relative group overflow-hidden cursor-pointer shrink-0"
                onClick={() => fileInputRef.current?.click()}
                title="Nhấn để tải lên ảnh đại diện mới (< 1MB)"
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover rounded-full" />
                ) : (
                  data.initials
                )}
                <div className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="material-symbols-outlined text-white text-[20px]">photo_camera</span>
                </div>
              </div>
              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleAvatarChange}
              />
              <div className="flex flex-col gap-1">
                <span className="text-sm font-bold text-[var(--text-main)]">Ảnh đại diện nhận diện</span>
                <span className="text-xs text-[var(--text-muted)]">
                  Nhấn vào ảnh để tải lên. Hỗ trợ JPG, PNG hoặc WebP. Dung lượng tối đa không quá 1MB.
                </span>
                <div className="flex items-center gap-2 mt-1">
                  <button
                    className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-red-500/10 text-[var(--text-muted)] hover:text-red-400 border border-[var(--border-main)] text-xs transition-colors cursor-pointer"
                    onClick={handleRemoveAvatar}
                    type="button"
                  >
                    Xoá ảnh
                  </button>
                </div>
                {avatarError && (
                  <p className="text-xs text-[var(--status-occ)] mt-1">{avatarError}</p>
                )}
              </div>
            </div>

            {/* Form Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Full Name */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[var(--text-muted)]">
                    Họ và tên hiển thị <span className="text-[var(--status-occ)]">*</span>
                  </label>
                  <span className="text-[var(--text-dim)] text-[11px] flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px]">edit</span> Có thể chỉnh sửa
                  </span>
                </div>
                <input
                  className={`w-full h-11 px-4 rounded-xl bg-[var(--bg-surface-2)] border text-[var(--text-main)] text-sm placeholder-[var(--text-dim)] focus:outline-none transition-colors ${errors.name ? 'border-[var(--status-occ)] focus:border-[var(--status-occ)]' : 'border-[var(--border-main)] focus:border-[var(--primary)]'
                    }`}
                  type="text"
                  placeholder="Nhập họ và tên"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errors.name) {
                      setErrors(prev => ({ ...prev, name: undefined }));
                    }
                  }}
                  onBlur={() => {
                    if (!name.trim()) {
                      setErrors(prev => ({ ...prev, name: 'Họ và tên không được để trống.' }));
                    }
                  }}
                />
                {errors.name && (
                  <p className="text-xs text-[var(--status-occ)] mt-1">{errors.name}</p>
                )}
              </div>

              {/* Date of Birth */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[var(--text-muted)]">
                    Ngày sinh <span className="text-[var(--status-occ)]">*</span>
                  </label>
                  <span className="text-[var(--text-dim)] text-[11px] flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px]">edit</span> Có thể chỉnh sửa
                  </span>
                </div>
                <input
                  className={`w-full h-11 px-4 rounded-xl bg-[var(--bg-surface-2)] border text-[var(--text-main)] text-sm placeholder-[var(--text-dim)] focus:outline-none transition-colors ${errors.dob ? 'border-[var(--status-occ)] focus:border-[var(--status-occ)]' : 'border-[var(--border-main)] focus:border-[var(--primary)]'
                    }`}
                  type="text"
                  placeholder="DD/MM/YYYY (ví dụ: 14/11/1992)"
                  value={dob}
                  onChange={(e) => {
                    setDob(e.target.value);
                    if (errors.dob) {
                      setErrors(prev => ({ ...prev, dob: undefined }));
                    }
                  }}
                  onBlur={() => {
                    if (!dob.trim()) {
                      setErrors(prev => ({ ...prev, dob: 'Ngày sinh không được để trống.' }));
                    } else if (!DATE_REGEX.test(dob.trim())) {
                      setErrors(prev => ({ ...prev, dob: 'Ngày sinh không hợp lệ (định dạng: DD/MM/YYYY).' }));
                    }
                  }}
                />
                {errors.dob ? (
                  <p className="text-xs text-[var(--status-occ)] mt-1">{errors.dob}</p>
                ) : (
                  <p className="text-[11px] text-[var(--text-dim)] mt-1">Định dạng: DD/MM/YYYY (ví dụ: 14/11/1992).</p>
                )}
              </div>

              {/* Email - Primary Key (Locked, No Change Button) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Địa chỉ Email</label>
                  <span className="text-[var(--primary)] text-[11px] font-semibold flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px]">lock</span> Khóa tài khoản chính
                  </span>
                </div>
                <div className="relative">
                  <input
                    className="w-full h-11 px-4 pr-10 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-subtle)] text-[var(--text-muted)] text-sm cursor-not-allowed focus:outline-none"
                    readOnly
                    type="text"
                    value={data.emailMasked}
                  />
                  <span className="material-symbols-outlined absolute right-3.5 top-3 text-[17px] text-[var(--text-dim)] pointer-events-none">lock</span>
                </div>
                <p className="text-[11px] text-[var(--text-dim)] mt-1">Email được dùng làm định danh chính (Primary Key) và không thể thay đổi.</p>
              </div>

              {/* Phone Number - Editable like Fullname and Bday */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[var(--text-muted)]">
                    Số điện thoại tiếp nhận SMS <span className="text-[var(--status-occ)]">*</span>
                  </label>
                  <span className="text-[var(--text-dim)] text-[11px] flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px]">edit</span> Có thể chỉnh sửa
                  </span>
                </div>
                <input
                  className={`w-full h-11 px-4 rounded-xl bg-[var(--bg-surface-2)] border text-[var(--text-main)] text-sm placeholder-[var(--text-dim)] focus:outline-none transition-colors ${errors.phone ? 'border-[var(--status-occ)] focus:border-[var(--status-occ)]' : 'border-[var(--border-main)] focus:border-[var(--primary)]'
                    }`}
                  type="text"
                  placeholder="Nhập số điện thoại (ví dụ: 0912345678)"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (errors.phone) {
                      setErrors(prev => ({ ...prev, phone: undefined }));
                    }
                  }}
                  onBlur={() => {
                    if (!phone.trim()) {
                      setErrors(prev => ({ ...prev, phone: 'Số điện thoại không được để trống.' }));
                    } else if (!PHONE_REGEX.test(phone.trim())) {
                      setErrors(prev => ({ ...prev, phone: 'Số điện thoại không hợp lệ (ví dụ: 0912345678).' }));
                    }
                  }}
                />
                {errors.phone ? (
                  <p className="text-xs text-[var(--status-occ)] mt-1">{errors.phone}</p>
                ) : (
                  <p className="text-[11px] text-[var(--text-dim)] mt-1">Dùng để nhận mã OTP và tin nhắn SMS biên lai đỗ xe.</p>
                )}
              </div>
            </div>

            {/* Save CTA */}
            <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-[var(--border-main)]">
              {unsavedCount > 0 ? (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-500 text-xs font-semibold shadow-xs">
                  <span className="material-symbols-outlined text-[16px]">edit_notifications</span>
                  <span>{unsavedCount} thay đổi chưa lưu</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs font-semibold shadow-xs">
                  <span className="material-symbols-outlined text-[16px]">check</span>
                  <span>Đã lưu tất cả thay đổi</span>
                </div>
              )}
              <button
                className="px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-sm font-bold shadow-xs transition-all cursor-pointer"
                onClick={handleSave}
                type="button"
              >
                Lưu cập nhật hồ sơ
              </button>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
};
