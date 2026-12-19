import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import { api } from '../api/endpoints';
import { keys, queries } from '../api/queries';
import { Icon } from '../components/icons';
import { Button, ErrorState, Field, FormError, Loading, PageHeader, Panel, TextLink } from '../components/ui';
import { applyServerError, requiredText } from '../lib/forms';
import { plural } from '../lib/text';

export function HouseholdsPage() {
  const { data, error, refetch } = useQuery(queries.households());
  if (!data) {
    return (
      <>
        <PageHeader title="Your households" />
        {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : <Loading label="Loading households" />}
      </>
    );
  }
  if (data.length === 0) return <Onboarding />;
  return (
    <div className="max-w-4xl">
      <PageHeader title="Your households" />
      <ul className="mb-8 grid gap-3 sm:grid-cols-2">
        {data.map(({ id, name, memberCount, role }) => (
          <li key={id}>
            <Link to={`/h/${id}/menu`} className="flex min-h-20 items-center justify-between gap-3 rounded-lg border border-line bg-paper p-4 hover:border-leaf">
              <span className="min-w-0 wrap-anywhere">
                <span className="block font-display text-xl font-bold">{name}</span>
                <span className="text-soft">{plural(memberCount, 'person', 'people')}{role === 'owner' && ' · You own it'}</span>
              </span>
              <Icon name="right" className="size-5 text-leaf" />
            </Link>
          </li>
        ))}
      </ul>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Panel><h2 className="mb-3 text-xl font-bold">Start another household</h2><CreateHousehold /></Panel>
        <Panel><h2 className="mb-3 text-xl font-bold">Join with an invite</h2><JoinByLink /></Panel>
      </div>
    </div>
  );
}

function Onboarding() {
  const { data: me } = useQuery(queries.me());
  return (
    <div className="max-w-4xl">
      <PageHeader title={me ? `Welcome, ${me.name}` : 'Welcome'} />
      <p className="mb-5 max-w-prose text-lg">
        A household is the group you cook and shop with. It has one set of recipes, one weekly menu and shared shopping lists.
      </p>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Panel><h2 className="mb-3 text-xl font-bold">Set up your household</h2><CreateHousehold /></Panel>
        <Panel><h2 className="mb-3 text-xl font-bold">Roommates already here?</h2><JoinByLink /></Panel>
      </div>
      <p className="mt-6 max-w-prose">
        Allergic to something, or don't eat meat? <TextLink to="/profile">Add your dietary needs</TextLink> so planned meals get checked against them.
      </p>
    </div>
  );
}

const nameSchema = z.object({ name: requiredText(80, 'Give the household a name') });

function CreateHousehold() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const form = useForm({ resolver: zodResolver(nameSchema), defaultValues: { name: '' } });
  const { errors } = form.formState;
  const create = useMutation({
    mutationFn: api.createHousehold,
    onSuccess: async (household) => {
      client.setQueryData(keys.household(household.id), household);
      void client.invalidateQueries({ queryKey: keys.households });
      await navigate(`/h/${household.id}/menu`);
    },
    onError: (error) => applyServerError(error, form.setError, ['name']),
  });
  return (
    <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => create.mutate(values))}>
      <Field label="Household name" hint="For example, 12 Mill Lane." error={errors.name?.message}>
        {(props) => <input {...props} {...form.register('name')} autoComplete="off" className="control" />}
      </Field>
      <FormError message={errors.root?.server?.message} />
      <Button type="submit" pending={create.isPending}>Create household</Button>
    </form>
  );
}

/** Accepts a whole invite link or just its code. */
export function inviteCodeFrom(text: string): string | undefined {
  const value = text.trim();
  return /\/join\/([\w-]+)/.exec(value)?.[1] ?? /^[\w-]{8,}$/.exec(value)?.[0];
}

function JoinByLink() {
  const navigate = useNavigate();
  const [link, setLink] = useState('');
  const [error, setError] = useState<string>();
  return (
    <form
      noValidate className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const code = inviteCodeFrom(link);
        if (code) void navigate(`/join/${code}`);
        else setError('Paste the whole invite link');
      }}
    >
      <Field label="Invite link" hint="Ask someone in the household to copy one for you." error={error}>
        {(props) => (
          <input
            {...props} value={link} autoComplete="off" className="control"
            onChange={(event) => { setLink(event.target.value); setError(undefined); }}
          />
        )}
      </Field>
      <Button type="submit" variant="secondary">Open invite</Button>
    </form>
  );
}
