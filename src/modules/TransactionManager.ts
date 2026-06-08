import { Transaction, TransactionFilter, TransactionType, Category, Account } from '../types';
import { generateId, groupBy, isSameDay } from '../utils';

export interface TransactionCreateInput {
  type: TransactionType;
  amount: number;
  categoryId: string;
  accountId: string;
  toAccountId?: string;
  timestamp?: number;
  description?: string;
  tags?: string[];
  isRecurring?: boolean;
  reminderId?: string;
}

export interface TransactionUpdateInput extends Partial<Omit<Transaction, 'id' | 'createdAt'>> {
  id: string;
}

export interface DuplicateMergeOptions {
  thresholdDays?: number;
  amountTolerance?: number;
  keepTags?: boolean;
  mergeStrategy?: 'latest' | 'earliest' | 'combine';
}

export interface MergeResult {
  mergedCount: number;
  remainingCount: number;
  mergedTransactionIds: string[];
  keptTransactionId: string;
}

export class TransactionManager {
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

  setDependencies(categories: Category[], accounts: Account[]): void {
    this.categories = categories;
    this.accounts = accounts;
  }

  getAll(): Transaction[] {
    return [...this.transactions];
  }

  getById(id: string): Transaction | undefined {
    return this.transactions.find(t => t.id === id);
  }

  create(input: TransactionCreateInput): Transaction {
    if (input.amount <= 0) {
      throw new Error('Transaction amount must be positive');
    }

    if (!this.categories.find(c => c.id === input.categoryId)) {
      throw new Error(`Category not found: ${input.categoryId}`);
    }

    if (!this.accounts.find(a => a.id === input.accountId)) {
      throw new Error(`Account not found: ${input.accountId}`);
    }

    if (input.type === TransactionType.TRANSFER && !input.toAccountId) {
      throw new Error('Transfer transactions require toAccountId');
    }

    const now = Date.now();
    const transaction: Transaction = {
      id: generateId(),
      type: input.type,
      amount: input.amount,
      categoryId: input.categoryId,
      accountId: input.accountId,
      toAccountId: input.toAccountId,
      timestamp: input.timestamp ?? now,
      description: input.description,
      tags: input.tags ?? [],
      isRecurring: input.isRecurring ?? false,
      reminderId: input.reminderId,
      isReconciled: false,
      createdAt: now,
      updatedAt: now,
    };

    this.transactions.push(transaction);
    return transaction;
  }

  update(input: TransactionUpdateInput): Transaction {
    const index = this.transactions.findIndex(t => t.id === input.id);
    if (index === -1) {
      throw new Error(`Transaction not found: ${input.id}`);
    }

    const existing = this.transactions[index];
    const updated: Transaction = {
      ...existing,
      ...input,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: Date.now(),
    };

    this.transactions[index] = updated;
    return updated;
  }

  delete(id: string): boolean {
    const index = this.transactions.findIndex(t => t.id === id);
    if (index === -1) {
      return false;
    }
    this.transactions.splice(index, 1);
    return true;
  }

  deleteMany(ids: string[]): number {
    const before = this.transactions.length;
    this.transactions = this.transactions.filter(t => !ids.includes(t.id));
    return before - this.transactions.length;
  }

  filter(filter: TransactionFilter): Transaction[] {
    return this.transactions.filter(t => this.matchesFilter(t, filter));
  }

  private matchesFilter(t: Transaction, f: TransactionFilter): boolean {
    if (f.type && t.type !== f.type) return false;

    if (f.categoryId && t.categoryId !== f.categoryId) return false;
    if (f.categoryIds && !f.categoryIds.includes(t.categoryId)) return false;

    if (f.accountId && t.accountId !== f.accountId) return false;
    if (f.accountIds && !f.accountIds.includes(t.accountId)) return false;

    if (f.tags && f.tags.length > 0) {
      const mode = f.tagMatchMode ?? 'any';
      if (mode === 'all') {
        if (!f.tags.every(tag => t.tags.includes(tag))) return false;
      } else {
        if (!f.tags.some(tag => t.tags.includes(tag))) return false;
      }
    }

    if (f.startTime && t.timestamp < f.startTime) return false;
    if (f.endTime && t.timestamp > f.endTime) return false;

    if (f.minAmount !== undefined && t.amount < f.minAmount) return false;
    if (f.maxAmount !== undefined && t.amount > f.maxAmount) return false;

    if (f.keyword) {
      const kw = f.keyword.toLowerCase();
      const descMatch = t.description?.toLowerCase().includes(kw);
      const tagMatch = t.tags.some(tag => tag.toLowerCase().includes(kw));
      if (!descMatch && !tagMatch) return false;
    }

    if (f.isRecurring !== undefined && t.isRecurring !== f.isRecurring) return false;
    if (f.isReconciled !== undefined && t.isReconciled !== f.isReconciled) return false;

    return true;
  }

