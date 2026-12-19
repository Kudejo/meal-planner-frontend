import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import type { RecipeInput } from '../api/types';
import { API, fail, recipe, renderApp } from './helpers';

const getRecipe = http.get(`${API}/households/h1/recipes/r1`, () => HttpResponse.json({ recipe }));

it('edits declared tags, not computed ones, and sends every ingredient with its category', async () => {
  let patch: Partial<RecipeInput> | undefined;
  const { user, router } = renderApp('/h/h1/recipes/r1/edit', {
    handlers: [
      getRecipe,
      http.patch(`${API}/households/h1/recipes/r1`, async ({ request }) => {
        patch = (await request.json()) as Partial<RecipeInput>;
        return HttpResponse.json({ recipe });
      }),
    ],
  });
  expect(await screen.findByRole('checkbox', { name: 'halal' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'vegan' })).not.toBeChecked();

  await user.click(screen.getByRole('checkbox', { name: 'kosher' }));
  const second = screen.getByRole('group', { name: 'Ingredient 2' });
  await user.clear(within(second).getByLabelText('Amount'));
  await user.type(within(second).getByLabelText('Amount'), '2 1/2');
  await user.click(screen.getByRole('button', { name: 'Add ingredient' }));
  await user.type(within(screen.getByRole('group', { name: 'Ingredient 4' })).getByLabelText('Name'), 'tofu');
  await user.click(screen.getByRole('button', { name: 'Save recipe' }));

  expect(await screen.findByRole('heading', { name: 'Peanut noodles' })).toBeVisible();
  expect(router.state.location.pathname).toBe('/h/h1/recipes/r1');
  expect(patch).toEqual({
    dietTags: ['halal', 'kosher'],
    ingredients: [
      { name: 'rice noodles', quantity: 200, unit: 'g', category: 'pantry', note: null },
      { name: 'peanut butter', quantity: 2.5, unit: 'tbsp', category: 'pantry', note: 'crunchy' },
      { name: 'lime', quantity: null, unit: null, category: 'produce', note: null },
      // No category: the API picks one.
      { name: 'tofu', quantity: null, unit: null, note: null },
    ],
  });
});

it('shows server validation next to the field and keeps what was typed', async () => {
  const { user } = renderApp('/h/h1/recipes/r1/edit', {
    handlers: [
      getRecipe,
      http.patch(`${API}/households/h1/recipes/r1`, () =>
        fail(400, 'Validation failed', [{ path: ['ingredients', 0, 'unit'], message: 'Unknown unit' }])),
    ],
  });
  const unit = within(await screen.findByRole('group', { name: 'Ingredient 1' })).getByLabelText('Unit');
  await user.clear(unit);
  await user.type(unit, 'blobs');
  await user.click(screen.getByRole('button', { name: 'Save recipe' }));
  expect(await screen.findByText('Unknown unit')).toBeVisible();
  expect(unit).toHaveValue('blobs');
  expect(unit).toBeInvalid();
});

it('scales amounts for display and does not claim a single recipe was checked', async () => {
  const { user } = renderApp('/h/h1/recipes/r1', { handlers: [getRecipe] });
  expect(await screen.findByText('200 g')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'More servings' }));
  expect(screen.getByText('300 g')).toBeVisible();
  expect(screen.queryByText(/No known conflicts/)).toBeNull();
});

it('hides conflicting recipes until asked, with the filters in the URL', async () => {
  const { user, router } = renderApp('/h/h1/recipes', {
    handlers: [
      http.get(`${API}/households/h1/recipes`, ({ request }) => {
        const query = new URL(request.url).searchParams;
        const show = query.get('includeIncompatible') === 'true';
        const compatibility = {
          compatible: false,
          issues: [{
            severity: 'conflict', userId: 'leo', userName: 'Leo', type: 'allergy', need: 'peanuts',
            ingredients: ['peanut butter'], message: 'Leo is allergic to peanuts: peanut butter',
          }],
        };
        const recipes = !query.has('compatibleFor') ? [recipe] : show ? [{ ...recipe, compatibility }] : [];
        return HttpResponse.json({ recipes, total: recipes.length, limit: 20, offset: 0 });
      }),
    ],
  });
  expect(await screen.findByRole('link', { name: 'Peanut noodles' })).toBeVisible();
  expect(screen.queryByText(/known conflicts/)).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Filters' }));
  await user.click(screen.getByRole('checkbox', { name: 'The whole household' }));
  expect(await screen.findByText(/Recipes with known conflicts are hidden/)).toBeVisible();
  await user.click(screen.getByRole('checkbox', { name: 'Show conflicting recipes' }));
  expect(await screen.findByText('Allergy conflict')).toBeVisible();
  expect(screen.getByText('Always check the label.')).toBeVisible();
  expect(router.state.location.search).toBe('?compatibleFor=household&includeIncompatible=true');
});
