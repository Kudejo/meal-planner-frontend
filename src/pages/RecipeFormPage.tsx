import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router';
import { api } from '../api/endpoints';
import { invalidate, keys, queries } from '../api/queries';
import { CATEGORIES, type Recipe } from '../api/types';
import { useToast } from '../components/toast';
import { Button, ButtonLink, ErrorState, Field, FieldError, FormError, IconButton, Loading, PageHeader, Panel } from '../components/ui';
import { applyServerError } from '../lib/forms';
import { useHousehold } from '../lib/household';
import {
  EMPTY_INGREDIENT, KNOWN_DIETS, recipeFormSchema, toFormValues, toRecipeInput, toRecipePatch,
  type RecipeFormValues,
} from '../lib/recipeForm';
import { capitalize } from '../lib/text';

export const NewRecipePage = () => <RecipeForm />;

export function EditRecipePage() {
  const { household } = useHousehold();
  const { recipeId = '' } = useParams();
  const { data, error, refetch, isFetchedAfterMount } = useQuery({
    ...queries.recipe(household.id, recipeId), refetchOnMount: 'always',
  });
  if (error && !data) return <ErrorState error={error} title="This recipe didn't load" onRetry={() => void refetch()} />;
  // Start from the latest version, since saving ingredients replaces the whole list.
  if (!data || !isFetchedAfterMount) return <Loading label="Loading recipe" />;
  return <RecipeForm key={recipeId} recipe={data} />;
}

