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
          <div className="bg-surface-container p-space-md rounded-xl shadow-md">
            <h2 className="font-headline-sm text-headline-sm text-on-surface">Thông tin cá nhân &amp; Liên hệ</h2>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
              Cập nhật hồ sơ tài xế và số điện thoại nhận thông báo, mã OTP hoặc biên lai SMS khi đỗ xe qua trạm.
            </p>
          </div>
          <div className="bg-surface-container p-space-lg rounded-xl shadow-md flex flex-col gap-space-lg">
            {/* Avatar Upload Area */}
            <div className="flex items-center gap-space-lg pb-space-md border-b border-surface-container-highest/40">
              <div
                className="w-20 h-20 rounded-full bg-surface-container-highest flex items-center justify-center text-primary font-label-numeric text-[24px] relative group overflow-hidden cursor-pointer shrink-0"
                onClick={() => fileInputRef.current?.click()}
                title="Nhấn để tải lên ảnh đại diện mới (< 1MB)"
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover rounded-full" />
                ) : (
                  data.initials
                )}
                <div className="absolute inset-0 bg-surface/75 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="material-symbols-outlined text-on-surface text-[20px]">photo_camera</span>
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
                <span className="font-title-md text-title-md text-on-surface">Ảnh đại diện nhận diện</span>
                <span className="font-body-sm text-body-sm text-on-surface-variant">
                  Nhấn vào ảnh để tải lên. Hỗ trợ JPG, PNG hoặc WebP. Dung lượng tối đa không quá 1MB.
                </span>
                <div className="flex items-center gap-space-xs mt-1">
                  <button
                    className="px-3 py-1.5 rounded text-outline hover:text-error hover:bg-surface-container-high text-body-sm transition-colors"
                    onClick={handleRemoveAvatar}
                    type="button"
                  >
                    Xoá ảnh
                  </button>
                </div>
                {avatarError && (
                  <p className="text-[12px] text-error mt-1">{avatarError}</p>
                )}
              </div>
            </div>

            {/* Form Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
              {/* Full Name */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-body-sm text-body-sm text-on-surface-variant">
                    Họ và tên hiển thị <span className="text-error">*</span>
                  </label>
                  <span className="text-outline font-label-badge text-[11px] flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">edit</span> Có thể chỉnh sửa
                  </span>
                </div>
                <input
                  className={`w-full h-11 px-4 rounded-lg bg-surface-container-high text-on-surface text-body-md focus:outline-none focus:ring-1 ${errors.name ? 'border border-error focus:ring-error' : 'focus:ring-primary'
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
                  <p className="text-[12px] text-error mt-1">{errors.name}</p>
                )}
              </div>

              {/* Date of Birth */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-body-sm text-body-sm text-on-surface-variant">
                    Ngày sinh <span className="text-error">*</span>
                  </label>
                  <span className="text-outline font-label-badge text-[11px] flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">edit</span> Có thể chỉnh sửa
                  </span>
                </div>
                <input
                  className={`w-full h-11 px-4 rounded-lg bg-surface-container-high text-on-surface text-body-md focus:outline-none focus:ring-1 ${errors.dob ? 'border border-error focus:ring-error' : 'focus:ring-primary'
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
                  <p className="text-[12px] text-error mt-1">{errors.dob}</p>
                ) : (
                  <p className="text-[11px] text-outline mt-1">Định dạng: DD/MM/YYYY (ví dụ: 14/11/1992).</p>
                )}
              </div>

              {/* Email - Primary Key (Locked, No Change Button) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-body-sm text-body-sm text-on-surface-variant">Địa chỉ Email</label>
                  <span className="text-primary font-label-badge text-[11px] flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">lock</span> Khóa tài khoản chính
                  </span>
                </div>
                <div className="relative">
                  <input
                    className="w-full h-11 px-4 pr-10 rounded-lg bg-surface-container-low text-on-surface-variant text-body-md cursor-not-allowed focus:outline-none"
                    readOnly
                    type="text"
                    value={data.emailMasked}
                  />
                  <span className="material-symbols-outlined absolute right-3 top-3 text-[18px] text-outline pointer-events-none">lock</span>
                </div>
                <p className="text-[11px] text-outline mt-1">Email được dùng làm định danh chính (Primary Key) khi đăng ký / đăng nhập và không thể thay đổi.</p>
              </div>

              {/* Phone Number - Editable like Fullname and Bday */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-body-sm text-body-sm text-on-surface-variant">
                    Số điện thoại tiếp nhận SMS <span className="text-error">*</span>
                  </label>
                  <span className="text-outline font-label-badge text-[11px] flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">edit</span> Có thể chỉnh sửa
                  </span>
                </div>
                <input
                  className={`w-full h-11 px-4 rounded-lg bg-surface-container-high text-on-surface text-body-md focus:outline-none focus:ring-1 ${errors.phone ? 'border border-error focus:ring-error' : 'focus:ring-primary'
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
                  <p className="text-[12px] text-error mt-1">{errors.phone}</p>
                ) : (
                  <p className="text-[11px] text-outline mt-1">Dùng để nhận mã OTP và tin nhắn SMS biên lai đỗ xe.</p>
                )}
              </div>
            </div>

            {/* Save CTA */}
            <div className="flex flex-wrap items-center justify-end gap-space-md pt-space-sm border-t border-surface-container-highest/40">
              {unsavedCount > 0 && (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-500 font-label-badge text-body-sm shadow-sm">
                  <span className="material-symbols-outlined text-[18px]">edit_notifications</span>
                  <span>{unsavedCount} thay đổi chưa lưu</span>
                </div>
              ) || (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-green-500/10 border border-green-500/30 text-green-500 font-label-badge text-body-sm shadow-sm">
                    <span className="material-symbols-outlined text-[18px]">check</span>
                    <span>Đã lưu tất cả thay đổi</span>
                  </div>
                )
              }
              <button
                className="px-space-lg py-2.5 rounded-lg bg-primary-container text-on-primary-container font-body-md text-body-md font-semibold hover:opacity-95 shadow-md transition-all"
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
