import {
  Transaction,
  TransactionType,
  Category,
  Account,
  AccountType,
  TransactionFilter,
  PageSummary,
  MonthlyBalance,
  TrendPoint,
  CategoryStat,
  AssetChangePoint,
} from '../types';
import {
  formatDate,
  getDayStart,
  getDayEnd,
  getMonthStart,
  getMonthEnd,
  roundToTwo,
  sumBy,
  groupBy,
  maxBy,
  addDays,
} from '../utils';

export type TrendGranularity = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface TrendOptions {
  startTime?: number;
  endTime?: number;
  granularity?: TrendGranularity;
  accountIds?: string[];
}

export interface CategoryStatsOptions {
  startTime?: number;
  endTime?: number;
  type?: TransactionType;
  accountIds?: string[];
  includeEmpty?: boolean;
}

export interface AssetChangeOptions {
  startTime?: number;
  endTime?: number;
  granularity?: TrendGranularity;
}

export class StatisticsCalculator {
  private transactions: Transaction[] = [];
  private categories: Category[] = [];
  private accounts: Account[] = [];

  constructor(
    transactions: Transaction[] = [],
    categories: Category[] = [],
    accounts: Account[] = []
  ) {
    this.transactions = transactions;
    this.categories = categories;
    this.accounts = accounts;
  }

  setDependencies(
    transactions: Transaction[],
    categories: Category[],
    accounts: Account[]
  ): void {
    this.transactions = transactions;
    this.categories = categories;
    this.accounts = accounts;
  }

  private getFilteredTransactions(filter: TransactionFilter = {}): Transaction[] {
    return this.transactions.filter(t => {
      if (filter.type && t.type !== filter.type) return false;
      if (filter.accountIds && !filter.accountIds.includes(t.accountId)) return false;
      if (filter.startTime && t.timestamp < filter.startTime) return false;
      if (filter.endTime && t.timestamp > filter.endTime) return false;
      if (filter.categoryId && t.categoryId !== filter.categoryId) return false;
      if (filter.categoryIds && !filter.categoryIds.includes(t.categoryId)) return false;
      return true;
    });
  }

  calculatePageSummary(filter: TransactionFilter = {}): PageSummary {
    const filtered = this.getFilteredTransactions(filter);

    const incomeTx = filtered.filter(t => t.type === TransactionType.INCOME);
    const expenseTx = filtered.filter(t => t.type === TransactionType.EXPENSE);

    const totalIncome = roundToTwo(sumBy(incomeTx, t => t.amount));
    const totalExpense = roundToTwo(sumBy(expenseTx, t => t.amount));

    const expenseByCategory = groupBy(expenseTx, t => t.categoryId);
    const incomeByCategory = groupBy(incomeTx, t => t.categoryId);

    let topExpenseCategory: PageSummary['topExpenseCategory'] | undefined;
    let topIncomeCategory: PageSummary['topIncomeCategory'] | undefined;

    const expenseCategoryStats = Object.entries(expenseByCategory).map(([categoryId, txs]) => ({
      categoryId,
      categoryName: this.categories.find(c => c.id === categoryId)?.name ?? 'Unknown',
      amount: sumBy(txs, t => t.amount),
    }));

    const incomeCategoryStats = Object.entries(incomeByCategory).map(([categoryId, txs]) => ({
      categoryId,
      categoryName: this.categories.find(c => c.id === categoryId)?.name ?? 'Unknown',
      amount: sumBy(txs, t => t.amount),
    }));

    const topExpense = maxBy(expenseCategoryStats, c => c.amount);
    const topIncome = maxBy(incomeCategoryStats, c => c.amount);

    if (topExpense) {
      topExpenseCategory = {
        categoryId: topExpense.categoryId,
        categoryName: topExpense.categoryName,
        amount: roundToTwo(topExpense.amount),
      };
    }

    if (topIncome) {
      topIncomeCategory = {
        categoryId: topIncome.categoryId,
        categoryName: topIncome.categoryName,
        amount: roundToTwo(topIncome.amount),
      };
    }

    return {
      totalIncome,
      totalExpense,
      netBalance: roundToTwo(totalIncome - totalExpense),
      transactionCount: filtered.length,
      topExpenseCategory,
      topIncomeCategory,
    };
  }

  calculateMonthlyBalance(year: number, accountIds?: string[]): MonthlyBalance {
    const filter: TransactionFilter = {
      startTime: new Date(year, 0, 1, 0, 0, 0, 0).getTime(),
      endTime: new Date(year, 11, 31, 23, 59, 59, 999).getTime(),
    };
    if (accountIds) filter.accountIds = accountIds;

    const filtered = this.getFilteredTransactions(filter);
    const monthlyMap = new Map<string, { income: number; expense: number; count: number }>();

    for (let m = 0; m < 12; m++) {
      monthlyMap.set(`${year}-${m}`, { income: 0, expense: 0, count: 0 });
    }

    for (const t of filtered) {
      const d = new Date(t.timestamp);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      const entry = monthlyMap.get(key) || { income: 0, expense: 0, count: 0 };

      if (t.type === TransactionType.INCOME) {
        entry.income += t.amount;
      } else if (t.type === TransactionType.EXPENSE) {
        entry.expense += t.amount;
      }
      entry.count++;

      monthlyMap.set(key, entry);
    }

    const result: MonthlyBalance[] = [];
    for (let m = 0; m < 12; m++) {
      const entry = monthlyMap.get(`${year}-${m}`) || { income: 0, expense: 0, count: 0 };
      result.push({
        year,
        month: m + 1,
        income: roundToTwo(entry.income),
        expense: roundToTwo(entry.expense),
        balance: roundToTwo(entry.income - entry.expense),
        transactionCount: entry.count,
      });
    }

    return result[0];
  }

