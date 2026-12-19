import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import { keys } from '../api/queries';
import type { ShoppingItem } from '../api/types';
import { API, fail, item, listOf, renderApp } from './helpers';

const url = '/h/h1/shopping/l1';
const box = (name: string) => screen.getByRole('checkbox', { name: new RegExp(name) });

/** A small stand-in for the server, whose answers the test releases one at a time. */
function fakeList(names: string[]) {
  let items = names.map((name) => item(name, name));
  const waiting: (() => void)[] = [];
  const patches: [string, boolean][] = [];
  return {
    patches,
    release: () => waiting.shift()?.(),
    get waiting() { return waiting.length; },
    items: () => items,
    handlers: [
      http.get(`${API}/shopping-lists/l1`, () => HttpResponse.json({ shoppingList: listOf(items) })),
      http.patch(`${API}/shopping-lists/l1/items/:id`, async ({ params, request }) => {
        const { checked } = (await request.json()) as { checked: boolean };
        patches.push([String(params.id), checked]);
        await new Promise<void>((resolve) => waiting.push(resolve));
        items = items.map((old): ShoppingItem =>
          old.id === params.id ? { ...old, checked, checkedBy: checked ? 'maya' : null } : old);
        return HttpResponse.json({ item: items.find(({ id }) => id === params.id) });
      }),
    ],
  };
}

it('ticks straight away, and a poll with old data does not undo it', async () => {
  const fake = fakeList(['limes', 'onions']);
  const { user, client } = renderApp(url, { handlers: fake.handlers });
  await screen.findByRole('checkbox', { name: /limes/ });
  await user.click(box('limes'));
  await user.click(box('onions'));
  expect(box('limes')).toBeChecked();
  expect(box('onions')).toBeChecked();
  expect(screen.getByText('2 of 2')).toBeVisible();

  // The server has saved neither, so this poll says both are unticked.
  await act(() => client.refetchQueries({ queryKey: keys.shoppingList('l1') }));
  expect(box('limes')).toBeChecked();
  expect(box('onions')).toBeChecked();

  await waitFor(() => expect(fake.waiting).toBe(2));
  fake.release();
  fake.release();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Clear checked (2)' })).toBeEnabled());
  expect(box('limes')).toBeChecked();
  expect(box('onions')).toBeChecked();
});

it('ignores a poll that started before a tick was saved and answers after it', async () => {
  const fake = fakeList(['limes']);
  let answerSlowly = false;
  const { user, client } = renderApp(url, {
    handlers: [
      http.get(`${API}/shopping-lists/l1`, async () => {
        const snapshot = listOf(fake.items());
        if (answerSlowly) {
          answerSlowly = false;
          await delay(150);
        }
        return HttpResponse.json({ shoppingList: snapshot });
      }),
      ...fake.handlers,
    ],
  });
  await screen.findByRole('checkbox', { name: /limes/ });
  answerSlowly = true;
  const stalePoll = client.refetchQueries({ queryKey: keys.shoppingList('l1') });
  await waitFor(() => expect(answerSlowly).toBe(false));
  await user.click(box('limes'));
  await waitFor(() => expect(fake.waiting).toBe(1));
  const seen: boolean[] = [];
  const stop = client.getQueryCache().subscribe(() => {
    const data = client.getQueryData<ReturnType<typeof listOf>>(keys.shoppingList('l1'));
    if (fake.items()[0]!.checked && data) seen.push(data.categories[0]!.items[0]!.checked);
  });
  fake.release();
  await act(async () => { await stalePoll; await delay(200); });
  stop();
  expect(box('limes')).toBeChecked();
  // Once saved, the cache never goes back to the old value.
  expect(seen.slice(seen.indexOf(true))).not.toContain(false);
});

it('shows a tick within the tap itself, with no flicker before the next one', async () => {
  const fake = fakeList(['limes']);
  renderApp(url, { handlers: fake.handlers });
  await screen.findByRole('checkbox', { name: /limes/ });
  fireEvent.click(box('limes'));
  // Deliberately not awaited: a later update would leave a moment where it looks unticked.
  expect(box('limes')).toBeChecked();
  fireEvent.click(box('limes'));
  expect(box('limes')).not.toBeChecked();
  await waitFor(() => expect(fake.waiting).toBe(1));
  fake.release();
  await waitFor(() => expect(fake.patches).toHaveLength(2));
  fake.release();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Update from menu' })).toBeEnabled());
  expect(box('limes')).not.toBeChecked();
});

it('sends the last of several rapid taps', async () => {
  const fake = fakeList(['limes']);
  const { user } = renderApp(url, { handlers: fake.handlers });
  await screen.findByRole('checkbox', { name: /limes/ });
  await user.click(box('limes'));
  await user.click(box('limes'));
  await waitFor(() => expect(fake.waiting).toBe(1));
  fake.release();
  await waitFor(() => expect(fake.waiting).toBe(1));
  expect(box('limes')).not.toBeChecked();
  fake.release();
  await waitFor(() => expect(fake.items()[0]!.checked).toBe(false));
  expect(fake.patches).toEqual([['limes', true], ['limes', false]]);
  expect(box('limes')).not.toBeChecked();
});

it('rolls a failed tick back, says so and can try again', async () => {
  const fake = fakeList(['limes', 'onions']);
  let broken = true;
  const { user } = renderApp(url, {
    handlers: [
      http.patch(`${API}/shopping-lists/l1/items/limes`, () => (broken ? fail(500, 'Internal server error') : undefined)),
      ...fake.handlers,
    ],
  });
  await screen.findByRole('checkbox', { name: /limes/ });
  await user.click(box('limes'));
  expect(await screen.findByText(/limes wasn't ticked off/)).toBeVisible();
  expect(box('limes')).not.toBeChecked();

  broken = false;
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(box('limes')).toBeChecked();
  await waitFor(() => expect(fake.waiting).toBe(1));
  fake.release();
  await waitFor(() => expect(fake.items()[0]!.checked).toBe(true));
});

it('names people, including those who have left', async () => {
  renderApp(url, {
    handlers: [http.get(`${API}/shopping-lists/l1`, () => HttpResponse.json({
      shoppingList: listOf([
        item('a', 'limes', { checked: true, checkedBy: 'gone' }), item('b', 'onions', { assignedTo: 'leo' }),
      ]),
    }))],
  });
  expect(await screen.findByText('Ticked by Someone who left')).toBeVisible();
  expect(screen.getByText('For Leo to get')).toBeVisible();
});

it('summarises a menu update and explains an empty result', async () => {
  const { user } = renderApp(url, {
    handlers: [
      http.get(`${API}/shopping-lists/l1`, () => HttpResponse.json({ shoppingList: listOf([]) })),
      http.post(`${API}/households/h1/shopping-lists/generate`, () => HttpResponse.json({
        shoppingList: listOf([]), summary: { added: 0, updated: 0, removed: 3, keptEdited: 0 },
      })),
    ],
  });
  await user.click(await screen.findByRole('button', { name: 'Update from menu' }));
  expect(await screen.findByText(/3 removed/)).toBeVisible();
  expect(screen.getByText(/Only meals with a recipe put things on the list/)).toBeVisible();
});
