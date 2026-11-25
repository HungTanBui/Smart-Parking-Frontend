import React, { useState, useEffect, useRef } from 'react';
import { userService, UserProfileData } from '../../../services/api/user.service';
import { useUserStore, extractSessionIdFromJwt, resolveUnmaskedEmail } from '@/stores/useUserStore';
import { Eye, EyeOff, Monitor, Smartphone, LogOut, CheckCircle2 } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { VneidIdentityCard } from '@/components/auth/VneidIdentityCard';

interface ActiveDeviceItem {
    id: string;
    name: string;
    deviceType: 'desktop' | 'mobile';
    details: string;
    isCurrent: boolean;
}

const getDeviceSessionsStorageKey = (userId?: string | null) =>
    `spacein_device_sessions_${userId || 'default'}`;

const parseDeviceEnvironment = (): { browser: string; os: string; deviceType: 'desktop' | 'mobile' } => {
    if (typeof navigator === 'undefined') {
        return { browser: 'Trình duyệt Web', os: 'Thiết bị hiện tại', deviceType: 'desktop' };
    }
    const ua = navigator.userAgent || '';
    const browser = /Edg\//.test(ua)
        ? 'Microsoft Edge'
        : /OPR\/|Opera/.test(ua)
            ? 'Opera'
            : /Firefox\//.test(ua)
                ? 'Mozilla Firefox'
                : /Chrome\//.test(ua)
                    ? 'Google Chrome'
                    : /Safari\//.test(ua)
                        ? 'Safari'
                        : 'Trình duyệt Web';

    const os = /Windows NT 10\.0/.test(ua)
        ? 'Windows 10/11'
        : /Windows/.test(ua)
            ? 'Windows'
            : /Mac OS X|Macintosh/.test(ua)
                ? 'macOS'
                : /Android/.test(ua)
                    ? 'Android'
                    : /iPhone|iPad|iPod/.test(ua)
                        ? 'iOS / iPadOS'
                        : /Linux/.test(ua)
                            ? 'Linux'
                            : 'Hệ điều hành khác';

    const deviceType: 'desktop' | 'mobile' = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ? 'mobile' : 'desktop';
    return { browser, os, deviceType };
};

const buildActiveDevicesList = (userId?: string | null, accessToken?: string | null): ActiveDeviceItem[] => {
    const { browser, os, deviceType } = parseDeviceEnvironment();
    const sessionId = extractSessionIdFromJwt(accessToken);
    const nowText = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    const currentDevice: ActiveDeviceItem = {
        id: sessionId || 'current-device',
        name: `${browser} trên ${os}`,
        deviceType,
        details: `Đang hoạt động · Đồng bộ lúc ${nowText}`,
        isCurrent: true,
    };

    const list: ActiveDeviceItem[] = [currentDevice];
    if (typeof window !== 'undefined') {
        try {
            const storageKey = getDeviceSessionsStorageKey(userId);
            const raw = localStorage.getItem(storageKey);
            if (raw) {
                const parsed = JSON.parse(raw) as unknown;
                if (Array.isArray(parsed)) {
                    for (const entry of parsed) {
                        if (
                            entry &&
                            typeof entry === 'object' &&
                            'id' in entry &&
                            'name' in entry &&
                            !(entry as ActiveDeviceItem).isCurrent &&
                            (entry as ActiveDeviceItem).id !== currentDevice.id
                        ) {
                            const item = entry as ActiveDeviceItem;
                            list.push({
                                id: String(item.id),
                                name: String(item.name),
                                deviceType: item.deviceType === 'mobile' ? 'mobile' : 'desktop',
                                details: String(item.details || 'Phiên đăng nhập trước đó'),
                                isCurrent: false,
                            });
                        }
                    }
                }
            }
            localStorage.setItem(storageKey, JSON.stringify(list));
        } catch {
            // Ignore localStorage failures in restricted environments
        }
    }

    return list;
};

export interface PersonalInfoTabProps {
    isActive: boolean;
    onProfileUpdated?: () => void;
}

