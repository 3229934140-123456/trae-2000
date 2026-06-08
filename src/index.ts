import { TransactionManager } from './modules/TransactionManager';
import { BudgetManager } from './modules/BudgetManager';
import { AccountManager } from './modules/AccountManager';
import { ReminderManager } from './modules/ReminderManager';
import { StatisticsCalculator } from './modules/StatisticsCalculator';
import {
  SDKConfig,
  SDKData,
  Category,
  Transaction,
  TransactionFilter,
  TransactionType,
  AccountType,
  Account,
  Budget,
  Reminder,
  PageSummary,
  MonthlyBalance,
  TrendPoint,
  CategoryStat,
  AssetChangePoint,
  BudgetStatus,
  ReminderAlert,
  ReminderFrequency,
} from './types';
import {
  TrendOptions,
  CategoryStatsOptions,
  AssetChangeOptions,
} from './modules/StatisticsCalculator';
import {
  TransactionCreateInput,
  TransactionUpdateInput,
  DuplicateMergeOptions,
  MergeResult,
} from './modules/TransactionManager';
import {
  BudgetCreateInput,
  BudgetUpdateInput,
} from './modules/BudgetManager';
import {
  AccountCreateInput,
  AccountUpdateInput,
  BalanceSummary,
} from './modules/AccountManager';
import {
  ReminderCreateInput,
  ReminderUpdateInput,
} from './modules/ReminderManager';
import { generateId } from './utils';

const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_food', name: '餐饮', type: TransactionType.EXPENSE, icon: '🍔', sortOrder: 1 },
  { id: 'cat_transport', name: '交通', type: TransactionType.EXPENSE, icon: '🚗', sortOrder: 2 },
  { id: 'cat_shopping', name: '购物', type: TransactionType.EXPENSE, icon: '🛒', sortOrder: 3 },
  { id: 'cat_entertainment', name: '娱乐', type: TransactionType.EXPENSE, icon: '🎮', sortOrder: 4 },
  { id: 'cat_medical', name: '医疗', type: TransactionType.EXPENSE, icon: '💊', sortOrder: 5 },
  { id: 'cat_education', name: '教育', type: TransactionType.EXPENSE, icon: '📚', sortOrder: 6 },
  { id: 'cat_housing', name: '住房', type: TransactionType.EXPENSE, icon: '🏠', sortOrder: 7 },
  { id: 'cat_utility', name: '水电燃气', type: TransactionType.EXPENSE, icon: '💡', sortOrder: 8 },
  { id: 'cat_other_expense', name: '其他支出', type: TransactionType.EXPENSE, icon: '📦', sortOrder: 99 },
  { id: 'cat_salary', name: '工资', type: TransactionType.INCOME, icon: '💰', sortOrder: 1 },
  { id: 'cat_bonus', name: '奖金', type: TransactionType.INCOME, icon: '🎁', sortOrder: 2 },
  { id: 'cat_investment', name: '投资收益', type: TransactionType.INCOME, icon: '📈', sortOrder: 3 },
  { id: 'cat_parttime', name: '兼职', type: TransactionType.INCOME, icon: '💼', sortOrder: 4 },
  { id: 'cat_other_income', name: '其他收入', type: TransactionType.INCOME, icon: '💵', sortOrder: 99 },
];

export class FinanceSDK {
  private config: SDKConfig;
  private categories: Category[] = [];

  public transactionManager: TransactionManager;
  public budgetManager: BudgetManager;
  public accountManager: AccountManager;
  public reminderManager: ReminderManager;
  public statistics: StatisticsCalculator;

  constructor(config: SDKConfig = {}) {
    this.config = {
      currency: config.currency ?? 'CNY',
      timezone: config.timezone ?? 'Asia/Shanghai',
      storageKey: config.storageKey ?? 'finance_sdk_data',
    };

    this.transactionManager = new TransactionManager();
    this.budgetManager = new BudgetManager();
    this.accountManager = new AccountManager();
    this.reminderManager = new ReminderManager();
    this.statistics = new StatisticsCalculator();

    this.initializeDefaultCategories();
    this.syncDependencies();
  }

