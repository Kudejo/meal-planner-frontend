import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, type RequestHandler } from 'msw';
import { createMemoryRouter } from 'react-router';
import { createQueryClient } from '../api/queries';
import type { Household, Me, MenuEntry, Recipe, ShoppingItem, ShoppingList } from '../api/types';
import { App } from '../App';
import { session } from '../lib/session';
import { routes } from '../routes';
import { server } from './setup';

export const API = 'http://api.test/api';
const at = '2026-01-01T10:00:00.000Z';

export const maya: Me = { id: 'maya', email: 'maya@example.com', name: 'Maya', createdAt: at, dietaryNeeds: [] };
export const home: Household = {
  id: 'h1', name: 'Demo Flat', createdAt: at, updatedAt: at,
  members: [
    { userId: 'maya', name: 'Maya', email: 'maya@example.com', role: 'owner', joinedAt: at },
    { userId: 'leo', name: 'Leo', email: 'leo@example.com', role: 'member', joinedAt: at },
  ],
};
export const recipe: Recipe = {
  id: 'r1', householdId: 'h1', title: 'Peanut noodles', description: null, instructions: null, servings: 2,
  prepMinutes: 10, cookMinutes: null, totalMinutes: 10, declaredDietTags: ['halal'],
  dietTags: ['dairy-free', 'halal', 'vegan'], sourceUrl: null, imageUrl: null, externalId: null,
  createdBy: 'maya', createdAt: at, updatedAt: at,
  ingredients: [
    { id: 'i1', name: 'rice noodles', quantity: 200, unit: 'g', category: 'pantry', note: null },
    { id: 'i2', name: 'peanut butter', quantity: 4, unit: 'tbsp', category: 'pantry', note: 'crunchy' },
    { id: 'i3', name: 'lime', quantity: null, unit: null, category: 'produce', note: null },
  ],
};
export const entry = (over: Partial<MenuEntry> = {}): MenuEntry => ({
  id: 'e1', date: '2026-03-02', mealType: 'dinner', title: 'Peanut noodles', servings: 2, notes: null,
  recipeId: 'r1',
  recipe: { id: 'r1', title: 'Peanut noodles', servings: 2, totalMinutes: 10, dietTags: [], imageUrl: null },
  cookId: 'maya', cook: { userId: 'maya', name: 'Maya' }, attendeeIds: null,
  attendees: [{ userId: 'maya', name: 'Maya' }, { userId: 'leo', name: 'Leo' }],
  dietaryIssues: [], createdAt: at, updatedAt: at, ...over,
});
export const item = (id: string, name: string, over: Partial<ShoppingItem> = {}): ShoppingItem => ({
  id, listId: 'l1', name, quantity: null, unit: null, category: 'produce', checked: false,
  checkedBy: null, assignedTo: null, notes: null, source: 'generated', edited: false, recipeIds: [],
  createdAt: at, updatedAt: at, ...over,
});
export const listOf = (items: ShoppingItem[]): ShoppingList => ({
  id: 'l1', householdId: 'h1', name: 'Week of 2026-03-02', weekStart: '2026-03-02',
  itemCount: items.length, checkedCount: items.filter(({ checked }) => checked).length,
  createdAt: at, updatedAt: at,
  categories: items.length > 0 ? [{ category: 'produce', items }] : [],
});

export const fail = (status: number, message: string, details: unknown = null) =>
  HttpResponse.json({ error: { message, details } }, { status });

/** What the shell of every signed-in page loads. */
const shell = [
  http.get(`${API}/me`, () => HttpResponse.json({ user: maya })),
  http.get(`${API}/households`, () =>
    HttpResponse.json({
      households: [{ id: 'h1', name: 'Demo Flat', role: 'owner', memberCount: 2, createdAt: at, updatedAt: at }],
    })),
  http.get(`${API}/households/h1`, () => HttpResponse.json({ household: home })),
  http.get(`${API}/households/h1/shopping-lists`, () => HttpResponse.json({ shoppingLists: [] })),
];

export const emptyMenu = (monday: string, entries: MenuEntry[] = []) => ({
  weekStart: monday, weekEnd: monday, days: [{ date: monday, entries }],
});

export function renderApp(path: string, { signedIn = true, handlers = [] as RequestHandler[] } = {}) {
  server.use(...handlers, ...shell);
  if (signedIn) session.start('token-1');
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const client = createQueryClient({ retry: false });
  render(<App router={router} client={client} />);
  return { router, client, user: userEvent.setup() };
}