  getByMonth(year: number, month: number): Transaction[] {
    const start = new Date(year, month - 1, 1, 0, 0, 0, 0).getTime();
    const end = new Date(year, month, 0, 23, 59, 59, 999).getTime();
    return this.filter({ startTime: start, endTime: end });
  }

  getByDate(timestamp: number): Transaction[] {
    return this.transactions.filter(t => isSameDay(t.timestamp, timestamp));
  }

  reconcile(id: string): Transaction {
    return this.update({ id, isReconciled: true });
  }

  addTags(id: string, tags: string[]): Transaction {
    const tx = this.getById(id);
    if (!tx) throw new Error(`Transaction not found: ${id}`);
    const newTags = Array.from(new Set([...tx.tags, ...tags]));
    return this.update({ id, tags: newTags });
  }

  removeTags(id: string, tags: string[]): Transaction {
    const tx = this.getById(id);
    if (!tx) throw new Error(`Transaction not found: ${id}`);
    const newTags = tx.tags.filter(tag => !tags.includes(tag));
    return this.update({ id, tags: newTags });
  }

  findDuplicates(options: DuplicateMergeOptions = {}): Transaction[][] {
    const { thresholdDays = 1, amountTolerance = 0 } = options;

    const groups = groupBy(
      this.transactions,
      t => `${t.type}_${t.categoryId}_${t.accountId}`
    );

    const duplicates: Transaction[][] = [];

    Object.values(groups).forEach(group => {
      if (group.length < 2) return;

      const sorted = [...group].sort((a, b) => a.timestamp - b.timestamp);

      for (let i = 0; i < sorted.length; i++) {
        const matchGroup: Transaction[] = [sorted[i]];

        for (let j = i + 1; j < sorted.length; j++) {
          const a = sorted[i];
          const b = sorted[j];
          const dayDiff = Math.abs(
            (new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
            / (1000 * 60 * 60 * 24)
          );
          const amountDiff = Math.abs(a.amount - b.amount);

          if (dayDiff <= thresholdDays && amountDiff <= amountTolerance) {
            matchGroup.push(sorted[j]);
          }
        }

        if (matchGroup.length >= 2) {
          duplicates.push(matchGroup);
          i += matchGroup.length - 1;
        }
      }
    });

    return duplicates;
  }

  mergeDuplicates(
    duplicateIds: string[],
    options: DuplicateMergeOptions = {}
  ): MergeResult {
    if (duplicateIds.length < 2) {
      return {
        mergedCount: 0,
        remainingCount: this.transactions.length,
        mergedTransactionIds: [],
        keptTransactionId: duplicateIds[0] ?? '',
      };
    }

    const { mergeStrategy = 'latest', keepTags = true } = options;
    const duplicates = this.transactions.filter(t => duplicateIds.includes(t.id));

    if (duplicates.length < 2) {
      return {
        mergedCount: 0,
        remainingCount: this.transactions.length,
        mergedTransactionIds: [],
        keptTransactionId: duplicateIds[0] ?? '',
      };
    }

    let kept: Transaction;
    switch (mergeStrategy) {
      case 'earliest':
        kept = [...duplicates].sort((a, b) => a.timestamp - b.timestamp)[0];
        break;
      case 'combine':
        kept = [...duplicates].sort((a, b) => b.updatedAt - a.updatedAt)[0];
        const combinedTags: string[] = Array.from(new Set<string>(duplicates.flatMap((d: Transaction) => d.tags)));
        const combinedDesc = duplicates
          .map((d: Transaction) => d.description)
          .filter(Boolean)
          .join(' | ');
        kept = {
          ...kept,
          tags: keepTags ? combinedTags : kept.tags,
          description: combinedDesc || kept.description,
          updatedAt: Date.now(),
        };
        break;
      case 'latest':
      default:
        kept = [...duplicates].sort((a, b) => b.timestamp - a.timestamp)[0];
        break;
    }

    if (keepTags && mergeStrategy !== 'combine') {
      kept = {
        ...kept,
        tags: Array.from(new Set<string>(duplicates.flatMap((d: Transaction) => d.tags))),
      };
    }

    const toDelete = duplicates.filter(d => d.id !== kept.id).map(d => d.id);
    const keptIndex = this.transactions.findIndex(t => t.id === kept.id);
    this.transactions[keptIndex] = kept;
    this.deleteMany(toDelete);

    return {
      mergedCount: toDelete.length,
      remainingCount: this.transactions.length,
      mergedTransactionIds: toDelete,
      keptTransactionId: kept.id,
    };
  }

  toJSON(): Transaction[] {
    return [...this.transactions];
  }
}