  private initializeDefaultCategories(): void {
    this.categories = [...DEFAULT_CATEGORIES];
  }

  private syncDependencies(): void {
    const transactions = this.transactionManager.getAll();
    const categories = this.categories;
    const accounts = this.accountManager.getAll();

    this.transactionManager.setDependencies(categories, accounts);
    this.budgetManager.setDependencies(categories, transactions);
    this.accountManager.setTransactions(transactions);
    this.reminderManager.setDependencies(categories, accounts);
    this.statistics.setDependencies(transactions, categories, accounts);
  }

  private afterDataChange(): void {
    this.syncDependencies();
  }

  getConfig(): SDKConfig {
    return { ...this.config };
  }

  exportData(): SDKData {
    return {
      transactions: this.transactionManager.toJSON(),
      categories: [...this.categories],
      accounts: this.accountManager.toJSON(),
      budgets: this.budgetManager.toJSON(),
      reminders: this.reminderManager.toJSON(),
    };
  }

  importData(data: SDKData): void {
    this.transactionManager = new TransactionManager(data.transactions, data.categories, data.accounts);
    this.budgetManager = new BudgetManager(data.budgets, data.categories, data.transactions);
    this.accountManager = new AccountManager(data.accounts, data.transactions);
    this.reminderManager = new ReminderManager(data.reminders, data.categories, data.accounts);
    this.categories = data.categories.length > 0 ? data.categories : [...DEFAULT_CATEGORIES];
    this.statistics = new StatisticsCalculator(data.transactions, this.categories, data.accounts);
    this.syncDependencies();
  }

  reset(): void {
    this.transactionManager = new TransactionManager();
    this.budgetManager = new BudgetManager();
    this.accountManager = new AccountManager();
    this.reminderManager = new ReminderManager();
    this.statistics = new StatisticsCalculator();
    this.initializeDefaultCategories();
    this.syncDependencies();
  }

  getCategories(): Category[] {
    return [...this.categories].sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  }

  getCategoriesByType(type: TransactionType): Category[] {
    return this.categories
      .filter(c => c.type === type)
      .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  }

  addCategory(category: Omit<Category, 'id'>): Category {
    const newCategory: Category = {
      ...category,
      id: generateId(),
    };
    this.categories.push(newCategory);
    this.afterDataChange();
    return newCategory;
  }

  updateCategory(id: string, updates: Partial<Omit<Category, 'id'>>): Category {
    const index = this.categories.findIndex(c => c.id === id);
    if (index === -1) {
      throw new Error(`Category not found: ${id}`);
    }
    this.categories[index] = { ...this.categories[index], ...updates, id };
    this.afterDataChange();
    return this.categories[index];
  }

  deleteCategory(id: string): boolean {
    const index = this.categories.findIndex(c => c.id === id);
    if (index === -1) return false;

    const hasTransactions = this.transactionManager
      .getAll()
      .some(t => t.categoryId === id);
    if (hasTransactions) {
      throw new Error('Cannot delete category with existing transactions');
    }

    const hasBudgets = this.budgetManager
      .getAll()
      .some(b => b.categoryId === id);
    if (hasBudgets) {
      throw new Error('Cannot delete category with existing budgets');
    }

    this.categories.splice(index, 1);
    this.afterDataChange();
    return true;
  }

  addTransaction(input: TransactionCreateInput): Transaction {
    const tx = this.transactionManager.create(input);
    this.afterDataChange();
    return tx;
  }

  updateTransaction(input: TransactionUpdateInput): Transaction {
    const tx = this.transactionManager.update(input);
    this.afterDataChange();
    return tx;
  }

  deleteTransaction(id: string): boolean {
    const result = this.transactionManager.delete(id);
    if (result) this.afterDataChange();
    return result;
  }

  getTransactionById(id: string): Transaction | undefined {
    return this.transactionManager.getById(id);
  }

