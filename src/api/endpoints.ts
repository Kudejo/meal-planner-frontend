import { request } from './client';
import type {
  DietaryNeed, ExternalRecipe, GenerateSummary, Household, HouseholdSummary, Invite, InvitePreview,
  Me, MemberNeeds, Menu, MenuEntry, MenuEntryInput, NeedType, Recipe, RecipeInput, RecipePage,
  ShoppingItem, ShoppingItemInput, ShoppingList, ShoppingListSummary, User,
} from './types';

type Signal = AbortSignal | undefined;
const e = encodeURIComponent;

export type RecipeQuery = {
  q?: string; ingredient?: string; excludeIngredient?: string; tags?: string;
  maxTotalMinutes?: number; compatibleFor?: string; includeIncompatible?: boolean;
  sort?: 'title' | 'recent' | 'quickest'; limit?: number; offset?: number;
};

function queryString(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '' && value !== false) search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

type AuthResult = { token: string; user: User };

export const api = {
  register: (body: { email: string; name: string; password: string }) =>
    request<AuthResult>('/auth/register', { method: 'POST', body, auth: false }),
  login: (body: { email: string; password: string }) =>
    request<AuthResult>('/auth/login', { method: 'POST', body, auth: false }),

  me: async (signal?: Signal) => (await request<{ user: Me }>('/me', { signal })).user,
  updateMe: async (body: { name: string }) =>
    (await request<{ user: Me }>('/me', { method: 'PATCH', body })).user,
  addNeed: async (body: { type: NeedType; name: string }) =>
    (await request<{ dietaryNeed: DietaryNeed }>('/me/dietary-needs', { method: 'POST', body }))
      .dietaryNeed,
  deleteNeed: (id: string) => request<void>(`/me/dietary-needs/${e(id)}`, { method: 'DELETE' }),

  households: async (signal?: Signal) =>
    (await request<{ households: HouseholdSummary[] }>('/households', { signal })).households,
  createHousehold: async (body: { name: string }) =>
    (await request<{ household: Household }>('/households', { method: 'POST', body })).household,
  household: async (id: string, signal?: Signal) =>
    (await request<{ household: Household }>(`/households/${e(id)}`, { signal })).household,
  renameHousehold: async (id: string, body: { name: string }) =>
    (await request<{ household: Household }>(`/households/${e(id)}`, { method: 'PATCH', body }))
      .household,
  deleteHousehold: (id: string) => request<void>(`/households/${e(id)}`, { method: 'DELETE' }),
  removeMember: (id: string, userId: string) =>
    request<void>(`/households/${e(id)}/members/${e(userId)}`, { method: 'DELETE' }),
  transferOwnership: async (id: string, userId: string) =>
    (
      await request<{ household: Household }>(`/households/${e(id)}/transfer-ownership`, {
        method: 'POST', body: { userId },
      })
    ).household,
  memberNeeds: async (id: string, signal?: Signal) =>
    (await request<{ members: MemberNeeds[] }>(`/households/${e(id)}/dietary-needs`, { signal }))
      .members,

  invites: async (id: string, signal?: Signal) =>
    (await request<{ invites: Invite[] }>(`/households/${e(id)}/invites`, { signal })).invites,
  createInvite: async (
    id: string, body: { email?: string; maxUses?: number; expiresInDays?: number },
  ) =>
    (await request<{ invite: Invite }>(`/households/${e(id)}/invites`, { method: 'POST', body }))
      .invite,
  revokeInvite: (id: string, inviteId: string) =>
    request<void>(`/households/${e(id)}/invites/${e(inviteId)}`, { method: 'DELETE' }),
  invitePreview: async (code: string, signal?: Signal) =>
    (await request<{ invite: InvitePreview }>(`/invites/${e(code)}`, { signal, auth: false })).invite,
  acceptInvite: (code: string) =>
    request<{ householdId: string; alreadyMember: boolean }>(`/invites/${e(code)}/accept`, {
      method: 'POST',
    }),

  recipes: (id: string, query: RecipeQuery, signal?: Signal) =>
    request<RecipePage>(`/households/${e(id)}/recipes${queryString(query)}`, { signal }),
  recipe: async (id: string, recipeId: string, signal?: Signal) =>
    (await request<{ recipe: Recipe }>(`/households/${e(id)}/recipes/${e(recipeId)}`, { signal }))
      .recipe,
  createRecipe: async (id: string, body: RecipeInput) =>
    (await request<{ recipe: Recipe }>(`/households/${e(id)}/recipes`, { method: 'POST', body }))
      .recipe,
  updateRecipe: async (id: string, recipeId: string, body: Partial<RecipeInput>) =>
    (
      await request<{ recipe: Recipe }>(`/households/${e(id)}/recipes/${e(recipeId)}`, {
        method: 'PATCH', body,
      })
    ).recipe,
  deleteRecipe: (id: string, recipeId: string) =>
    request<void>(`/households/${e(id)}/recipes/${e(recipeId)}`, { method: 'DELETE' }),
  externalRecipes: async (q: string, signal?: Signal) =>
    (await request<{ recipes: ExternalRecipe[] }>(`/recipes/external${queryString({ q })}`, { signal }))
      .recipes,
  importRecipe: (id: string, body: { externalId: string; servings: number }) =>
    request<{ recipe: Recipe; alreadyImported: boolean }>(`/households/${e(id)}/recipes/import`, {
      method: 'POST', body,
    }),

  menu: (id: string, week: string, signal?: Signal) =>
    request<Menu>(`/households/${e(id)}/menu${queryString({ week })}`, { signal }),
  createEntry: async (id: string, body: MenuEntryInput) =>
    (await request<{ entry: MenuEntry }>(`/households/${e(id)}/menu`, { method: 'POST', body })).entry,
  updateEntry: async (id: string, entryId: string, body: Partial<MenuEntryInput>) =>
    (
      await request<{ entry: MenuEntry }>(`/households/${e(id)}/menu/${e(entryId)}`, {
        method: 'PATCH', body,
      })
    ).entry,
  deleteEntry: (id: string, entryId: string) =>
    request<void>(`/households/${e(id)}/menu/${e(entryId)}`, { method: 'DELETE' }),

  shoppingLists: async (id: string, signal?: Signal) =>
    (
      await request<{ shoppingLists: ShoppingListSummary[] }>(
        `/households/${e(id)}/shopping-lists`, { signal },
      )
    ).shoppingLists,
  createList: async (id: string, body: { name: string; weekStart?: string }) =>
    (
      await request<{ shoppingList: ShoppingList }>(`/households/${e(id)}/shopping-lists`, {
        method: 'POST', body,
      })
    ).shoppingList,
  generateList: (id: string, week: string) =>
    request<{ shoppingList: ShoppingList; summary: GenerateSummary }>(
      `/households/${e(id)}/shopping-lists/generate`, { method: 'POST', body: { week } },
    ),
  shoppingList: async (listId: string, signal?: Signal) =>
    (await request<{ shoppingList: ShoppingList }>(`/shopping-lists/${e(listId)}`, { signal }))
      .shoppingList,
  renameList: async (listId: string, body: { name: string }) =>
    (
      await request<{ shoppingList: ShoppingList }>(`/shopping-lists/${e(listId)}`, {
        method: 'PATCH', body,
      })
    ).shoppingList,
  deleteList: (listId: string) =>
    request<void>(`/shopping-lists/${e(listId)}`, { method: 'DELETE' }),
  addItem: async (listId: string, body: ShoppingItemInput) =>
    (
      await request<{ item: ShoppingItem }>(`/shopping-lists/${e(listId)}/items`, {
        method: 'POST', body,
      })
    ).item,
  updateItem: async (
    listId: string, itemId: string, body: Partial<ShoppingItemInput> & { checked?: boolean },
  ) =>
    (
      await request<{ item: ShoppingItem }>(`/shopping-lists/${e(listId)}/items/${e(itemId)}`, {
        method: 'PATCH', body,
      })
    ).item,
  deleteItem: (listId: string, itemId: string) =>
    request<void>(`/shopping-lists/${e(listId)}/items/${e(itemId)}`, { method: 'DELETE' }),
  clearChecked: (listId: string) =>
    request<{ removed: number }>(`/shopping-lists/${e(listId)}/clear-checked`, { method: 'POST' }),
};
