import React, { useState, useEffect } from 'react';
import {
  Store,
  Clock,
  Bell,
  ChevronDown,
  Wifi,
  WifiOff,
  AlertTriangle,
  LogOut,
  Maximize2,
  Lock,
  Layers,
  RefreshCw,
  UserCheck,
  Cloud,
  CheckCircle,
  Database,
  Printer,
  PanelRightClose,
  PanelRightOpen,
  Languages,
  Activity,
} from 'lucide-react';
import { useBrand } from '../../context/BrandContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { posDb } from '../../services/db';
import { syncQueue } from '../../services/syncQueue';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { ConfirmModal } from './ConfirmModal';
import { UserProfileModal } from './UserProfileModal';
import { firebaseAuthService, AppAuthUser } from '../../services/firebase/authService';
import { firestoreSyncService } from '../../services/firebase/firestoreSyncService';
import { kitchenAutoPrintService, KitchenAutoPrintStatus } from '../../services/kitchenAutoPrintService';
import { Ingredient } from '../../types';

interface HeaderProps {
  onOpenShiftModal?: () => void;
  onNavigateToTab: (tab: string) => void;
  isSidebarHidden?: boolean;
  onToggleSidebarHidden?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onNavigateToTab,
  isSidebarHidden = false,
  onToggleSidebarHidden,
}) => {
  const { profile } = useBrand();
  const { currentUser, currentBranch, allBranches, setCurrentBranch, switchUser, loginWithGoogle, logout, lockTerminal } = useAuth();
  const { lang, toggleLang, t } = useLanguage();
  const { showToast } = useToast();

  const [currentTime, setCurrentTime] = useState<string>('');
  const [currentDate, setCurrentDate] = useState<string>('');
  const [isBranchDropdownOpen, setIsBranchDropdownOpen] = useState(false);
  const [isUserDropdownOpen, setIsUserDropdownOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isNotifDropdownOpen, setIsNotifDropdownOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [lowStockItems, setLowStockItems] = useState<Ingredient[]>([]);

  const [firebaseUser, setFirebaseUser] = useState<AppAuthUser | null>(firebaseAuthService.getCurrentUser());
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [cloudSyncSuccess, setCloudSyncSuccess] = useState(false);
  const [kitchenPrint, setKitchenPrint] = useState<KitchenAutoPrintStatus>(() => kitchenAutoPrintService.getStatus());
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => syncQueue.getPendingCount());
  const [isBackupOverdue, setIsBackupOverdue] = useState<boolean>(() => posDb.isBackupOverdue(24));
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' ? navigator.onLine : true
  );

  useEffect(() => {
    const unsubAuth = firebaseAuthService.subscribe((user) => setFirebaseUser(user));
    const unsubKitchen = kitchenAutoPrintService.subscribe((k) => setKitchenPrint(k));
    const unsubSync = syncQueue.subscribe(() => setPendingSyncCount(syncQueue.getPendingCount()));
    return () => {
      unsubAuth();
      unsubKitchen();
      unsubSync();
    };
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
      setCurrentTime(now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }));
      setCurrentDate(now.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' }));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [lang]);

  useEffect(() => {
    const checkStatus = () => {
      const ings = posDb.getIngredients();
      setLowStockItems(ings.filter((i) => i.currentStock <= i.minStock));
      setIsBackupOverdue(posDb.isBackupOverdue(24));
    };
    checkStatus();
    return posDb.subscribe(checkStatus);
  }, []);

  const handleCloudSync = async () => {
    setIsSyncingCloud(true);
    try {
      const syncRes = await syncQueue.syncNow();
      if (firebaseUser?.uid) {
        const fullBackup = posDb.exportFullBackup();
        await firestoreSyncService.backupToCloud(firebaseUser.uid, fullBackup);
      }
      if (syncRes.success) {
        setCloudSyncSuccess(true);
        showToast(syncRes.message, 'success');
        setTimeout(() => setCloudSyncSuccess(false), 3000);
      } else {
        showToast(syncRes.message, 'warning');
      }
    } catch (e: any) {
      showToast(e?.message || t('تعذر إتمام المزامنة السحابية', 'Cloud sync error'), 'error');
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleGoogleAuth = async () => {
    try {
      const res = await firebaseAuthService.signInWithGoogle();
      if (res.success && res.user) {
        loginWithGoogle(res.user);
        const fullBackup = posDb.exportFullBackup();
        await firestoreSyncService.backupToCloud(res.user.uid, fullBackup);
        showToast(t('تم ربط حساب Google والمزامنة بنجاح', 'Google Cloud linked & synced'), 'success');
      } else if (res.error) {
        showToast(res.error, 'error');
      }
    } catch (e: any) {
      showToast(e?.message || 'Google connection failed', 'error');
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen().catch(() => {});
  };

  const allUsers = posDb.getUsers();

  return (
    <header className="h-16 bg-white/95 backdrop-blur-md border-b border-[#E8DFD5] px-4 flex items-center justify-between sticky top-0 z-40 select-none text-[#231610] shadow-2xs">
      {/* Start: Sidebar toggle, Logo, Branch, Network, Sync, Kitchen Printer */}
      <div className="flex items-center gap-2.5">
        {onToggleSidebarHidden && (
          <button
            onClick={onToggleSidebarHidden}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isSidebarHidden
                ? 'bg-[#8B1E1E] text-white border-[#8B1E1E] hover:bg-[#721616]'
                : 'bg-[#F8F5F0] text-[#8B1E1E] border-[#E8DFD5] hover:bg-[#FDF2F2]'
            }`}
          >
            {isSidebarHidden ? <PanelRightOpen className="w-4 h-4" /> : <PanelRightClose className="w-4 h-4" />}
            <span className="hidden xl:inline">{isSidebarHidden ? t('إظهار القائمة', 'Show Menu') : t('إخفاء القائمة', 'Hide Menu')}</span>
          </button>
        )}

        <BrandLogo
          variant="compact"
          size="sm"
          customName={profile.name}
          customLogoUrl={profile.useOfficialLogo ? undefined : profile.logoUrl}
        />

        <div className="h-6 w-px bg-[#E8DFD5] mx-0.5 hidden sm:block" />

        {/* Branch Selector */}
        <div className="relative">
          <button
            onClick={() => setIsBranchDropdownOpen(!isBranchDropdownOpen)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#F8F5F0] text-[#231610] hover:bg-[#FDF2F2] border border-[#E8DFD5] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Store className="w-3.5 h-3.5 text-[#8B1E1E]" />
            <span className="max-w-[110px] truncate">{currentBranch.name}</span>
            <ChevronDown className="w-3 h-3 text-[#7A6455]" />
          </button>

          {isBranchDropdownOpen && (
            <div className="absolute top-full mt-1.5 right-0 w-56 bg-white rounded-xl shadow-xl border border-[#E8DFD5] py-1 z-50">
              <div className="px-3 py-1.5 text-[11px] font-bold text-[#8B1E1E] border-b border-[#E8DFD5] bg-[#F8F5F0]">
                {t('الفروع المتاحة', 'Branches')}
              </div>
              {allBranches.map((b) => (
                <button
                  key={b.id}
                  onClick={() => {
                    setCurrentBranch(b);
                    setIsBranchDropdownOpen(false);
                  }}
                  className={`w-full text-start px-3 py-2 text-xs flex items-center justify-between hover:bg-[#FDF2F2] cursor-pointer ${
                    b.id === currentBranch.id ? 'font-bold text-[#8B1E1E] bg-[#FDF2F2]' : 'text-[#231610]'
                  }`}
                >
                  <span>{b.name}</span>
                  {b.isMain && <span className="text-[10px] text-[#8B1E1E] font-bold">{t('رئيسي', 'Main')}</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Network Status Indicator */}
        <div
          className={`flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg border whitespace-nowrap shrink-0 ${
            isOnline
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-amber-50 text-amber-900 border-amber-300 animate-pulse'
          }`}
        >
          {isOnline ? <Wifi className="w-3.5 h-3.5 text-emerald-600" /> : <WifiOff className="w-3.5 h-3.5 text-amber-600" />}
          <span className="hidden sm:inline">{isOnline ? t('متصل بالسحابة', 'Cloud Online') : t('وضع الأوفلاين', 'Offline Mode')}</span>
        </div>

        {/* Outbox Sync Queue Action */}
        <button
          onClick={handleCloudSync}
          disabled={isSyncingCloud}
          title={t('مزامنة العمليات المعلقة مع السيرفر المركزي', 'Sync local outbox to central server')}
          className={`flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            pendingSyncCount > 0
              ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
              : 'bg-[#F8F5F0] text-[#7A6455] border-[#E8DFD5] hover:text-[#8B1E1E] hover:border-[#8B1E1E]/30'
          }`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin text-[#8B1E1E]' : pendingSyncCount > 0 ? 'text-amber-600' : 'text-[#8B1E1E]'}`} />
          <span className="hidden lg:inline">
            {pendingSyncCount > 0 ? `${t('محلي معلق:', 'Pending:')} ${pendingSyncCount}` : t('مزامنة مؤكدة', 'Synced')}
          </span>
          {pendingSyncCount > 0 && <span className="lg:hidden font-num">{pendingSyncCount}</span>}
        </button>

        {/* Kitchen Printer Status */}
        <button
          onClick={() => onNavigateToTab('printer_guide')}
          className={`hidden md:flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg border cursor-pointer whitespace-nowrap shrink-0 ${
            kitchenPrint.status === 'error'
              ? 'bg-red-50 text-red-800 border-red-300'
              : 'bg-[#F8F5F0] text-[#231610] border-[#E8DFD5] hover:border-[#8B1E1E]/40 hover:text-[#8B1E1E]'
          }`}
        >
          <Printer className={`w-3.5 h-3.5 ${kitchenPrint.status === 'error' ? 'text-red-600' : 'text-[#8B1E1E]'}`} />
          <span className="hidden xl:inline">{t('طابعة المطبخ 80mm', 'Kitchen 80mm')}</span>
          {kitchenPrint.totalPrintedCount > 0 && (
            <span className="bg-[#8B1E1E] text-white text-[10px] px-1.5 rounded font-num">
              {kitchenPrint.totalPrintedCount}
            </span>
          )}
        </button>
      </div>

      {/* Center: Clock */}
      <div className="hidden xl:flex flex-col items-center">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#231610] font-num">
          <Clock className="w-3.5 h-3.5 text-[#8B1E1E]" />
          <span>{currentTime}</span>
        </div>
        <span className="text-[10px] text-[#7A6455]">{currentDate}</span>
      </div>

      {/* End: Owner Monitor Shortcut, Language Toggle, Alerts, Cloud, Lock, User */}
      <div className="flex items-center gap-1.5">
        {['super_admin', 'owner', 'admin', 'manager'].includes(currentUser?.role || '') && (
          <button
            onClick={() => onNavigateToTab('owner_monitor')}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#8B1E1E] hover:bg-[#721616] text-white border border-[#5E1111] shadow-2xs cursor-pointer whitespace-nowrap shrink-0"
          >
            <Activity className="w-3.5 h-3.5 text-white" />
            <span>{t('لوحة المالك الحية', 'Owner Live')}</span>
          </button>
        )}

        <button
          onClick={toggleLang}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#F8F5F0] text-[#7A6455] hover:text-[#8B1E1E] border border-[#E8DFD5] cursor-pointer whitespace-nowrap shrink-0"
          title={t('Switch to English (LTR)', 'التبديل للعربية (RTL)')}
        >
          <Languages className="w-3.5 h-3.5 text-[#8B1E1E]" />
          <span>{lang === 'ar' ? 'EN' : 'AR'}</span>
        </button>

        <PWAInstallButton />

        {/* Alerts */}
        <div className="relative">
          <button
            onClick={() => setIsNotifDropdownOpen(!isNotifDropdownOpen)}
            className="relative p-2 rounded-lg text-[#7A6455] hover:bg-[#FDF2F2] hover:text-[#8B1E1E] border border-transparent hover:border-[#E8DFD5] cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {(lowStockItems.length > 0 || isBackupOverdue) && (
              <span className="absolute top-1 right-1 w-2 h-2 bg-[#8B1E1E] rounded-full animate-pulse" />
            )}
          </button>

          {isNotifDropdownOpen && (
            <div className="absolute top-full mt-2 left-0 w-80 bg-white rounded-xl shadow-xl border border-[#E8DFD5] py-2 z-50">
              <div className="px-3 pb-2 border-b border-[#E8DFD5] flex items-center justify-between">
                <span className="text-xs font-bold text-[#8B1E1E]">{t('التنبيهات والإشعارات', 'Alerts & Notifications')}</span>
                <span className="text-[10px] text-[#7A6455] font-num">
                  {lowStockItems.length + (isBackupOverdue ? 1 : 0)}
                </span>
              </div>
              <div className="max-h-72 overflow-y-auto p-2 space-y-2">
                {isBackupOverdue && (
                  <div
                    onClick={() => {
                      setIsNotifDropdownOpen(false);
                      onNavigateToTab('backup');
                    }}
                    className="p-2.5 rounded-lg bg-red-50 border border-red-200 cursor-pointer hover:bg-red-100/70"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#8B1E1E]">
                      <Database className="w-3.5 h-3.5 text-[#8B1E1E]" />
                      <span>{t('مطلوب نسخة احتياطية (24+ ساعة)', 'Backup Overdue (24h+)')}</span>
                    </div>
                  </div>
                )}
                {lowStockItems.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => {
                      setIsNotifDropdownOpen(false);
                      onNavigateToTab('inventory');
                    }}
                    className="p-2 rounded-lg bg-amber-50 border border-amber-200 cursor-pointer hover:bg-amber-100/70"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                      <span>{t('نقص مخزون:', 'Low Stock:')} {item.name}</span>
                    </div>
                    <p className="text-[11px] text-amber-800 mt-0.5 font-num">
                      {item.currentStock} {item.unit} (Min: {item.minStock})
                    </p>
                  </div>
                ))}
                {lowStockItems.length === 0 && !isBackupOverdue && (
                  <div className="text-center py-4 text-xs text-[#7A6455]">
                    {t('لا توجد تنبيهات نشطة حالياً', 'All systems nominal')}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Firebase Cloud Button */}
        {firebaseUser ? (
          <div className="hidden lg:flex items-center gap-1.5 bg-[#F8F5F0] px-2.5 py-1 rounded-lg border border-[#E8DFD5]">
            <Cloud className="w-3.5 h-3.5 text-[#8B1E1E]" />
            <span className="text-[11px] font-bold text-[#8B1E1E] max-w-[80px] truncate">
              {cloudSyncSuccess ? 'Synced' : firebaseUser.displayName}
            </span>
          </div>
        ) : (
          <button
            onClick={handleGoogleAuth}
            className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#F8F5F0] text-[#231610] border border-[#E8DFD5] hover:border-[#8B1E1E]/40 hover:text-[#8B1E1E] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Cloud className="w-3.5 h-3.5 text-[#8B1E1E]" />
            <span>{t('ربط Google', 'Firebase')}</span>
          </button>
        )}

        <button
          onClick={lockTerminal}
          className="p-2 rounded-lg text-[#7A6455] hover:bg-[#FDF2F2] hover:text-[#8B1E1E] cursor-pointer"
          title={t('قفل الشاشة', 'Lock Terminal')}
        >
          <Lock className="w-4 h-4" />
        </button>

        <button
          onClick={toggleFullscreen}
          className="p-2 rounded-lg text-[#7A6455] hover:bg-[#FDF2F2] hover:text-[#8B1E1E] hidden sm:block cursor-pointer"
          title={t('ملء الشاشة', 'Fullscreen')}
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        {/* User Menu */}
        <div className="relative">
          <button
            onClick={() => setIsUserDropdownOpen(!isUserDropdownOpen)}
            className="flex items-center gap-2 p-1.5 rounded-lg text-xs font-semibold bg-[#F8F5F0] text-[#231610] hover:bg-[#FDF2F2] border border-[#E8DFD5] cursor-pointer"
          >
            <div className="w-7 h-7 rounded-lg bg-[#8B1E1E] text-white flex items-center justify-center font-bold text-xs">
              {(currentUser?.name || 'B').slice(0, 1)}
            </div>
            <div className="hidden sm:flex flex-col text-start leading-tight">
              <span className="font-bold text-[#231610] max-w-[95px] truncate">{currentUser?.name}</span>
              <span className="text-[10px] text-[#8B1E1E] uppercase font-bold">{currentUser?.role}</span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-[#7A6455]" />
          </button>

          {isUserDropdownOpen && (
            <div className="absolute top-full mt-2 left-0 w-64 bg-white rounded-xl shadow-xl border border-[#E8DFD5] py-2 z-50">
              <div className="px-3 pb-2 border-b border-[#E8DFD5]">
                <div className="text-xs font-bold text-[#231610]">{currentUser?.name}</div>
                <div className="text-[11px] text-[#8B1E1E] font-mono">@{currentUser?.username}</div>
              </div>

              <div className="p-2 bg-[#F8F5F0] border-b border-[#E8DFD5]">
                <div className="text-[10px] font-bold text-[#7A6455] mb-1 flex items-center gap-1">
                  <Layers className="w-3 h-3 text-[#8B1E1E]" />
                  <span>{t('تبديل سريع للمستخدم', 'Switch Account')}</span>
                </div>
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {allUsers.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => {
                        switchUser(u);
                        setIsUserDropdownOpen(false);
                      }}
                      className={`w-full text-start px-2 py-1 rounded text-xs flex items-center justify-between cursor-pointer ${
                        u.id === currentUser?.id ? 'bg-[#8B1E1E] text-white font-bold' : 'hover:bg-white text-[#231610]'
                      }`}
                    >
                      <span>{u.name}</span>
                      <span className={`text-[9px] uppercase ${u.id === currentUser?.id ? 'text-white/90' : 'text-[#8B1E1E]'}`}>{u.role}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-1">
                <button
                  onClick={() => {
                    setIsUserDropdownOpen(false);
                    setIsProfileModalOpen(true);
                  }}
                  className="w-full text-start px-3 py-2 text-xs text-[#231610] hover:bg-[#F8F5F0] flex items-center gap-2 cursor-pointer"
                >
                  <UserCheck className="w-4 h-4 text-[#8B1E1E]" />
                  <span>{t('الملف الشخصي والأمان', 'Profile & Security')}</span>
                </button>
                <button
                  onClick={() => {
                    setIsUserDropdownOpen(false);
                    setShowLogoutConfirm(true);
                  }}
                  className="w-full text-start px-3 py-2 text-xs text-[#8B1E1E] font-bold hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t('تسجيل الخروج', 'Logout')}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <UserProfileModal isOpen={isProfileModalOpen} onClose={() => setIsProfileModalOpen(false)} />

      <ConfirmModal
        isOpen={showLogoutConfirm}
        title={t('تأكيد تسجيل الخروج', 'Confirm Logout')}
        message={t('هل أنت متأكد من تسجيل الخروج؟', 'Are you sure you want to log out?')}
        confirmText={t('تسجيل الخروج', 'Logout')}
        cancelText={t('إلغاء', 'Cancel')}
        isDanger={true}
        onConfirm={() => {
          setShowLogoutConfirm(false);
          logout();
        }}
        onCancel={() => setShowLogoutConfirm(false)}
      />
    </header>
  );
};
