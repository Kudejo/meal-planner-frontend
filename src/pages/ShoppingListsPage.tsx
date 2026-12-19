import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import { errorMessage } from '../api/client';
import { api } from '../api/endpoints';
import { invalidate, keys, queries } from '../api/queries';
import type { ShoppingListSummary } from '../api/types';
import { Icon } from '../components/icons';
import { Button, EmptyState, ErrorState, Field, FormError, Loading, PageHeader, Panel } from '../components/ui';
import { addDays, describeWeek, formatInstantDate, formatWeek, mondayOf, todayLocal } from '../lib/dates';
import { applyServerError, requiredText } from '../lib/forms';
import { useHousehold } from '../lib/household';
import { useGenerateList } from '../lib/useGenerateList';

const weekChoices = () => {
  const monday = mondayOf(todayLocal());
  return [-1, 0, 1, 2, 3, 4].map((offset) => {
    const week = addDays(monday, offset * 7);
    const name = describeWeek(week);
    return { week, label: name === 'Week' ? formatWeek(week) : `${name} (${formatWeek(week)})` };
  });
};

export function ShoppingListsPage() {
  const { household } = useHousehold();
  const { data: lists, error, refetch } = useQuery(queries.shoppingLists(household.id));
  return (
    <>
      <PageHeader title="Shopping lists" />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_22rem]">
        <section aria-label="Your lists">
          {!lists && (error
            ? <ErrorState error={error} onRetry={() => void refetch()} />
            : <Loading label="Loading shopping lists" />)}
          {lists?.length === 0 && (
            <EmptyState title="No lists yet">
              <p>Make one from a week's menu, and the ingredients are added up and sorted by aisle. Or start an empty list for everything else.</p>
            </EmptyState>
          )}
          <ul className="space-y-3">{lists?.map((list) => <ListCard key={list.id} list={list} />)}</ul>
        </section>
        <div className="space-y-4">
          <GeneratePanel lists={lists ?? []} />
          <CreatePanel />
        </div>
      </div>
    </>
  );
}

function ListCard({ list }: { list: ShoppingListSummary }) {
  const left = list.itemCount - list.checkedCount;
  return (
    <li>
      <Link to={`/h/${list.householdId}/shopping/${list.id}`} className="flex min-h-20 items-center gap-4 rounded-lg border border-line bg-paper p-4 hover:border-leaf">
        <span className="min-w-0 grow">
          <span className="block font-display text-xl font-bold wrap-anywhere">{list.name}</span>
          <span className="block text-soft">
            {list.weekStart ? `${describeWeek(list.weekStart)}, ${formatWeek(list.weekStart)}` : `Made ${formatInstantDate(list.createdAt)}`}
          </span>
          <span className="block font-semibold">
            {list.itemCount === 0 ? 'Empty' : left === 0 ? 'All done' : `${left} of ${list.itemCount} left to get`}
          </span>
        </span>
        <Icon name="right" className="size-5 text-leaf" />
      </Link>
    </li>
  );
}

function GeneratePanel({ lists }: { lists: ShoppingListSummary[] }) {
  const { household } = useHousehold();
  const [week, setWeek] = useState(() => mondayOf(todayLocal()));
  const generate = useGenerateList(household.id);
  const exists = lists.some(({ weekStart }) => weekStart === week);
  return (
    <Panel>
      <h2 className="mb-3 text-xl font-bold">From the menu</h2>
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); generate.mutate(week); }}>
        <Field label="Week" hint={exists ? 'This week already has a list. It will be updated, and ticks and your own changes are kept.' : 'Only meals with a recipe add ingredients.'}>
          {(props) => (
            <select {...props} value={week} onChange={(event) => setWeek(event.target.value)} className="control">
              {weekChoices().map((choice) => <option key={choice.week} value={choice.week}>{choice.label}</option>)}
            </select>
          )}
        </Field>
        <FormError message={generate.error ? errorMessage(generate.error) : undefined} />
        <Button type="submit" icon="basket" className="w-full" pending={generate.isPending}>{exists ? 'Update list' : 'Make list'}</Button>
      </form>
    </Panel>
  );
}

const createSchema = z.object({ name: requiredText(120, 'Name the list'), weekStart: z.string() });

function CreatePanel() {
  const { household } = useHousehold();
  const client = useQueryClient();
  const navigate = useNavigate();
  const form = useForm({ resolver: zodResolver(createSchema), defaultValues: { name: '', weekStart: '' } });
  const { errors } = form.formState;
  const create = useMutation({
    mutationFn: ({ name, weekStart }: z.output<typeof createSchema>) =>
      api.createList(household.id, { name, ...(weekStart && { weekStart }) }),
    onSuccess: async (list) => {
      client.setQueryData(keys.shoppingList(list.id), list);
      void invalidate.shopping(client, household.id);
      await navigate(`/h/${household.id}/shopping/${list.id}`);
    },
    onError: (error) => applyServerError(error, form.setError, ['name', 'weekStart']),
  });
  return (
    <Panel>
      <h2 className="mb-3 text-xl font-bold">Empty list</h2>
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => create.mutate(values))}>
        <Field label="List name" error={errors.name?.message}>
          {(props) => <input {...props} {...form.register('name')} placeholder="Party, cleaning stuff" autoComplete="off" className="control" />}
        </Field>
        <Field label="For a week (optional)" hint="Pick one if you want to add its menu later. Each week can have one list." error={errors.weekStart?.message}>
          {(props) => (
            <select {...props} {...form.register('weekStart')} className="control">
              <option value="">No particular week</option>
              {weekChoices().map((choice) => <option key={choice.week} value={choice.week}>{choice.label}</option>)}
            </select>
          )}
        </Field>
        <FormError message={errors.root?.server?.message} />
        <Button type="submit" variant="secondary" className="w-full" pending={create.isPending}>Create empty list</Button>
      </form>
    </Panel>
  );
}
