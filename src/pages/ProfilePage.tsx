import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api } from '../api/endpoints';
import { invalidate, keys, queries } from '../api/queries';
import type { DietaryNeed, Me, NeedType } from '../api/types';
import { ConfirmDialog } from '../components/Dialog';
import { LabelReminder } from '../components/diet';
import { Icon, type IconName } from '../components/icons';
import { useToast } from '../components/toast';
import { Button, ErrorState, Field, FormError, IconButton, Loading, PageHeader, Panel } from '../components/ui';
import { applyServerError, requiredText } from '../lib/forms';
import { KNOWN_DIETS } from '../lib/recipeForm';
import { session } from '../lib/session';

const TYPES: Record<NeedType, { label: string; icon: IconName; hint: string; examples: string[] }> = {
  allergy: {
    label: 'Allergy', icon: 'alert', hint: 'Meals with it are flagged as a serious conflict.',
    examples: ['peanuts', 'tree nuts', 'dairy', 'gluten', 'egg', 'fish', 'shellfish', 'soy', 'sesame'],
  },
  diet: {
    label: 'Diet', icon: 'book', hint: "Meals that don't fit are flagged as a serious conflict.",
    examples: KNOWN_DIETS,
  },
  dislike: {
    label: 'Dislike', icon: 'thumbDown', hint: 'Meals with it get a mild warning.',
    examples: ['mushrooms', 'olives', 'cilantro', 'seafood'],
  },
};

export function ProfilePage() {
  const { data: me, error, refetch } = useQuery(queries.me());
  return (
    <div className="max-w-3xl">
      <PageHeader title="Your profile" />
      {!me && (error ? <ErrorState error={error} onRetry={() => void refetch()} /> : <Loading label="Loading profile" />)}
      {me && (
        <div className="space-y-4">
          <DietaryNeeds needs={me.dietaryNeeds} />
          <NameForm me={me} />
          <Panel className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 wrap-anywhere">Logged in as <strong>{me.email}</strong></p>
            <Button variant="secondary" onClick={() => session.end('logout')}>Log out</Button>
          </Panel>
        </div>
      )}
    </div>
  );
}

const nameSchema = z.object({ name: requiredText(80, 'Enter your name') });

function NameForm({ me }: { me: Me }) {
  const client = useQueryClient();
  const toast = useToast();
  const form = useForm({ resolver: zodResolver(nameSchema), defaultValues: { name: me.name } });
  const { errors } = form.formState;
  const save = useMutation({
    mutationFn: api.updateMe,
    onSuccess: (user) => {
      client.setQueryData(keys.me, user);
      form.reset({ name: user.name });
      // Households show members by name.
      void client.invalidateQueries({ queryKey: ['household'] });
      toast('Name saved.');
    },
    onError: (error) => applyServerError(error, form.setError, ['name']),
  });
  return (
    <Panel>
      <h2 className="mb-3 text-xl font-bold">Name</h2>
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => save.mutate(values))}>
        <Field label="Your name" hint="Shown to the people you live with." error={errors.name?.message}>
          {(props) => <input {...props} {...form.register('name')} autoComplete="name" className="control max-w-sm" />}
        </Field>
        <FormError message={errors.root?.server?.message} />
        <Button type="submit" pending={save.isPending}>Save name</Button>
      </form>
    </Panel>
  );
}

const needSchema = z.object({
  type: z.enum(['allergy', 'diet', 'dislike']), name: requiredText(60, 'Say what it is'),
});

function DietaryNeeds({ needs }: { needs: DietaryNeed[] }) {
  const client = useQueryClient();
  const toast = useToast();
  const [removing, setRemoving] = useState<DietaryNeed>();
  const form = useForm<z.input<typeof needSchema>>({
    resolver: zodResolver(needSchema), defaultValues: { type: 'allergy', name: '' },
  });
  const { errors } = form.formState;
  const type = form.watch('type');
  const add = useMutation({
    mutationFn: api.addNeed,
    onSuccess: (need) => {
      client.setQueryData<Me>(keys.me, (me) => me && { ...me, dietaryNeeds: [...me.dietaryNeeds, need] });
      void invalidate.dietaryNeeds(client);
      form.reset({ type: need.type, name: '' });
      form.setFocus('name');
      toast(`${TYPES[need.type].label} added: ${need.name}.`);
    },
    onError: (error) => applyServerError(error, form.setError, ['type', 'name']),
  });

  return (
    <Panel>
      <h2 className="text-xl font-bold">My dietary needs</h2>
      <p className="mt-1 mb-4 text-soft">Everyone in your households can see these, and meals you're down for are checked against them.</p>
      {needs.length === 0 && <p className="mb-4 rounded-md bg-tile p-3">Nothing added yet. If you eat everything, you can leave it like this.</p>}
      <ul className="mb-5 divide-y divide-line">
        {needs.map((need) => (
          <li key={need.id} className="flex items-center gap-3 py-1">
            <Icon name={TYPES[need.type].icon} className={need.type === 'allergy' ? 'size-6 text-tomato' : 'size-6 text-leaf'} />
            <span className="min-w-0 grow wrap-anywhere"><strong>{need.name}</strong> <span className="text-soft">{TYPES[need.type].label}</span></span>
            <IconButton icon="trash" label={`Remove ${need.name}`} onClick={() => setRemoving(need)} />
          </li>
        ))}
      </ul>
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => add.mutate(values))}>
        <fieldset>
          <legend className="mb-1 font-semibold">Add a</legend>
          <div className="grid grid-cols-3 gap-2 sm:max-w-md">
            {(Object.keys(TYPES) as NeedType[]).map((key) => (
              <label key={key} className="flex min-h-12 items-center justify-center gap-2 rounded-md border border-edge px-2 font-semibold has-checked:border-leaf has-checked:bg-leaf has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
                <input type="radio" value={key} {...form.register('type')} className="sr-only" />
                {TYPES[key].label}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label={`Which ${TYPES[type].label.toLowerCase()}?`} hint={TYPES[type].hint} error={errors.name?.message}>
          {(props) => (
            <>
              <input {...props} {...form.register('name')} list="need-examples" autoComplete="off" autoCapitalize="none" className="control max-w-md" />
              <datalist id="need-examples">{TYPES[type].examples.map((name) => <option key={name} value={name} />)}</datalist>
            </>
          )}
        </Field>
        <FormError message={errors.root?.server?.message} />
        <Button type="submit" icon="plus" pending={add.isPending}>Add {TYPES[type].label.toLowerCase()}</Button>
      </form>
      <LabelReminder className="mt-5" />
      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.name}?`} confirmLabel="Remove" onClose={() => setRemoving(undefined)}
          onConfirm={async () => {
            await api.deleteNeed(removing.id);
            client.setQueryData<Me>(keys.me, (me) => me && {
              ...me, dietaryNeeds: me.dietaryNeeds.filter(({ id }) => id !== removing.id),
            });
            void invalidate.dietaryNeeds(client);
            setRemoving(undefined);
            toast(`Removed ${removing.name}.`);
          }}
        >
          <p>Meals will no longer be checked for this {TYPES[removing.type].label.toLowerCase()}.</p>
        </ConfirmDialog>
      )}
    </Panel>
  );
}
