import { Budget, BudgetStatus, Category, Transaction, TransactionType } from '../types';
import {
  generateId,
  getMonthStart,
  getMonthEnd,
  getWeekStart,
  getWeekEnd,
  getYearStart,
  getYearEnd,
  roundToTwo,
} from '../utils';

export interface BudgetCreateInput {
  categoryId: string;
  amount: number;
  period: 'monthly' | 'weekly' | 'yearly' | 'custom';
  startDate?: number;
  endDate?: number;
  rollover?: boolean;
  alertThreshold?: number;
}

export interface BudgetUpdateInput extends Partial<Omit<Budget, 'id' | 'createdAt'>> {
  id: string;
}

export class BudgetManager {
  private budgets: Budget[] = [];
  private categories: Category[] = [];
  private transactions: Transaction[] = [];

  constructor(
    budgets: Budget[] = [],
    categories: Category[] = [],
    transactions: Transaction[] = []
  ) {
    this.budgets = budgets;
    this.categories = categories;
    this.transactions = transactions;
  }

  setDependencies(categories: Category[], transactions: Transaction[]): void {
    this.categories = categories;
    this.transactions = transactions;
  }

  getAll(): Budget[] {
    return [...this.budgets];
  }

  getById(id: string): Budget | undefined {
    return this.budgets.find(b => b.id === id);
  }

  getByCategoryId(categoryId: string): Budget[] {
    return this.budgets.filter(b => b.categoryId === categoryId);
  }

  create(input: BudgetCreateInput): Budget {
    if (input.amount <= 0) {
      throw new Error('Budget amount must be positive');
    }

    const category = this.categories.find(c => c.id === input.categoryId);
    if (!category) {
      throw new Error(`Category not found: ${input.categoryId}`);
    }

    if (category.type !== TransactionType.EXPENSE) {
      throw new Error('Budget can only be set for expense categories');
    }

    if (input.period === 'custom' && (!input.startDate || !input.endDate)) {
      throw new Error('Custom period requires startDate and endDate');
    }

    if (input.alertThreshold !== undefined && (input.alertThreshold < 0 || input.alertThreshold > 100)) {
      throw new Error('Alert threshold must be between 0 and 100');
    }

    const now = Date.now();
    const budget: Budget = {
      id: generateId(),
      categoryId: input.categoryId,
      amount: input.amount,
      period: input.period,
      startDate: input.startDate,
      endDate: input.endDate,
      rollover: input.rollover ?? false,
      alertThreshold: input.alertThreshold ?? 80,
      createdAt: now,
      updatedAt: now,
    };

    this.budgets.push(budget);
    return budget;
  }

  update(input: BudgetUpdateInput): Budget {
    const index = this.budgets.findIndex(b => b.id === input.id);
    if (index === -1) {
      throw new Error(`Budget not found: ${input.id}`);
    }

    const existing = this.budgets[index];
    const updated: Budget = {
      ...existing,
      ...input,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: Date.now(),
    };

    this.budgets[index] = updated;
    return updated;
  }

  delete(id: string): boolean {
    const index = this.budgets.findIndex(b => b.id === id);
    if (index === -1) {
      return false;
    }
    this.budgets.splice(index, 1);
    return true;
  }

  private getPeriodRange(
    budget: Budget,
    referenceTime: number = Date.now()
  ): { start: number; end: number } {
    switch (budget.period) {
      case 'weekly':
        return { start: getWeekStart(referenceTime), end: getWeekEnd(referenceTime) };
      case 'yearly':
        return { start: getYearStart(referenceTime), end: getYearEnd(referenceTime) };
      case 'custom':
        return { start: budget.startDate!, end: budget.endDate! };
      case 'monthly':
      default:
        return { start: getMonthStart(referenceTime), end: getMonthEnd(referenceTime) };
    }
  }

  calculateSpent(budget: Budget, referenceTime: number = Date.now()): number {
    const { start, end } = this.getPeriodRange(budget, referenceTime);

    const expenses = this.transactions.filter(t =>
      t.type === TransactionType.EXPENSE &&
      t.categoryId === budget.categoryId &&
      t.timestamp >= start &&
      t.timestamp <= end
    );

    return roundToTwo(expenses.reduce((sum, t) => sum + t.amount, 0));
  }

  getBudgetStatus(budgetId: string, referenceTime: number = Date.now()): BudgetStatus {
    const budget = this.getById(budgetId);
    if (!budget) {
      throw new Error(`Budget not found: ${budgetId}`);
    }

    const category = this.categories.find(c => c.id === budget.categoryId);
    if (!category) {
      throw new Error(`Category not found: ${budget.categoryId}`);
    }

    const { start, end } = this.getPeriodRange(budget, referenceTime);
    const spent = this.calculateSpent(budget, referenceTime);
    const percentage = budget.amount > 0 ? roundToTwo((spent / budget.amount) * 100) : 0;
    const threshold = budget.alertThreshold ?? 80;

    return {
      budgetId: budget.id,
      categoryId: budget.categoryId,
      categoryName: category.name,
      budgetAmount: budget.amount,
      spentAmount: spent,
      remainingAmount: roundToTwo(Math.max(0, budget.amount - spent)),
      percentage,
      isOverBudget: spent > budget.amount,
      isNearThreshold: percentage >= threshold && spent <= budget.amount,
      period: budget.period,
      periodStart: start,
      periodEnd: end,
    };
  }

  getAllBudgetStatuses(referenceTime: number = Date.now()): BudgetStatus[] {
    return this.budgets.map(b => {
      try {
        return this.getBudgetStatus(b.id, referenceTime);
      } catch {
        return null;
      }
    }).filter((b): b is BudgetStatus => b !== null);
  }

  getOverBudget(referenceTime: number = Date.now()): BudgetStatus[] {
    return this.getAllBudgetStatuses(referenceTime).filter(b => b.isOverBudget);
  }

  getNearThreshold(referenceTime: number = Date.now()): BudgetStatus[] {
    return this.getAllBudgetStatuses(referenceTime).filter(b => b.isNearThreshold && !b.isOverBudget);
  }

  checkCategoryBudget(categoryId: string, referenceTime: number = Date.now()): BudgetStatus | null {
    const budget = this.budgets.find(b => b.categoryId === categoryId);
    if (!budget) return null;
    return this.getBudgetStatus(budget.id, referenceTime);
  }

  wouldExceedBudget(categoryId: string, additionalAmount: number, referenceTime: number = Date.now()): boolean {
    const budget = this.budgets.find(b => b.categoryId === categoryId);
    if (!budget) return false;

    const spent = this.calculateSpent(budget, referenceTime);
    return spent + additionalAmount > budget.amount;
  }

  toJSON(): Budget[] {
    return [...this.budgets];
  }
}