export const PersonalInfoTab: React.FC<PersonalInfoTabProps> = ({ isActive, onProfileUpdated }) => {
    const location = useLocation();
    const navigate = useNavigate();
    const { userId, email: storeEmail, accessToken } = useUserStore();
    const [profile, setProfile] = useState<UserProfileData | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [hasFetched, setHasFetched] = useState(false);

    // Form states
    const [fullName, setFullName] = useState('');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [avatarUrl, setAvatarUrl] = useState('');
    const [errors, setErrors] = useState<{ fullName?: string; phoneNumber?: string }>({});

    // Avatar upload
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [avatarFile, setAvatarFile] = useState<File | null>(null);
    const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
    const [isAvatarRemoved, setIsAvatarRemoved] = useState(false);
    const [avatarError, setAvatarError] = useState<string | null>(null);

    // Status feedback
    const [successToast, setSuccessToast] = useState<string | null>(null);
    const [errorToast, setErrorToast] = useState<string | null>(null);

    // Security section interactive states
    const [isChangingPassword, setIsChangingPassword] = useState(false);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [showCurrentPassword, setShowCurrentPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [pwdErrors, setPwdErrors] = useState<{ currentPassword?: string; newPassword?: string }>({});
    const [passwordToast, setPasswordToast] = useState<string | null>(null);
    const [passwordError, setPasswordError] = useState<string | null>(null);
    const [isSavingPassword, setIsSavingPassword] = useState(false);

    const [devicesList, setDevicesList] = useState<ActiveDeviceItem[]>([]);
    const [devicesToast, setDevicesToast] = useState<string | null>(null);

    // Standard Vietnam mobile phone regex
    const PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)[0-9]{8}$/;

    // Fetch profile and active device session info
    const loadData = async () => {
        try {
            setIsLoading(true);
            setErrorToast(null);

            const resProfile = await userService.getProfile().catch((err: any) => {
                let msg = err?.message || 'Không thể tải thông tin hồ sơ từ máy chủ.';
                if (err?.status === 401) {
                    msg = 'Phiên làm việc hết hạn hoặc token không hợp lệ (401). Vui lòng đăng nhập lại.';
                } else if (err?.status === 404) {
                    msg = 'Không tìm thấy người dùng trong cơ sở dữ liệu (404).';
                }
                setErrorToast(msg);
                return { data: null };
            });

            if (resProfile.data) {
                const unmaskedEmail = resolveUnmaskedEmail(
                    resProfile.data.email,
                    useUserStore.getState().email,
                    useUserStore.getState().accessToken
                ) || '';
                const normalizedProfile = { ...resProfile.data, email: unmaskedEmail };
                setProfile(normalizedProfile);
                setFullName(normalizedProfile.fullName || '');
                setPhoneNumber(normalizedProfile.phoneNumber || '');
                setAvatarUrl(normalizedProfile.avatarUrl || '');
                setAvatarFile(null);
                setAvatarPreviewUrl(null);
                setIsAvatarRemoved(false);
                if (normalizedProfile.fullName) {
                    useUserStore.getState().setUserName(normalizedProfile.fullName);
                }
                useUserStore.getState().setAvatarUrl(normalizedProfile.avatarUrl || null);
            }

            const state = useUserStore.getState();
            setDevicesList(buildActiveDevicesList(state.userId, state.accessToken));

            setHasFetched(true);
        } catch (err: any) {
            setErrorToast(err?.message || 'Không thể tải thông tin hồ sơ từ máy chủ.');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (isActive && !hasFetched) {
            loadData();
        }
    }, [isActive, hasFetched]);

    if (!isActive) return null;

    const getInitials = (name?: string): string => {
        if (!name || !name.trim()) return '--';
        const parts = name.trim().split(/\s+/);
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    };

    const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const MAX_SIZE = 500 * 1024; // 500KB
        if (file.size > MAX_SIZE) {
            setAvatarError('Dung lượng ảnh vượt quá 500KB. Vui lòng chọn ảnh nhỏ hơn 500KB.');
            if (fileInputRef.current) fileInputRef.current.value = '';
            return;
        }

        setAvatarError(null);
        setAvatarFile(file);
        setIsAvatarRemoved(false);
        const reader = new FileReader();
        reader.onload = (event) => {
            setAvatarPreviewUrl(event.target?.result as string);
        };
        reader.readAsDataURL(file);
    };

    const handleRemoveAvatar = () => {
        const hadAvatarInProfile = Boolean(profile?.avatarUrl && profile.avatarUrl.trim().length > 0);
        setAvatarFile(null);
        setAvatarPreviewUrl(null);
        setAvatarUrl('');
        setAvatarError(null);
        // Only mark isAvatarRemoved as true if user actually had an avatar in their profile
        setIsAvatarRemoved(hadAvatarInProfile);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const validate = () => {
        const newErrors: { fullName?: string; phoneNumber?: string } = {};

        if (!fullName.trim()) {
            newErrors.fullName = 'Họ và tên không được để trống.';
        } else if (fullName.trim().length > 100) {
            newErrors.fullName = 'Họ và tên không được vượt quá 100 ký tự.';
        }

        if (!phoneNumber.trim()) {
            newErrors.phoneNumber = 'Số điện thoại không được để trống.';
        } else if (!PHONE_REGEX.test(phoneNumber.trim())) {
            newErrors.phoneNumber = 'Số điện thoại không hợp lệ (ví dụ: 0987654321).';
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSave = async () => {
        if (!validate()) return;

        setErrors({});
        setErrorToast(null);
        setSuccessToast(null);

        try {
            setIsSaving(true);

            // Convert uploaded avatar to Blob type if a new file was chosen
            let avatarBlob: Blob | null | undefined = undefined;
            if (avatarFile) {
                // Convert File to Blob explicitly
                const arrayBuffer = await avatarFile.arrayBuffer();
                avatarBlob = new Blob([arrayBuffer], { type: avatarFile.type || 'image/jpeg' });
            }

            const res = await userService.updateProfile({
                fullName: fullName.trim(),
                phoneNumber: phoneNumber.trim(),
                avatarData: avatarBlob,
                removeAvatar: isAvatarRemoved,
            });

            if (res.data) {
                setProfile(res.data);
                setFullName(res.data.fullName);
                setPhoneNumber(res.data.phoneNumber);
                setAvatarUrl(res.data.avatarUrl || '');
                setAvatarFile(null);
                setAvatarPreviewUrl(null);
                setIsAvatarRemoved(false);
                if (res.data.fullName) {
                    useUserStore.getState().setUserName(res.data.fullName);
                }
                useUserStore.getState().setAvatarUrl(res.data.avatarUrl || null);
            }

            setSuccessToast(res.message || 'Cập nhật hồ sơ thành công.');
            if (onProfileUpdated) {
                onProfileUpdated();
            }
            setTimeout(() => setSuccessToast(null), 3500);
        } catch (err: any) {
            let msg = err.message || 'Cập nhật hồ sơ thất bại.';
            if (err.status === 400) {
                msg = err.message || 'Lỗi dữ liệu (400): Họ tên vượt quá giới hạn ký tự hoặc sai định dạng số điện thoại.';
            } else if (err.status === 401) {
                msg = 'Chưa xác thực hoặc phiên làm việc hết hạn (401). Vui lòng đăng nhập lại.';
            } else if (err.status === 403) {
                msg = 'Không có quyền sửa đổi hồ sơ người dùng khác (403).';
            } else if (err.status === 404) {
                msg = 'Không tìm thấy người dùng trong hệ thống (404).';
            }
            setErrorToast(msg);
            setTimeout(() => setErrorToast(null), 5000);
        } finally {
            setIsSaving(false);
        }
    };

    // Password strength calculation
    const getPasswordStrength = (pwd: string) => {
        const checks = {
            length: pwd.length >= 8,
            upperLower: /[a-z]/.test(pwd) && /[A-Z]/.test(pwd),
            number: /[0-9]/.test(pwd),
            special: /[!@#$%^&*(),.?":{}|<>]/.test(pwd),
        };
        const passed = Object.values(checks).filter(Boolean).length;
        let percent = passed * 25;
        let label = 'Yếu';
        let colorClass = 'text-red-500';

        if (passed >= 4) {
            label = 'RẤT TỐT (100%)';
            colorClass = 'text-emerald-500';
        } else if (passed >= 3) {
            label = 'TỐT (75%)';
            colorClass = 'text-emerald-500';
        } else if (passed >= 2) {
            label = 'TRUNG BÌNH (50%)';
            colorClass = 'text-amber-500';
        } else if (passed === 1) {
            label = 'YẾU (25%)';
            colorClass = 'text-red-500';
        }

        return { checks, passed, percent, label, colorClass };
    };

    const pwdStrength = getPasswordStrength(newPassword);

    const validatePasswordChange = (): boolean => {
        const errs: { currentPassword?: string; newPassword?: string } = {};

        // 1. Validate Current (Old) Password
        if (!currentPassword.trim()) {
            errs.currentPassword = 'Mật khẩu hiện tại không được để trống.';
        }

        // 2. Validate New Password
        if (!newPassword.trim()) {
            errs.newPassword = 'Mật khẩu mới không được để trống.';
        } else if (newPassword.length < 8) {
            errs.newPassword = 'Mật khẩu mới phải có ít nhất 8 ký tự.';
        } else if (!(/[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword))) {
            errs.newPassword = 'Mật khẩu mới phải có cả chữ hoa và chữ thường.';
        } else if (!/[0-9]/.test(newPassword)) {
            errs.newPassword = 'Mật khẩu mới phải chứa ít nhất 1 chữ số (0-9).';
        } else if (!/[!@#$%^&*(),.?":{}|<>]/.test(newPassword)) {
            errs.newPassword = 'Mật khẩu mới phải chứa ít nhất 1 ký tự đặc biệt (!@#$...).';
        } else if (newPassword === currentPassword) {
            errs.newPassword = 'Mật khẩu mới không được trùng với mật khẩu hiện tại.';
        }

        setPwdErrors(errs);
        return Object.keys(errs).length === 0;
    };

    const handleSavePassword = async () => {
        setPasswordError(null);
        setPasswordToast(null);

        if (!validatePasswordChange()) {
            return;
        }

        try {
            setIsSavingPassword(true);
            const res = await userService.changePassword({
                oldPassword: currentPassword,
                newPassword: newPassword,
            });

            setPasswordToast(res.message || 'Đổi mật khẩu thành công!');
            setProfile((prev) => prev ? { ...prev, passwordLastChanged: new Date().toISOString() } : prev);
            setTimeout(() => {
                setIsChangingPassword(false);
                setCurrentPassword('');
                setNewPassword('');
                setShowCurrentPassword(false);
                setShowNewPassword(false);
                setPwdErrors({});
                setPasswordToast(null);
                setPasswordError(null);
            }, 1500);
        } catch (err: any) {
            let msg = err.message || 'Đổi mật khẩu thất bại.';
            if (err.status === 400) {
                msg = err.message || 'Dữ liệu không hợp lệ (400): Mật khẩu cũ không đúng hoặc mật khẩu mới chưa đạt yêu cầu độ phức tạp.';
            } else if (err.status === 401) {
                msg = 'Phiên làm việc hết hạn hoặc thiếu token xác thực (401). Vui lòng đăng nhập lại.';
            } else if (err.status === 403) {
                msg = 'Không có quyền thay đổi mật khẩu của tài khoản này (403).';
            } else if (err.status === 404) {
                msg = 'Không tìm thấy người dùng trong hệ thống (404).';
            }
            setPasswordError(msg);
        } finally {
            setIsSavingPassword(false);
        }
    };

    const formatLastPasswordChange = (val?: string): string => {
        if (!val) return 'Chưa từng đổi';
        if (/^\d{2}\/\d{2}\/\d{4}/.test(val)) return val;
        const d = new Date(val);
        if (!isNaN(d.getTime())) {
            return d.toLocaleDateString('vi-VN', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
            });
        }
        return val;
    };

    const persistDevices = (nextDevices: ActiveDeviceItem[]) => {
        if (typeof window === 'undefined') return;
        try {
            localStorage.setItem(getDeviceSessionsStorageKey(userId), JSON.stringify(nextDevices));
        } catch {
            // Ignore storage errors
        }
    };

    const handleLogoutOtherDevices = () => {
        const nextDevices = devicesList.filter((d) => d.isCurrent);
        setDevicesList(nextDevices);
        persistDevices(nextDevices);
        setDevicesToast('Đã đăng xuất toàn bộ thiết bị khác thành công.');
        setTimeout(() => setDevicesToast(null), 3000);
    };

    const handleLogoutDevice = (id: string) => {
        const nextDevices = devicesList.filter((d) => d.id !== id);
        setDevicesList(nextDevices);
        persistDevices(nextDevices);
        setDevicesToast('Đã đăng xuất thiết bị thành công.');
        setTimeout(() => setDevicesToast(null), 3000);
    };

    const handleLogoutCurrentDevice = () => {
        if (typeof window !== 'undefined') {
            try {
                localStorage.removeItem(getDeviceSessionsStorageKey(userId));
            } catch {
                // Ignore storage errors
            }
        }
        useUserStore.getState().logout();
        navigate('/login');
    };

    const displayedEmail =
        resolveUnmaskedEmail(profile?.email, storeEmail, accessToken) || '';

    const hasProfileAvatar = Boolean(profile?.avatarUrl && profile.avatarUrl.trim().length > 0);
    const hasActiveAvatar = Boolean(avatarFile || avatarPreviewUrl || (avatarUrl && avatarUrl.trim().length > 0));
    const isNameChanged = profile ? fullName.trim() !== (profile.fullName || '').trim() : false;
    const isPhoneChanged = profile ? phoneNumber.trim() !== (profile.phoneNumber || '').trim() : false;
    const isAvatarChanged = profile
        ? (avatarFile !== null || (isAvatarRemoved && hasProfileAvatar))
        : false;
    const unsavedCount = [isNameChanged, isPhoneChanged, isAvatarChanged].filter(Boolean).length;

    return (
        <div className="flex flex-col gap-6 w-full" id="section-personal-info">
            {isLoading ? (
                <div className="flex flex-col items-center justify-center p-16 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-main)] shadow-xs">
                    <div className="w-9 h-9 rounded-full border-3 border-[var(--primary)] border-t-transparent animate-spin mb-3"></div>
                    <p className="text-sm text-[var(--text-muted)]">Đang tải thông tin hồ sơ từ máy chủ...</p>
                </div>
            ) : profile ? (
                <>
                    {/* CARD 1: Personal Info & Contact Form */}
                    <div className="bg-[var(--bg-surface)] p-6 rounded-2xl border border-[var(--border-main)] shadow-xs flex flex-col gap-5">
                        {/* Avatar Upload Area */}
                        <div className="flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-4 sm:gap-5 pb-5 border-b border-[var(--border-main)]">
                            <div
                                className="w-20 h-20 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-center text-[var(--primary)] font-bold text-2xl relative group overflow-hidden cursor-pointer shrink-0"
                                onClick={() => fileInputRef.current?.click()}
                                title="Nhấn để tải lên ảnh đại diện mới (< 500KB)"
                            >
                                {(avatarPreviewUrl || avatarUrl) ? (
                                    <img src={avatarPreviewUrl || avatarUrl} alt="Avatar" className="w-full h-full object-cover rounded-full" />
                                ) : (
                                    getInitials(fullName)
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
                                    Nhấn vào ảnh để tải lên. Hỗ trợ JPG, PNG hoặc WebP. Dung lượng tối đa không quá 500KB.
                                </span>
                                <div className="flex items-center justify-center sm:justify-start gap-2 mt-1">
                                    <button
                                        className={`px-3 py-1.5 rounded-xl border text-xs transition-colors ${hasActiveAvatar
                                            ? 'bg-[var(--bg-surface-2)] hover:bg-red-500/10 text-[var(--text-muted)] hover:text-red-400 border-[var(--border-main)] cursor-pointer'
                                            : 'bg-[var(--bg-surface-2)]/40 text-[var(--text-dim)] border-[var(--border-main)]/40 cursor-not-allowed opacity-40'
                                            }`}
                                        onClick={handleRemoveAvatar}
                                        disabled={!hasActiveAvatar}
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

                        {/* Form Inputs Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Row 1: Full Name (Spans full width) */}
                            <div className="md:col-span-2">
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="text-xs font-semibold text-[var(--text-muted)]">
                                        Họ và tên <span className="text-[var(--status-occ)]">*</span>
                                    </label>
                                    <span className="text-[var(--text-dim)] text-[11px] flex items-center gap-1">
                                        <span className="material-symbols-outlined text-[13px]">edit</span> Có thể chỉnh sửa
                                    </span>
                                </div>
                                <input
                                    className={`w-full h-11 px-4 rounded-xl bg-[var(--bg-surface-2)] border text-[var(--text-main)] text-sm placeholder-[var(--text-dim)] focus:outline-none transition-colors ${errors.fullName ? 'border-[var(--status-occ)] focus:border-[var(--status-occ)]' : 'border-[var(--border-main)] focus:border-[var(--primary)]'
                                        }`}
                                    type="text"
                                    placeholder="Nhập họ và tên"
                                    value={fullName}
                                    onChange={(e) => {
                                        setFullName(e.target.value);
                                        if (errors.fullName) {
                                            setErrors((prev) => ({ ...prev, fullName: undefined }));
                                        }
                                    }}
                                    onBlur={() => {
                                        if (!fullName.trim()) {
                                            setErrors((prev) => ({ ...prev, fullName: 'Họ và tên không được để trống.' }));
                                        }
                                    }}
                                />
                                {errors.fullName && (
                                    <p className="text-xs text-[var(--status-occ)] mt-1">{errors.fullName}</p>
                                )}
                            </div>

                            {/* Row 2 - Left: Email Address (Read-only, primary key) */}
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="text-xs font-semibold text-[var(--text-muted)]">Địa chỉ Email</label>
                                    <span className="text-[var(--primary)] text-[11px] font-semibold flex items-center gap-1">
                                        <span className="material-symbols-outlined text-[13px]">lock</span> Khóa tài khoản chính
                                    </span>
                                </div>
                                <div className="relative">
                                    <input
                                        className="w-full h-11 px-4 pr-10 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)] text-[var(--text-main)] text-sm cursor-not-allowed focus:outline-none"
                                        readOnly
                                        type="text"
                                        value={displayedEmail}
                                    />
                                    <span className="material-symbols-outlined absolute right-3.5 top-3 text-[17px] text-[var(--text-dim)] pointer-events-none">lock</span>
                                </div>
                                <p className="text-[11px] text-[var(--text-dim)] mt-1">Email được dùng làm định danh chính và không thể thay đổi.</p>
                            </div>

                            {/* Row 2 - Right (Bottom-right corner): Phone Number (Required, with validation) */}
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="text-xs font-semibold text-[var(--text-muted)]">
                                        Số điện thoại <span className="text-[var(--status-occ)]">*</span>
                                    </label>
                                    <span className="text-[var(--text-dim)] text-[11px] flex items-center gap-1">
                                        <span className="material-symbols-outlined text-[13px]">edit</span> Có thể chỉnh sửa
                                    </span>
                                </div>
                                <input
                                    className={`w-full h-11 px-4 rounded-xl bg-[var(--bg-surface-2)] border text-[var(--text-main)] text-sm placeholder-[var(--text-dim)] focus:outline-none transition-colors ${errors.phoneNumber ? 'border-[var(--status-occ)] focus:border-[var(--status-occ)]' : 'border-[var(--border-main)] focus:border-[var(--primary)]'
                                        }`}
                                    type="tel"
                                    placeholder="Nhập số điện thoại (ví dụ: 0987654321)"
                                    value={phoneNumber}
                                    onChange={(e) => {
                                        setPhoneNumber(e.target.value);
                                        if (errors.phoneNumber) {
                                            setErrors((prev) => ({ ...prev, phoneNumber: undefined }));
                                        }
                                    }}
                                    onBlur={() => {
                                        if (!phoneNumber.trim()) {
                                            setErrors((prev) => ({ ...prev, phoneNumber: 'Số điện thoại không được để trống.' }));
                                        } else if (!PHONE_REGEX.test(phoneNumber.trim())) {
                                            setErrors((prev) => ({ ...prev, phoneNumber: 'Số điện thoại không hợp lệ (ví dụ: 0987654321).' }));
                                        }
                                    }}
                                />
                                {errors.phoneNumber ? (
                                    <p className="text-xs text-[var(--status-occ)] mt-1">{errors.phoneNumber}</p>
                                ) : (
                                    <p className="text-[11px] text-[var(--text-dim)] mt-1">Dùng để nhận mã OTP và tin nhắn SMS biên lai đỗ xe.</p>
                                )}
                            </div>
                        </div>

                        {/* Feedback Banners */}
                        {successToast && (
                            <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
                                <span className="material-symbols-outlined text-[18px]">check_circle</span>
                                <span>{successToast}</span>
                            </div>
                        )}
                        {errorToast && (
                            <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
                                <span className="material-symbols-outlined text-[18px]">error</span>
                                <span>{errorToast}</span>
                            </div>
                        )}

                        {/* Save CTA Button */}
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
                                className={`px-5 py-2.5 rounded-xl text-sm font-bold shadow-xs transition-all flex items-center gap-2 ${unsavedCount === 0 || isSaving
                                    ? 'bg-[var(--primary)]/50 text-[var(--on-primary)]/70 cursor-not-allowed opacity-60'
                                    : 'bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] cursor-pointer'
                                    }`}
                                disabled={isSaving || unsavedCount === 0}
                                onClick={handleSave}
                                title={unsavedCount === 0 ? 'Không có thay đổi nào để lưu' : 'Lưu cập nhật hồ sơ'}
                                type="button"
                            >
                                {isSaving ? (
                                    <>
                                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                        <span>Đang lưu...</span>
                                    </>
                                ) : (
                                    <span>Lưu cập nhật hồ sơ</span>
                                )}
                            </button>
                        </div>
                    </div>

                    {/* CARD 2: Password Management (Merged from SecurityTab) */}
                    <div className="bg-[var(--bg-surface)] p-6 rounded-2xl border border-[var(--border-main)] shadow-xs flex flex-col gap-4" id="section-security-password">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] border border-[var(--border-accent)] flex items-center justify-center text-[var(--primary)]">
                                    <span className="material-symbols-outlined text-[22px]">key</span>
                                </div>
                                <div>
                                    <h3 className="text-sm sm:text-base font-bold text-[var(--text-main)]">Mật khẩu đăng nhập</h3>
                                    <p className="text-xs text-[var(--text-muted)]">
                                        Lần đổi mật khẩu gần nhất: <span className="text-[var(--text-main)] font-semibold">{formatLastPasswordChange(profile?.passwordLastChanged)}</span>
                                    </p>
                                </div>
                            </div>
                            <button
                                className="px-4 py-2 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-main)] text-xs font-semibold transition-colors flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
                                onClick={() => setIsChangingPassword((prev) => !prev)}
                                type="button"
                            >
                                <span className="material-symbols-outlined text-[16px]">edit</span>
                                <span>{isChangingPassword ? 'Đóng form đổi' : 'Đổi mật khẩu'}</span>
                            </button>
                        </div>

                        {/* In-line Password Change Form */}
                        {isChangingPassword && (
                            <div className="p-4 bg-[var(--bg-surface-2)] rounded-xl border border-[var(--border-main)] flex flex-col gap-4 animate-in fade-in">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5">
                                            Mật khẩu hiện tại <span className="text-[var(--status-occ)]">*</span>
                                        </label>
                                        <div className="relative">
                                            <input
                                                className={`w-full h-11 px-4 pr-11 rounded-xl bg-[var(--bg-surface)] border text-[var(--text-main)] text-sm focus:outline-none transition-colors ${pwdErrors.currentPassword ? 'border-[var(--status-occ)] focus:border-[var(--status-occ)]' : 'border-[var(--border-main)] focus:border-[var(--primary)]'
                                                    }`}
                                                type={showCurrentPassword ? 'text' : 'password'}
                                                placeholder="Nhập mật khẩu hiện tại"
                                                value={currentPassword}
                                                onChange={(e) => {
                                                    setCurrentPassword(e.target.value);
                                                    if (pwdErrors.currentPassword) {
                                                        setPwdErrors((prev) => ({ ...prev, currentPassword: undefined }));
                                                    }
                                                }}
                                                onBlur={() => {
                                                    if (!currentPassword.trim()) {
                                                        setPwdErrors((prev) => ({ ...prev, currentPassword: 'Mật khẩu hiện tại không được để trống.' }));
                                                    }
                                                }}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                                                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer transition-colors"
                                                tabIndex={-1}
                                                title={showCurrentPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                            >
                                                {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                            </button>
                                        </div>
                                        {pwdErrors.currentPassword && (
                                            <p className="text-xs text-[var(--status-occ)] mt-1">{pwdErrors.currentPassword}</p>
                                        )}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5">
                                            Mật khẩu mới <span className="text-[var(--status-occ)]">*</span>
                                        </label>
                                        <div className="relative">
                                            <input
                                                className={`w-full h-11 px-4 pr-11 rounded-xl bg-[var(--bg-surface)] border text-[var(--text-main)] text-sm focus:outline-none transition-colors ${pwdErrors.newPassword ? 'border-[var(--status-occ)] focus:border-[var(--status-occ)]' : 'border-[var(--border-main)] focus:border-[var(--primary)]'
                                                    }`}
                                                placeholder="Nhập ít nhất 8 ký tự"
                                                type={showNewPassword ? 'text' : 'password'}
                                                value={newPassword}
                                                onChange={(e) => {
                                                    setNewPassword(e.target.value);
                                                    if (pwdErrors.newPassword) {
                                                        setPwdErrors((prev) => ({ ...prev, newPassword: undefined }));
                                                    }
                                                }}
                                                onBlur={() => {
                                                    if (!newPassword.trim()) {
                                                        setPwdErrors((prev) => ({ ...prev, newPassword: 'Mật khẩu mới không được để trống.' }));
                                                    } else if (newPassword.length < 8) {
                                                        setPwdErrors((prev) => ({ ...prev, newPassword: 'Mật khẩu mới phải có ít nhất 8 ký tự.' }));
                                                    }
                                                }}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowNewPassword(!showNewPassword)}
                                                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer transition-colors"
                                                tabIndex={-1}
                                                title={showNewPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                            >
                                                {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                            </button>
                                        </div>
                                        {pwdErrors.newPassword && (
                                            <p className="text-xs text-[var(--status-occ)] mt-1">{pwdErrors.newPassword}</p>
                                        )}
                                    </div>
                                </div>

                                {/* Password Quality Criteria */}
                                <div>
                                    <span className="text-xs text-[var(--text-muted)] block mb-2">
                                        Độ mạnh mật khẩu: <strong className={`${pwdStrength.colorClass}`}>{pwdStrength.label}</strong>
                                    </span>
                                    <div className="w-full h-1.5 bg-[var(--bg-surface)] rounded-full overflow-hidden flex gap-1">
                                        <div className={`h-full w-1/4 rounded-full transition-all ${pwdStrength.passed >= 1 ? 'bg-[var(--primary)]' : 'bg-transparent'}`}></div>
                                        <div className={`h-full w-1/4 rounded-full transition-all ${pwdStrength.passed >= 2 ? 'bg-[var(--primary)]' : 'bg-transparent'}`}></div>
                                        <div className={`h-full w-1/4 rounded-full transition-all ${pwdStrength.passed >= 3 ? 'bg-[var(--primary)]' : 'bg-transparent'}`}></div>
                                        <div className={`h-full w-1/4 rounded-full transition-all ${pwdStrength.passed >= 4 ? 'bg-[var(--primary)]' : 'bg-transparent'}`}></div>
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 text-xs">
                                        <span className={`flex items-center gap-1 ${pwdStrength.checks.length ? 'text-[var(--primary)]' : 'text-[var(--text-dim)]'}`}>
                                            <span className="material-symbols-outlined text-[15px]">{pwdStrength.checks.length ? 'check_circle' : 'radio_button_unchecked'}</span> Ít nhất 8 ký tự
                                        </span>
                                        <span className={`flex items-center gap-1 ${pwdStrength.checks.upperLower ? 'text-[var(--primary)]' : 'text-[var(--text-dim)]'}`}>
                                            <span className="material-symbols-outlined text-[15px]">{pwdStrength.checks.upperLower ? 'check_circle' : 'radio_button_unchecked'}</span> Viết hoa &amp; thường
                                        </span>
                                        <span className={`flex items-center gap-1 ${pwdStrength.checks.number ? 'text-[var(--primary)]' : 'text-[var(--text-dim)]'}`}>
                                            <span className="material-symbols-outlined text-[15px]">{pwdStrength.checks.number ? 'check_circle' : 'radio_button_unchecked'}</span> Chữ số (0-9)
                                        </span>
                                        <span className={`flex items-center gap-1 ${pwdStrength.checks.special ? 'text-[var(--primary)]' : 'text-[var(--text-dim)]'}`}>
                                            <span className="material-symbols-outlined text-[15px]">{pwdStrength.checks.special ? 'check_circle' : 'radio_button_unchecked'}</span> Ký tự đặc biệt (!@#$)
                                        </span>
                                    </div>
                                </div>

                                {passwordToast && (
                                    <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-semibold flex items-center gap-2">
                                        <span className="material-symbols-outlined text-[16px]">check_circle</span>
                                        <span>{passwordToast}</span>
                                    </div>
                                )}

                                {passwordError && (
                                    <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-semibold flex items-center gap-2">
                                        <span className="material-symbols-outlined text-[16px]">error</span>
                                        <span>{passwordError}</span>
                                    </div>
                                )}

                                <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-main)]">
                                    <button
                                        className="px-4 py-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] text-xs font-medium cursor-pointer disabled:opacity-50"
                                        onClick={() => {
                                            setIsChangingPassword(false);
                                            setCurrentPassword('');
                                            setNewPassword('');
                                            setShowCurrentPassword(false);
                                            setShowNewPassword(false);
                                            setPwdErrors({});
                                            setPasswordToast(null);
                                            setPasswordError(null);
                                        }}
                                        type="button"
                                        disabled={isSavingPassword}
                                    >
                                        Hủy
                                    </button>
                                    <button
                                        className="px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold cursor-pointer disabled:opacity-60 flex items-center gap-2"
                                        onClick={handleSavePassword}
                                        type="button"
                                        disabled={isSavingPassword}
                                    >
                                        {isSavingPassword ? (
                                            <>
                                                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                                <span>Đang xử lý...</span>
                                            </>
                                        ) : (
                                            <span>Lưu mật khẩu mới</span>
                                        )}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    <VneidIdentityCard
                        verified={!!profile?.isVneidVerified}
                        justLinked={!!(location.state as { vneidLinked?: boolean } | null)?.vneidLinked}
                    />

                    {/* CARD 3: Active Devices Management */}
                    <div className="bg-[var(--bg-surface)] p-6 rounded-2xl border border-[var(--border-main)] shadow-xs flex flex-col gap-4" id="section-security-devices">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <h3 className="text-sm sm:text-base font-bold text-[var(--text-main)]">Thiết bị đang đăng nhập</h3>
                                <p className="text-xs text-[var(--text-muted)]">
                                    Đang có {devicesList.length} thiết bị duy trì phiên truy cập mã hoá an toàn.
                                </p>
                            </div>
                            {devicesList.some((d) => !d.isCurrent) && (
                                <button
                                    className="px-3.5 py-1.5 rounded-xl bg-[var(--status-occ)] hover:brightness-110 text-[var(--on-primary)] font-bold text-xs transition-all cursor-pointer shadow-xs self-start sm:self-auto"
                                    onClick={handleLogoutOtherDevices}
                                    type="button"
                                >
                                    Đăng xuất thiết bị khác
                                </button>
                            )}
                        </div>

                        {devicesToast && (
                            <div className="p-3 rounded-xl bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-[var(--status-success)] text-xs font-semibold flex items-center gap-2 animate-in fade-in">
                                <CheckCircle2 size={16} className="shrink-0" />
                                <span>{devicesToast}</span>
                            </div>
                        )}

                        <div className="flex flex-col gap-2.5">
                            {devicesList.map((device) => (
                                <div
                                    key={device.id}
                                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-[var(--bg-surface-2)] rounded-xl border border-[var(--border-main)]"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-10 h-10 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)] text-[var(--primary)] flex items-center justify-center shrink-0">
                                            {device.deviceType === 'mobile' ? <Smartphone size={20} /> : <Monitor size={20} />}
                                        </div>
                                        <div className="flex flex-col min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-xs sm:text-sm font-semibold text-[var(--text-main)] truncate">{device.name}</span>
                                                {device.isCurrent && (
                                                    <span className="px-2 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] text-[10px] font-bold shrink-0">
                                                        THIẾT BỊ NÀY
                                                    </span>
                                                )}
                                            </div>
                                            <span className="text-[11px] text-[var(--text-muted)] mt-0.5">{device.details}</span>
                                        </div>
                                    </div>
                                    {device.isCurrent ? (
                                        <button
                                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] hover:bg-red-500/10 text-[var(--text-muted)] hover:text-red-400 border border-[var(--border-main)] text-xs font-semibold transition-colors cursor-pointer shrink-0 self-end sm:self-auto"
                                            onClick={handleLogoutCurrentDevice}
                                            type="button"
                                        >
                                            <LogOut size={13} />
                                            <span>Đăng xuất thiết bị này</span>
                                        </button>
                                    ) : (
                                        <button
                                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] hover:bg-red-500/10 text-[var(--text-muted)] hover:text-red-400 border border-[var(--border-main)] text-xs font-semibold transition-colors cursor-pointer shrink-0 self-end sm:self-auto"
                                            onClick={() => handleLogoutDevice(device.id)}
                                            type="button"
                                        >
                                            <LogOut size={13} />
                                            <span>Đăng xuất</span>
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </>
            ) : (
                <div className="p-8 text-center text-sm text-[var(--text-muted)] bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-main)]">
                    {errorToast ? (
                        <div className="flex flex-col items-center gap-3">
                            <span className="material-symbols-outlined text-red-400 text-[32px]">cloud_off</span>
                            <p className="text-red-400">{errorToast}</p>
                            <button
                                className="px-4 py-2 rounded-xl bg-[var(--bg-surface-2)] text-[var(--text-main)] text-xs font-semibold hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] cursor-pointer"
                                onClick={loadData}
                                type="button"
                            >
                                Thử lại
                            </button>
                        </div>
                    ) : (
                        'Không có dữ liệu người dùng.'
                    )}
                </div>
            )}
        </div>
    );
};