  getTransactions(filter?: TransactionFilter): Transaction[] {
    return filter ? this.transactionManager.filter(filter) : this.transactionManager.getAll();
  }

  getTransactionsByMonth(year: number, month: number): Transaction[] {
    return this.transactionManager.getByMonth(year, month);
  }

  reconcileTransaction(id: string): Transaction {
    const tx = this.transactionManager.reconcile(id);
    this.afterDataChange();
    return tx;
  }

  addTransactionTags(id: string, tags: string[]): Transaction {
    const tx = this.transactionManager.addTags(id, tags);
    this.afterDataChange();
    return tx;
  }

  removeTransactionTags(id: string, tags: string[]): Transaction {
    const tx = this.transactionManager.removeTags(id, tags);
    this.afterDataChange();
    return tx;
  }

  findDuplicateTransactions(options?: DuplicateMergeOptions): Transaction[][] {
    return this.transactionManager.findDuplicates(options);
  }

  mergeDuplicateTransactions(
    duplicateIds: string[],
    options?: DuplicateMergeOptions
  ): MergeResult {
    const result = this.transactionManager.mergeDuplicates(duplicateIds, options);
    if (result.mergedCount > 0) this.afterDataChange();
    return result;
  }

  addAccount(input: AccountCreateInput): Account {
    const account = this.accountManager.create(input);
    this.afterDataChange();
    return account;
  }

  updateAccount(input: AccountUpdateInput): Account {
    const account = this.accountManager.update(input);
    this.afterDataChange();
    return account;
  }

  deleteAccount(id: string): boolean {
    const result = this.accountManager.delete(id);
    if (result) this.afterDataChange();
    return result;
  }

  getAccountById(id: string): Account | undefined {
    return this.accountManager.getById(id);
  }

  getAccounts(): Account[] {
    return this.accountManager.getAll();
  }

  getAccountsByType(type: AccountType): Account[] {
    return this.accountManager.getByType(type);
  }

  getDefaultAccount(): Account | undefined {
    return this.accountManager.getDefault();
  }

  getAccountBalance(accountId: string): number {
    return this.accountManager.calculateBalance(accountId);
  }

  recalculateAccountBalances(): Account[] {
    const accounts = this.accountManager.recalculateAllBalances();
    this.afterDataChange();
    return accounts;
  }

  setDefaultAccount(id: string): Account {
    const account = this.accountManager.setDefault(id);
    this.afterDataChange();
    return account;
  }

  getBalanceSummary(): BalanceSummary {
    return this.accountManager.getBalanceSummary();
  }

  addBudget(input: BudgetCreateInput): Budget {
    const budget = this.budgetManager.create(input);
    this.afterDataChange();
    return budget;
  }

  updateBudget(input: BudgetUpdateInput): Budget {
    const budget = this.budgetManager.update(input);
    this.afterDataChange();
    return budget;
  }

  deleteBudget(id: string): boolean {
    const result = this.budgetManager.delete(id);
    if (result) this.afterDataChange();
    return result;
  }

  getBudgetById(id: string): Budget | undefined {
    return this.budgetManager.getById(id);
  }

  getBudgets(): Budget[] {
    return this.budgetManager.getAll();
  }

  getBudgetsByCategoryId(categoryId: string): Budget[] {
    return this.budgetManager.getByCategoryId(categoryId);
  }

  getBudgetStatus(budgetId: string, referenceTime?: number): BudgetStatus {
    return this.budgetManager.getBudgetStatus(budgetId, referenceTime);
  }

  getAllBudgetStatuses(referenceTime?: number): BudgetStatus[] {
    return this.budgetManager.getAllBudgetStatuses(referenceTime);
  }

  getOverBudget(referenceTime?: number): BudgetStatus[] {
    return this.budgetManager.getOverBudget(referenceTime);
  }

  getNearBudgetThreshold(referenceTime?: number): BudgetStatus[] {
    return this.budgetManager.getNearThreshold(referenceTime);
  }

  checkCategoryBudget(categoryId: string, referenceTime?: number): BudgetStatus | null {
    return this.budgetManager.checkCategoryBudget(categoryId, referenceTime);
  }

