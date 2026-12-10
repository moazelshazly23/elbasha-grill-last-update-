import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Laptop,
  Package,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Users,
  Wallet,
  WifiOff,
  FileText,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { CloudNotificationItem, DeviceStatusItem, FinancialSummary } from '../../types';

interface OwnerDashboardPayload {
  today: FinancialSummary;
  yesterday: FinancialSummary;
  yesterdayComparisonPercent: number;
  salesChart: Array<{ date: string; netSales: number; ordersCount: number; expensesTotal: number }>;
  posConnection: {
    status: string;
    onlineDevicesCount: number;
    totalPosDevices: number;
    lastSuccessfulSyncAt: string | null;
    offlineNotice: string | null;
  };
  unreadNotificationsCount: number;
  lowStockAlertsCount: number;
}

export const OwnerMonitorView: React.FC = () => {
  const { t, lang } = useLanguage();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<'overview' | 'reports' | 'orders' | 'inventory' | 'employees' | 'alerts'>('overview');
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const [dashboard, setDashboard] = useState<OwnerDashboardPayload | null>(null);
  const [reportSummary, setReportSummary] = useState<FinancialSummary | null>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [inventoryData, setInventoryData] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<CloudNotificationItem[]>([]);
  const [devices, setDevices] = useState<DeviceStatusItem[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setAuthError(null);
    try {
      const [dashRes, repRes, ordRes, invRes, empRes, notifRes, devRes] = await Promise.all([
        apiClient.getOwnerDashboard(),
        apiClient.getOwnerReport(period),
        apiClient.getOwnerOrders(),
        apiClient.getOwnerInventory(),
        apiClient.getOwnerEmployees(),
        apiClient.getOwnerNotifications(),
        apiClient.getDevicesStatus(),
      ]);

      if (!dashRes.success) {
        setAuthError(dashRes.error?.message || t('تعذر الاتصال بالسيرفر المركزي', 'Unable to fetch Owner Command Center'));
      } else {
        setDashboard(dashRes.data);
      }
      if (repRes.success) setReportSummary(repRes.data);
      if (ordRes.success) setOrders(ordRes.data || []);
      if (invRes.success) setInventoryData(invRes.data);
      if (empRes.success) setEmployees(empRes.data || []);
      if (notifRes.success) setNotifications(notifRes.data || []);
      if (devRes.success) setDevices(devRes.data || []);
    } catch (err: any) {
      setAuthError(err?.message || 'Network error');
    } finally {
      setLoading(false);
    }
  }, [period, t]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Subscribe to WebSocket live updates
  useEffect(() => {
    const unsub = apiClient.subscribeRealtime((event) => {
      if (['order:created', 'order:updated', 'order:cancelled', 'order:refunded', 'sync:pushed', 'inventory:updated'].includes(event)) {
        loadAll();
      }
    });
    return unsub;
  }, [loadAll]);

  const handleExportCsv = () => {
    const rep = reportSummary || dashboard?.today;
    if (!rep) return;
    const rows = [
      ['Metric', 'Value'],
      ['Period', rep.periodLabel],
      ['Gross Sales', rep.grossSales.toFixed(2)],
      ['Discounts Total', rep.discountsTotal.toFixed(2)],
      ['Net Sales', rep.netSales.toFixed(2)],
      ['Cash Collected', rep.cashCollected.toFixed(2)],
      ['Electronic Collected', rep.electronicCollected.toFixed(2)],
      ['COGS', rep.cogsTotal.toFixed(2)],
      ['Expenses', rep.expensesTotal.toFixed(2)],
      ['Gross Profit', rep.grossProfit.toFixed(2)],
      ['Estimated Net Profit', rep.estimatedNetProfit.toFixed(2)],
      ['Orders Count', String(rep.ordersCount)],
    ];
    const csv = '\uFEFF' + rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `elbasha-owner-report-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(t('تم تصدير التقرير المالي CSV بنجاح', 'Financial CSV exported'), 'success');
  };

  const today = dashboard?.today;
  const maxChartVal = Math.max(1, ...(dashboard?.salesChart.map((d) => d.netSales) || [1]));

  return (
    <div className="flex-1 overflow-y-auto bg-[#F8F5F0] text-[#231610] p-5 space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E8DFD5] rounded-2xl p-4 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#8B1E1E]" />
            <h1 className="text-lg font-black text-[#231610]">
              {t('مركز متابعة المالك السحابي المباشر', 'Owner Live Cloud Command Center')}
            </h1>
          </div>
          <p className="text-xs text-[#7A6455] mt-0.5">
            {t(
              'بيانات حية من السيرفر المركزي (/api/v1/owner/*) عبر WebSocket — مستقلة عن جهاز الكاشير المحلي',
              'Live central server metrics (/api/v1/owner/*) streamed over WebSocket'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/v1/docs"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#F8F5F0] hover:bg-[#FDF2F2] text-[#8B1E1E] border border-[#E8DFD5] whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Swagger API Docs</span>
          </a>
          <button
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#F8F5F0] hover:bg-[#FDF2F2] text-[#231610] border border-[#E8DFD5] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-[#8B1E1E]" />
            <span>{t('تصدير CSV', 'Export CSV')}</span>
          </button>
          <button
            onClick={loadAll}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#8B1E1E] hover:bg-[#721616] text-white border border-[#5E1111] cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t('تحديث فوري', 'Refresh')}</span>
          </button>
        </div>
      </div>

      {/* POS Connection Notice */}
      {dashboard?.posConnection?.offlineNotice && (
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-bold">
          <WifiOff className="w-5 h-5 text-amber-600 shrink-0" />
          <div>
            <div>{dashboard.posConnection.offlineNotice}</div>
            {dashboard.posConnection.lastSuccessfulSyncAt && (
              <div className="text-[11px] text-amber-800 mt-0.5 font-num">
                {t('آخر مزامنة ناجحة:', 'Last Sync:')} {new Date(dashboard.posConnection.lastSuccessfulSyncAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US')}
              </div>
            )}
          </div>
        </div>
      )}

      {authError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-[#8B1E1E] text-xs font-bold flex items-center justify-between">
          <span>{authError}</span>
          <span className="text-[11px] text-[#7A6455]">
            {t('تأكد من تسجيل الدخول بحساب Owner أو Admin', 'Sign in with Owner/Admin credentials')}
          </span>
        </div>
      )}

      {/* Navigation Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E8DFD5] pb-3">
        {[
          { id: 'overview', ar: 'نظرة عامة حية', en: 'Live Overview', icon: TrendingUp },
          { id: 'reports', ar: 'التقارير والدقة المالية', en: 'Financial Reports', icon: FileText },
          { id: 'orders', ar: 'مراقبة الطلبات', en: 'Orders Monitor', icon: ShoppingBag },
          { id: 'inventory', ar: 'المخزون وحركات الصرف', en: 'Inventory & Movements', icon: Package },
          { id: 'employees', ar: 'أداء الموظفين', en: 'Employees', icon: Users },
          { id: 'alerts', ar: 'التنبيهات والأجهزة', en: 'Alerts & Devices', icon: Bell },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setSubTab(tab.id as any)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#8B1E1E] text-white border border-[#5E1111]'
                  : 'bg-white text-[#7A6455] hover:text-[#8B1E1E] border border-[#E8DFD5]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-white' : 'text-[#8B1E1E]'}`} />
              <span>{t(tab.ar, tab.en)}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: LIVE OVERVIEW */}
      {subTab === 'overview' && today && (
        <div className="space-y-5">
          {today.hasIncompleteCostData && today.missingCostWarning && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{today.missingCostWarning}</span>
            </div>
          )}

          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E8DFD5] rounded-2xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-[#7A6455]">
                <span>{t('صافي مبيعات اليوم', "Today's Net Sales")}</span>
                <TrendingUp className="w-4 h-4 text-[#8B1E1E]" />
              </div>
              <div className="text-2xl font-black text-[#231610] font-num mt-2">
                {today.netSales.toFixed(2)} <span className="text-xs text-[#8B1E1E]">EGP</span>
              </div>
              <div className="text-[11px] text-[#7A6455] mt-1 font-num">
                {t('مقارنة بالأمس:', 'vs Yesterday:')} {dashboard.yesterdayComparisonPercent >= 0 ? '+' : ''}
                {dashboard.yesterdayComparisonPercent}% | {t('الإجمالي قبل الخصم:', 'Gross:')} {today.grossSales.toFixed(2)}
              </div>
            </div>

            <div className="bg-white border border-[#E8DFD5] rounded-2xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-[#7A6455]">
                <span>{t('التحصيل النقدي vs الإلكتروني', 'Cash vs Electronic')}</span>
                <Wallet className="w-4 h-4 text-[#8B1E1E]" />
              </div>
              <div className="text-lg font-black text-[#231610] font-num mt-2 flex items-center justify-between">
                <span>{t('كاش:', 'Cash:')} {today.cashCollected.toFixed(2)}</span>
                <span className="text-[#8B1E1E]">{t('إلكتروني:', 'Elec:')} {today.electronicCollected.toFixed(2)}</span>
              </div>
              <div className="text-[11px] text-[#7A6455] mt-1 font-num">
                {t('الخصومات:', 'Discounts:')} {today.discountsTotal.toFixed(2)} | {t('المرتجع:', 'Refunds:')} {today.refundsTotal.toFixed(2)}
              </div>
            </div>

            <div className="bg-white border border-[#E8DFD5] rounded-2xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-[#7A6455]">
                <span>{t('صافي الربح التقديري', 'Estimated Net Profit')}</span>
                <CreditCard className="w-4 h-4 text-[#8B1E1E]" />
              </div>
              <div className={`text-2xl font-black font-num mt-2 ${today.estimatedNetProfit >= 0 ? 'text-emerald-700' : 'text-[#8B1E1E]'}`}>
                {today.estimatedNetProfit.toFixed(2)} <span className="text-xs">EGP</span>
              </div>
              <div className="text-[11px] text-[#7A6455] mt-1 font-num">
                COGS: {today.cogsTotal.toFixed(2)} | {t('مصروفات:', 'Expenses:')} {today.expensesTotal.toFixed(2)}
              </div>
            </div>

            <div className="bg-white border border-[#E8DFD5] rounded-2xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-[#7A6455]">
                <span>{t('الطلبات وحالة الكاشير', 'Orders & POS Status')}</span>
                <Laptop className="w-4 h-4 text-[#8B1E1E]" />
              </div>
              <div className="text-2xl font-black text-[#231610] font-num mt-2">
                {today.ordersCount} <span className="text-xs text-[#7A6455]">{t('طلب', 'orders')}</span>
              </div>
              <div className="text-[11px] mt-1 flex items-center gap-2">
                <span className={dashboard.posConnection.onlineDevicesCount > 0 ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                  ● {dashboard.posConnection.onlineDevicesCount}/{dashboard.posConnection.totalPosDevices} {t('كاشير متصل', 'POS Online')}
                </span>
                <span className="text-[#7A6455] font-num">({t('ملغي:', 'Cancelled:')} {today.cancelledOrdersCount})</span>
              </div>
            </div>
          </div>

          {/* 7-Day Net Sales Bar Chart */}
          <div className="bg-white border border-[#E8DFD5] rounded-2xl p-4 shadow-2xs">
            <h3 className="text-sm font-extrabold text-[#231610] mb-4">
              {t('اتجاه المبيعات لآخر 7 أيام', '7-Day Net Sales Trend')}
            </h3>
            <div className="grid grid-cols-7 gap-3 items-end h-44 pt-4">
              {dashboard.salesChart.map((pt) => {
                const heightPct = Math.max(6, Math.round((pt.netSales / maxChartVal) * 100));
                return (
                  <div key={pt.date} className="flex flex-col items-center justify-end h-full gap-1.5">
                    <span className="text-[10px] font-bold text-[#8B1E1E] font-num">{pt.netSales.toFixed(0)}</span>
                    <div
                      className="w-full max-w-[42px] bg-gradient-to-t from-[#5E1111] to-[#8B1E1E] rounded-t-md transition-all"
                      style={{ height: `${heightPct}%` }}
                      title={`${pt.date}: ${pt.netSales} EGP (${pt.ordersCount} orders)`}
                    />
                    <span className="text-[10px] text-[#7A6455] font-num">{pt.date.slice(5)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FINANCIAL ACCURACY REPORTS */}
      {subTab === 'reports' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            {(['daily', 'weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  period === p ? 'bg-[#8B1E1E] text-white border border-[#5E1111]' : 'bg-white text-[#7A6455] border border-[#E8DFD5] hover:text-[#8B1E1E]'
                }`}
              >
                {p === 'daily' ? t('تقرير اليوم', 'Daily') : p === 'weekly' ? t('الأسبوعي', 'Weekly') : t('الشهري', 'Monthly')}
              </button>
            ))}
          </div>

          {reportSummary && (
            <div className="bg-white border border-[#E8DFD5] rounded-2xl p-5 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between border-b border-[#E8DFD5] pb-3">
                <h3 className="text-sm font-black text-[#231610]">{reportSummary.periodLabel}</h3>
                <span className="text-xs text-[#7A6455] font-num">
                  {reportSummary.startDate.slice(0, 10)} → {reportSummary.endDate.slice(0, 10)}
                </span>
              </div>

              {reportSummary.hasIncompleteCostData && reportSummary.missingCostWarning && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 text-xs">
                  {reportSummary.missingCostWarning}
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                {[
                  [t('إجمالي المبيعات (Gross)', 'Gross Sales'), reportSummary.grossSales],
                  [t('إجمالي الخصومات', 'Discounts'), reportSummary.discountsTotal],
                  [t('صافي المبيعات (Net)', 'Net Sales'), reportSummary.netSales],
                  [t('المتحصل النقدي (Cash)', 'Cash Collected'), reportSummary.cashCollected],
                  [t('المتحصل الإلكتروني (Card/InstaPay)', 'Electronic Collected'), reportSummary.electronicCollected],
                  [t('تكلفة الخامات (COGS)', 'COGS'), reportSummary.cogsTotal],
                  [t('إجمالي المصروفات', 'Expenses'), reportSummary.expensesTotal],
                  [t('مجمل الربح (Gross Profit)', 'Gross Profit'), reportSummary.grossProfit],
                  [t('صافي الربح التقديري', 'Estimated Net Profit'), reportSummary.estimatedNetProfit],
                ].map(([label, val]) => (
                  <div key={String(label)} className="p-3 rounded-lg bg-[#F8F5F0] border border-[#E8DFD5]">
                    <div className="text-[#7A6455] text-[11px]">{label}</div>
                    <div className="text-base font-black text-[#231610] font-num mt-1">{Number(val).toFixed(2)} EGP</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: LIVE ORDERS MONITOR */}
      {subTab === 'orders' && (
        <div className="bg-white border border-[#E8DFD5] rounded-2xl overflow-hidden shadow-2xs">
          <div className="p-4 border-b border-[#E8DFD5] flex items-center justify-between">
            <h3 className="text-sm font-black text-[#231610]">{t('الطلبات المتزامنة على السيرفر المركزي', 'Synced Central Orders')}</h3>
            <span className="text-xs text-[#8B1E1E] font-bold font-num">{orders.length} orders</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-[#F8F5F0] text-[#7A6455] border-b border-[#E8DFD5]">
                <tr>
                  <th className="p-3 text-start">#</th>
                  <th className="p-3 text-start">{t('النوع', 'Type')}</th>
                  <th className="p-3 text-start">{t('الكاشير', 'Cashier')}</th>
                  <th className="p-3 text-start">{t('الإجمالي', 'Total')}</th>
                  <th className="p-3 text-start">{t('الحالة', 'Status')}</th>
                  <th className="p-3 text-start">{t('المزامنة', 'Sync')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DFD5]">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#FDF2F2]/50">
                    <td className="p-3 font-bold font-num text-[#231610]">{o.orderNumber}</td>
                    <td className="p-3 text-[#7A6455]">{o.type}</td>
                    <td className="p-3 text-[#231610]">{o.cashierName}</td>
                    <td className="p-3 font-bold font-num text-[#8B1E1E]">{Number(o.total).toFixed(2)}</td>
                    <td className="p-3">{o.status}</td>
                    <td className="p-3">
                      <span className="inline-flex items-center gap-1 text-emerald-700 text-[11px] font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Cloud Confirmed
                      </span>
                    </td>
                  </tr>
                ))}
                {orders.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-[#7A6455]">
                      {t('لا توجد طلبات متزامنة على السيرفر المركزي بعد.', 'No synced cloud orders yet.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: INVENTORY & MOVEMENTS */}
      {subTab === 'inventory' && inventoryData && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-[#E8DFD5] rounded-2xl p-4 space-y-3 shadow-2xs">
            <h3 className="text-sm font-black text-[#231610]">{t('المخزون والتنبيهات', 'Central Inventory')}</h3>
            {(inventoryData.ingredients || []).map((ing: any) => (
              <div key={ing.id} className="flex items-center justify-between p-2.5 rounded-lg bg-[#F8F5F0] border border-[#E8DFD5] text-xs">
                <div>
                  <div className="font-bold text-[#231610]">{ing.name}</div>
                  <div className="text-[11px] text-[#7A6455]">Min: {ing.minStock} {ing.unit}</div>
                </div>
                <span className={`font-black font-num ${ing.currentStock <= ing.minStock ? 'text-[#8B1E1E]' : 'text-emerald-700'}`}>
                  {ing.currentStock} {ing.unit}
                </span>
              </div>
            ))}
            {(inventoryData.ingredients || []).length === 0 && (
              <p className="text-xs text-[#7A6455] py-6 text-center">{t('لا توجد خامات مسجلة', 'No ingredients synced')}</p>
            )}
          </div>

          <div className="bg-white border border-[#E8DFD5] rounded-2xl p-4 space-y-3 shadow-2xs">
            <h3 className="text-sm font-black text-[#231610]">{t('أحدث حركات المخزون', 'Recent Stock Movements')}</h3>
            {(inventoryData.recentMovements || []).slice(0, 20).map((mv: any) => (
              <div key={mv.id} className="flex items-center justify-between p-2.5 rounded-lg bg-[#F8F5F0] border border-[#E8DFD5] text-xs">
                <div>
                  <div className="font-bold text-[#231610]">{mv.ingredientName}</div>
                  <div className="text-[11px] text-[#7A6455]">{mv.movementType} — {mv.performedBy}</div>
                </div>
                <span className={`font-bold font-num ${mv.quantityDelta < 0 ? 'text-[#8B1E1E]' : 'text-emerald-700'}`}>
                  {mv.quantityDelta > 0 ? `+${mv.quantityDelta}` : mv.quantityDelta}
                </span>
              </div>
            ))}
            {(inventoryData.recentMovements || []).length === 0 && (
              <p className="text-xs text-[#7A6455] py-6 text-center">{t('لا توجد حركات مخزون بعد', 'No stock movements yet')}</p>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: EMPLOYEES PERFORMANCE */}
      {subTab === 'employees' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {employees.map((emp) => (
            <div key={emp.id} className="bg-white border border-[#E8DFD5] rounded-2xl p-4 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between">
                <div className="font-bold text-[#231610] text-sm">{emp.name}</div>
                <span className="text-[10px] font-bold uppercase text-[#8B1E1E]">{emp.role}</span>
              </div>
              <div className="text-xs text-[#7A6455] font-mono">@{emp.username}</div>
              <div className="pt-2 border-t border-[#E8DFD5] flex items-center justify-between text-xs font-num">
                <span>{t('الطلبات:', 'Orders:')} {emp.ordersCount}</span>
                <span className="font-bold text-[#8B1E1E]">{Number(emp.totalSales).toFixed(2)} EGP</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 6: NOTIFICATIONS & CONNECTED DEVICES */}
      {subTab === 'alerts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-[#E8DFD5] rounded-2xl p-4 space-y-3 shadow-2xs">
            <h3 className="text-sm font-black text-[#231610]">{t('الأجهزة المسجلة (POS / Android)', 'Registered Terminals')}</h3>
            {devices.map((d) => (
              <div key={d.deviceId} className="flex items-center justify-between p-3 rounded-lg bg-[#F8F5F0] border border-[#E8DFD5] text-xs">
                <div>
                  <div className="font-bold text-[#231610]">{d.deviceName}</div>
                  <div className="text-[11px] text-[#7A6455] font-mono">{d.deviceType} • {d.deviceId}</div>
                </div>
                <span className={`font-bold px-2 py-0.5 rounded ${d.status === 'online' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
                  {d.status}
                </span>
              </div>
            ))}
            {devices.length === 0 && <p className="text-xs text-[#7A6455] text-center py-4">{t('لا توجد أجهزة مسجلة', 'No devices registered yet')}</p>}
          </div>

          <div className="bg-white border border-[#E8DFD5] rounded-2xl p-4 space-y-3 shadow-2xs">
            <h3 className="text-sm font-black text-[#231610]">{t('إشعارات السيرفر المباشرة', 'Cloud Notifications')}</h3>
            {notifications.map((n) => (
              <div
                key={n.id}
                onClick={async () => {
                  await apiClient.markNotificationRead(n.id);
                  loadAll();
                }}
                className={`p-3 rounded-lg border text-xs cursor-pointer ${
                  n.read ? 'bg-[#F8F5F0] border-[#E8DFD5] opacity-75' : 'bg-[#FDF2F2] border-[#8B1E1E]/40'
                }`}
              >
                <div className="font-bold text-[#231610]">{lang === 'ar' ? n.titleAr : n.titleEn}</div>
                <div className="text-[#7A6455] mt-0.5">{lang === 'ar' ? n.messageAr : n.messageEn}</div>
              </div>
            ))}
            {notifications.length === 0 && <p className="text-xs text-[#7A6455] text-center py-4">{t('لا توجد إشعارات', 'No notifications')}</p>}
          </div>
        </div>
      )}
    </div>
  );
};
