export interface ItemRatingRecord {
  sum: number;
  count: number;
  average: number;
  userRating?: number;
}

export type ItemRatingsMap = Record<string, ItemRatingRecord>;

const RATINGS_STORAGE_KEY = 'brasa_pao_ratings_v1';

export function loadItemRatings(): ItemRatingsMap {
  try {
    const raw = window.localStorage.getItem(RATINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    const clean: ItemRatingsMap = {};
    for (const [itemId, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const rec = val as Record<string, unknown>;
      const sum = typeof rec.sum === 'number' && Number.isFinite(rec.sum) ? rec.sum : 0;
      const count =
        typeof rec.count === 'number' && Number.isFinite(rec.count) && rec.count >= 0
          ? Math.round(rec.count)
          : 0;
      const average =
        count > 0
          ? Number((sum / count).toFixed(2))
          : typeof rec.average === 'number' && Number.isFinite(rec.average)
            ? rec.average
            : 0;
      const userRating =
        typeof rec.userRating === 'number' && rec.userRating >= 1 && rec.userRating <= 5
          ? Math.round(rec.userRating)
          : undefined;

      if (count > 0) {
        clean[itemId] = { sum, count, average, userRating };
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveItemRatings(ratings: ItemRatingsMap): void {
  try {
    window.localStorage.setItem(RATINGS_STORAGE_KEY, JSON.stringify(ratings));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function applyItemRating(
  current: ItemRatingsMap,
  itemId: string,
  stars: number
): ItemRatingsMap {
  const clamped = Math.max(1, Math.min(5, Math.round(stars)));
  const existing = current[itemId];

  if (!existing) {
    return {
      ...current,
      [itemId]: {
        sum: clamped,
        count: 1,
        average: clamped,
        userRating: clamped,
      },
    };
  }

  const prevUser = existing.userRating;
  const nextSum =
    typeof prevUser === 'number'
      ? Math.max(0, existing.sum - prevUser + clamped)
      : existing.sum + clamped;
  const nextCount = typeof prevUser === 'number' ? Math.max(1, existing.count) : existing.count + 1;
  const nextAverage = Number((nextSum / nextCount).toFixed(2));

  return {
    ...current,
    [itemId]: {
      sum: nextSum,
      count: nextCount,
      average: nextAverage,
      userRating: clamped,
    },
  };
}
