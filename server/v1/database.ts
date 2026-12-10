import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  CloudAuditLog,
  CloudBranch,
  CloudCashSession,
  CloudCategory,
  CloudCustomer,
  CloudExpense,
  CloudIngredient,
  CloudNotification,
  CloudOffer,
  CloudOrder,
  CloudPrinterJob,
  CloudPrinterLog,
  CloudProduct,
  CloudPurchase,
  CloudRecipe,
  CloudRestaurantSettings,
  CloudSupplier,
  CloudSyncLog,
  CloudTable,
  CloudUser,
  DeviceRecord,
  DeviceSession,
  FinancialSummary,
  OrderStatusHistoryEntry,
  StockMovementRecord,
} from './types';
import { hashPassword, ROLE_PERMISSIONS } from './security';
import { realtimeHub } from './realtime';

const DATA_DIR = path.resolve('data');
const STATE_FILE = path.join(DATA_DIR, 'cloud_central_state.json');

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

interface CentralState {
  settings: CloudRestaurantSettings;
  branches: CloudBranch[];
  users: CloudUser[];
  devices: DeviceRecord[];
  deviceSessions: DeviceSession[];
  categories: CloudCategory[];
  products: CloudProduct[];
  ingredients: CloudIngredient[];
  recipes: CloudRecipe[];
  stockMovements: StockMovementRecord[];
  suppliers: CloudSupplier[];
  purchases: CloudPurchase[];
  offers: CloudOffer[];
  orders: CloudOrder[];
  orderStatusHistory: OrderStatusHistoryEntry[];
  tables: CloudTable[];
  customers: CloudCustomer[];
  expenses: CloudExpense[];
  cashSessions: CloudCashSession[];
  notifications: CloudNotification[];
  printerJobs: CloudPrinterJob[];
  printerLogs: CloudPrinterLog[];
  syncLogs: CloudSyncLog[];
  auditLogs: CloudAuditLog[];
  processedIdempotencyKeys: Record<string, { entityId: string; processedAt: string }>;
}

