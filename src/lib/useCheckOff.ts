import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { ApiError, errorMessage } from '../api/client';
import { api } from '../api/endpoints';
import { invalidate, keys } from '../api/queries';
import type { ShoppingItem, ShoppingList } from '../api/types';

/** What the user wants, by item id, for every tick the server has not confirmed yet. */
type Pending = Record<string, boolean>;
const NONE: Pending = {};
// Kept in the query cache, so it outlives the page and goes away at logout.
const pendingKey = (listId: string) => keys.pendingChecks(listId);

export function mapItems(
  list: ShoppingList, change: (item: ShoppingItem) => ShoppingItem,
): ShoppingList {
  const categories = list.categories.map((section) => ({
    ...section, items: section.items.map(change),
  }));
  const checkedCount = categories.flatMap(({ items }) => items).filter(({ checked }) => checked).length;
  return { ...list, categories, checkedCount };
}

const readPending = (client: QueryClient, listId: string): Pending =>
  client.getQueryData<Pending>(pendingKey(listId)) ?? NONE;

function setPending(client: QueryClient, listId: string, itemId: string, value?: boolean): void {
  const { [itemId]: _old, ...rest } = readPending(client, listId);
  client.setQueryData<Pending>(
    pendingKey(listId), value === undefined ? rest : { ...rest, [itemId]: value },
  );
}

/**
 * Sends ticks one at a time per item. Until the server confirms one, `pending` hides whatever a
 * poll says about that item. Once it has, any poll that started earlier is cancelled.
 */
async function send(
  client: QueryClient, list: Pick<ShoppingList, 'id' | 'householdId'>, item: ShoppingItem,
  onError: (item: ShoppingItem, wanted: boolean, message: string) => void,
): Promise<void> {
  const isCurrent = () => item.id in readPending(client, list.id);
  while (isCurrent()) {
    const wanted = readPending(client, list.id)[item.id]!;
    try {
      const saved = await api.updateItem(list.id, item.id, { checked: wanted });
      if (!isCurrent()) return; // Logged out meanwhile.
      await client.cancelQueries({ queryKey: keys.shoppingList(list.id) });
      client.setQueryData<ShoppingList>(keys.shoppingList(list.id), (current) =>
        current && mapItems(current, (other) => (other.id === saved.id ? saved : other)),
      );
      // If it was tapped again during the request, go round once more.
      if (readPending(client, list.id)[item.id] === wanted) setPending(client, list.id, item.id);
    } catch (error) {
      if (!isCurrent()) return;
      const latest = readPending(client, list.id)[item.id]!;
      setPending(client, list.id, item.id);
      // Tapped back to where it started: nothing was lost.
      if (latest === item.checked) continue;
      onError(
        item, latest,
        error instanceof ApiError && error.status === 404
          ? 'Someone has removed it from the list.'
          : errorMessage(error),
      );
    }
  }
  if (Object.keys(readPending(client, list.id)).length === 0) {
    void invalidate.shopping(client, list.householdId, list.id);
  }
}

export function useCheckOff(
  serverList: ShoppingList | undefined,
  myId: string | undefined,
  onError: (item: ShoppingItem, wanted: boolean, message: string) => void,
) {
  const client = useQueryClient();
  const listId = serverList?.id ?? '';
  // Read straight from the cache: useQuery would pass a tap on a moment later, and until then the
  // checkbox would jump back to its old state.
  const pending = useSyncExternalStore(
    useCallback((onChange) => client.getQueryCache().subscribe(onChange), [client]),
    () => readPending(client, listId),
  );

  const list = useMemo(
    () =>
      serverList &&
      mapItems(serverList, (item) => {
        const wanted = pending[item.id];
        return wanted === undefined || wanted === item.checked
          ? item
          : { ...item, checked: wanted, checkedBy: wanted ? (myId ?? null) : null };
      }),
    [serverList, pending, myId],
  );

  const setChecked = useCallback(
    (item: ShoppingItem, checked: boolean) => {
      if (!serverList) return;
      const isSending = item.id in readPending(client, serverList.id);
      setPending(client, serverList.id, item.id, checked);
      if (!isSending) void send(client, serverList, item, onError);
    },
    [client, serverList, onError],
  );

  return { list, setChecked, isSaving: Object.keys(pending).length > 0 };
}
