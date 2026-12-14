import type {
  AppSettings,
  CurrencyCode,
  Expense,
  ExpenseCategoryId,
  FriendSuggestion,
  Participant,
  PaymentRecord,
  ThemeMode,
  Trip,
  TripBundle,
} from '../types';

export const BACKUP_FORMAT = 'fishsplit-backup' as const;
export const BACKUP_SCHEMA_VERSION = 1 as const;

export interface TripExportFile {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_SCHEMA_VERSION;
  exportedAt: number;
  scope: 'trip';
  trip: TripBundle;
}

export interface FullExportFile {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_SCHEMA_VERSION;
  exportedAt: number;
  scope: 'all';
  trips: TripBundle[];
  friends?: FriendSuggestion[];
  settings?: AppSettings;
}

export type BackupFilePayload = TripExportFile | FullExportFile;

export interface ImportBackupResult {
  scope: 'trip' | 'all';
  addedTrips: number;
  mergedTrips: number;
  totalTrips: number;
  importedFriendsCount: number;
  settingsApplied: boolean;
}

const VALID_CURRENCIES = new Set<CurrencyCode>(['RUB', 'USD', 'EUR', 'KZT', 'BYN']);
const VALID_CATEGORIES = new Set<ExpenseCategoryId>([
  'bait',
  'food',
  'drinks',
  'fuel',
  'gear',
  'other',
]);
const VALID_THEMES = new Set<ThemeMode>(['system', 'light', 'dark']);

const CYRILLIC_TRANSLIT: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

