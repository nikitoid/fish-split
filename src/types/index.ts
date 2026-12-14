export type CurrencyCode = 'RUB' | 'USD' | 'EUR' | 'KZT' | 'BYN';

export type ExpenseCategoryId =
  | 'bait'      // Рыбалка
  | 'food'      // Еда и шашлык
  | 'drinks'    // Пиво и напитки
  | 'fuel'      // Бензин и дорога
  | 'gear'      // Кальян
  | 'other';    // Прочее

export interface Participant {
  id: string;
  tripId: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

export interface Expense {
  id: string;
  tripId: string;
  amountCents: number;
  payerId: string;
  participantIds: string[]; // минимум 1 участник
  category: ExpenseCategoryId;
  comment: string;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

export interface PaymentRecord {
  id: string; // детерминированный ключ, напр. `${fromId}__${toId}` или uuid
  tripId: string;
  fromId: string;
  toId: string;
  amountCents: number;
  paid: boolean;
  updatedAt: number;
}

export interface Trip {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  currency: CurrencyCode;
  status: 'active' | 'completed';
  joinCode: string; // 6-значный код для совместного доступа
  ownerUid?: string;
  memberUids?: string[];
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

export interface TripBundle {
  trip: Trip;
  participants: Participant[];
  expenses: Expense[];
  payments: PaymentRecord[];
}

export type ThemeMode = 'system' | 'light' | 'dark';

export interface AppSettings {
  roundSettlements: boolean; // true = до целых (₽), false = с копейками
  theme: ThemeMode;
}

export type SyncStatus = 'local' | 'pending' | 'syncing' | 'synced' | 'error';

export type OutboxEntityType = 'trip' | 'participant' | 'expense' | 'payment';

export interface OutboxOperation {
  id: string;
  tripId: string;
  entityType: OutboxEntityType;
  entityId: string;
  action: 'upsert' | 'delete';
  payload: unknown;
  createdAt: number;
  retryCount: number;
}

export interface FriendSuggestion {
  name: string;
  lastUsedAt: number;
  usageCount: number;
}

export interface ParticipantSummary {
  participantId: string;
  name: string;
  paidCents: number;
  shareCents: number;
  balanceCents: number;
}

export interface Transfer {
  fromId: string;
  toId: string;
  amountCents: number;
}

export interface TransferWithStatus extends Transfer {
  paymentId: string;
  tripId: string;
  paid: boolean;
}

export interface CategoryTotal {
  category: ExpenseCategoryId;
  amountCents: number;
  percentage: number;
  count: number;
}

export interface TripCardSummary {
  totalCents: number;
  participantCount: number;
  participantNames: string[];
}
