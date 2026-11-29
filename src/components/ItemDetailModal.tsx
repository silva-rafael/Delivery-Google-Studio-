import { Check, Clock, Heart, Minus, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { MenuItem, MenuItemOption } from '../types';
import type { ItemRatingRecord } from '../utils/itemRatings';
import { formatBRL } from '../utils/whatsapp';
import { ProductVisual } from './ProductVisual';
import { StarRating } from './StarRating';

interface ItemDetailModalProps {
  item: MenuItem | null;
  categoryLabel: string;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  rating?: ItemRatingRecord;
  onRate?: (stars: number) => void;
  onClose: () => void;
  onAdd: (
    item: MenuItem,
    quantity: number,
    notes: string,
    selectedOptions: MenuItemOption[]
  ) => void;
}

export function ItemDetailModal({
  item,
  categoryLabel,
  isFavorite = false,
  onToggleFavorite,
  rating,
  onRate,
  onClose,
  onAdd,
}: ItemDetailModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([]);

  useEffect(() => {
    setQuantity(1);
    setNotes('');
    setSelectedOptionIds([]);
  }, [item?.id]);

  if (!item) return null;

  const availableOptions = item.options || [];
  const selectedOptions = availableOptions.filter((opt) =>
    selectedOptionIds.includes(opt.id)
  );
  const optionsDelta = selectedOptions.reduce((sum, opt) => sum + opt.priceDelta, 0);
  const unitPrice = item.price + optionsDelta;

  const toggleOption = (optionId: string) => {
    setSelectedOptionIds((prev) =>
      prev.includes(optionId)
        ? prev.filter((id) => id !== optionId)
        : [...prev, optionId]
    );
  };

  const handleConfirm = () => {
    onAdd(item, quantity, notes.trim(), selectedOptions);
    setQuantity(1);
    setNotes('');
    setSelectedOptionIds([]);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative aspect-[4/3] w-full shrink-0">
          <ProductVisual
            imageUrl={item.imageUrl}
            name={item.name}
            category={item.category}
            categoryLabel={categoryLabel}
            className="h-full w-full"
          />
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-pressed={isFavorite}
              aria-label={
                isFavorite
                  ? `Remover ${item.name} dos favoritos`
                  : `Favoritar ${item.name}`
              }
              className="absolute top-3 left-3 h-10 w-10 rounded-full bg-white/95 dark:bg-zinc-900/95 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center hover:bg-white dark:hover:bg-zinc-800 transition-colors"
            >
              <Heart
                className={`w-4 h-4 transition-colors ${
                  isFavorite
                    ? 'fill-rose-500 text-rose-500'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-rose-500'
                }`}
              />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes"
            className="absolute top-3 right-3 h-10 w-10 rounded-full bg-white/95 dark:bg-zinc-900/95 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center hover:bg-white dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 mb-2">
            <span>{categoryLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {item.prepTimeMinutes} min
            </span>
            {item.featured && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-orange-700 dark:text-orange-400 font-medium">Favorito da casa</span>
              </>
            )}
          </div>

          <div className="flex items-start justify-between gap-4 mb-3">
            <h3 id="item-modal-title" className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
              {item.name}
            </h3>
            <span className="font-mono text-lg font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums shrink-0">
              {formatBRL(item.price)}
            </span>
          </div>

          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed mb-3">
            {item.description}
          </p>

          {onRate && (
            <div className="mb-4 border-y border-zinc-100 dark:border-zinc-800">
              <StarRating itemName={item.name} rating={rating} onRate={onRate} />
            </div>
          )}

          {availableOptions.length > 0 && (
            <div className="mb-5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Adicionais e modificações
                </span>
                {selectedOptions.length > 0 && (
                  <span className="text-xs font-mono text-orange-700 dark:text-orange-400 tabular-nums">
                    {selectedOptions.length}{' '}
                    {selectedOptions.length === 1 ? 'selecionada' : 'selecionadas'}
                  </span>
                )}
              </div>

              <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden bg-white dark:bg-zinc-900">
                {availableOptions.map((opt) => {
                  const checked = selectedOptionIds.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => toggleOption(opt.id)}
                      className={`w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                        checked
                          ? 'bg-orange-50/70 dark:bg-orange-950/40'
                          : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            checked
                              ? 'bg-orange-600 border-orange-600 text-white'
                              : 'border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-800'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </span>
                        <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {opt.label}
                        </span>
                      </span>

                      <span className="font-mono text-xs font-semibold text-zinc-600 dark:text-zinc-400 tabular-nums shrink-0">
                        {opt.priceDelta > 0 ? `+ ${formatBRL(opt.priceDelta)}` : 'Sem custo'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label
            className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
            htmlFor="item-notes"
          >
            Observações para a cozinha (opcional)
          </label>
          <textarea
            id="item-notes"
            rows={2}
            maxLength={160}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ex.: Ponto da carne ao ponto, molho à parte..."
            className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-900 dark:focus:border-zinc-400 focus:bg-white dark:focus:bg-zinc-900 focus:outline-hidden"
          />
        </div>

        <div className="px-6 py-4 border-t border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center border border-zinc-200 dark:border-zinc-700 rounded-lg bg-zinc-50 dark:bg-zinc-800">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Diminuir quantidade"
              className="h-10 w-10 flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-8 text-center font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(50, q + 1))}
              aria-label="Aumentar quantidade"
              className="h-10 w-10 flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            className="flex-1 h-11 px-5 rounded-lg bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 transition-colors flex items-center justify-between gap-3"
          >
            <span>Adicionar à sacola</span>
            <span className="font-mono tabular-nums">{formatBRL(unitPrice * quantity)}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
