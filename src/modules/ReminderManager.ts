import {
  Reminder,
  ReminderFrequency,
  ReminderAlert,
  TransactionType,
  Category,
  Account,
} from '../types';
import {
  generateId,
  addDays,
  addMonths,
  addWeeks,
  addYears,
  daysBetween,
  getDayStart,
  getDayEnd,
} from '../utils';

export interface ReminderCreateInput {
  name: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  accountId: string;
  frequency: ReminderFrequency;
  startDate: number;
  endDate?: number;
  intervalDays?: number;
  advanceDays?: number;
  isEnabled?: boolean;
  description?: string;
}

export interface ReminderUpdateInput extends Partial<Omit<Reminder, 'id' | 'createdAt'>> {
  id: string;
}

export class ReminderManager {
  private reminders: Reminder[] = [];
  private categories: Category[] = [];
  private accounts: Account[] = [];

  constructor(
    reminders: Reminder[] = [],
    categories: Category[] = [],
    accounts: Account[] = []
  ) {
    this.reminders = reminders;
    this.categories = categories;
    this.accounts = accounts;
  }

  setDependencies(categories: Category[], accounts: Account[]): void {
    this.categories = categories;
    this.accounts = accounts;
  }

  getAll(): Reminder[] {
    return [...this.reminders];
  }

  getById(id: string): Reminder | undefined {
    return this.reminders.find(r => r.id === id);
  }

  getEnabled(): Reminder[] {
    return this.reminders.filter(r => r.isEnabled);
  }

  create(input: ReminderCreateInput): Reminder {
    if (!input.name.trim()) {
      throw new Error('Reminder name cannot be empty');
    }

    if (input.amount <= 0) {
      throw new Error('Reminder amount must be positive');
    }

    if (input.frequency === ReminderFrequency.CUSTOM && !input.intervalDays) {
      throw new Error('Custom frequency requires intervalDays');
    }

    if (!this.categories.find(c => c.id === input.categoryId)) {
      throw new Error(`Category not found: ${input.categoryId}`);
    }

    if (!this.accounts.find(a => a.id === input.accountId)) {
      throw new Error(`Account not found: ${input.accountId}`);
    }

    if (input.endDate && input.endDate < input.startDate) {
      throw new Error('End date cannot be before start date');
    }

    const now = Date.now();
    const reminder: Reminder = {
      id: generateId(),
      name: input.name,
      type: input.type,
      amount: input.amount,
      categoryId: input.categoryId,
      accountId: input.accountId,
      frequency: input.frequency,
      startDate: getDayStart(input.startDate),
      endDate: input.endDate ? getDayEnd(input.endDate) : undefined,
      nextDate: getDayStart(input.startDate),
      intervalDays: input.intervalDays,
      advanceDays: input.advanceDays ?? 1,
      isEnabled: input.isEnabled ?? true,
      description: input.description,
      createdAt: now,
      updatedAt: now,
    };

    this.reminders.push(reminder);
    return reminder;
  }

  update(input: ReminderUpdateInput): Reminder {
    const index = this.reminders.findIndex(r => r.id === input.id);
    if (index === -1) {
      throw new Error(`Reminder not found: ${input.id}`);
    }

    const existing = this.reminders[index];
    const updated: Reminder = {
      ...existing,
      ...input,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: Date.now(),
    };

    this.reminders[index] = updated;
    return updated;
  }

  delete(id: string): boolean {
    const index = this.reminders.findIndex(r => r.id === id);
    if (index === -1) {
      return false;
    }
    this.reminders.splice(index, 1);
    return true;
  }

  enable(id: string): Reminder {
    return this.update({ id, isEnabled: true });
  }

  disable(id: string): Reminder {
    return this.update({ id, isEnabled: false });
  }

  calculateNextDate(reminder: Reminder, fromDate: number = Date.now()): number {
    let next = getDayStart(reminder.nextDate);
    const maxIterations = 1000;
    let iterations = 0;

    while (next <= fromDate && iterations < maxIterations) {
      switch (reminder.frequency) {
        case ReminderFrequency.DAILY:
          next = addDays(next, 1);
          break;
        case ReminderFrequency.WEEKLY:
          next = addWeeks(next, 1);
          break;
        case ReminderFrequency.MONTHLY:
          next = addMonths(next, 1);
          break;
        case ReminderFrequency.YEARLY:
          next = addYears(next, 1);
          break;
        case ReminderFrequency.CUSTOM:
          next = addDays(next, reminder.intervalDays ?? 1);
          break;
      }
      iterations++;
    }

    return next;
  }

  refreshNextDate(id: string): Reminder {
    const reminder = this.getById(id);
    if (!reminder) {
      throw new Error(`Reminder not found: ${id}`);
    }

    const newNextDate = this.calculateNextDate(reminder);
    return this.update({ id, nextDate: newNextDate });
  }

  refreshAllNextDates(): Reminder[] {
    return this.reminders.map(r => {
      const newNextDate = this.calculateNextDate(r);
      if (newNextDate !== r.nextDate) {
        return this.update({ id: r.id, nextDate: newNextDate });
      }
      return r;
    });
  }

  getUpcomingAlerts(referenceTime: number = Date.now(), daysAhead: number = 7): ReminderAlert[] {
    const alerts: ReminderAlert[] = [];
    const now = getDayStart(referenceTime);
    const futureLimit = addDays(now, daysAhead);

    for (const reminder of this.reminders) {
      if (!reminder.isEnabled) continue;
      if (reminder.endDate && now > reminder.endDate) continue;

      const nextDate = this.calculateNextDate(reminder, now);

      if (reminder.endDate && nextDate > reminder.endDate) continue;

      const alertStart = addDays(nextDate, -(reminder.advanceDays ?? 1));

      if (alertStart <= futureLimit) {
        const daysUntil = daysBetween(now, nextDate);
        alerts.push({
          reminderId: reminder.id,
          name: reminder.name,
          type: reminder.type,
          amount: reminder.amount,
          categoryId: reminder.categoryId,
          dueDate: nextDate,
          daysUntilDue: daysUntil,
          isOverdue: daysUntil < 0,
        });
      }
    }

    return alerts.sort((a, b) => a.dueDate - b.dueDate);
  }

  getOverdue(referenceTime: number = Date.now()): ReminderAlert[] {
    return this.getUpcomingAlerts(referenceTime, 0).filter(a => a.isOverdue);
  }

  getDueToday(referenceTime: number = Date.now()): ReminderAlert[] {
    return this.getUpcomingAlerts(referenceTime, 0).filter(a => a.daysUntilDue === 0);
  }

  getDueThisWeek(referenceTime: number = Date.now()): ReminderAlert[] {
    return this.getUpcomingAlerts(referenceTime, 7);
  }

  getDueThisMonth(referenceTime: number = Date.now()): ReminderAlert[] {
    return this.getUpcomingAlerts(referenceTime, 30);
  }

  markAsPaid(id: string): Reminder {
    const reminder = this.refreshNextDate(id);
    return reminder;
  }

  toJSON(): Reminder[] {
    return [...this.reminders];
  }
}