function RecipeForm({ recipe }: { recipe?: Recipe }) {
  const { household } = useHousehold();
  const base = `/h/${household.id}/recipes`;
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  // Taken once, so that a background refetch cannot disturb what is being typed.
  const [initial] = useState(() => toFormValues(recipe));
  const form = useForm<RecipeFormValues>({ resolver: zodResolver(recipeFormSchema), defaultValues: initial });
  const { errors } = form.formState;
  const rows = useFieldArray({ control: form.control, name: 'ingredients' });

  const save = useMutation({
    mutationFn: async (values: RecipeFormValues) => {
      if (!recipe) return api.createRecipe(household.id, toRecipeInput(values));
      const patch = toRecipePatch(initial, values);
      // The API rejects an empty PATCH, and there is nothing to save anyway.
      return Object.keys(patch).length > 0 ? api.updateRecipe(household.id, recipe.id, patch) : recipe;
    },
    onSuccess: async (saved) => {
      client.setQueryData(keys.recipe(household.id, saved.id), saved);
      void invalidate.recipes(client, household.id);
      toast(recipe ? 'Recipe saved.' : `Added ${saved.title}.`);
      await navigate(`${base}/${saved.id}`, { replace: true });
    },
    onError: (error) => applyServerError(error, form.setError, Object.keys(initial) as (keyof RecipeFormValues)[]),
  });
  const hasErrors = form.formState.isSubmitted && Object.keys(errors).some((key) => key !== 'root');

  return (
    <div className="max-w-4xl">
      <PageHeader title={recipe ? `Edit ${recipe.title}` : 'New recipe'} />
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => save.mutate(values))}>
        <Panel className="grid gap-4 sm:grid-cols-3">
          <Field label="Title" error={errors.title?.message} className="sm:col-span-3">
            {(props) => <input {...props} {...form.register('title')} autoComplete="off" className="control" />}
          </Field>
          <Field label="Description (optional)" error={errors.description?.message} className="sm:col-span-3">
            {(props) => <textarea {...props} {...form.register('description')} rows={2} className="control" />}
          </Field>
          <Field label="Serves" error={errors.servings?.message}>
            {(props) => <input {...props} {...form.register('servings')} inputMode="numeric" autoComplete="off" className="control" />}
          </Field>
          <Field label="Prep minutes (optional)" error={errors.prepMinutes?.message}>
            {(props) => <input {...props} {...form.register('prepMinutes')} inputMode="numeric" autoComplete="off" className="control" />}
          </Field>
          <Field label="Cooking minutes (optional)" error={errors.cookMinutes?.message}>
            {(props) => <input {...props} {...form.register('cookMinutes')} inputMode="numeric" autoComplete="off" className="control" />}
          </Field>
        </Panel>

        <Panel>
          <h2 className="text-xl font-bold">Ingredients</h2>
          <p className="mt-1 mb-4 text-sm text-soft">
            Use plain English names, like "peanut butter". Dietary checks and the shopping list read them. If you don't pick an aisle, we choose one for you.
          </p>
          <ol className="space-y-4">
            {rows.fields.map((field, index) => {
              const rowErrors = errors.ingredients?.[index];
              const register = (name: keyof RecipeFormValues['ingredients'][number]) => form.register(`ingredients.${index}.${name}`);
              return (
                <li key={field.id}>
                  <fieldset className="grid grid-cols-6 gap-3 rounded-md border border-line p-3 md:grid-cols-12">
                    <legend className="px-1 text-sm text-soft">Ingredient {index + 1}</legend>
                    <Field label="Name" error={rowErrors?.name?.message} className="col-span-6 md:col-span-5">
                      {(props) => <input {...props} {...register('name')} autoComplete="off" autoCapitalize="none" className="control" />}
                    </Field>
                    <Field label="Amount" error={rowErrors?.quantity?.message} className="col-span-3 md:col-span-2">
                      {(props) => <input {...props} {...register('quantity')} autoComplete="off" className="control" />}
                    </Field>
                    <Field label="Unit" error={rowErrors?.unit?.message} className="col-span-3 md:col-span-2">
                      {(props) => <input {...props} {...register('unit')} autoComplete="off" autoCapitalize="none" className="control" />}
                    </Field>
                    <Field label="Aisle" error={rowErrors?.category?.message} className="col-span-6 md:col-span-3">
                      {(props) => (
                        <select {...props} {...register('category')} className="control">
                          <option value="">Choose for me</option>
                          {CATEGORIES.map((category) => <option key={category} value={category}>{capitalize(category)}</option>)}
                        </select>
                      )}
                    </Field>
                    <Field label="Note (optional)" error={rowErrors?.note?.message} className="col-span-4 md:col-span-9">
                      {(props) => <input {...props} {...register('note')} autoComplete="off" className="control" />}
                    </Field>
                    <div className="col-span-2 flex items-start justify-end pt-7 md:col-span-3">
                      <IconButton icon="trash" label={`Remove ingredient ${index + 1}`} disabled={rows.fields.length === 1} onClick={() => rows.remove(index)} />
                    </div>
                  </fieldset>
                </li>
              );
            })}
          </ol>
          {(errors.ingredients?.root?.message ?? errors.ingredients?.message) && (
            <FieldError>{errors.ingredients?.root?.message ?? errors.ingredients?.message}</FieldError>
          )}
          <Button variant="secondary" icon="plus" className="mt-4" disabled={rows.fields.length >= 100} onClick={() => rows.append({ ...EMPTY_INGREDIENT })}>
            Add ingredient
          </Button>
        </Panel>

        <Panel>
          <Field label="Method (optional)" error={errors.instructions?.message}>
            {(props) => <textarea {...props} {...form.register('instructions')} rows={8} className="control" />}
          </Field>
        </Panel>

        <Panel className="space-y-4">
          <fieldset>
            <legend className="text-xl font-bold">Diet tags you vouch for</legend>
            <p className="mt-1 mb-2 text-sm text-soft">
              Most tags are worked out from the ingredients. Tick one only to add something they can't show, like halal. A tag is ignored if an ingredient contradicts it.
            </p>
            <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
              {KNOWN_DIETS.map((tag) => (
                <label key={tag} className="flex min-h-11 items-center gap-2.5">
                  <input type="checkbox" value={tag} {...form.register('dietTags')} className="size-5 accent-leaf" /> {tag}
                </label>
              ))}
            </div>
            {errors.dietTags && <FieldError>{errors.dietTags.message ?? "One of these tags wasn't accepted"}</FieldError>}
          </fieldset>
          <Field label="Other tags (optional)" hint="Separate with commas, like low-fodmap, keto." error={errors.otherTags?.message}>
            {(props) => <input {...props} {...form.register('otherTags')} autoComplete="off" autoCapitalize="none" className="control" />}
          </Field>
        </Panel>

        <Panel className="grid gap-4 sm:grid-cols-2">
          <Field label="Link to the original (optional)" error={errors.sourceUrl?.message}>
            {(props) => <input {...props} {...form.register('sourceUrl')} type="url" autoComplete="off" className="control" />}
          </Field>
          <Field label="Link to a picture (optional)" error={errors.imageUrl?.message}>
            {(props) => <input {...props} {...form.register('imageUrl')} type="url" autoComplete="off" className="control" />}
          </Field>
        </Panel>

        <FormError message={errors.root?.server?.message ?? (hasErrors ? 'Some fields need fixing. They are marked above.' : undefined)} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" pending={save.isPending}>{recipe ? 'Save recipe' : 'Add recipe'}</Button>
          <ButtonLink variant="secondary" to={recipe ? `${base}/${recipe.id}` : base}>Cancel</ButtonLink>
        </div>
      </form>
    </div>
  );
}
