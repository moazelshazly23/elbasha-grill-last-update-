import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  ChefHat,
  Receipt,
  Grid,
  UtensilsCrossed,
  Layers,
  Package,
  Scroll,
  Truck,
  Users,
  Building2,
  DollarSign,
  TrendingUp,
  Settings,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Database,
  Clock,
  UserCog,
  PanelRightClose,
  HardDriveDownload,
  BookOpen,
  Flame,
  Activity,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { posDb } from '../../services/db';
import { UserProfileModal } from './UserProfileModal';

interface SidebarProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onHideSidebar?: () => void;
}

interface NavItem {
  id: string;
  labelAr: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: string[];
  badge?: number;
}

const ADMIN_AND_OWNER = ['super_admin', 'owner', 'admin'];
const MANAGEMENT_ROLES = ['super_admin', 'owner', 'admin', 'manager'];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  onHideSidebar,
}) => {
  const { currentUser } = useAuth();
  const { t } = useLanguage();
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [kitchenOrdersCount, setKitchenOrdersCount] = useState<number>(0);

  useEffect(() => {
    const updateCounters = () => {
      const orders = posDb.getOrders();
      setKitchenOrdersCount(
        orders.filter((o) => o.status === 'preparing' || o.status === 'confirmed' || o.status === 'new').length
      );
    };
    updateCounters();
    return posDb.subscribe(updateCounters);
  }, []);

  const navItems: NavItem[] = [
    {
      id: 'owner_monitor',
      labelAr: 'مركز متابعة المالك (Live)',
      labelEn: 'Owner Command Center',
      icon: Activity,
      roles: MANAGEMENT_ROLES,
    },
    {
      id: 'pos',
      labelAr: 'نقطة البيع (POS)',
      labelEn: 'POS Terminal',
      icon: ShoppingCart,
      roles: [...MANAGEMENT_ROLES, 'cashier'],
    },
    {
      id: 'kitchen',
      labelAr: 'شاشة محطات المطبخ',
      labelEn: 'Kitchen Stations (KDS)',
      icon: ChefHat,
      roles: [...MANAGEMENT_ROLES, 'cashier', 'kitchen'],
      badge: kitchenOrdersCount,
    },
    {
      id: 'orders',
      labelAr: 'سجل الطلبات والمزامنة',
      labelEn: 'Orders & Sync Log',
      icon: Receipt,
      roles: [...MANAGEMENT_ROLES, 'cashier', 'kitchen'],
    },
    {
      id: 'tables',
      labelAr: 'إدارة الطاولات والصالة',
      labelEn: 'Tables & Floor',
      icon: Grid,
      roles: [...MANAGEMENT_ROLES, 'cashier'],
    },
    {
      id: 'dashboard',
      labelAr: 'لوحة التحكم المحلية',
      labelEn: 'Local Dashboard',
      icon: LayoutDashboard,
      roles: MANAGEMENT_ROLES,
    },
    {
      id: 'offers',
      labelAr: 'إدارة العروض',
      labelEn: 'Special Offers',
      icon: Flame,
      roles: MANAGEMENT_ROLES,
    },
    {
      id: 'products',
      labelAr: 'قائمة الأصناف والمنتجات',
      labelEn: 'Menu Products',
      icon: UtensilsCrossed,
      roles: MANAGEMENT_ROLES,
    },
    {
      id: 'categories',
      labelAr: 'تصنيفات المنيو',
      labelEn: 'Categories',
      icon: Layers,
      roles: MANAGEMENT_ROLES,
    },
    {
      id: 'inventory',
      labelAr: 'المخزون وحركات الصرف',
      labelEn: 'Inventory & Stock',
      icon: Package,
      roles: MANAGEMENT_ROLES,
    },
    {
      id: 'recipes',
      labelAr: 'الوصفات والتكلفة',
      labelEn: 'Recipes & Costing',
      icon: Scroll,
      roles: MANAGEMENT_ROLES,
    },
    {
      id: 'purchases',
      labelAr: 'المشتريات والموردون',
      labelEn: 'Purchases & Suppliers',
      icon: Truck,
      roles: MANAGEMENT_ROLES,
    },
    {
      id: 'customers',
      labelAr: 'العملاء والتوصيل',
      labelEn: 'Customers & Delivery',
      icon: Users,
      roles: [...MANAGEMENT_ROLES, 'cashier'],
    },
    {
      id: 'expenses',
      labelAr: 'المصروفات اليومية',
      labelEn: 'Expenses',
      icon: DollarSign,
      roles: MANAGEMENT_ROLES,
    },
    {
      id: 'reports',
      labelAr: 'التقارير المالية والأرباح',
      labelEn: 'Financial Reports',
      icon: TrendingUp,
      roles: MANAGEMENT_ROLES,
    },
    {
      id: 'shifts',
      labelAr: 'الورديات والخزينة',
      labelEn: 'Shifts & Cash Drawer',
      icon: Clock,
      roles: [...MANAGEMENT_ROLES, 'cashier'],
    },
    {
      id: 'backup',
      labelAr: 'النسخ الاحتياطي',
      labelEn: 'Backup & Restore',
      icon: HardDriveDownload,
      roles: [...MANAGEMENT_ROLES, 'cashier'],
    },
    {
      id: 'printer_guide',
      labelAr: 'دليل طابعة المطبخ 80mm',
      labelEn: 'Printer Setup Guide',
      icon: BookOpen,
      roles: [...MANAGEMENT_ROLES, 'cashier'],
    },
    {
      id: 'printer_diagnostics',
      labelAr: 'إدارة وتشخيص الطابعات',
      labelEn: 'Printer Diagnostics',
      icon: Settings,
      roles: ADMIN_AND_OWNER,
    },
    {
      id: 'users',
      labelAr: 'الموظفون والصلاحيات (RBAC)',
      labelEn: 'Staff & RBAC',
      icon: ShieldCheck,
      roles: ADMIN_AND_OWNER,
    },
    {
      id: 'branches',
      labelAr: 'إدارة الفروع',
      labelEn: 'Branches',
      icon: Building2,
      roles: ADMIN_AND_OWNER,
    },
    {
      id: 'settings',
      labelAr: 'الهوية والإعدادات',
      labelEn: 'Brand & Settings',
      icon: Settings,
      roles: ADMIN_AND_OWNER,
    },
    {
      id: 'audit',
      labelAr: 'سجل العمليات (Audit)',
      labelEn: 'Audit Logs',
      icon: Database,
      roles: ADMIN_AND_OWNER,
    },
  ];

  const visibleItems = navItems.filter((item) =>
    currentUser ? item.roles.includes(currentUser.role) : false
  );

  return (
    <aside
      className={`h-full max-h-[calc(100vh-4rem)] bg-white border-l border-[#E8DFD5] flex flex-col justify-between transition-all duration-200 select-none shrink-0 text-[#231610] ${
        collapsed ? 'w-20' : 'w-68'
      }`}
    >
      <div className="px-2.5 pt-2.5 pb-1.5 border-b border-[#E8DFD5] flex items-center justify-between gap-1.5 bg-[#F8F5F0]">
        {!collapsed && (
          <span className="text-xs font-extrabold text-[#8B1E1E] px-1">
            {t('القائمة الرئيسية', 'Navigation')}
          </span>
        )}
        {onHideSidebar && (
          <button
            onClick={onHideSidebar}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-[#8B1E1E] text-[#7A6455] hover:text-white border border-[#E8DFD5] text-xs font-bold transition-colors cursor-pointer mr-auto"
          >
            <PanelRightClose className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span>{t('إخفاء', 'Hide')}</span>}
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto pt-2 pb-2 px-2 space-y-1">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const label = t(item.labelAr, item.labelEn);

          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all relative group cursor-pointer ${
                isActive
                  ? 'bg-[#8B1E1E] text-white border border-[#721616] shadow-xs'
                  : 'text-[#231610] hover:bg-[#FDF2F2] hover:text-[#8B1E1E] border border-transparent'
              }`}
              title={collapsed ? label : undefined}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#8B1E1E]'}`} />
              {!collapsed && <span className="truncate flex-1 text-start">{label}</span>}
              {item.badge !== undefined && item.badge > 0 && (
                <span className={`px-1.5 py-0.5 text-[10px] font-black rounded font-num ${
                  isActive ? 'bg-white text-[#8B1E1E]' : 'bg-[#8B1E1E] text-white'
                }`}>
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="p-2 border-t border-[#E8DFD5] bg-[#F8F5F0]">
        {!collapsed ? (
          <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white border border-[#E8DFD5]">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#8B1E1E] text-white flex items-center justify-center font-bold text-xs shrink-0">
                {(currentUser?.name || 'B').slice(0, 1)}
              </div>
              <div className="min-w-0 flex-1 text-start leading-tight">
                <div className="text-xs font-bold text-[#231610] truncate">{currentUser?.name}</div>
                <div className="text-[10px] text-[#8B1E1E] font-bold uppercase truncate">{currentUser?.role}</div>
              </div>
            </div>
            <button
              onClick={() => setIsProfileModalOpen(true)}
              className="p-1.5 rounded-lg text-[#7A6455] hover:text-white hover:bg-[#8B1E1E] cursor-pointer"
            >
              <UserCog className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setIsProfileModalOpen(true)}
            className="w-full flex items-center justify-center p-2 rounded-xl bg-white border border-[#E8DFD5] text-[#8B1E1E] hover:bg-[#FDF2F2] cursor-pointer"
          >
            <UserCog className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="p-2 border-t border-[#E8DFD5] bg-white flex items-center justify-between">
        {!collapsed && <span className="text-[10px] text-[#7A6455] font-semibold px-2">EL BASHA GRILL</span>}
        <button
          onClick={onToggleCollapse}
          className="p-1.5 rounded-lg text-[#7A6455] hover:bg-[#FDF2F2] hover:text-[#8B1E1E] cursor-pointer"
        >
          {collapsed ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>
      </div>

      <UserProfileModal isOpen={isProfileModalOpen} onClose={() => setIsProfileModalOpen(false)} />
    </aside>
  );
};
