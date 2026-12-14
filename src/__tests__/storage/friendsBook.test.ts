import { beforeEach, describe, expect, it } from 'vitest';
import { resetDB } from '../../storage/db';
import { getFriendSuggestions, recordFriends } from '../../storage/friendsBook';

describe('friendsBook', () => {
  beforeEach(async () => {
    await resetDB();
  });

  it('deduplicates names ignoring extra whitespace and case while preserving nice capitalization', async () => {
    await recordFriends(['  Алексей  ', 'иван', '   ', ''], 1000);
    await recordFriends(['алексей', 'Иван', '  Иван   Петров  '], 2000);
    await recordFriends(['иван петров'], 3000);

    const suggestions = await getFriendSuggestions();

    expect(suggestions).toHaveLength(3);

    const alex = suggestions.find((s) => s.name.toLowerCase() === 'алексей');
    const ivan = suggestions.find((s) => s.name.toLowerCase() === 'иван');
    const ivanPetrov = suggestions.find((s) => s.name.toLowerCase() === 'иван петров');

    expect(alex).toEqual({
      name: 'Алексей',
      usageCount: 2,
      lastUsedAt: 2000,
    });
    expect(ivan).toEqual({
      name: 'Иван',
      usageCount: 2,
      lastUsedAt: 2000,
    });
    expect(ivanPetrov).toEqual({
      name: 'Иван Петров',
      usageCount: 2,
      lastUsedAt: 3000,
    });
  });

  it('counts duplicate occurrences within the same batch only once', async () => {
    await recordFriends(['Дмитрий', 'дмитрий', '  Дмитрий  '], 1500);

    const suggestions = await getFriendSuggestions();
    expect(suggestions).toEqual([
      {
        name: 'Дмитрий',
        usageCount: 1,
        lastUsedAt: 1500,
      },
    ]);
  });

  it('sorts suggestions by usageCount desc then lastUsedAt desc', async () => {
    await recordFriends(['Борис'], 1000);
    await recordFriends(['Антон'], 2000);
    await recordFriends(['Виктор'], 3000);
    await recordFriends(['Борис'], 4000);
    await recordFriends(['Антон'], 5000);

    const suggestions = await getFriendSuggestions();
    expect(suggestions.map((s) => s.name)).toEqual(['Антон', 'Борис', 'Виктор']);
  });

  it('excludes names already in the current trip (case and whitespace insensitive)', async () => {
    await recordFriends(['Иван', 'Пётр', 'Сергей'], 1000);

    const filtered = await getFriendSuggestions(['  иван ', 'СЕРГЕЙ']);
    expect(filtered.map((s) => s.name)).toEqual(['Пётр']);
  });
});
