import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDeferredValue, useState } from 'react';
import { useForm } from 'react-hook-form';
import { api } from '../api/endpoints';
import { invalidate, queries } from '../api/queries';
import { MEAL_TYPES, type MealType, type MenuEntry, type Recipe } from '../api/types';
import { formatDayMonth, formatWeekday } from '../lib/dates';
import { applyServerError } from '../lib/forms';
import { useHousehold } from '../lib/household';
import { entryFormSchema, entryToForm, toEntryInput, toEntryPatch, type EntryFormValues } from '../lib/menuForm';
import { formatMinutes } from '../lib/quantity';
import { capitalize, plural } from '../lib/text';
import { Dialog } from './Dialog';
import { IssueList, LabelReminder, NoKnownConflicts } from './diet';
import { useToast } from './toast';
import { Button, Field, FieldError, FormError, TextLink } from './ui';

type Props = { onClose: () => void } & (
  | { entry: MenuEntry; preset?: undefined }
  | { entry?: undefined; preset: { date: string; mealType: MealType; recipe?: Recipe } }
);

/** Adds a meal to the menu, or edits one. */
export function MenuEntryDialog({ entry, preset, onClose }: Props) {
  const { household } = useHousehold();
  const { members } = household;
  const client = useQueryClient();
  const toast = useToast();
  const form = useForm<EntryFormValues>({
    resolver: zodResolver(entryFormSchema),
    defaultValues: entry ? entryToForm(entry) : {
      date: preset.date, mealType: preset.mealType, kind: 'recipe',
      recipeId: preset.recipe?.id ?? '', recipeTitle: preset.recipe?.title ?? '',
      title: preset.recipe?.title ?? '', servings: '', cookId: '', everyone: true, attendeeIds: [], notes: '',
    },
  });
  const { errors } = form.formState;
  const values = form.watch();
  const headcount = values.everyone ? members.length : values.attendeeIds.length;

  const save = useMutation({
    mutationFn: async (input: EntryFormValues) => {
      if (!entry) return api.createEntry(household.id, toEntryInput(input));
      const patch = toEntryPatch(entry, input, members.length);
      return Object.keys(patch).length > 0 ? api.updateEntry(household.id, entry.id, patch) : entry;
    },
    onSuccess: (saved) => {
      void invalidate.menu(client, household.id);
      toast(`${saved.title} ${entry ? 'saved' : 'added'} for ${formatWeekday(saved.date)} ${saved.mealType}.`);
      onClose();
    },
    onError: (error) =>
      applyServerError(error, form.setError, [
        'date', 'mealType', 'recipeId', 'title', 'servings', 'cookId', 'attendeeIds', 'notes',
      ]),
  });

  const chooseRecipe = (recipe: Recipe | null) => {
    const { title, recipeTitle } = form.getValues();
    const isCustomTitle = title.trim() !== '' && title !== recipeTitle;
    form.setValue('recipeId', recipe?.id ?? '', { shouldValidate: form.formState.isSubmitted });
    form.setValue('recipeTitle', recipe?.title ?? '');
    // Picking another recipe renames the meal, unless someone has named it themselves.
    if (recipe && !isCustomTitle) form.setValue('title', recipe.title);
    if (!recipe && !isCustomTitle) form.setValue('title', '');
  };

  return (
    <Dialog wide title={entry ? `Edit ${entry.title}` : 'Add a meal'} onClose={onClose}>
      <form noValidate className="space-y-5" onSubmit={form.handleSubmit((input) => save.mutate(input))}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Day" error={errors.date?.message} hint={errors.date ? undefined : describeDay(values.date)}>
            {(props) => <input {...props} {...form.register('date')} type="date" required className="control" />}
          </Field>
          <Field label="Meal" error={errors.mealType?.message}>
            {(props) => (
              <select {...props} {...form.register('mealType')} className="control">
                {MEAL_TYPES.map((type) => <option key={type} value={type}>{capitalize(type)}</option>)}
              </select>
            )}
          </Field>
        </div>

        <fieldset>
          <legend className="mb-1 font-semibold">What are you having?</legend>
          <div className="flex flex-wrap gap-x-6">
            <Radio label="One of our recipes" value="recipe" {...form.register('kind')} />
            <Radio label="Something else" value="other" {...form.register('kind')} />
          </div>
        </fieldset>

        {values.kind === 'recipe' ? (
          <RecipePicker
            recipeId={values.recipeId} recipeTitle={values.recipeTitle} error={errors.recipeId?.message}
            compatibleFor={values.everyone ? 'household' : values.attendeeIds.join(',')} onChoose={chooseRecipe}
          />
        ) : (
          <p className="text-sm text-soft">Like leftovers or a takeaway. Without a recipe it can't be checked for dietary needs, and adds nothing to the shopping list.</p>
        )}
        {(values.kind === 'other' || values.recipeId) && (
          <Field
            label={values.kind === 'recipe' ? 'Name on the menu' : 'Name'} error={errors.title?.message}
            hint={values.kind === 'recipe' ? "The recipe's own title, unless you change it." : undefined}
          >
            {(props) => <input {...props} {...form.register('title')} autoComplete="off" className="control" />}
          </Field>
        )}

        <fieldset aria-describedby={errors.attendeeIds ? 'attendees-error' : undefined}>
          <legend className="mb-1 font-semibold">Who's eating?</legend>
          <label className="flex min-h-11 items-center gap-2.5">
            <input type="checkbox" {...form.register('everyone')} className="size-5 accent-leaf" />
            Everyone, including anyone who joins later
          </label>
          {!values.everyone && (
            <div className="grid grid-cols-2 gap-x-4 border-l-2 border-line pl-4">
              {members.map(({ userId, name }) => (
                <label key={userId} className="flex min-h-11 items-center gap-2.5">
                  <input type="checkbox" value={userId} {...form.register('attendeeIds')} className="size-5 shrink-0 accent-leaf" />
                  <span className="min-w-0 wrap-anywhere">{name}</span>
                </label>
              ))}
            </div>
          )}
          {errors.attendeeIds?.message && <FieldError id="attendees-error">{errors.attendeeIds.message}</FieldError>}
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Who's cooking?" error={errors.cookId?.message}>
            {(props) => (
              <select {...props} {...form.register('cookId')} className="control">
                <option value="">Nobody yet</option>
                {members.map(({ userId, name }) => <option key={userId} value={userId}>{name}</option>)}
              </select>
            )}
          </Field>
          <Field
            label="Servings (optional)" error={errors.servings?.message}
            hint={`Leave empty for one each${headcount > 0 ? ` (${headcount})` : ''}. Cooking extra? Enter a number.`}
          >
            {(props) => <input {...props} {...form.register('servings')} inputMode="numeric" autoComplete="off" className="control" />}
          </Field>
        </div>
        <Field label="Notes (optional)" error={errors.notes?.message}>
          {(props) => <textarea {...props} {...form.register('notes')} rows={2} className="control" />}
        </Field>

        <FormError message={errors.root?.server?.message} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" pending={save.isPending}>{entry ? 'Save meal' : 'Add to menu'}</Button>
        </div>
      </form>
    </Dialog>
  );
}

