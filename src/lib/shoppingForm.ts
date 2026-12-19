import { z } from 'zod';
import { CATEGORIES, type Category, type GenerateSummary, type ShoppingItem, type ShoppingItemInput } from '../api/types';
import { optionalText, quantityText, requiredText } from './forms';
import { parseQuantity } from './quantity';
import { plural } from './text';

export const itemFormSchema = z.object({
  name: requiredText(120, 'Name the item'),
  quantity: quantityText,
  unit: optionalText(30),
  category: z.enum(['', ...CATEGORIES]),
  assignedTo: z.string(),
  notes: optionalText(500),
});
export type ItemFormValues = z.input<typeof itemFormSchema>;

export const itemToForm = (item?: ShoppingItem, name = ''): ItemFormValues => ({
  name: item?.name ?? name,
  quantity: item?.quantity == null ? '' : String(item.quantity),
  unit: item?.unit ?? '',
  category: item?.category ?? '',
  assignedTo: item?.assignedTo ?? '',
  notes: item?.notes ?? '',
});

export function toItemInput(values: ItemFormValues): ShoppingItemInput {
  return {
    name: values.name.trim(),
    quantity: parseQuantity(values.quantity) ?? null,
    unit: values.unit.trim() || null,
    ...(values.category && { category: values.category as Category }),
    assignedTo: values.assignedTo || null,
    notes: values.notes.trim() || null,
  };
}

/** Only changed fields: sending others could undo what someone else just did. */
export function toItemPatch(before: ItemFormValues, after: ItemFormValues): Partial<ShoppingItemInput> {
  const old = toItemInput(before);
  return Object.fromEntries(
    Object.entries(toItemInput(after)).filter(
      ([key, value]) => value !== old[key as keyof ShoppingItemInput],
    ),
  );
}

/** For example "4 added, 2 updated, 1 removed, 1 edited item kept". */
export function describeSummary({ added, updated, removed, keptEdited }: GenerateSummary): string {
  const parts = [
    added && `${added} added`,
    updated && `${updated} updated`,
    removed && `${removed} removed`,
    keptEdited && `${plural(keptEdited, 'edited item')} kept`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'Nothing needed to change';
}
