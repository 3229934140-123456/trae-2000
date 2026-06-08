import { Account, AccountType, Transaction, TransactionType } from '../types';
import { generateId, roundToTwo } from '../utils';

export interface AccountCreateInput {
  name: string;
  type: AccountType;
  initialBalance?: number;
  currency?: string;
  icon?: string;
  color?: string;
  isDefault?: boolean;
  description?: string;
}

export interface AccountUpdateInput extends Partial<Omit<Account, 'id' | 'createdAt'>> {
  id: string;
}

export interface BalanceSummary {
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  accountCount: number;
  byType: Record<AccountType, number>;
}

export class AccountManager {
  private accounts: Account[] = [];
  private transactions: Transaction[] = [];

  constructor(accounts: Account[] = [], transactions: Transaction[] = []) {
    this.accounts = accounts;
    this.transactions = transactions;
  }

  setTransactions(transactions: Transaction[]): void {
    this.transactions = transactions;
  }

  getAll(): Account[] {
    return [...this.accounts];
  }

  getById(id: string): Account | undefined {
    return this.accounts.find(a => a.id === id);
  }

  getByType(type: AccountType): Account[] {
    return this.accounts.filter(a => a.type === type);
  }

  getDefault(): Account | undefined {
    return this.accounts.find(a => a.isDefault) ?? this.accounts[0];
  }

  create(input: AccountCreateInput): Account {
    if (!input.name.trim()) {
      throw new Error('Account name cannot be empty');
    }

    if (input.isDefault) {
      this.accounts.forEach(a => {
        if (a.isDefault) a.isDefault = false;
      });
    }

    const now = Date.now();
    const initialBalance = input.initialBalance ?? 0;
    const account: Account = {
      id: generateId(),
      name: input.name,
      type: input.type,
      balance: initialBalance,
      initialBalance,
      currency: input.currency ?? 'CNY',
      icon: input.icon,
      color: input.color,
      isDefault: input.isDefault ?? this.accounts.length === 0,
      description: input.description,
      createdAt: now,
      updatedAt: now,
    };

    this.accounts.push(account);
    return account;
  }

  update(input: AccountUpdateInput): Account {
    const index = this.accounts.findIndex(a => a.id === input.id);
    if (index === -1) {
      throw new Error(`Account not found: ${input.id}`);
    }

    if (input.isDefault) {
      this.accounts.forEach(a => {
        if (a.id !== input.id) a.isDefault = false;
      });
    }

    const existing = this.accounts[index];
    const updated: Account = {
      ...existing,
      ...input,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: Date.now(),
    };

    this.accounts[index] = updated;
    return updated;
  }

  delete(id: string): boolean {
    const index = this.accounts.findIndex(a => a.id === id);
    if (index === -1) {
      return false;
    }

    const hasTransactions = this.transactions.some(
      t => t.accountId === id || t.toAccountId === id
    );
    if (hasTransactions) {
      throw new Error('Cannot delete account with existing transactions');
    }

    const wasDefault = this.accounts[index].isDefault;
    this.accounts.splice(index, 1);

    if (wasDefault && this.accounts.length > 0) {
      this.accounts[0].isDefault = true;
    }

    return true;
  }

  calculateBalance(accountId: string): number {
    const account = this.getById(accountId);
    if (!account) {
      throw new Error(`Account not found: ${accountId}`);
    }

    let balance = account.initialBalance;

    for (const t of this.transactions) {
      if (t.accountId === accountId) {
        if (t.type === TransactionType.INCOME) {
          balance += t.amount;
        } else if (t.type === TransactionType.EXPENSE) {
          balance -= t.amount;
        } else if (t.type === TransactionType.TRANSFER) {
          balance -= t.amount;
        }
      }

      if (t.type === TransactionType.TRANSFER && t.toAccountId === accountId) {
        balance += t.amount;
      }
    }

    return roundToTwo(balance);
  }

  recalculateAllBalances(): Account[] {
    return this.accounts.map(account => {
      const balance = this.calculateBalance(account.id);
      account.balance = balance;
      account.updatedAt = Date.now();
      return account;
    });
  }

  updateBalance(accountId: string, adjustment: number): Account {
    const account = this.getById(accountId);
    if (!account) {
      throw new Error(`Account not found: ${accountId}`);
    }

    return this.update({
      id: accountId,
      balance: roundToTwo(account.balance + adjustment),
    });
  }

  setDefault(id: string): Account {
    const account = this.getById(id);
    if (!account) {
      throw new Error(`Account not found: ${id}`);
    }

    return this.update({ id, isDefault: true });
  }

  getBalanceSummary(): BalanceSummary {
    const byType: Record<AccountType, number> = {
      [AccountType.CASH]: 0,
      [AccountType.BANK]: 0,
      [AccountType.CREDIT]: 0,
      [AccountType.INVESTMENT]: 0,
      [AccountType.WALLET]: 0,
      [AccountType.OTHER]: 0,
    };

    let totalAssets = 0;
    let totalLiabilities = 0;

    for (const account of this.accounts) {
      const balance = this.calculateBalance(account.id);
      byType[account.type] = roundToTwo(byType[account.type] + balance);

      if (account.type === AccountType.CREDIT) {
        totalLiabilities += Math.abs(balance);
      } else {
        totalAssets += balance;
      }
    }

    return {
      totalAssets: roundToTwo(totalAssets),
      totalLiabilities: roundToTwo(totalLiabilities),
      netWorth: roundToTwo(totalAssets - totalLiabilities),
      accountCount: this.accounts.length,
      byType,
    };
  }

  getTotalBalance(): number {
    return roundToTwo(
      this.accounts.reduce((sum, a) => sum + this.calculateBalance(a.id), 0)
    );
  }

  transfer(
    fromAccountId: string,
    toAccountId: string,
    amount: number
  ): { fromAccount: Account; toAccount: Account } {
    if (fromAccountId === toAccountId) {
      throw new Error('Cannot transfer to the same account');
    }

    if (amount <= 0) {
      throw new Error('Transfer amount must be positive');
    }

    const fromAccount = this.getById(fromAccountId);
    const toAccount = this.getById(toAccountId);

    if (!fromAccount || !toAccount) {
      throw new Error('One or both accounts not found');
    }

    const currentBalance = this.calculateBalance(fromAccountId);
    if (currentBalance < amount && fromAccount.type !== AccountType.CREDIT) {
      throw new Error('Insufficient funds');
    }

    const updatedFrom = this.updateBalance(fromAccountId, -amount);
    const updatedTo = this.updateBalance(toAccountId, amount);

    return { fromAccount: updatedFrom, toAccount: updatedTo };
  }

  toJSON(): Account[] {
    return [...this.accounts];
  }
}
