export enum TransactionType {
  INCOME = 'income',
  EXPENSE = 'expense',
  TRANSFER = 'transfer',
}

export enum AccountType {
  CASH = 'cash',
  BANK = 'bank',
  CREDIT = 'credit',
  INVESTMENT = 'investment',
  WALLET = 'wallet',
  OTHER = 'other',
}

export enum ReminderFrequency {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  YEARLY = 'yearly',
  CUSTOM = 'custom',
}

export interface Category {
  id: string;
  name: string;
  type: TransactionType;
  icon?: string;
  parentId?: string;
  sortOrder?: number;
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  balance: number;
  initialBalance: number;
  currency: string;
  icon?: string;
  color?: string;
  isDefault?: boolean;
  description?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  accountId: string;
  toAccountId?: string;
  timestamp: number;
  description?: string;
  tags: string[];
  isRecurring?: boolean;
  reminderId?: string;
  isReconciled?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Budget {
  id: string;
  categoryId: string;
  amount: number;
  period: 'monthly' | 'weekly' | 'yearly' | 'custom';
  startDate?: number;
  endDate?: number;
  rollover?: boolean;
  alertThreshold?: number;
  createdAt: number;
  updatedAt: number;
}

export interface Reminder {
  id: string;
  name: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  accountId: string;
  frequency: ReminderFrequency;
  startDate: number;
  endDate?: number;
  nextDate: number;
  intervalDays?: number;
  advanceDays?: number;
  isEnabled: boolean;
  description?: string;
  createdAt: number;
  updatedAt: number;
}

export interface TransactionFilter {
  type?: TransactionType;
  categoryId?: string;
  categoryIds?: string[];
  accountId?: string;
  accountIds?: string[];
  tags?: string[];
  tagMatchMode?: 'all' | 'any';
  startTime?: number;
  endTime?: number;
  minAmount?: number;
  maxAmount?: number;
  keyword?: string;
  isRecurring?: boolean;
  isReconciled?: boolean;
}

export interface PageSummary {
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  transactionCount: number;
  topExpenseCategory?: { categoryId: string; categoryName: string; amount: number };
  topIncomeCategory?: { categoryId: string; categoryName: string; amount: number };
}

export interface MonthlyBalance {
  year: number;
  month: number;
  income: number;
  expense: number;
  balance: number;
  transactionCount: number;
}

export interface TrendPoint {
  date: string;
  timestamp: number;
  income: number;
  expense: number;
  balance: number;
}

export interface CategoryStat {
  categoryId: string;
  categoryName: string;
  type: TransactionType;
  amount: number;
  percentage: number;
  transactionCount: number;
  icon?: string;
}

export interface AssetChangePoint {
  date: string;
  timestamp: number;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
}

export interface BudgetStatus {
  budgetId: string;
  categoryId: string;
  categoryName: string;
  budgetAmount: number;
  spentAmount: number;
  remainingAmount: number;
  percentage: number;
  isOverBudget: boolean;
  isNearThreshold: boolean;
  period: string;
  periodStart: number;
  periodEnd: number;
}

export interface ReminderAlert {
  reminderId: string;
  name: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  dueDate: number;
  daysUntilDue: number;
  isOverdue: boolean;
}

export interface SDKConfig {
  currency?: string;
  timezone?: string;
  storageKey?: string;
}

export interface SDKData {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  budgets: Budget[];
  reminders: Reminder[];
}