function slugifyTitle(title: string): string {
  const transliterated = title
    .trim()
    .toLowerCase()
    .split('')
    .map((char) => CYRILLIC_TRANSLIT[char] ?? char)
    .join('');

  const cleaned = transliterated
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');

  return cleaned || 'trip';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function parseTrip(raw: unknown, context: string): Trip {
  if (!isRecord(raw)) {
    throw new Error(`Некорректные данные поездки (${context})`);
  }
  if (!isNonEmptyString(raw.id)) {
    throw new Error(`Отсутствует ID поездки (${context})`);
  }
  if (typeof raw.title !== 'string') {
    throw new Error(`Отсутствует название поездки (${context})`);
  }
  if (typeof raw.date !== 'string') {
    throw new Error(`Отсутствует дата поездки (${context})`);
  }
  if (typeof raw.currency !== 'string' || !VALID_CURRENCIES.has(raw.currency as CurrencyCode)) {
    throw new Error(`Неподдерживаемая валюта в поездке (${context})`);
  }
  if (raw.status !== 'active' && raw.status !== 'completed') {
    throw new Error(`Некорректный статус поездки (${context})`);
  }
  if (typeof raw.joinCode !== 'string') {
    throw new Error(`Отсутствует код приглашения (${context})`);
  }
  if (!isFiniteNumber(raw.createdAt) || !isFiniteNumber(raw.updatedAt)) {
    throw new Error(`Некорректные временные метки поездки (${context})`);
  }
  if (raw.ownerUid !== undefined && typeof raw.ownerUid !== 'string') {
    throw new Error(`Некорректный ownerUid поездки (${context})`);
  }
  if (
    raw.memberUids !== undefined &&
    (!Array.isArray(raw.memberUids) || raw.memberUids.some((uid) => typeof uid !== 'string'))
  ) {
    throw new Error(`Некорректный список memberUids (${context})`);
  }
  if (raw.deleted !== undefined && typeof raw.deleted !== 'boolean') {
    throw new Error(`Некорректный флаг deleted поездки (${context})`);
  }

  return {
    id: raw.id,
    title: raw.title,
    date: raw.date,
    currency: raw.currency as CurrencyCode,
    status: raw.status,
    joinCode: raw.joinCode,
    ...(raw.ownerUid !== undefined ? { ownerUid: raw.ownerUid } : {}),
    ...(raw.memberUids !== undefined ? { memberUids: [...raw.memberUids] } : {}),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    ...(raw.deleted !== undefined ? { deleted: raw.deleted } : {}),
  };
}

function parseParticipant(raw: unknown, context: string): Participant {
  if (!isRecord(raw)) {
    throw new Error(`Некорректный участник (${context})`);
  }
  if (!isNonEmptyString(raw.id) || !isNonEmptyString(raw.tripId)) {
    throw new Error(`Участник без ID или tripId (${context})`);
  }
  if (!isNonEmptyString(raw.name)) {
    throw new Error(`Участник без имени (${context})`);
  }
  if (!isFiniteNumber(raw.createdAt) || !isFiniteNumber(raw.updatedAt)) {
    throw new Error(`Некорректные временные метки участника (${context})`);
  }
  if (raw.deleted !== undefined && typeof raw.deleted !== 'boolean') {
    throw new Error(`Некорректный флаг deleted участника (${context})`);
  }

  return {
    id: raw.id,
    tripId: raw.tripId,
    name: raw.name,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    ...(raw.deleted !== undefined ? { deleted: raw.deleted } : {}),
  };
}

function parseExpense(raw: unknown, context: string): Expense {
  if (!isRecord(raw)) {
    throw new Error(`Некорректная трата (${context})`);
  }
  if (!isNonEmptyString(raw.id) || !isNonEmptyString(raw.tripId)) {
    throw new Error(`Трата без ID или tripId (${context})`);
  }
  if (typeof raw.amountCents !== 'number' || !Number.isInteger(raw.amountCents) || raw.amountCents <= 0) {
    throw new Error(`Сумма траты должна быть целым положительным числом копеек (${context})`);
  }
  if (!isNonEmptyString(raw.payerId)) {
    throw new Error(`Трата без плательщика (${context})`);
  }
  if (
    !Array.isArray(raw.participantIds) ||
    raw.participantIds.length === 0 ||
    raw.participantIds.some((id) => !isNonEmptyString(id))
  ) {
    throw new Error(`Трата должна содержать хотя бы одного участника (${context})`);
  }
  if (
    typeof raw.category !== 'string' ||
    !VALID_CATEGORIES.has(raw.category as ExpenseCategoryId)
  ) {
    throw new Error(`Некорректная категория траты (${context})`);
  }
  if (typeof raw.comment !== 'string') {
    throw new Error(`Некорректный комментарий траты (${context})`);
  }
  if (!isFiniteNumber(raw.createdAt) || !isFiniteNumber(raw.updatedAt)) {
    throw new Error(`Некорректные временные метки траты (${context})`);
  }
  if (raw.deleted !== undefined && typeof raw.deleted !== 'boolean') {
    throw new Error(`Некорректный флаг deleted траты (${context})`);
  }

  return {
    id: raw.id,
    tripId: raw.tripId,
    amountCents: raw.amountCents,
    payerId: raw.payerId,
    participantIds: [...raw.participantIds],
    category: raw.category as ExpenseCategoryId,
    comment: raw.comment,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    ...(raw.deleted !== undefined ? { deleted: raw.deleted } : {}),
  };
}

function parsePayment(raw: unknown, context: string): PaymentRecord {
  if (!isRecord(raw)) {
    throw new Error(`Некорректная запись оплаты (${context})`);
  }
  if (
    !isNonEmptyString(raw.id) ||
    !isNonEmptyString(raw.tripId) ||
    !isNonEmptyString(raw.fromId) ||
    !isNonEmptyString(raw.toId)
  ) {
    throw new Error(`Запись оплаты с пустыми идентификаторами (${context})`);
  }
  if (
    typeof raw.amountCents !== 'number' ||
    !Number.isInteger(raw.amountCents) ||
    raw.amountCents < 0
  ) {
    throw new Error(`Сумма оплаты должна быть целым неотрицательным числом (${context})`);
  }
  if (typeof raw.paid !== 'boolean') {
    throw new Error(`Некорректный статус оплаты (${context})`);
  }
  if (!isFiniteNumber(raw.updatedAt)) {
    throw new Error(`Некорректная метка времени оплаты (${context})`);
  }

  return {
    id: raw.id,
    tripId: raw.tripId,
    fromId: raw.fromId,
    toId: raw.toId,
    amountCents: raw.amountCents,
    paid: raw.paid,
    updatedAt: raw.updatedAt,
  };
}

function parseTripBundle(raw: unknown, context: string): TripBundle {
  if (!isRecord(raw)) {
    throw new Error(`Некорректная структура вылазки (${context})`);
  }

  const trip = parseTrip(raw.trip, context);

  if (!Array.isArray(raw.participants)) {
    throw new Error(`Отсутствует список участников (${context})`);
  }
  if (!Array.isArray(raw.expenses)) {
    throw new Error(`Отсутствует список трат (${context})`);
  }
  if (!Array.isArray(raw.payments)) {
    throw new Error(`Отсутствует список оплат (${context})`);
  }

  const participants = raw.participants.map((item, idx) =>
    parseParticipant(item, `${context}.participants[${idx}]`),
  );
  const expenses = raw.expenses.map((item, idx) =>
    parseExpense(item, `${context}.expenses[${idx}]`),
  );
  const payments = raw.payments.map((item, idx) =>
    parsePayment(item, `${context}.payments[${idx}]`),
  );

  return {
    trip,
    participants,
    expenses,
    payments,
  };
}

function parseFriends(raw: unknown): FriendSuggestion[] | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!Array.isArray(raw)) {
    throw new Error('Некорректный список друзей в файле резервной копии');
  }

  return raw.map((item, idx) => {
    if (!isRecord(item)) {
      throw new Error(`Некорректная запись друга [${idx}]`);
    }
    if (!isNonEmptyString(item.name)) {
      throw new Error(`Запись друга [${idx}] без имени`);
    }
    if (!isFiniteNumber(item.lastUsedAt) || !isFiniteNumber(item.usageCount)) {
      throw new Error(`Некорректные метаданные друга [${idx}]`);
    }
    return {
      name: item.name,
      lastUsedAt: item.lastUsedAt,
      usageCount: item.usageCount,
    };
  });
}

