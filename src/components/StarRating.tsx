import { Star } from 'lucide-react';
import { useState } from 'react';
import type { ItemRatingRecord } from '../utils/itemRatings';

interface StarRatingProps {
  itemName: string;
  rating?: ItemRatingRecord;
  onRate: (stars: number) => void;
}

export function StarRating({ itemName, rating, onRate }: StarRatingProps) {
  const [hoveredStar, setHoveredStar] = useState<number | null>(null);

  const count = rating?.count ?? 0;
  const average = rating?.average ?? 0;
  const userRating = rating?.userRating;
  const displayValue = hoveredStar ?? (userRating ?? Math.round(average));
  const isPopular = count > 0 && average >= 4.5;

  return (
    <div
      className="flex items-center justify-between gap-2 py-2"
      onMouseLeave={() => setHoveredStar(null)}
    >
      <div
        className="flex items-center gap-0.5"
        role="group"
        aria-label={`Avaliar ${itemName} de 1 a 5 estrelas`}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= displayValue;
          return (
            <button
              key={star}
              type="button"
              onClick={() => onRate(star)}
              onMouseEnter={() => setHoveredStar(star)}
              onFocus={() => setHoveredStar(star)}
              onBlur={() => setHoveredStar(null)}
              aria-label={`Dar ${star} ${star === 1 ? 'estrela' : 'estrelas'} para ${itemName}`}
              aria-pressed={userRating === star}
              className="p-1 rounded-md hover:bg-amber-50 dark:hover:bg-amber-950/50 focus-visible:outline-2 focus-visible:outline-orange-600 transition-colors"
            >
              <Star
                className={`w-4 h-4 transition-colors ${
                  filled
                    ? 'fill-amber-400 text-amber-500'
                    : 'text-zinc-300 dark:text-zinc-600 hover:text-amber-400'
                }`}
              />
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 min-w-0">
        {count > 0 ? (
          <>
            <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums">
              {average.toFixed(1).replace('.', ',')}
            </span>
            <span className="font-mono tabular-nums text-zinc-400 dark:text-zinc-500">
              ({count})
            </span>
            {isPopular && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
                  Popular
                </span>
              </>
            )}
          </>
        ) : (
          <span className="text-zinc-400 dark:text-zinc-500 whitespace-nowrap">Avaliar</span>
        )}
      </div>
    </div>
  );
}
