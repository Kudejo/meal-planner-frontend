import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { entry, recipe } from '../test/helpers';
import { applyServerError } from './forms';
import { entryToForm, toEntryInput, toEntryPatch } from './menuForm';
import { formatQuantity, parseQuantity } from './quantity';
import { toFormValues, toRecipePatch } from './recipeForm';
import { safeNext } from './redirect';
import { describeSummary } from './shoppingForm';

describe('menu payloads', () => {
  const base = { ...entryToForm(entry()), cookId: '', notes: '' };

  it('creates without servings, title or attendees unless they were set', () => {
    expect(toEntryInput({ ...base, servings: '' })).toEqual({ date: '2026-03-02', mealType: 'dinner', recipeId: 'r1' });
    expect(toEntryInput({ ...base, servings: '6', everyone: false, attendeeIds: ['leo'], title: 'Noodle night' }))
      .toMatchObject({ servings: 6, attendeeIds: ['leo'], title: 'Noodle night' });
  });

  it('leaves untouched servings out of an attendance change', () => {
    const values = { ...entryToForm(entry()), everyone: false, attendeeIds: ['leo'] };
    expect(toEntryPatch(entry(), values, 2)).toEqual({ attendeeIds: ['leo'] });
  });

  it('turns cleared servings into the headcount', () => {
    expect(toEntryPatch(entry({ servings: 7 }), { ...entryToForm(entry()), servings: '' }, 2)).toEqual({ servings: 2 });
  });

  it('keeps a custom title when the recipe changes, and otherwise lets it reset', () => {
    const swapped = { ...entryToForm(entry()), recipeId: 'r2', recipeTitle: 'Tacos' };
    expect(toEntryPatch(entry(), { ...swapped, title: 'Tacos' }, 2)).toEqual({ recipeId: 'r2' });
    expect(toEntryPatch(entry(), { ...swapped, title: 'Party' }, 2)).toEqual({ recipeId: 'r2', title: 'Party' });
  });

  it('sends nothing when nothing changed', () => {
    expect(toEntryPatch(entry(), entryToForm(entry()), 2)).toEqual({});
  });
});

it('patches only changed recipe fields, and clears emptied ones with null', () => {
  const before = toFormValues({ ...recipe, description: 'Quick' });
  expect(toRecipePatch(before, before)).toEqual({});
  expect(toRecipePatch(before, { ...before, description: '', title: 'Noodles' })).toEqual({ title: 'Noodles', description: null });
});

describe('server errors', () => {
  it('puts issues on their fields and the rest at the top', () => {
    const setError = vi.fn();
    applyServerError(
      new ApiError(400, 'Validation failed', [
        { path: ['ingredients', 1, 'name'], message: 'Too long' }, { path: ['mystery'], message: 'Odd' },
      ]),
      setError, ['ingredients' as never],
    );
    expect(setError).toHaveBeenCalledWith('ingredients.1.name', { type: 'server', message: 'Too long' }, { shouldFocus: true });
    expect(setError).toHaveBeenCalledWith('root.server', { type: 'server', message: 'mystery: Odd' });
  });

  it('copes with details that are null or an object', () => {
    const setError = vi.fn();
    applyServerError(new ApiError(400, 'Bad'), setError, []);
    expect(setError).toHaveBeenLastCalledWith('root.server', { type: 'server', message: 'Bad' });
    applyServerError(new ApiError(400, 'Not a member', { field: 'cookId', unknown: ['x'] }), setError, ['cookId' as never]);
    expect(setError).toHaveBeenLastCalledWith('cookId', { type: 'server', message: 'Not a member' }, { shouldFocus: true });
  });
});

it('only redirects inside the app', () => {
  expect(safeNext('/join/abc?x=1')).toBe('/join/abc?x=1');
  for (const bad of ['//evil.test', '/\\evil.test', 'https://evil.test', 'javascript:alert(1)', '/login', null]) {
    expect(safeNext(bad)).toBe('/');
  }
});

it('reads and writes quantities', () => {
  expect(['2', '1,5', '1/2', '1 1/2', '', 'lots', '1/0'].map(parseQuantity)).toEqual([2, 1.5, 0.5, 1.5, null, undefined, undefined]);
  expect(formatQuantity(1.5, 'cup')).toBe('1½ cup');
  expect(formatQuantity(1.5, 'kg')).toBe('1.5 kg');
  expect(formatQuantity(1 / 3, null)).toBe('⅓');
  expect(formatQuantity(null, null)).toBe('');
});

it('summarises a generated list', () => {
  expect(describeSummary({ added: 4, updated: 2, removed: 1, keptEdited: 1 })).toBe('4 added, 2 updated, 1 removed, 1 edited item kept');
  expect(describeSummary({ added: 0, updated: 0, removed: 0, keptEdited: 0 })).toBe('Nothing needed to change');
});
