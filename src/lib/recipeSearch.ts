import type { RecipeQuery } from '../api/endpoints';

export const PAGE_SIZE = 20;
export const SORTS = { title: 'A to Z', recent: 'Newest first', quickest: 'Quickest first' } as const;
type Sort = keyof typeof SORTS;

const count = (value: string | null): number | undefined =>
  value && /^\d{1,6}$/.test(value) ? Number(value) : undefined;

/** Reads the filters from the URL, ignoring anything malformed. Names match the API's. */
export function toRecipeQuery(params: URLSearchParams): RecipeQuery {
  const text = (key: string) => params.get(key)?.trim() || undefined;
  const sort = params.get('sort');
  const page = Math.max(1, count(params.get('page')) ?? 1);
  const compatibleFor = text('compatibleFor');
  return {
    q: text('q')?.slice(0, 200),
    ingredient: text('ingredient')?.slice(0, 1000),
    excludeIngredient: text('excludeIngredient')?.slice(0, 1000),
    tags: text('tags'),
    maxTotalMinutes: count(params.get('maxTotalMinutes')),
    compatibleFor,
    includeIncompatible: compatibleFor ? params.get('includeIncompatible') === 'true' : undefined,
    sort: sort && sort in SORTS ? (sort as Sort) : undefined,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  };
}
