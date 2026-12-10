export type SystemRole = 'super_admin' | 'owner' | 'admin' | 'manager' | 'cashier' | 'kitchen';

export interface CloudUser {
  id: string;
  name: string;
  username: string;
  email?: string;
  phone?: string;
  role: SystemRole;
  branchId: string;
  passwordHash: string;
  pinHash?: string;
  permissions: string[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DeviceRecord {
  id: string;
  deviceId: string;
  deviceName: string;
  deviceType: 'desktop_pos' | 'android_owner' | 'admin_web' | 'printer_bridge';
  branchId: string;
  appVersion?: string;
  fcmToken?: string;
  status: 'online' | 'offline';
  lastSeenAt: string;
  lastSyncAt?: string;
  pendingOutboxCount: number;
  createdAt: string;
}

export interface DeviceSession {
  id: string;
  userId: string;
  deviceId: string;
  refreshTokenHash: string;
  expiresAt: string;
  revoked: boolean;
  ipAddress?: string;
  userAgent?: string;
  createdAt: string;
}

export interface CloudBranch {
  id: string;
  name: string;
  nameEn?: string;
  address: string;
  phone: string;
  isMain: boolean;
  active: boolean;
  createdAt: string;
}

export interface CloudCategory {
  id: string;
  nameAr: string;
  nameEn: string;
  icon: string;
  color?: string;
  sortOrder: number;
  active: boolean;
}

export interface CloudProductVariant {
  id: string;
  productId: string;
  nameAr: string;
  nameEn?: string;
  priceDelta: number;
  sku?: string;
}

export interface CloudProduct {
  id: string;
  nameAr: string;
  nameEn: string;
  sku: string;
  categoryId: string;
  price: number;
  costPrice: number;
  image?: string;
  description?: string;
  available: boolean;
  prepTimeMinutes: number;
  kitchenStation: string;
  trackInventory: boolean;
  isActive: boolean;
  variants?: CloudProductVariant[];
  updatedAt: string;
}

export interface CloudIngredient {
  id: string;
  name: string;
  nameEn?: string;
  sku?: string;
  unit: string;
  currentStock: number;
  minStock: number;
  maxStock?: number;
  costPerUnit: number;
  supplierId?: string;
  status: 'active' | 'inactive' | 'archived';
  updatedAt: string;
}

export interface CloudRecipeItem {
  ingredientId: string;
  ingredientName?: string;
  quantity: number;
  unit?: string;
}

export interface CloudRecipe {
  id: string;
  productId: string;
  productName?: string;
  items: CloudRecipeItem[];
  totalCost: number;
  updatedAt: string;
}

export interface StockMovementRecord {
  id: string;
  ingredientId: string;
  ingredientName: string;
  branchId: string;
  movementType: 'sale_deduction' | 'purchase_in' | 'wastage' | 'adjustment' | 'cancel_restock';
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  unitCost: number;
  totalCost: number;
  referenceType: 'order' | 'purchase' | 'manual';
  referenceId: string;
  idempotencyKey?: string;
  performedBy: string;
  notes?: string;
  createdAt: string;
}

export interface CloudSupplier {
  id: string;
  name: string;
  phone: string;
  company?: string;
  address?: string;
  category: string;
  balance: number;
  createdAt: string;
}

export interface CloudPurchase {
  id: string;
  orderNumber: string;
  supplierId: string;
  supplierName: string;
  branchId: string;
  items: Array<{
    ingredientId: string;
    ingredientName: string;
    quantity: number;
    unitCost: number;
    total: number;
  }>;
  total: number;
  paidAmount: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  notes?: string;
  createdBy: string;
  createdAt: string;
}

export interface CloudOfferItem {
  productId: string;
  productNameAr: string;
  productNameEn?: string;
  unitPrice: number;
  costPrice?: number;
  quantity: number;
}

export interface CloudOffer {
  id: string;
  nameAr: string;
  nameEn?: string;
  description?: string;
  imageUrl?: string;
  components: CloudOfferItem[];
  originalPrice: number;
  offerPrice: number;
  savingsAmount: number;
  savingsPercent: number;
  status: 'active' | 'paused' | 'expired';
  sortOrder: number;
  startDate?: string;
  endDate?: string;
  maxTotalRedemptions?: number;
  currentRedemptions: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrderStatusHistoryEntry {
  id: string;
  orderId: string;
  previousStatus: string | null;
  newStatus: string;
  changedByUserId: string;
  changedByName: string;
  reason?: string;
  createdAt: string;
}

export interface CloudOrderItem {
  id: string;
  itemType?: 'product' | 'offer';
  offerId?: string;
  productId: string;
  productNameAr: string;
  productNameEn?: string;
  unitPrice: number;
  costPrice: number;
  quantity: number;
  itemTotal: number;
  notes?: string;
  kitchenStation: string;
  selectedModifiers?: Array<{
    groupId: string;
    groupNameAr: string;
    optionId: string;
    nameAr: string;
    priceDelta: number;
  }>;
  offerComponents?: CloudOfferItem[];
}

export interface CloudPayment {
  id: string;
  orderId: string;
  method: 'cash' | 'card' | 'instapay' | 'bank_transfer' | 'other';
  amount: number;
  reference?: string;
  createdAt: string;
}

export interface CloudOrder {
  id: string;
  idempotencyKey: string;
  operationId?: string;
  orderNumber: string;
  type: 'dine_in' | 'takeaway' | 'delivery' | 'pickup';
  branchId: string;
  branchName: string;
  cashierId: string;
  cashierName: string;
  tableId?: string;
  tableNumber?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  deliveryFee: number;
  items: CloudOrderItem[];
  subtotal: number;
  discountType?: 'percent' | 'fixed';
  discountValue?: number;
  discountAmount: number;
  taxPercent: number;
  taxAmount: number;
  serviceChargePercent: number;
  serviceChargeAmount: number;
  total: number;
  payments: CloudPayment[];
  paidAmount: number;
  changeAmount: number;
  status: 'new' | 'confirmed' | 'preparing' | 'ready' | 'completed' | 'cancelled' | 'refunded';
  paymentStatus: 'unpaid' | 'partially_paid' | 'paid' | 'refunded';
  printStatus: 'pending' | 'printed' | 'failed';
  kitchenPrintStatus: 'pending' | 'printed' | 'failed';
  syncStatus: 'cloud_confirmed';
  sourceDeviceId?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  syncedAt: string;
}

export interface CloudTable {
  id: string;
  number: string;
  branchId: string;
  capacity: number;
  section: string;
  status: 'available' | 'occupied' | 'reserved' | 'cleaning';
  currentOrderId?: string;
}

export interface CloudCustomer {
  id: string;
  name: string;
  phone: string;
  address?: string;
  area?: string;
  notes?: string;
  ordersCount: number;
  totalSpent: number;
  createdAt: string;
}

export interface CloudExpense {
  id: string;
  idempotencyKey?: string;
  title: string;
  category: string;
  amount: number;
  branchId: string;
  branchName?: string;
  userId: string;
  userName: string;
  paidTo?: string;
  paidFromDrawer: boolean;
  notes?: string;
  createdAt: string;
}

export interface CloudCashSession {
  id: string;
  shiftNumber: string;
  userId: string;
  userName: string;
  branchId: string;
  branchName: string;
  startTime: string;
  endTime?: string;
  startingCash: number;
  cashSales: number;
  cardSales: number;
  otherSales: number;
  totalSales: number;
  ordersCount: number;
  expenses: number;
  expectedCash: number;
  actualCash?: number;
  cashDifference?: number;
  status: 'open' | 'closed';
  notes?: string;
}

export interface CloudNotification {
  id: string;
  type:
    | 'new_order'
    | 'delayed_order'
    | 'low_stock'
    | 'out_of_stock'
    | 'pos_offline'
    | 'pos_online'
    | 'day_closed'
    | 'sync_error'
    | 'financial_alert';
  severity: 'info' | 'warning' | 'critical';
  titleAr: string;
  titleEn: string;
  messageAr: string;
  messageEn: string;
  branchId?: string;
  referenceId?: string;
  read: boolean;
  createdAt: string;
}

export interface CloudPrinterJob {
  id: string;
  orderId: string;
  orderNumber: string;
  target: 'kitchen_80mm' | 'cashier_80mm';
  printerName: string;
  status: 'pending' | 'printed' | 'failed';
  copies: number;
  isReprint: boolean;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
}

export interface CloudPrinterLog {
  id: string;
  jobId: string;
  orderId: string;
  orderNumber: string;
  event: 'queued' | 'printed' | 'failed' | 'reprinted' | 'offline_detected';
  details: string;
  actorName?: string;
  createdAt: string;
}

export interface CloudSyncLog {
  id: string;
  operationId: string;
  idempotencyKey: string;
  deviceId: string;
  entity: string;
  entityId: string;
  action: 'create' | 'update' | 'delete';
  status: 'synced' | 'duplicate_ignored' | 'conflict_resolved' | 'failed';
  message: string;
  createdAt: string;
}

export interface CloudAuditLog {
  id: string;
  userId: string;
  userName: string;
  role: string;
  action: string;
  category: 'auth' | 'order' | 'inventory' | 'settings' | 'shift' | 'expense' | 'sync' | 'printer' | 'system';
  details: string;
  ipAddress?: string;
  timestamp: string;
}

export interface CloudRestaurantSettings {
  name: string;
  englishName: string;
  slogan: string;
  currency: string;
  currencySymbol: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  accentColor: string;
  kitchenPrinterName: string;
  kitchenPrinterIp: string;
  kitchenPrinterPort: number;
  paperWidth: '80mm' | '58mm';
  updatedAt: string;
}

export interface FinancialSummary {
  periodLabel: string;
  startDate: string;
  endDate: string;
  ordersCount: number;
  completedOrdersCount: number;
  activeOrdersCount: number;
  cancelledOrdersCount: number;
  refundedOrdersCount: number;
  grossSales: number;
  discountsTotal: number;
  netSales: number;
  cashCollected: number;
  electronicCollected: number;
  refundsTotal: number;
  expensesTotal: number;
  cogsTotal: number;
  grossProfit: number;
  estimatedNetProfit: number;
  averageOrderValue: number;
  hasIncompleteCostData: boolean;
  missingCostItemsCount: number;
  missingCostWarning: string | null;
  salesByOrderType: Record<string, { count: number; total: number }>;
  salesByPaymentMethod: Record<string, number>;
}
