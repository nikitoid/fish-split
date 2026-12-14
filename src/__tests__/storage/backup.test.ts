import { describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT,
  BACKUP_SCHEMA_VERSION,
  buildBackupFilename,
  createFullExport,
  createSingleTripExport,
  parseBackupJson,
  serializeBackup,
} from '../../storage/backup';
import type { TripBundle } from '../../types';

const SAMPLE_BUNDLE: TripBundle = {
  trip: {
    id: 'trip-1',
    title: 'Рыбинка',
    date: '2026-08-10',
    currency: 'RUB',
    status: 'active',
    joinCode: 'RBN123',
    createdAt: 1000,
    updatedAt: 2000,
  },
  participants: [
    { id: 'p1', tripId: 'trip-1', name: 'Иван', createdAt: 1000, updatedAt: 1000 },
  ],
  expenses: [
    {
      id: 'e1',
      tripId: 'trip-1',
      amountCents: 50000,
      payerId: 'p1',
      participantIds: ['p1'],
      category: 'bait',
      comment: 'Прикормка',
      createdAt: 1500,
      updatedAt: 1500,
    },
  ],
  payments: [
    {
      id: 'p2__p1',
      tripId: 'trip-1',
      fromId: 'p2',
      toId: 'p1',
      amountCents: 25000,
      paid: true,
      updatedAt: 1800,
    },
  ],
};

describe('backup', () => {
  it('сериализует и парсит экспорт одной вылазки', () => {
    const payload = createSingleTripExport(SAMPLE_BUNDLE, 5000);
    const json = serializeBackup(payload);
    const parsed = parseBackupJson(json);

    expect(parsed.format).toBe(BACKUP_FORMAT);
    expect(parsed.version).toBe(BACKUP_SCHEMA_VERSION);
    expect(parsed.scope).toBe('trip');
    if (parsed.scope !== 'trip') {
      throw new Error('Expected trip scope');
    }
    expect(parsed.trip).toEqual(SAMPLE_BUNDLE);
  });

  it('сериализует и парсит полный экспорт всех вылазок, друзей и настроек', () => {
    const payload = createFullExport(
      {
        trips: [SAMPLE_BUNDLE],
        friends: [{ name: 'Иван', lastUsedAt: 2000, usageCount: 3 }],
        settings: { roundSettlements: false, theme: 'dark' },
      },
      9000,
    );
    const parsed = parseBackupJson(serializeBackup(payload));

    expect(parsed.scope).toBe('all');
    if (parsed.scope !== 'all') {
      throw new Error('Expected all scope');
    }
    expect(parsed.trips).toEqual([SAMPLE_BUNDLE]);
    expect(parsed.friends).toEqual([{ name: 'Иван', lastUsedAt: 2000, usageCount: 3 }]);
    expect(parsed.settings).toEqual({ roundSettlements: false, theme: 'dark' });
  });

  it('отклоняет некорректный JSON, чужой формат, неподдерживаемую версию и float amountCents', () => {
    expect(() => parseBackupJson('{broken')).toThrow(/корректным JSON/i);
    expect(() => parseBackupJson(JSON.stringify({ format: 'other', version: 1 }))).toThrow(
      /формату Fish&Split/i,
    );
    expect(() =>
      parseBackupJson(JSON.stringify({ format: BACKUP_FORMAT, version: 99, scope: 'all', trips: [] })),
    ).toThrow(/версия формата/i);

    const brokenBundle: TripBundle = {
      ...SAMPLE_BUNDLE,
      expenses: [
        {
          ...SAMPLE_BUNDLE.expenses[0],
          amountCents: 12.5,
        },
      ],
    };
    const brokenJson = serializeBackup(createSingleTripExport(brokenBundle));
    expect(() => parseBackupJson(brokenJson)).toThrow(/целым положительным числом/i);
  });

  it('формирует понятные имена файлов для одной вылазки и полного бэкапа', () => {
    const fixedDate = new Date('2026-08-12T10:00:00Z');
    expect(buildBackupFilename('trip', SAMPLE_BUNDLE.trip, fixedDate)).toBe(
      'fishsplit-trip-rybinka-2026-08-10.json',
    );
    expect(buildBackupFilename('all', undefined, fixedDate)).toBe(
      'fishsplit-backup-2026-08-12.json',
    );
  });
});