function createInitialState(): CentralState {
  const now = new Date().toISOString();
  return {
    settings: {
      name: 'مشويات الباشا',
      englishName: 'EL BASHA GRILL',
      slogan: 'مشويات الباشا ... انت الباشا',
      currency: 'ج.م',
      currencySymbol: 'EGP',
      primaryColor: '#8B1E1E',
      secondaryColor: '#5E1111',
      backgroundColor: '#FFFFFF',
      accentColor: '#B8860B',
      kitchenPrinterName: 'Rongta RP350 (Kitchen - 80mm)',
      kitchenPrinterIp: '192.168.1.200',
      kitchenPrinterPort: 9100,
      paperWidth: '80mm',
      updatedAt: now,
    },
    branches: [
      {
        id: 'branch-1',
        name: 'الفرع الرئيسي',
        nameEn: 'Main Branch',
        address: '',
        phone: '',
        isMain: true,
        active: true,
        createdAt: now,
      },
    ],
    users: [
      {
        id: 'user-owner',
        name: 'صاحب المطعم (Owner)',
        username: 'owner',
        email: 'owner@elbasha.local',
        role: 'owner',
        branchId: 'branch-1',
        passwordHash: hashPassword('owner123'),
        pinHash: hashPassword('9999'),
        permissions: ROLE_PERMISSIONS.owner,
        active: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'user-admin',
        name: 'المدير العام (Admin)',
        username: 'admin',
        email: 'admin@elbasha.local',
        role: 'admin',
        branchId: 'branch-1',
        passwordHash: hashPassword('admin'),
        pinHash: hashPassword('1234'),
        permissions: ROLE_PERMISSIONS.admin,
        active: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'user-cashier',
        name: 'كاشير الصالة',
        username: 'cashier',
        role: 'cashier',
        branchId: 'branch-1',
        passwordHash: hashPassword('cashier123'),
        pinHash: hashPassword('1111'),
        permissions: ROLE_PERMISSIONS.cashier,
        active: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    devices: [],
    deviceSessions: [],
    categories: [],
    products: [],
    ingredients: [],
    recipes: [],
    stockMovements: [],
    suppliers: [],
    purchases: [],
    offers: [],
    orders: [],
    orderStatusHistory: [],
    tables: [],
    customers: [],
    expenses: [],
    cashSessions: [],
    notifications: [],
    printerJobs: [],
    printerLogs: [],
    syncLogs: [],
    auditLogs: [],
    processedIdempotencyKeys: {},
  };
}

class CentralCloudDatabase {
  private static instance: CentralCloudDatabase;
  private state: CentralState;

  private constructor() {
    this.state = this.loadState();
  }

  public static getInstance(): CentralCloudDatabase {
    if (!CentralCloudDatabase.instance) {
      CentralCloudDatabase.instance = new CentralCloudDatabase();
    }
    return CentralCloudDatabase.instance;
  }

  private ensureDir(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
    } catch {
      // ignore if read-only
    }
  }

  private loadState(): CentralState {
    try {
      if (fs.existsSync(STATE_FILE)) {
        const raw = fs.readFileSync(STATE_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        const base = createInitialState();
        return {
          ...base,
          ...parsed,
          settings: { ...base.settings, ...(parsed.settings || {}) },
        };
      }
    } catch (err) {
      console.warn('[CentralDB] Load failed, starting clean:', err);
    }
    const fresh = createInitialState();
    this.saveState(fresh);
    return fresh;
  }

  private saveState(targetState: CentralState = this.state): void {
    try {
      this.ensureDir();
      fs.writeFileSync(STATE_FILE, JSON.stringify(targetState, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[CentralDB] Persist warning:', err);
    }
  }

  public getState(): CentralState {
    return this.state;
  }

  public logAudit(entry: Omit<CloudAuditLog, 'id' | 'timestamp'>): CloudAuditLog {
    const rec: CloudAuditLog = {
      ...entry,
      id: `aud-${crypto.randomUUID()}`,
      timestamp: new Date().toISOString(),
    };
    this.state.auditLogs.unshift(rec);
    if (this.state.auditLogs.length > 2000) {
      this.state.auditLogs.length = 2000;
    }
    this.saveState();
    return rec;
  }

  public createNotification(
    input: Omit<CloudNotification, 'id' | 'read' | 'createdAt'>
  ): CloudNotification {
    const notif: CloudNotification = {
      ...input,
      id: `notif-${crypto.randomUUID()}`,
      read: false,
      createdAt: new Date().toISOString(),
    };
    this.state.notifications.unshift(notif);
    if (this.state.notifications.length > 500) {
      this.state.notifications.length = 500;
    }
    this.saveState();
    realtimeHub.broadcast('notification:created', notif);
    return notif;
  }

  // --- Idempotent Order Creation + Recipe Inventory Deduction ---
  public createOrSyncOrder(
    orderPayload: Partial<CloudOrder> & { idempotencyKey?: string; operationId?: string },
    actor: { userId: string; userName: string; role: string; deviceId?: string }
  ): { order: CloudOrder; duplicate: boolean; stockMovements: StockMovementRecord[] } {
    const idempotencyKey =
      orderPayload.idempotencyKey ||
      orderPayload.id ||
      `idem-${crypto.randomUUID()}`;

    // Strict Idempotency Check: NEVER duplicate an order or deduct inventory twice!
    const existingRecord = this.state.processedIdempotencyKeys[idempotencyKey];
    if (existingRecord) {
      const existingOrder = this.state.orders.find((o) => o.id === existingRecord.entityId);
      if (existingOrder) {
        return { order: existingOrder, duplicate: true, stockMovements: [] };
      }
    }
    if (orderPayload.id) {
      const existingById = this.state.orders.find((o) => o.id === orderPayload.id);
      if (existingById) {
        this.state.processedIdempotencyKeys[idempotencyKey] = {
          entityId: existingById.id,
          processedAt: new Date().toISOString(),
        };
        this.saveState();
        return { order: existingById, duplicate: true, stockMovements: [] };
      }
    }

    const now = new Date().toISOString();
    const orderId = orderPayload.id || `ord-${crypto.randomUUID()}`;
    const items = (orderPayload.items || []).map((item) => {
      const prod = this.state.products.find((p) => p.id === item.productId);
      const unitPrice = round2(item.unitPrice ?? prod?.price ?? 0);
      const costPrice = round2(item.costPrice ?? prod?.costPrice ?? 0);
      const qty = Number(item.quantity || 1);
      const modDelta = (item.selectedModifiers || []).reduce((acc, m) => acc + (m.priceDelta || 0), 0);
      const itemTotal = round2(item.itemTotal ?? (unitPrice + modDelta) * qty);
      return {
        ...item,
        id: item.id || `oi-${crypto.randomUUID()}`,
        unitPrice,
        costPrice,
        quantity: qty,
        itemTotal,
        kitchenStation: item.kitchenStation || prod?.kitchenStation || 'GRILL_STATION',
      };
    });

    const computedSubtotal = round2(items.reduce((s, i) => s + i.itemTotal, 0));
    const subtotal = round2(orderPayload.subtotal ?? computedSubtotal);
    const discountAmount = round2(orderPayload.discountAmount ?? 0);
    const deliveryFee = round2(orderPayload.deliveryFee ?? 0);
    const taxAmount = round2(orderPayload.taxAmount ?? 0);
    const serviceChargeAmount = round2(orderPayload.serviceChargeAmount ?? 0);
    const total = round2(
      orderPayload.total ?? Math.max(0, subtotal - discountAmount + deliveryFee + taxAmount + serviceChargeAmount)
    );

    const payments = (orderPayload.payments || []).map((p) => ({
      id: p.id || `pay-${crypto.randomUUID()}`,
      orderId,
      method: p.method || 'cash',
      amount: round2(p.amount),
      reference: p.reference,
      createdAt: p.createdAt || now,
    }));

    const paidAmount = round2(
      orderPayload.paidAmount ?? payments.reduce((s, p) => s + p.amount, 0)
    );

    const newOrder: CloudOrder = {
      id: orderId,
      idempotencyKey,
      operationId: orderPayload.operationId,
      orderNumber:
        orderPayload.orderNumber ||
        `#${String(this.state.orders.length + 1001).padStart(4, '0')}`,
      type: orderPayload.type || 'dine_in',
      branchId: orderPayload.branchId || 'branch-1',
      branchName: orderPayload.branchName || 'الفرع الرئيسي',
      cashierId: orderPayload.cashierId || actor.userId,
      cashierName: orderPayload.cashierName || actor.userName,
      tableId: orderPayload.tableId,
      tableNumber: orderPayload.tableNumber,
      customerId: orderPayload.customerId,
      customerName: orderPayload.customerName,
      customerPhone: orderPayload.customerPhone,
      deliveryAddress: orderPayload.deliveryAddress,
      deliveryFee,
      items,
      subtotal,
      discountType: orderPayload.discountType,
      discountValue: orderPayload.discountValue,
      discountAmount,
      taxPercent: orderPayload.taxPercent ?? 0,
      taxAmount,
      serviceChargePercent: orderPayload.serviceChargePercent ?? 0,
      serviceChargeAmount,
      total,
      payments,
      paidAmount,
      changeAmount: round2(orderPayload.changeAmount ?? Math.max(0, paidAmount - total)),
      status: orderPayload.status || 'confirmed',
      paymentStatus:
        orderPayload.paymentStatus || (paidAmount >= total && total > 0 ? 'paid' : paidAmount > 0 ? 'partially_paid' : 'unpaid'),
      printStatus: orderPayload.printStatus || 'pending',
      kitchenPrintStatus: orderPayload.kitchenPrintStatus || 'pending',
      syncStatus: 'cloud_confirmed',
      sourceDeviceId: actor.deviceId || orderPayload.sourceDeviceId,
      notes: orderPayload.notes,
      createdAt: orderPayload.createdAt || now,
      updatedAt: now,
      completedAt: orderPayload.completedAt,
      syncedAt: now,
    };

    // Deduct recipe ingredients once (atomic with idempotency key)
    const createdMovements: StockMovementRecord[] = [];
    for (const item of newOrder.items) {
      const components =
        item.itemType === 'offer' && Array.isArray(item.offerComponents) && item.offerComponents.length > 0
          ? item.offerComponents.map((c) => ({ productId: c.productId, quantity: c.quantity * item.quantity }))
          : [{ productId: item.productId, quantity: item.quantity }];

      for (const comp of components) {
        const recipe = this.state.recipes.find((r) => r.productId === comp.productId);
        if (!recipe) continue;

        for (const rItem of recipe.items) {
          const ing = this.state.ingredients.find((i) => i.id === rItem.ingredientId);
          if (!ing) continue;
          const deductQty = round2(rItem.quantity * comp.quantity);
          if (deductQty <= 0) continue;

          const prevStock = ing.currentStock;
          const nextStock = round2(prevStock - deductQty);
          ing.currentStock = nextStock;
          ing.updatedAt = now;

          const mv: StockMovementRecord = {
            id: `sm-${crypto.randomUUID()}`,
            ingredientId: ing.id,
            ingredientName: ing.name,
            branchId: newOrder.branchId,
            movementType: 'sale_deduction',
            quantityDelta: -deductQty,
            previousStock: prevStock,
            newStock: nextStock,
            unitCost: ing.costPerUnit,
            totalCost: round2(deductQty * ing.costPerUnit),
            referenceType: 'order',
            referenceId: newOrder.id,
            idempotencyKey,
            performedBy: actor.userName,
            notes: `خصم تلقائي للطلب ${newOrder.orderNumber}`,
            createdAt: now,
          };
          this.state.stockMovements.unshift(mv);
          createdMovements.push(mv);

          if (nextStock <= 0) {
            this.createNotification({
              type: 'out_of_stock',
              severity: 'critical',
              titleAr: `نفاد خامة: ${ing.name}`,
              titleEn: `Out of stock: ${ing.name}`,
              messageAr: `وصل مخزون ${ing.name} إلى ${nextStock} ${ing.unit}`,
              messageEn: `${ing.name} stock reached ${nextStock} ${ing.unit}`,
              branchId: newOrder.branchId,
              referenceId: ing.id,
            });
          } else if (nextStock <= ing.minStock) {
            this.createNotification({
              type: 'low_stock',
              severity: 'warning',
              titleAr: `انخفاض مخزون: ${ing.name}`,
              titleEn: `Low stock: ${ing.name}`,
              messageAr: `المتبقي من ${ing.name}: ${nextStock} ${ing.unit} (الحد الأدنى ${ing.minStock})`,
              messageEn: `${ing.name} remaining: ${nextStock} ${ing.unit}`,
              branchId: newOrder.branchId,
              referenceId: ing.id,
            });
          }
        }
      }
    }

    // Increment offer redemption count if applicable
    for (const item of newOrder.items) {
      if (item.itemType === 'offer' && item.offerId) {
        const offer = this.state.offers.find((o) => o.id === item.offerId);
        if (offer) {
          offer.currentRedemptions = (offer.currentRedemptions || 0) + item.quantity;
          offer.updatedAt = now;
        }
      }
    }

    this.state.orders.unshift(newOrder);
    this.state.orderStatusHistory.unshift({
      id: `osh-${crypto.randomUUID()}`,
      orderId: newOrder.id,
      previousStatus: null,
      newStatus: newOrder.status,
      changedByUserId: actor.userId,
      changedByName: actor.userName,
      createdAt: now,
    });

    this.state.processedIdempotencyKeys[idempotencyKey] = {
      entityId: newOrder.id,
      processedAt: now,
    };

    // Notify on new order
    this.createNotification({
      type: 'new_order',
      severity: 'info',
      titleAr: `طلب جديد ${newOrder.orderNumber}`,
      titleEn: `New Order ${newOrder.orderNumber}`,
      messageAr: `بقيمة ${newOrder.total.toFixed(2)} ${this.state.settings.currency} (${newOrder.cashierName})`,
      messageEn: `Total ${newOrder.total.toFixed(2)} EGP by ${newOrder.cashierName}`,
      branchId: newOrder.branchId,
      referenceId: newOrder.id,
    });

    this.saveState();
    realtimeHub.broadcast('order:created', newOrder);

    return { order: newOrder, duplicate: false, stockMovements: createdMovements };
  }

  public updateOrderStatus(
    orderId: string,
    newStatus: CloudOrder['status'],
    actor: { userId: string; userName: string; role: string },
    reason?: string
  ): CloudOrder | null {
    const order = this.state.orders.find((o) => o.id === orderId);
    if (!order) return null;

    const prevStatus = order.status;
    if (prevStatus === newStatus) return order;

    const now = new Date().toISOString();
    order.status = newStatus;
    order.updatedAt = now;
    if (newStatus === 'completed') {
      order.completedAt = now;
    }

    this.state.orderStatusHistory.unshift({
      id: `osh-${crypto.randomUUID()}`,
      orderId: order.id,
      previousStatus: prevStatus,
      newStatus,
      changedByUserId: actor.userId,
      changedByName: actor.userName,
      reason,
      createdAt: now,
    });

    this.logAudit({
      userId: actor.userId,
      userName: actor.userName,
      role: actor.role,
      action: `تحديث حالة الطلب ${order.orderNumber} إلى ${newStatus}`,
      category: 'order',
      details: reason || `${prevStatus} -> ${newStatus}`,
    });

    this.saveState();
    realtimeHub.broadcast(
      newStatus === 'cancelled'
        ? 'order:cancelled'
        : newStatus === 'refunded'
        ? 'order:refunded'
        : 'order:updated',
      order
    );
    return order;
  }

  // --- Financial Accuracy Calculator (Phase 13) ---
  public computeFinancialMetrics(options: {
    startDate?: string;
    endDate?: string;
    branchId?: string;
    periodLabel?: string;
  }): FinancialSummary {
    const startMs = options.startDate ? new Date(options.startDate).getTime() : 0;
    const endMs = options.endDate ? new Date(options.endDate).getTime() : Date.now() + 86400000;

    const ordersInRange = this.state.orders.filter((o) => {
      if (options.branchId && o.branchId !== options.branchId) return false;
      const t = new Date(o.createdAt).getTime();
      return t >= startMs && t <= endMs;
    });

    const expensesInRange = this.state.expenses.filter((e) => {
      if (options.branchId && e.branchId !== options.branchId) return false;
      const t = new Date(e.createdAt).getTime();
      return t >= startMs && t <= endMs;
    });

    const validOrders = ordersInRange.filter((o) => o.status !== 'cancelled' && o.status !== 'refunded');
    const cancelledOrders = ordersInRange.filter((o) => o.status === 'cancelled');
    const refundedOrders = ordersInRange.filter((o) => o.status === 'refunded');
    const completedOrders = validOrders.filter((o) => o.status === 'completed');
    const activeOrders = validOrders.filter((o) => o.status !== 'completed');

    let grossSales = 0;
    let discountsTotal = 0;
    let netSales = 0;
    let cashCollected = 0;
    let electronicCollected = 0;
    let cogsTotal = 0;
    let missingCostItemsCount = 0;

    const salesByOrderType: Record<string, { count: number; total: number }> = {
      dine_in: { count: 0, total: 0 },
      takeaway: { count: 0, total: 0 },
      delivery: { count: 0, total: 0 },
      pickup: { count: 0, total: 0 },
    };

    const salesByPaymentMethod: Record<string, number> = {
      cash: 0,
      card: 0,
      instapay: 0,
      bank_transfer: 0,
      other: 0,
    };

    for (const order of validOrders) {
      grossSales += (order.subtotal || 0) + (order.deliveryFee || 0);
      discountsTotal += order.discountAmount || 0;
      netSales += order.total || 0;

      if (!salesByOrderType[order.type]) {
        salesByOrderType[order.type] = { count: 0, total: 0 };
      }
      salesByOrderType[order.type].count += 1;
      salesByOrderType[order.type].total = round2(salesByOrderType[order.type].total + order.total);

      if (order.payments && order.payments.length > 0) {
        const netRatio = order.paidAmount > order.total && order.total > 0 ? order.total / order.paidAmount : 1;
        for (const p of order.payments) {
          const collected = round2(p.amount * netRatio);
          salesByPaymentMethod[p.method] = round2((salesByPaymentMethod[p.method] || 0) + collected);
          if (p.method === 'cash') {
            cashCollected += collected;
          } else {
            electronicCollected += collected;
          }
        }
      } else if (order.paymentStatus === 'paid') {
        cashCollected += order.total;
        salesByPaymentMethod.cash = round2(salesByPaymentMethod.cash + order.total);
      }

      for (const item of order.items || []) {
        const recipe = this.state.recipes.find((r) => r.productId === item.productId);
        let itemUnitCost = item.costPrice || 0;
        if (recipe && recipe.items.length > 0) {
          itemUnitCost = recipe.items.reduce((sum, rItem) => {
            const ing = this.state.ingredients.find((i) => i.id === rItem.ingredientId);
            return sum + (ing ? ing.costPerUnit * rItem.quantity : 0);
          }, 0);
        }
        if (itemUnitCost <= 0) {
          missingCostItemsCount += 1;
        }
        cogsTotal += itemUnitCost * item.quantity;
      }
    }

    const refundsTotal = round2(refundedOrders.reduce((s, o) => s + (o.total || 0), 0));
    const expensesTotal = round2(expensesInRange.reduce((s, e) => s + (e.amount || 0), 0));

    grossSales = round2(grossSales);
    discountsTotal = round2(discountsTotal);
    netSales = round2(netSales);
    cashCollected = round2(cashCollected);
    electronicCollected = round2(electronicCollected);
    cogsTotal = round2(cogsTotal);
    const grossProfit = round2(netSales - cogsTotal);
    const estimatedNetProfit = round2(grossProfit - expensesTotal);
    const averageOrderValue = validOrders.length > 0 ? round2(netSales / validOrders.length) : 0;

    const hasIncompleteCostData = missingCostItemsCount > 0 || (validOrders.length > 0 && cogsTotal === 0);
    const missingCostWarning = hasIncompleteCostData
      ? `تنبيه الدقة المالية: توجد ${missingCostItemsCount} بنود بدون تكلفة خامات/وصفات مسجلة؛ صافي الربح المعروض هو قيمة تقديرية لحين استكمال تكاليف الوصفات والمصروفات.`
      : null;

    return {
      periodLabel: options.periodLabel || 'Custom Period',
      startDate: options.startDate || new Date(startMs).toISOString(),
      endDate: options.endDate || new Date(endMs).toISOString(),
      ordersCount: ordersInRange.length,
      completedOrdersCount: completedOrders.length,
      activeOrdersCount: activeOrders.length,
      cancelledOrdersCount: cancelledOrders.length,
      refundedOrdersCount: refundedOrders.length,
      grossSales,
      discountsTotal,
      netSales,
      cashCollected,
      electronicCollected,
      refundsTotal,
      expensesTotal,
      cogsTotal,
      grossProfit,
      estimatedNetProfit,
      averageOrderValue,
      hasIncompleteCostData,
      missingCostItemsCount,
      missingCostWarning,
      salesByOrderType,
      salesByPaymentMethod,
    };
  }

  public adjustInventory(params: {
    ingredientId: string;
    quantityDelta: number;
    movementType: 'adjustment' | 'wastage' | 'purchase_in';
    actorName: string;
    notes?: string;
    branchId?: string;
  }): { ingredient: CloudIngredient; movement: StockMovementRecord } | null {
    const ing = this.state.ingredients.find((i) => i.id === params.ingredientId);
    if (!ing) return null;

    const now = new Date().toISOString();
    const prevStock = ing.currentStock;
    const nextStock = round2(prevStock + params.quantityDelta);
    ing.currentStock = nextStock;
    ing.updatedAt = now;

    const movement: StockMovementRecord = {
      id: `sm-${crypto.randomUUID()}`,
      ingredientId: ing.id,
      ingredientName: ing.name,
      branchId: params.branchId || 'branch-1',
      movementType: params.movementType,
      quantityDelta: round2(params.quantityDelta),
      previousStock: prevStock,
      newStock: nextStock,
      unitCost: ing.costPerUnit,
      totalCost: round2(Math.abs(params.quantityDelta) * ing.costPerUnit),
      referenceType: 'manual',
      referenceId: `adj-${Date.now()}`,
      performedBy: params.actorName,
      notes: params.notes,
      createdAt: now,
    };

    this.state.stockMovements.unshift(movement);
    this.saveState();
    realtimeHub.broadcast('inventory:updated', { ingredient: ing, movement });
    return { ingredient: ing, movement };
  }

  public persist(): void {
    this.saveState();
  }
}

export const centralDb = CentralCloudDatabase.getInstance();