  calculateMonthlyBalances(year: number, accountIds?: string[]): MonthlyBalance[] {
    const filter: TransactionFilter = {
      startTime: new Date(year, 0, 1, 0, 0, 0, 0).getTime(),
      endTime: new Date(year, 11, 31, 23, 59, 59, 999).getTime(),
    };
    if (accountIds) filter.accountIds = accountIds;

    const filtered = this.getFilteredTransactions(filter);
    const monthlyMap = new Map<string, { income: number; expense: number; count: number }>();

    for (let m = 0; m < 12; m++) {
      monthlyMap.set(`${year}-${m}`, { income: 0, expense: 0, count: 0 });
    }

    for (const t of filtered) {
      const d = new Date(t.timestamp);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      const entry = monthlyMap.get(key) || { income: 0, expense: 0, count: 0 };

      if (t.type === TransactionType.INCOME) {
        entry.income += t.amount;
      } else if (t.type === TransactionType.EXPENSE) {
        entry.expense += t.amount;
      }
      entry.count++;

      monthlyMap.set(key, entry);
    }

    const result: MonthlyBalance[] = [];
    for (let m = 0; m < 12; m++) {
      const entry = monthlyMap.get(`${year}-${m}`) || { income: 0, expense: 0, count: 0 };
      result.push({
        year,
        month: m + 1,
        income: roundToTwo(entry.income),
        expense: roundToTwo(entry.expense),
        balance: roundToTwo(entry.income - entry.expense),
        transactionCount: entry.count,
      });
    }

    return result;
  }

  calculateTrend(options: TrendOptions = {}): TrendPoint[] {
    const {
      granularity = 'daily',
      accountIds,
    } = options;

    const now = Date.now();
    let startTime = options.startTime;
    let endTime = options.endTime ?? now;

    if (!startTime) {
      switch (granularity) {
        case 'yearly':
          startTime = new Date(new Date(now).getFullYear() - 5, 0, 1).getTime();
          break;
        case 'monthly':
          startTime = new Date(new Date(now).getFullYear(), new Date(now).getMonth() - 11, 1).getTime();
          break;
        case 'weekly':
          startTime = addDays(now, -84);
          break;
        case 'daily':
        default:
          startTime = addDays(now, -29);
          break;
      }
    }

    const filter: TransactionFilter = { startTime, endTime };
    if (accountIds) filter.accountIds = accountIds;
    const filtered = this.getFilteredTransactions(filter);

    const points: TrendPoint[] = [];
    let current = getDayStart(startTime);
    const end = getDayEnd(endTime);

    while (current <= end) {
      let periodStart: number;
      let periodEnd: number;
      let periodLabel: string;
      let incrementMs: number;

      switch (granularity) {
        case 'yearly':
          periodStart = new Date(new Date(current).getFullYear(), 0, 1).getTime();
          periodEnd = new Date(new Date(current).getFullYear(), 11, 31, 23, 59, 59, 999).getTime();
          periodLabel = formatDate(periodStart, 'YYYY');
          incrementMs = 365 * 24 * 60 * 60 * 1000;
          break;
        case 'monthly':
          periodStart = getMonthStart(current);
          periodEnd = getMonthEnd(current);
          periodLabel = formatDate(periodStart, 'YYYY-MM');
          incrementMs = 32 * 24 * 60 * 60 * 1000;
          break;
        case 'weekly':
          periodStart = current;
          periodEnd = addDays(current, 6) * 1000 / 1000 + 23 * 60 * 60 * 999 + 59 * 60 * 999 + 59 * 999;
          periodEnd = getDayEnd(addDays(current, 6));
          periodLabel = formatDate(periodStart, 'YYYY-MM-DD');
          incrementMs = 7 * 24 * 60 * 60 * 1000;
          break;
        case 'daily':
        default:
          periodStart = getDayStart(current);
          periodEnd = getDayEnd(current);
          periodLabel = formatDate(periodStart, 'YYYY-MM-DD');
          incrementMs = 24 * 60 * 60 * 1000;
          break;
      }

      const periodTx = filtered.filter(t => t.timestamp >= periodStart && t.timestamp <= periodEnd);
      const income = sumBy(periodTx.filter(t => t.type === TransactionType.INCOME), t => t.amount);
      const expense = sumBy(periodTx.filter(t => t.type === TransactionType.EXPENSE), t => t.amount);

      points.push({
        date: periodLabel,
        timestamp: periodStart,
        income: roundToTwo(income),
        expense: roundToTwo(expense),
        balance: roundToTwo(income - expense),
      });

      current = periodStart + incrementMs;
    }

    return points;
  }

