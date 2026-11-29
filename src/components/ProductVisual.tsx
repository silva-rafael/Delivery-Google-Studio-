import { Coffee, Cookie, Flame, UtensilsCrossed } from 'lucide-react';
import { useEffect, useState } from 'react';

interface ProductVisualProps {
  imageUrl: string;
  name: string;
  category: string;
  categoryLabel?: string;
  className?: string;
}

export function ProductVisual({
  imageUrl,
  name,
  category,
  categoryLabel,
  className = '',
}: ProductVisualProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [imageUrl]);

  if (imageUrl && !hasError) {
    return (
      <div className={`relative overflow-hidden bg-zinc-100 dark:bg-zinc-800 ${className}`}>
        <img
          src={imageUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const key = `${category} ${categoryLabel || ''}`.toLowerCase();
  const Icon =
    key.includes('bebida') || key.includes('suco') || key.includes('shake')
      ? Coffee
      : key.includes('sobremesa') || key.includes('doce')
        ? Cookie
        : key.includes('combo')
          ? Flame
          : UtensilsCrossed;

  return (
    <div
      className={`relative overflow-hidden bg-zinc-100 dark:bg-zinc-800/90 border-b border-zinc-200/80 dark:border-zinc-700/80 flex flex-col items-center justify-center p-6 text-center ${className}`}
    >
      <div className="w-12 h-12 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-700 dark:text-zinc-200 mb-3 shadow-xs">
        <Icon className="w-5 h-5" />
      </div>
      <span className="font-display text-sm font-semibold text-zinc-800 dark:text-zinc-200 line-clamp-2 max-w-[18ch]">
        {name}
      </span>
    </div>
  );
}