function parseSettings(raw: unknown): AppSettings | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!isRecord(raw)) {
    throw new Error('Некорректный блок настроек в файле резервной копии');
  }
  if (typeof raw.roundSettlements !== 'boolean') {
    throw new Error('Некорректное значение roundSettlements в настройках');
  }
  if (typeof raw.theme !== 'string' || !VALID_THEMES.has(raw.theme as ThemeMode)) {
    throw new Error('Некорректная тема оформления в настройках');
  }

  return {
    roundSettlements: raw.roundSettlements,
    theme: raw.theme as ThemeMode,
  };
}

/** Wraps a single TripBundle into an exportable backup payload. */
export function createSingleTripExport(
  bundle: TripBundle,
  exportedAt = Date.now(),
): TripExportFile {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_SCHEMA_VERSION,
    exportedAt,
    scope: 'trip',
    trip: bundle,
  };
}

/** Wraps all trips, friends book, and app settings into a full backup payload. */
export function createFullExport(
  input: {
    trips: TripBundle[];
    friends?: FriendSuggestion[];
    settings?: AppSettings;
  },
  exportedAt = Date.now(),
): FullExportFile {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_SCHEMA_VERSION,
    exportedAt,
    scope: 'all',
    trips: input.trips,
    ...(input.friends ? { friends: input.friends } : {}),
    ...(input.settings ? { settings: input.settings } : {}),
  };
}

/** Serializes a backup payload to pretty-printed JSON. */
export function serializeBackup(payload: BackupFilePayload): string {
  return JSON.stringify(payload, null, 2);
}

/** Builds a descriptive JSON filename for either a single trip or a full backup. */
export function buildBackupFilename(
  scope: 'trip' | 'all',
  trip?: Pick<Trip, 'title' | 'date'>,
  now = new Date(),
): string {
  const isoToday = now.toISOString().slice(0, 10);
  if (scope === 'trip' && trip) {
    const slug = slugifyTitle(trip.title);
    const safeDate = trip.date.trim().replace(/[^0-9-]+/g, '') || isoToday;
    return `fishsplit-trip-${slug}-${safeDate}.json`;
  }
  return `fishsplit-backup-${isoToday}.json`;
}

/** Parses and strictly validates a Fish&Split JSON backup file. */
export function parseBackupJson(rawText: string): BackupFilePayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Файл не является корректным JSON');
  }

  if (!isRecord(parsed)) {
    throw new Error('Некорректная структура файла резервной копии');
  }

  if (parsed.format !== BACKUP_FORMAT) {
    throw new Error('Этот файл не относится к формату Fish&Split');
  }

  if (parsed.version !== BACKUP_SCHEMA_VERSION) {
    throw new Error(`Неподдерживаемая версия формата резервной копии: ${String(parsed.version)}`);
  }

  const exportedAt = isFiniteNumber(parsed.exportedAt) ? parsed.exportedAt : Date.now();

  if (parsed.scope === 'trip') {
    const tripBundle = parseTripBundle(parsed.trip, 'trip');
    return {
      format: BACKUP_FORMAT,
      version: BACKUP_SCHEMA_VERSION,
      exportedAt,
      scope: 'trip',
      trip: tripBundle,
    };
  }

  if (parsed.scope === 'all') {
    if (!Array.isArray(parsed.trips)) {
      throw new Error('В файле полного бэкапа отсутствует список вылазок');
    }
    const trips = parsed.trips.map((bundle, idx) =>
      parseTripBundle(bundle, `trips[${idx}]`),
    );
    const friends = parseFriends(parsed.friends);
    const settings = parseSettings(parsed.settings);

    return {
      format: BACKUP_FORMAT,
      version: BACKUP_SCHEMA_VERSION,
      exportedAt,
      scope: 'all',
      trips,
      ...(friends !== undefined ? { friends } : {}),
      ...(settings !== undefined ? { settings } : {}),
    };
  }

  throw new Error('Неизвестный тип резервной копии (scope)');
}

/** Formats a concise user-facing summary message after importing a backup file. */
export function formatImportSuccessMessage(result: ImportBackupResult): string {
  const parts: string[] = [];
  if (result.addedTrips > 0) {
    parts.push(`добавлено вылазок: ${result.addedTrips}`);
  }
  if (result.mergedTrips > 0) {
    parts.push(`обновлено вылазок: ${result.mergedTrips}`);
  }
  if (parts.length === 0) {
    if (result.importedFriendsCount > 0 || result.settingsApplied) {
      return 'Настройки и книга друзей импортированы';
    }
    return 'Резервная копия импортирована';
  }
  return `Импорт завершён: ${parts.join(', ')}`;
}
