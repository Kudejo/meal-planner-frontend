import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { api } from '../api/endpoints';
import { invalidate, keys, queries } from '../api/queries';
import type { ExternalRecipe } from '../api/types';
import { Dialog } from '../components/Dialog';
import { RecipeImage } from '../components/RecipeImage';
import { useToast } from '../components/toast';
import { Button, EmptyState, ErrorState, Field, FormError, Loading, PageHeader, TextLink } from '../components/ui';
import { applyServerError, wholeNumberText } from '../lib/forms';
import { useHousehold } from '../lib/household';
import { plural } from '../lib/text';

export function ImportPage() {
  const { household } = useHousehold();
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').trim().slice(0, 100);
  const { data, error, isFetching, refetch } = useQuery({ ...queries.external(q), enabled: q !== '' });
  const [chosen, setChosen] = useState<ExternalRecipe>();

  return (
    <>
      <PageHeader title="Import a recipe" above={<TextLink to={`/h/${household.id}/recipes`} className="inline-flex min-h-11 items-center">All recipes</TextLink>} />
      <form
        key={q} role="search" className="mb-5 flex max-w-xl flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const value = String(new FormData(event.currentTarget).get('q') ?? '').trim();
          if (value === q) void (q && refetch());
          else setParams(value ? { q: value } : {});
        }}
      >
        <Field label="Search TheMealDB" className="min-w-48 flex-1">
          {(props) => <input {...props} name="q" type="search" defaultValue={q} maxLength={100} placeholder="Dish name, like lasagne" autoComplete="off" className="control" />}
        </Field>
        <Button type="submit" pending={isFetching}>Search</Button>
      </form>

      {!q && (
        <EmptyState title="Borrow a recipe">
          <p>TheMealDB is a free collection of recipes. Search by dish, choose one, and it's copied to your household where anyone can edit it.</p>
        </EmptyState>
      )}
      {q && isFetching && !data && <Loading label="Searching TheMealDB" />}
      {q && error && !data && !isFetching && <ErrorState title="Search didn't work" error={error} onRetry={() => void refetch()} />}
      {q && data?.length === 0 && (
        <EmptyState title={`No dishes found for "${q}"`}>
          <p>Try a shorter or more common name, like "curry".</p>
          <p>Or <TextLink to={`/h/${household.id}/recipes/new`}>write the recipe yourself</TextLink>.</p>
        </EmptyState>
      )}
      {data && data.length > 0 && (
        <>
          <p role="status" className="mb-3 font-semibold">{plural(data.length, 'dish', 'dishes')} found</p>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {data.map((recipe) => (
              <li key={recipe.externalId} className="flex flex-col overflow-hidden rounded-lg border border-line bg-paper">
                <RecipeImage url={recipe.imageUrl} className="h-40 w-full" />
                <div className="flex grow flex-col gap-1 p-4">
                  <h2 className="text-lg leading-snug font-bold wrap-anywhere">{recipe.title}</h2>
                  <p className="mb-3 text-sm text-soft">{[recipe.area, recipe.category].filter(Boolean).join(' · ')}</p>
                  <Button variant="secondary" className="mt-auto" aria-label={`Import ${recipe.title}`} onClick={() => setChosen(recipe)}>Import</Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {chosen && <ImportDialog recipe={chosen} onClose={() => setChosen(undefined)} />}
    </>
  );
}

const importSchema = z.object({ servings: wholeNumberText(1, 100, 'Enter how many people it feeds') });

function ImportDialog({ recipe, onClose }: { recipe: ExternalRecipe; onClose: () => void }) {
  const { household } = useHousehold();
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const form = useForm({ resolver: zodResolver(importSchema), defaultValues: { servings: '4' } });
  const { errors } = form.formState;
  const run = useMutation({
    mutationFn: ({ servings }: { servings: string }) =>
      api.importRecipe(household.id, { externalId: recipe.externalId, servings: Number(servings) }),
    onSuccess: async ({ recipe: saved, alreadyImported }) => {
      client.setQueryData(keys.recipe(household.id, saved.id), saved);
      void invalidate.recipes(client, household.id);
      toast(
        alreadyImported
          ? `${saved.title} was already imported, so here's the one you have. Nothing was changed.`
          : `Imported ${saved.title}. Check the ingredients before you rely on them.`,
      );
      await navigate(`/h/${household.id}/recipes/${saved.id}`);
    },
    onError: (error) => applyServerError(error, form.setError, ['servings']),
  });
  return (
    <Dialog title={`Import ${recipe.title}`} onClose={onClose}>
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => run.mutate(values))}>
        <Field
          label="How many does it serve?" error={errors.servings?.message}
          hint="TheMealDB doesn't say, so we assume 4. Shopping amounts are scaled from this number."
        >
          {(props) => <input {...props} {...form.register('servings')} inputMode="numeric" autoComplete="off" className="control max-w-32" />}
        </Field>
        <FormError message={errors.root?.server?.message} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" pending={run.isPending}>{run.isError ? 'Try again' : 'Import recipe'}</Button>
        </div>
      </form>
    </Dialog>
  );
}