  calculateCategoryStats(options: CategoryStatsOptions = {}): CategoryStat[] {
    const {
      type = TransactionType.EXPENSE,
      includeEmpty = false,
      accountIds,
    } = options;

    const filter: TransactionFilter = { type };
    if (options.startTime) filter.startTime = options.startTime;
    if (options.endTime) filter.endTime = options.endTime;
    if (accountIds) filter.accountIds = accountIds;

    const filtered = this.getFilteredTransactions(filter);
    const byCategory = groupBy(filtered, t => t.categoryId);
    const totalAmount = sumBy(filtered, t => t.amount);

    const relevantCategories = this.categories.filter(c => c.type === type);
    const results: CategoryStat[] = [];

    for (const category of relevantCategories) {
      const txs = byCategory[category.id] || [];
      const amount = sumBy(txs, t => t.amount);

      if (!includeEmpty && amount === 0) continue;

      results.push({
        categoryId: category.id,
        categoryName: category.name,
        type: category.type,
        amount: roundToTwo(amount),
        percentage: totalAmount > 0 ? roundToTwo((amount / totalAmount) * 100) : 0,
        transactionCount: txs.length,
        icon: category.icon,
      });
    }

    return results.sort((a, b) => b.amount - a.amount);
  }

  calculateAssetChanges(options: AssetChangeOptions = {}): AssetChangePoint[] {
    const { granularity = 'monthly' } = options;

    const now = Date.now();
    let startTime = options.startTime;
    let endTime = options.endTime ?? now;

    if (!startTime) {
      switch (granularity) {
        case 'yearly':
          startTime = new Date(new Date(now).getFullYear() - 5, 0, 1).getTime();
          break;
        case 'monthly':
        default:
          startTime = new Date(new Date(now).getFullYear(), new Date(now).getMonth() - 11, 1).getTime();
          break;
      }
    }

    const allTx = this.getFilteredTransactions({ startTime, endTime });
    const points: AssetChangePoint[] = [];

    let current = getDayStart(startTime);
    const end = getDayEnd(endTime);

    const initialAssets = this.accounts
      .filter(a => a.type !== AccountType.CREDIT)
      .reduce((sum, a) => sum + a.initialBalance, 0);
    const initialLiabilities = this.accounts
      .filter(a => a.type === AccountType.CREDIT)
      .reduce((sum, a) => sum + Math.abs(a.initialBalance), 0);

    let runningAssets = initialAssets;
    let runningLiabilities = initialLiabilities;

    while (current <= end) {
      let periodStart: number;
      let periodEnd: number;
      let periodLabel: string;
      let incrementMs: number;

      switch (granularity) {
        case 'yearly':
          periodStart = new Date(new Date(current).getFullYear(), 0, 1).getTime();
          periodEnd = new Date(new Date(current).getFullYear(), 11, 31, 23, 59, 59, 999).getTime();
          periodLabel = formatDate(periodStart, 'YYYY');
          incrementMs = 365 * 24 * 60 * 60 * 1000;
          break;
        case 'monthly':
        default:
          periodStart = getMonthStart(current);
          periodEnd = getMonthEnd(current);
          periodLabel = formatDate(periodStart, 'YYYY-MM');
          incrementMs = 32 * 24 * 60 * 60 * 1000;
          break;
      }

      const periodTx = allTx.filter(t => t.timestamp >= periodStart && t.timestamp <= periodEnd);

      for (const t of periodTx) {
        const account = this.accounts.find(a => a.id === t.accountId);
        if (!account) continue;

        const isCredit = account.type === AccountType.CREDIT;

        if (t.type === TransactionType.INCOME) {
          if (isCredit) {
            runningLiabilities = Math.max(0, runningLiabilities - t.amount);
          } else {
            runningAssets += t.amount;
          }
        } else if (t.type === TransactionType.EXPENSE) {
          if (isCredit) {
            runningLiabilities += t.amount;
          } else {
            runningAssets -= t.amount;
          }
        } else if (t.type === TransactionType.TRANSFER) {
          const toAccount = t.toAccountId ? this.accounts.find(a => a.id === t.toAccountId) : undefined;
          const fromIsCredit = isCredit;
          const toIsCredit = toAccount?.type === AccountType.CREDIT;

          if (fromIsCredit) {
            runningLiabilities = Math.max(0, runningLiabilities - t.amount);
          } else {
            runningAssets -= t.amount;
          }

          if (toIsCredit) {
            runningLiabilities += t.amount;
          } else {
            runningAssets += t.amount;
          }
        }
      }

      points.push({
        date: periodLabel,
        timestamp: periodStart,
        totalAssets: roundToTwo(Math.max(0, runningAssets)),
        totalLiabilities: roundToTwo(runningLiabilities),
        netWorth: roundToTwo(runningAssets - runningLiabilities),
      });

      current = periodStart + incrementMs;
    }

    return points;
  }
}
