import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, expect, it, vi } from 'vitest';
import type { DietIssue } from '../api/types';
import { API, emptyMenu, entry, fail, renderApp } from './helpers';

const week = '2026-03-02';
const url = `/h/h1/menu?week=${week}`;
const issue = (over: Partial<DietIssue>): DietIssue => ({
  severity: 'conflict', userId: 'leo', userName: 'Leo', type: 'allergy', need: 'peanuts',
  ingredients: ['peanut butter'], message: 'Leo is allergic to peanuts: peanut butter', ...over,
});
const getMenu = (entries: ReturnType<typeof entry>[]) =>
  http.get(`${API}/households/h1/menu`, () => HttpResponse.json(emptyMenu(week, entries)));
const originalZone = process.env.TZ;
afterEach(() => {
  vi.useRealTimers();
  process.env.TZ = originalZone;
});

it('shows conflicts in words, separately from dislikes and unchecked meals', async () => {
  renderApp(url, {
    handlers: [getMenu([
      entry({ dietaryIssues: [
        issue({ severity: 'warning', type: 'dislike', need: 'lime', message: 'Leo dislikes lime: lime' }), issue({}),
      ] }),
      entry({ id: 'e2', title: 'Curry' }),
      entry({ id: 'e3', title: 'Leftovers', recipeId: null, recipe: null }),
      entry({ id: 'e4', title: 'Ghost meal', attendeeIds: [], attendees: [] }),
    ])],
  });
  const ticket = async (name: string) =>
    within((await screen.findByRole('heading', { level: 3, name })).closest('li')!);

  const conflicted = (await ticket('Peanut noodles')).getAllByRole('listitem').map((node) => node.textContent);
  expect(conflicted).toEqual([
    'Allergy conflictLeo is allergic to peanuts: peanut butter', 'DislikeLeo dislikes lime: lime',
  ]);
  expect(screen.getByRole('heading', { name: "1 meal conflicts with someone's dietary needs" })).toBeVisible();
  expect((await ticket('Curry')).getByText('No known conflicts')).toBeVisible();
  // Nothing was compared for these two, so they must not look fine.
  for (const name of ['Leftovers', 'Ghost meal']) {
    expect((await ticket(name)).getByText('Not checked:')).toBeVisible();
    expect((await ticket(name)).queryByText('No known conflicts')).toBeNull();
  }
  expect(screen.getByText('Always check the label.')).toBeVisible();
});

it.each([
  ['Pacific/Kiritimati', '2026-03-02'], ['Pacific/Honolulu', '2026-02-23'],
])('asks for the local week in %s', async (zone, expected) => {
  process.env.TZ = zone;
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-01T23:30:00Z') });
  const weeks: (string | null)[] = [];
  renderApp('/h/h1/menu', {
    handlers: [http.get(`${API}/households/h1/menu`, ({ request }) => {
      weeks.push(new URL(request.url).searchParams.get('week'));
      return HttpResponse.json(emptyMenu(expected));
    })],
  });
  expect(await screen.findByText('This week')).toBeVisible();
  await waitFor(() => expect(weeks).toEqual([expected]));
});

it('moves a meal without dragging, and puts it back if that fails', async () => {
  let body: unknown;
  const { user } = renderApp(url, {
    handlers: [
      getMenu([entry()]),
      http.patch(`${API}/households/h1/menu/e1`, async ({ request }) => {
        body = await request.json();
        return fail(404, 'Menu entry not found');
      }),
    ],
  });
  await user.click(await screen.findByRole('button', { name: 'Move Peanut noodles' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Move Peanut noodles' }));
  await user.selectOptions(dialog.getByLabelText('Meal'), 'lunch');
  await user.click(dialog.getByRole('button', { name: 'Move meal' }));
  expect(await screen.findByText(/Peanut noodles wasn't moved/)).toBeVisible();
  expect(body).toEqual({ mealType: 'lunch' });
  expect(await screen.findByText('Dinner')).toBeVisible();
});
