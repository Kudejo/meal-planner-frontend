import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { api } from '../api/endpoints';
import { invalidate, keys } from '../api/queries';
import type { GenerateSummary } from '../api/types';

export type ListPageState = { summary?: GenerateSummary } | null;

/** Builds or updates a week's list, then opens it with a summary of what changed. */
export function useGenerateList(householdId: string) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return useMutation({
    mutationFn: (week: string) => api.generateList(householdId, week),
    onSuccess: async ({ shoppingList, summary }) => {
      await client.cancelQueries({ queryKey: keys.shoppingList(shoppingList.id) });
      client.setQueryData(keys.shoppingList(shoppingList.id), shoppingList);
      void invalidate.shopping(client, householdId);
      const to = `/h/${householdId}/shopping/${shoppingList.id}`;
      await navigate(to, {
        state: { summary } satisfies ListPageState,
        replace: pathname === to,
      });
    },
  });
}
