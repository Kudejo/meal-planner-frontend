import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { api } from '../api/endpoints';
import { invalidate, keys, queries } from '../api/queries';
import type { Recipe } from '../api/types';
import { ConfirmDialog } from '../components/Dialog';
import { DietTags } from '../components/diet';
import { Icon } from '../components/icons';
import { MenuEntryDialog } from '../components/MenuEntryDialog';
import { RecipeImage } from '../components/RecipeImage';
import { useToast } from '../components/toast';
import { Button, ButtonLink, ErrorState, IconButton, Loading, PageHeader, Panel, TextLink } from '../components/ui';
import { todayLocal } from '../lib/dates';
import { useHousehold } from '../lib/household';
import { formatMinutes, formatQuantity } from '../lib/quantity';
import { webUrl } from '../lib/text';

export function RecipePage() {
  const { household } = useHousehold();
  const { recipeId = '' } = useParams();
  const { state } = useLocation();
  const search = (state as { search?: string } | null)?.search ?? '';
  const { data, error, refetch } = useQuery(queries.recipe(household.id, recipeId));
  const back = <TextLink to={`/h/${household.id}/recipes${search}`} className="inline-flex min-h-11 items-center">All recipes</TextLink>;
  if (!data) {
    return error
      ? <>{back}<ErrorState error={error} title="This recipe didn't load" onRetry={() => void refetch()} /></>
      : <Loading label="Loading recipe" />;
  }
  return <RecipeView key={data.id} recipe={data} back={back} />;
}

function RecipeView({ recipe, back }: { recipe: Recipe; back: React.ReactNode }) {
  const { household } = useHousehold();
  const base = `/h/${household.id}/recipes`;
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const [servings, setServings] = useState(recipe.servings);
  const [dialog, setDialog] = useState<'plan' | 'delete'>();
  const scale = servings / recipe.servings;
  const sourceUrl = webUrl(recipe.sourceUrl);
  const times = [
    recipe.prepMinutes !== null && `${formatMinutes(recipe.prepMinutes)} prep`,
    recipe.cookMinutes !== null && `${formatMinutes(recipe.cookMinutes)} cooking`,
  ].filter(Boolean).join(', ');

  return (
    <article>
      <PageHeader title={recipe.title} above={back}>
        <Button icon="calendar" onClick={() => setDialog('plan')}>Add to menu</Button>
        <ButtonLink variant="secondary" icon="edit" to={`${base}/${recipe.id}/edit`}>Edit</ButtonLink>
        <Button variant="secondary" icon="trash" className="text-tomato" onClick={() => setDialog('delete')}>Delete</Button>
      </PageHeader>

      <div className="mb-5 max-w-prose space-y-3">
        {recipe.description && <p className="text-lg whitespace-pre-line wrap-anywhere">{recipe.description}</p>}
        <p className="flex flex-wrap items-center gap-x-2 text-soft">
          <Icon name="clock" /> {times || 'No times given'}
        </p>
        <DietTags tags={recipe.dietTags} />
        <p className="text-sm text-soft">
          Tags are worked out from the ingredient names, and <strong className="text-ink">this page doesn't check anyone's dietary needs</strong>. Add the recipe to the menu to check it for the people eating, and always check the label.
        </p>
      </div>

      <div className="grid items-start gap-4 md:grid-cols-[minmax(18rem,2fr)_3fr]">
        <Panel>
          <h2 className="text-xl font-bold">Ingredients</h2>
          <div className="my-3 flex flex-wrap items-center gap-2" role="group" aria-label="Servings shown">
            <IconButton icon="minus" label="Fewer servings" disabled={servings <= 1} onClick={() => setServings(servings - 1)} className="border border-edge" />
            <output className="min-w-24 text-center font-semibold" aria-live="polite">Serves {servings}</output>
            <IconButton icon="plus" label="More servings" disabled={servings >= 100} onClick={() => setServings(servings + 1)} className="border border-edge" />
            {scale !== 1 && <Button variant="quiet" onClick={() => setServings(recipe.servings)}>Reset to {recipe.servings}</Button>}
          </div>
          {scale !== 1 && <p className="mb-2 text-sm text-soft">Only changes the amounts you see here. The saved recipe stays the same.</p>}
          <ul className="divide-y divide-line">
            {recipe.ingredients.map(({ id, name, quantity, unit, note }) => (
              <li key={id} className="grid grid-cols-[5.5rem_1fr] gap-3 py-2">
                <span className="text-right font-semibold tabular-nums">{formatQuantity(quantity === null ? null : quantity * scale, unit)}</span>
                <span className="min-w-0 wrap-anywhere">{name}{note && <span className="block text-sm text-soft">{note}</span>}</span>
              </li>
            ))}
          </ul>
        </Panel>
        <div className="space-y-4">
          <RecipeImage url={recipe.imageUrl} className="max-h-96 w-full rounded-lg" />
          <Panel>
            <h2 className="mb-2 text-xl font-bold">Method</h2>
            {recipe.instructions
              ? <p className="max-w-prose leading-relaxed whitespace-pre-line wrap-anywhere">{recipe.instructions}</p>
              : <p className="text-soft">No method written down yet. <TextLink to={`${base}/${recipe.id}/edit`}>Add one</TextLink></p>}
            {sourceUrl && (
              <p className="mt-4">
                <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-leaf underline underline-offset-4">
                  Original recipe at {new URL(sourceUrl).hostname}<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </p>
            )}
          </Panel>
        </div>
      </div>

      {dialog === 'plan' && (
        <MenuEntryDialog preset={{ date: todayLocal(), mealType: 'dinner', recipe }} onClose={() => setDialog(undefined)} />
      )}
      {dialog === 'delete' && (
        <ConfirmDialog
          title={`Delete ${recipe.title}?`} confirmLabel="Delete recipe" onClose={() => setDialog(undefined)}
          onConfirm={async () => {
            await api.deleteRecipe(household.id, recipe.id);
            toast(`Deleted ${recipe.title}.`);
            await navigate(base, { replace: true });
            client.removeQueries({ queryKey: keys.recipe(household.id, recipe.id) });
            void invalidate.recipes(client, household.id);
          }}
        >
          <p>It's deleted for everyone in the household, and can't be undone.</p>
          <p>Meals already planned with it stay on the menu by name, but they won't be checked for dietary needs or add to shopping lists any more.</p>
        </ConfirmDialog>
      )}
    </article>
  );
}