const describeDay = (date: string) => {
  try {
    return `${formatWeekday(date)} ${formatDayMonth(date)}`;
  } catch {
    return undefined;
  }
};

const Radio = ({ label, ...rest }: React.ComponentProps<'input'> & { label: string }) => (
  <label className="flex min-h-11 items-center gap-2.5">
    <input type="radio" {...rest} className="size-5 accent-leaf" /> {label}
  </label>
);

/**
 * Searches recipes with a check against the people eating, so conflicts show before one is
 * planned. Conflicting recipes are listed too, because hiding them without a word would confuse.
 */
function RecipePicker({
  recipeId, recipeTitle, compatibleFor, error, onChoose,
}: {
  recipeId: string; recipeTitle: string; compatibleFor: string; error?: string;
  onChoose: (recipe: Recipe | null) => void;
}) {
  const { household } = useHousehold();
  const [text, setText] = useState('');
  const q = useDeferredValue(text.trim());
  const check = compatibleFor ? { compatibleFor, includeIncompatible: true } : {};
  const results = useQuery({
    ...queries.recipes(household.id, { q, ...check, limit: 20 }),
    enabled: !recipeId, placeholderData: keepPreviousData,
  });
  // One recipe can't be checked on its own, so find it in a checked search for its title.
  const checked = useQuery({
    ...queries.recipes(household.id, { q: recipeTitle.slice(0, 200), ...check, limit: 100 }),
    enabled: recipeId !== '' && compatibleFor !== '',
  });

  if (recipeId) {
    const compatibility = checked.data?.recipes.find(({ id }) => id === recipeId)?.compatibility;
    return (
      <div className="space-y-2 rounded-md border border-edge p-3">
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 font-semibold wrap-anywhere">{recipeTitle}</p>
          <Button variant="secondary" onClick={() => onChoose(null)}>Change recipe</Button>
        </div>
        <div aria-live="polite">
          {compatibility
            ? compatibility.issues.length > 0 ? <IssueList issues={compatibility.issues} /> : <NoKnownConflicts />
            : (
              <p className="text-sm text-soft">
                {!compatibleFor ? "Choose who's eating to check this recipe." : checked.isFetching ? "Checking against everyone's needs" : "Couldn't check this recipe here. It's checked when you save the meal."}
              </p>
            )}
        </div>
        {compatibility && <LabelReminder />}
      </div>
    );
  }

  return (
    <div>
      <Field label="Find a recipe" error={error}>
        {(props) => (
          <input
            {...props} type="search" value={text} maxLength={200} placeholder="Title or ingredient" autoComplete="off" className="control"
            onChange={(event) => setText(event.target.value)}
            // Enter would submit the whole form.
            onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
          />
        )}
      </Field>
      <div className="mt-2 max-h-72 overflow-y-auto rounded-md border border-line" aria-busy={results.isFetching}>
        {results.error && !results.data && (
          <p role="alert" className="p-3">Recipes didn't load. <button type="button" className="min-h-11 font-bold text-leaf underline" onClick={() => void results.refetch()}>Try again</button></p>
        )}
        {!results.data && !results.error && <p role="status" className="p-3 text-soft">Loading recipes</p>}
        {results.data?.recipes.length === 0 && (
          <p className="p-3">
            {q ? `Nothing matches "${q}".` : "You don't have any recipes yet."}{' '}
            <TextLink to={`/h/${household.id}/recipes/new`}>Add a recipe</TextLink>
          </p>
        )}
        <ul className="divide-y divide-line">
          {results.data?.recipes.map((recipe) => (
            <li key={recipe.id}>
              <button type="button" onClick={() => onChoose(recipe)} className="block min-h-12 w-full space-y-1.5 px-3 py-2.5 text-left -outline-offset-4! hover:bg-leaf-tint">
                <span className="block font-semibold wrap-anywhere">{recipe.title}</span>
                {recipe.totalMinutes !== null && <span className="block text-sm text-soft">{formatMinutes(recipe.totalMinutes)}</span>}
                {recipe.compatibility && recipe.compatibility.issues.length > 0 && <IssueList issues={recipe.compatibility.issues} />}
              </button>
            </li>
          ))}
        </ul>
        {results.data && results.data.total > results.data.recipes.length && (
          <p className="border-t border-line p-3 text-sm text-soft">Showing {results.data.recipes.length} of {plural(results.data.total, 'recipe')}. Search to narrow it down.</p>
        )}
      </div>
      {compatibleFor && <LabelReminder className="mt-2" />}
    </div>
  );
}
