import {
  keepPreviousData, MutationCache, QueryClient, queryOptions, type DefaultOptions,
} from '@tanstack/react-query';
import { ApiError } from './client';
import { api, type RecipeQuery } from './endpoints';

export const keys = {
  me: ['me'] as const,
  households: ['households'] as const,
  /** Prefix of everything that belongs to one household, except open shopping lists. */
  inHousehold: (id: string) => ['household', id] as const,
  household: (id: string) => ['household', id, 'detail'] as const,
  memberNeeds: (id: string) => ['household', id, 'needs'] as const,
  invites: (id: string) => ['household', id, 'invites'] as const,
  recipes: (id: string) => ['household', id, 'recipes'] as const,
  recipe: (id: string, recipeId: string) => ['household', id, 'recipe', recipeId] as const,
  menus: (id: string) => ['household', id, 'menu'] as const,
  menu: (id: string, week: string) => ['household', id, 'menu', week] as const,
  shoppingLists: (id: string) => ['household', id, 'shopping-lists'] as const,
  shoppingList: (listId: string) => ['shopping-list', listId] as const,
  /** Ticks on their way to the server. Not fetched; see useCheckOff. */
  pendingChecks: (listId: string) => ['pending-checks', listId] as const,
  invite: (code: string) => ['invite', code] as const,
  external: (q: string) => ['external', q] as const,
};

export const queries = {
  me: () => queryOptions({ queryKey: keys.me, queryFn: ({ signal }) => api.me(signal) }),
  households: () =>
    queryOptions({ queryKey: keys.households, queryFn: ({ signal }) => api.households(signal) }),
  household: (id: string) =>
    queryOptions({
      queryKey: keys.household(id), queryFn: ({ signal }) => api.household(id, signal),
    }),
  memberNeeds: (id: string) =>
    queryOptions({
      queryKey: keys.memberNeeds(id), queryFn: ({ signal }) => api.memberNeeds(id, signal),
    }),
  invites: (id: string) =>
    queryOptions({ queryKey: keys.invites(id), queryFn: ({ signal }) => api.invites(id, signal) }),
  invite: (code: string) =>
    queryOptions({
      queryKey: keys.invite(code), queryFn: ({ signal }) => api.invitePreview(code, signal),
    }),
  recipes: (id: string, query: RecipeQuery) =>
    queryOptions({
      queryKey: [...keys.recipes(id), query] as const,
      queryFn: ({ signal }) => api.recipes(id, query, signal),
    }),
  recipe: (id: string, recipeId: string) =>
    queryOptions({
      queryKey: keys.recipe(id, recipeId),
      queryFn: ({ signal }) => api.recipe(id, recipeId, signal),
    }),
  external: (q: string) =>
    queryOptions({
      queryKey: keys.external(q),
      queryFn: ({ signal }) => api.externalRecipes(q, signal),
      staleTime: 5 * 60_000,
      // The API has already waited for TheMealDB. Let the user decide whether to try again.
      retry: false,
    }),
  menu: (id: string, week: string) =>
    queryOptions({
      queryKey: keys.menu(id, week),
      queryFn: ({ signal }) => api.menu(id, week, signal),
      // Intervals pause while the tab is hidden.
      refetchInterval: 30_000,
      refetchOnWindowFocus: 'always',
    }),
  shoppingLists: (id: string) =>
    queryOptions({
      queryKey: keys.shoppingLists(id), queryFn: ({ signal }) => api.shoppingLists(id, signal),
    }),
  shoppingList: (listId: string) =>
    queryOptions({
      queryKey: keys.shoppingList(listId),
      queryFn: ({ signal }) => api.shoppingList(listId, signal),
      refetchInterval: 5_000,
      refetchOnWindowFocus: 'always',
    }),
};

export { keepPreviousData };

/** What has to be refetched after each kind of change. */
export const invalidate = {
  /** My needs count in every household I belong to. */
  dietaryNeeds: (client: QueryClient) =>
    Promise.all([
      client.invalidateQueries({ queryKey: keys.me }),
      client.invalidateQueries({ queryKey: ['household'] }),
    ]),
  members: (client: QueryClient, id: string) =>
    Promise.all([
      client.invalidateQueries({ queryKey: keys.households }),
      client.invalidateQueries({ queryKey: keys.inHousehold(id) }),
      client.invalidateQueries({ queryKey: ['shopping-list'] }),
    ]),
  recipes: (client: QueryClient, id: string) =>
    Promise.all([
      client.invalidateQueries({ queryKey: keys.recipes(id) }),
      client.invalidateQueries({ queryKey: ['household', id, 'recipe'] }),
      client.invalidateQueries({ queryKey: keys.menus(id) }),
    ]),
  menu: (client: QueryClient, id: string) =>
    client.invalidateQueries({ queryKey: keys.menus(id) }),
  shopping: (client: QueryClient, id: string, listId?: string) =>
    Promise.all([
      client.invalidateQueries({ queryKey: keys.shoppingLists(id) }),
      listId ? client.invalidateQueries({ queryKey: keys.shoppingList(listId) }) : undefined,
    ]),
};

export function createQueryClient(overrides: DefaultOptions['queries'] = {}): QueryClient {
  const client: QueryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 5_000,
        // Fail with a message when offline instead of pausing without one.
        networkMode: 'always',
        retry: (failures, error) =>
          failures < 2 && error instanceof ApiError && (error.status === 0 || error.status >= 500),
        ...overrides,
      },
      mutations: { networkMode: 'always' },
    },
    mutationCache: new MutationCache({
      onError: (error) => {
        // Being refused usually means our idea of who may do what is out of date.
        if (error instanceof ApiError && error.status === 403) {
          void client.invalidateQueries({ queryKey: keys.households });
          void client.invalidateQueries({
            predicate: ({ queryKey }) => queryKey[0] === 'household' && queryKey[2] === 'detail',
          });
        }
      },
    }),
  });
  // Nothing observes these, so they would otherwise be collected after a few minutes.
  client.setQueryDefaults(['pending-checks'], { gcTime: Infinity });
  return client;
}