  wouldExceedBudget(categoryId: string, additionalAmount: number, referenceTime?: number): boolean {
    return this.budgetManager.wouldExceedBudget(categoryId, additionalAmount, referenceTime);
  }

  addReminder(input: ReminderCreateInput): Reminder {
    const reminder = this.reminderManager.create(input);
    this.afterDataChange();
    return reminder;
  }

  updateReminder(input: ReminderUpdateInput): Reminder {
    const reminder = this.reminderManager.update(input);
    this.afterDataChange();
    return reminder;
  }

  deleteReminder(id: string): boolean {
    const result = this.reminderManager.delete(id);
    if (result) this.afterDataChange();
    return result;
  }

  getReminderById(id: string): Reminder | undefined {
    return this.reminderManager.getById(id);
  }

  getReminders(): Reminder[] {
    return this.reminderManager.getAll();
  }

  getEnabledReminders(): Reminder[] {
    return this.reminderManager.getEnabled();
  }

  enableReminder(id: string): Reminder {
    const reminder = this.reminderManager.enable(id);
    this.afterDataChange();
    return reminder;
  }

  disableReminder(id: string): Reminder {
    const reminder = this.reminderManager.disable(id);
    this.afterDataChange();
    return reminder;
  }

  markReminderPaid(id: string): Reminder {
    const reminder = this.reminderManager.markAsPaid(id);
    this.afterDataChange();
    return reminder;
  }

  getUpcomingReminderAlerts(referenceTime?: number, daysAhead?: number): ReminderAlert[] {
    return this.reminderManager.getUpcomingAlerts(referenceTime, daysAhead);
  }

  getOverdueReminders(referenceTime?: number): ReminderAlert[] {
    return this.reminderManager.getOverdue(referenceTime);
  }

  getTodayReminders(referenceTime?: number): ReminderAlert[] {
    return this.reminderManager.getDueToday(referenceTime);
  }

  getWeeklyReminders(referenceTime?: number): ReminderAlert[] {
    return this.reminderManager.getDueThisWeek(referenceTime);
  }

  getMonthlyReminders(referenceTime?: number): ReminderAlert[] {
    return this.reminderManager.getDueThisMonth(referenceTime);
  }

  getPageSummary(filter?: TransactionFilter): PageSummary {
    return this.statistics.calculatePageSummary(filter);
  }

  getMonthlyBalance(year: number, accountIds?: string[]): MonthlyBalance {
    return this.statistics.calculateMonthlyBalance(year, accountIds);
  }

  getMonthlyBalances(year: number, accountIds?: string[]): MonthlyBalance[] {
    return this.statistics.calculateMonthlyBalances(year, accountIds);
  }

  getTrend(options?: TrendOptions): TrendPoint[] {
    return this.statistics.calculateTrend(options);
  }

  getCategoryStats(options?: CategoryStatsOptions): CategoryStat[] {
    return this.statistics.calculateCategoryStats(options);
  }

  getAssetChanges(options?: AssetChangeOptions): AssetChangePoint[] {
    return this.statistics.calculateAssetChanges(options);
  }
}

export {
  TransactionType,
  AccountType,
  ReminderFrequency,
};

export type {
  Category,
  Account,
  Transaction,
  Budget,
  Reminder,
  TransactionFilter,
  PageSummary,
  MonthlyBalance,
  TrendPoint,
  CategoryStat,
  AssetChangePoint,
  BudgetStatus,
  ReminderAlert,
  SDKConfig,
  SDKData,
  TransactionCreateInput,
  TransactionUpdateInput,
  DuplicateMergeOptions,
  MergeResult,
  BudgetCreateInput,
  BudgetUpdateInput,
  AccountCreateInput,
  AccountUpdateInput,
  BalanceSummary,
  ReminderCreateInput,
  ReminderUpdateInput,
  TrendOptions,
  CategoryStatsOptions,
  AssetChangeOptions,
};

export default FinanceSDK;
