import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { queries } from '../api/queries';
import type { Recipe } from '../api/types';
import { DietTags, IssueList, LabelReminder, NoKnownConflicts } from '../components/diet';
import { Icon } from '../components/icons';
import { RecipeImage } from '../components/RecipeImage';
import { Button, ButtonLink, EmptyState, ErrorState, Field, Loading, PageHeader } from '../components/ui';
import { useHousehold } from '../lib/household';
import { formatMinutes } from '../lib/quantity';
import { KNOWN_DIETS } from '../lib/recipeForm';
import { PAGE_SIZE, SORTS, toRecipeQuery } from '../lib/recipeSearch';
import { plural, splitCsv } from '../lib/text';

const FILTERS = ['ingredient', 'excludeIngredient', 'tags', 'maxTotalMinutes', 'compatibleFor'];

export function RecipesPage() {
  const { household } = useHousehold();
  const base = `/h/${household.id}/recipes`;
  const [params, setParams] = useSearchParams();
  const query = toRecipeQuery(params);
  const { data, error, refetch, isPlaceholderData } = useQuery({
    ...queries.recipes(household.id, query), placeholderData: keepPreviousData,
  });
  const activeFilters = FILTERS.filter((key) => params.get(key)).length;
  const [showFilters, setShowFilters] = useState(activeFilters > 0);

  /** Any change goes back to page one, unless it is a page change. */
  const update = (changes: Record<string, string>) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        next.delete('page');
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        if (!next.get('compatibleFor')) next.delete('includeIncompatible');
        return next;
      },
      // Without flushSync a ticked box would flick back until the router catches up.
      { replace: !('page' in changes), preventScrollReset: !('page' in changes), flushSync: true },
    );
  const clear = () => setParams({}, { preventScrollReset: true });

  const compatibleFor = params.get('compatibleFor') ?? '';
  const chosenPeople = splitCsv(compatibleFor);
  const tags = splitCsv(params.get('tags') ?? '');
  const toggle = (list: string[], value: string) =>
    (list.includes(value) ? list.filter((other) => other !== value) : [...list, value]).join(',');
  const page = (query.offset ?? 0) / PAGE_SIZE + 1;
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const isFiltered = activeFilters > 0 || Boolean(query.q);

  return (
    <>
      <PageHeader title="Recipes">
        <ButtonLink to={`${base}/new`} icon="plus">New recipe</ButtonLink>
        <ButtonLink to={`${base}/import`} variant="secondary">Import</ButtonLink>
      </PageHeader>
      <div className="lg:grid lg:grid-cols-[19rem_1fr] lg:items-start lg:gap-6">
        <search className="mb-5 block space-y-4 rounded-lg border border-line bg-paper p-4">
          <UrlInput label="Search" placeholder="Title or ingredient" type="search" value={params.get('q') ?? ''} maxLength={200} onCommit={(q) => update({ q })} />
          <Button variant="secondary" className="w-full lg:hidden" aria-expanded={showFilters} aria-controls="recipe-filters" onClick={() => setShowFilters(!showFilters)}>
            {showFilters ? 'Hide filters' : 'Filters'}{activeFilters > 0 && ` (${activeFilters} on)`}
          </Button>
          <div id="recipe-filters" className={`space-y-5 lg:block ${showFilters ? '' : 'hidden'}`}>
            <Field label="Sort by">
              {(props) => (
                <select {...props} className="control" value={query.sort ?? 'title'} onChange={(event) => update({ sort: event.target.value === 'title' ? '' : event.target.value })}>
                  {Object.entries(SORTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              )}
            </Field>
            <fieldset>
              <legend className="mb-1 font-semibold">Check against dietary needs of</legend>
              <Check label="The whole household" checked={compatibleFor === 'household'} onChange={(on) => update({ compatibleFor: on ? 'household' : '' })} />
              {household.members.map(({ userId, name }) => (
                <Check
                  key={userId} label={name} checked={chosenPeople.includes(userId)}
                  onChange={() => update({ compatibleFor: toggle(chosenPeople.filter((id) => id !== 'household'), userId) })}
                />
              ))}
              {compatibleFor && (
                <div className="mt-2 border-t border-line pt-2">
                  <Check label="Show conflicting recipes" checked={query.includeIncompatible === true} onChange={(on) => update({ includeIncompatible: on ? 'true' : '' })} />
                </div>
              )}
            </fieldset>
            <UrlInput label="Uses" hint="Separate with commas." placeholder="chickpeas, spinach" maxLength={1000} value={params.get('ingredient') ?? ''} onCommit={(ingredient) => update({ ingredient })} />
            <UrlInput label="Leaves out" hint="Separate with commas." placeholder="mushrooms" maxLength={1000} value={params.get('excludeIngredient') ?? ''} onCommit={(excludeIngredient) => update({ excludeIngredient })} />
            <Field label="Ready in">
              {(props) => (
                <select {...props} className="control" value={params.get('maxTotalMinutes') ?? ''} onChange={(event) => update({ maxTotalMinutes: event.target.value })}>
                  <option value="">Any time</option>
                  {[...new Set([15, 30, 45, 60, 90, ...(query.maxTotalMinutes === undefined ? [] : [query.maxTotalMinutes])])]
                    .sort((a, b) => a - b)
                    .map((minutes) => <option key={minutes} value={minutes}>{formatMinutes(minutes)} or less</option>)}
                </select>
              )}
            </Field>
            <fieldset>
              <legend className="mb-1 font-semibold">Tagged</legend>
              <div className="grid grid-cols-2 gap-x-2">
                {[...new Set([...KNOWN_DIETS, ...tags])].map((tag) => (
                  <Check key={tag} label={tag} checked={tags.includes(tag)} onChange={() => update({ tags: toggle(tags, tag) })} />
                ))}
              </div>
            </fieldset>
            {isFiltered && <Button variant="secondary" className="w-full" onClick={clear}>Clear search and filters</Button>}
          </div>
        </search>

        <section aria-label="Results" aria-busy={isPlaceholderData}>
          {error && !isPlaceholderData && !data && (
            <ErrorState error={error} onRetry={() => void refetch()}>
              {isFiltered && <Button variant="secondary" onClick={clear}>Clear search and filters</Button>}
            </ErrorState>
          )}
          {!data && !error && <Loading label="Loading recipes" rows={4} />}
          {data && (
            <>
              <div className="mb-3 space-y-1">
                <p role="status" className="font-semibold">{plural(data.total, 'recipe')}</p>
                {compatibleFor && (
                  <>
                    <p className="text-sm">
                      {query.includeIncompatible ? 'Conflicting recipes are included and marked.' : 'Recipes with known conflicts are hidden.'}{' '}
                      Dislikes never hide a recipe.
                    </p>
                    <LabelReminder />
                  </>
                )}
              </div>
              {data.recipes.length === 0 && (isFiltered
                ? (
                  <EmptyState title="Nothing matches">
                    <p>Try fewer filters{compatibleFor && !query.includeIncompatible && ', or show recipes that conflict'}.</p>
                    <div className="flex flex-wrap gap-2">
                      {compatibleFor && !query.includeIncompatible && <Button variant="secondary" onClick={() => update({ includeIncompatible: 'true' })}>Show conflicting recipes</Button>}
                      <Button variant="secondary" onClick={clear}>Clear search and filters</Button>
                    </div>
                  </EmptyState>
                )
                : (
                  <EmptyState title={page > 1 ? 'No more recipes' : 'No recipes yet'}>
                    {page > 1
                      ? <Button variant="secondary" onClick={() => update({ page: '' })}>Back to the first page</Button>
                      : (
                        <>
                          <p>Add the things you already cook, or bring some in from TheMealDB. Their ingredients become your shopping list.</p>
                          <div className="flex flex-wrap gap-2">
                            <ButtonLink to={`${base}/new`} icon="plus">New recipe</ButtonLink>
                            <ButtonLink to={`${base}/import`} variant="secondary">Find one to import</ButtonLink>
                          </div>
                        </>
                      )}
                  </EmptyState>
                ))}
              <ul className={`grid gap-3 sm:grid-cols-2 xl:grid-cols-3 ${isPlaceholderData ? 'opacity-60' : ''}`}>
                {data.recipes.map((recipe) => <RecipeCard key={recipe.id} recipe={recipe} base={base} />)}
              </ul>
              {pages > 1 && (
                <nav aria-label="Pages" className="mt-5 flex items-center justify-center gap-3">
                  <Button variant="secondary" icon="left" disabled={page <= 1} onClick={() => update({ page: page > 2 ? String(page - 1) : '' })}>Previous</Button>
                  <span>Page {page} of {pages}</span>
                  <Button variant="secondary" disabled={page >= pages} onClick={() => update({ page: String(page + 1) })}>Next <Icon name="right" /></Button>
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}

function RecipeCard({ recipe, base }: { recipe: Recipe; base: string }) {
  const { search } = useLocation();
  return (
    <li className="relative flex flex-col overflow-hidden rounded-lg border border-line bg-paper focus-within:border-leaf hover:border-leaf">
      <RecipeImage url={recipe.imageUrl} className="h-36 w-full" />
      <div className="flex grow flex-col gap-2 p-4">
        <h2 className="text-lg leading-snug font-bold wrap-anywhere">
          <Link to={`${base}/${recipe.id}`} state={{ search }} className="after:absolute after:inset-0">{recipe.title}</Link>
        </h2>
        <p className="text-sm text-soft">
          Serves {recipe.servings}{recipe.totalMinutes !== null && ` · ${formatMinutes(recipe.totalMinutes)}`}
        </p>
        <DietTags tags={recipe.dietTags} />
        {/* Without a compatibility result nothing was checked, so say nothing. */}
        {recipe.compatibility && (
          <div className="mt-auto pt-1">
            {recipe.compatibility.issues.length > 0 ? <IssueList issues={recipe.compatibility.issues} /> : <NoKnownConflicts />}
          </div>
        )}
      </div>
    </li>
  );
}

const Check = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) => (
  <label className="flex min-h-11 items-center gap-2.5">
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-5 shrink-0 accent-leaf" />
    <span className="min-w-0 wrap-anywhere">{label}</span>
  </label>
);

/** A text filter that updates the URL shortly after typing stops. */
function UrlInput({
  label, hint, value, onCommit, ...rest
}: { label: string; hint?: string; value: string; onCommit: (value: string) => void } & Omit<React.ComponentProps<'input'>, 'value'>) {
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  // The URL changed some other way, such as the back button or "clear filters".
  if (value !== synced) {
    setSynced(value);
    if (value !== draft.trim()) setDraft(value);
  }
  const commit = useRef(onCommit);
  useEffect(() => { commit.current = onCommit; });
  useEffect(() => {
    if (draft.trim() === value) return;
    const timer = setTimeout(() => commit.current(draft.trim()), 300);
    return () => clearTimeout(timer);
  }, [draft, value]);
  return (
    <Field label={label} hint={hint}>
      {(props) => <input {...rest} {...props} value={draft} autoComplete="off" className="control" onChange={(event) => setDraft(event.target.value)} />}
    </Field>
  );
}
