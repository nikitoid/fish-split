import type { FriendSuggestion } from '../types';
import { idbGetAll, idbPutMany } from './db';

interface FriendRecord extends FriendSuggestion {
  normalizedName: string;
}

function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

function normalizeNameKey(cleanedName: string): string {
  return cleanedName.toLocaleLowerCase('ru-RU');
}

function isAllLowercase(name: string): boolean {
  return name === name.toLocaleLowerCase('ru-RU');
}

function pickDisplayName(existingName: string, incomingName: string): string {
  if (isAllLowercase(existingName) && !isAllLowercase(incomingName)) {
    return incomingName;
  }
  if (!isAllLowercase(existingName) && isAllLowercase(incomingName)) {
    return existingName;
  }
  return incomingName;
}

export async function recordFriends(names: string[], now = Date.now()): Promise<void> {
  const uniqueIncoming = new Map<string, string>();

  for (const rawName of names) {
    const cleaned = cleanName(rawName);
    if (!cleaned) {
      continue;
    }
    const key = normalizeNameKey(cleaned);
    const prev = uniqueIncoming.get(key);
    uniqueIncoming.set(key, prev ? pickDisplayName(prev, cleaned) : cleaned);
  }

  if (uniqueIncoming.size === 0) {
    return;
  }

  const existingRecords = await idbGetAll<FriendRecord>('friends');
  const existingByKey = new Map<string, FriendRecord>(
    existingRecords.map((record) => [record.normalizedName, record]),
  );

  const toSave: FriendRecord[] = [];
  for (const [key, displayName] of uniqueIncoming.entries()) {
    const existing = existingByKey.get(key);
    if (existing) {
      toSave.push({
        normalizedName: key,
        name: pickDisplayName(existing.name, displayName),
        usageCount: existing.usageCount + 1,
        lastUsedAt: Math.max(existing.lastUsedAt, now),
      });
    } else {
      toSave.push({
        normalizedName: key,
        name: displayName,
        usageCount: 1,
        lastUsedAt: now,
      });
    }
  }

  await idbPutMany('friends', toSave);
}

export async function getFriendSuggestions(
  excludeNames: string[] = [],
): Promise<FriendSuggestion[]> {
  const excludedKeys = new Set<string>();
  for (const raw of excludeNames) {
    const cleaned = cleanName(raw);
    if (cleaned) {
      excludedKeys.add(normalizeNameKey(cleaned));
    }
  }

  const records = await idbGetAll<FriendRecord>('friends');

  return records
    .filter((record) => !excludedKeys.has(record.normalizedName))
    .map(({ name, lastUsedAt, usageCount }) => ({
      name,
      lastUsedAt,
      usageCount,
    }))
    .sort((a, b) => {
      if (b.usageCount !== a.usageCount) {
        return b.usageCount - a.usageCount;
      }
      if (b.lastUsedAt !== a.lastUsedAt) {
        return b.lastUsedAt - a.lastUsedAt;
      }
      return a.name.localeCompare(b.name, 'ru');
    });
}
