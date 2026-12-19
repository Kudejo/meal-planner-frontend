import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type DragEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { errorMessage } from '../api/client';
import { api } from '../api/endpoints';
import { invalidate, keys, queries } from '../api/queries';
import { MEAL_TYPES, type MealType, type Menu, type MenuEntry } from '../api/types';
import { ConfirmDialog, Dialog } from '../components/Dialog';
import { EntryDietStatus, LabelReminder } from '../components/diet';
import { Icon } from '../components/icons';
import { MenuEntryDialog } from '../components/MenuEntryDialog';
import { useToast } from '../components/toast';
import { Button, ButtonLink, EmptyState, ErrorState, Field, FormError, IconButton, Loading, PageHeader, StaleNotice, TextLink } from '../components/ui';
import {
  addDays, describeWeek, formatDayMonth, formatDayNumber, formatLongDate, formatWeek, formatWeekday,
  formatWeekdayShort, isCalendarDate, mondayOf, todayLocal, weekFromParam,
} from '../lib/dates';
import { useHousehold } from '../lib/household';
import { moveInMenu } from '../lib/menuForm';
import { formatMinutes } from '../lib/quantity';
import { capitalize, joinNames, plural } from '../lib/text';
import { useGenerateList } from '../lib/useGenerateList';

type Target = { date: string; mealType: MealType };
type OpenDialog =
  | { kind: 'add'; date: string }
  | { kind: 'edit' | 'move' | 'delete'; entry: MenuEntry };

const hasConflict = (entry: MenuEntry) => entry.dietaryIssues.some(({ severity }) => severity === 'conflict');

export function MenuPage() {
  const { household } = useHousehold();
  const [params, setParams] = useSearchParams();
  const week = weekFromParam(params.get('week'));
  const today = todayLocal();
  const client = useQueryClient();
  const toast = useToast();
  const { data: menu, error, refetch, isRefetchError } = useQuery(queries.menu(household.id, week));
  const lists = useQuery(queries.shoppingLists(household.id));
  const existingList = lists.data?.find(({ weekStart }) => weekStart === week);
  const generate = useGenerateList(household.id);
  const [dialog, setDialog] = useState<OpenDialog>();
  const [dragged, setDragged] = useState<MenuEntry>();
  const close = () => setDialog(undefined);
  const goTo = (monday: string) => setParams({ week: monday }, { preventScrollReset: true });

  const move = useMutation({
    mutationFn: ({ entry, to }: { entry: MenuEntry; to: Target }) =>
      api.updateEntry(household.id, entry.id, {
        ...(to.date !== entry.date && { date: to.date }),
        ...(to.mealType !== entry.mealType && { mealType: to.mealType }),
      }),
    onMutate: async ({ entry, to }) => {
      await client.cancelQueries({ queryKey: keys.menus(household.id) });
      client.setQueryData<Menu>(keys.menu(household.id, week), (old) => old && moveInMenu(old, entry.id, to));
    },
    onSuccess: ({ title, date, mealType }) => toast(`${title} moved to ${formatWeekday(date)} ${mealType}.`),
    // On failure this also puts the meal back, since the server never moved it.
    onError: ({ message }, { entry }) => {
      client.setQueryData<Menu>(keys.menu(household.id, week), (old) => old && moveInMenu(old, entry.id, entry));
      toast(`${entry.title} wasn't moved. ${message}`, { kind: 'error' });
    },
    onSettled: () => invalidate.menu(client, household.id),
  });

  const drop = (to: Target) => {
    const entry = dragged;
    setDragged(undefined);
    if (entry && (entry.date !== to.date || entry.mealType !== to.mealType)) move.mutate({ entry, to });
  };

  const entries = menu?.days.flatMap((day) => day.entries) ?? [];
  const conflicts = entries.filter(hasConflict);

  return (
    <>
      <PageHeader title="Weekly menu">
        <Button
          variant="secondary" icon="basket" pending={generate.isPending} disabled={!menu}
          onClick={() => generate.mutate(week)}
        >
          {existingList ? 'Update shopping list' : 'Make shopping list'}
        </Button>
        {existingList && <ButtonLink variant="quiet" to={`/h/${household.id}/shopping/${existingList.id}`}>Open list</ButtonLink>}
      </PageHeader>
      {generate.error && <div className="mb-4"><FormError message={`The shopping list wasn't made. ${errorMessage(generate.error)}`} /></div>}

      <nav aria-label="Week" className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1">
        <IconButton icon="left" label="Previous week" className="border border-edge bg-paper" onClick={() => goTo(addDays(week, -7))} />
        <IconButton icon="right" label="Next week" className="border border-edge bg-paper" onClick={() => goTo(addDays(week, 7))} />
        <p aria-live="polite" className="ml-2">
          <strong className="block font-display text-xl leading-tight">{describeWeek(week, today)}</strong>
          <span className="text-soft">{formatWeek(week)}</span>
        </p>
        {week !== mondayOf(today) && <Button variant="quiet" onClick={() => goTo(mondayOf(today))}>Back to this week</Button>}
      </nav>

      <StaleNotice show={isRefetchError} onRetry={() => void refetch()} />
      {!menu && (error
        ? <ErrorState title="The menu didn't load" error={error} onRetry={() => void refetch()} />
        : <Loading label="Loading menu" rows={5} />)}

      {menu && (
        <>
          {conflicts.length > 0 && (
            <section aria-label="Dietary conflicts this week" className="mb-4 rounded-lg border-4 border-tomato bg-paper p-3 md:p-4">
              <h2 className="flex items-center gap-2 text-lg font-bold text-tomato-dark">
                <Icon name="alert" className="size-7" />
                {plural(conflicts.length, 'meal conflicts', 'meals conflict')} with someone's dietary needs
              </h2>
              <ul className="mt-1 ml-9">
                {conflicts.map((entry) => (
                  <li key={entry.id}>
                    <a href={`#entry-${entry.id}`} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4 md:min-h-8">
                      {formatWeekday(entry.date)} {entry.mealType}: {entry.title}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {entries.length === 0 && <EmptyWeek onAdd={() => setDialog({ kind: 'add', date: week === mondayOf(today) ? today : week })} />}

          <nav aria-label="Jump to a day" className="sticky top-0 z-20 -mx-3 mb-4 border-b border-line bg-tile px-3 py-1.5 lg:hidden">
            <ul className="grid grid-cols-7 gap-1">
              {menu.days.map(({ date, entries: dayEntries }) => {
                const flagged = dayEntries.some(hasConflict);
                return (
                  <li key={date}>
                    <a
                      href={`#day-${date}`}
                      aria-label={`${formatLongDate(date)}, ${plural(dayEntries.length, 'meal')}${flagged ? ', has a conflict' : ''}${date === today ? ', today' : ''}`}
                      className={`relative flex min-h-13 flex-col items-center justify-center rounded-md border text-sm leading-tight ${date === today ? 'border-leaf bg-leaf text-white' : 'border-line bg-paper'}`}
                    >
                      <span>{formatWeekdayShort(date)}</span>
                      <strong>{formatDayNumber(date)}</strong>
                      {flagged && <span className="absolute -top-1 -right-1 rounded-full bg-tomato p-0.5 text-white"><Icon name="alert" className="size-4" /></span>}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>

          <ol className="grid gap-5 lg:grid-cols-7 lg:gap-2 xl:gap-3">
            {menu.days.map((day) => (
              <li
                key={day.date} id={`day-${day.date}`}
                className="relative min-w-0 scroll-mt-20 lg:min-h-[26rem]"
              >
                <h2 className={`flex items-baseline justify-between gap-2 rounded-sm px-3 py-1.5 lg:px-2 ${day.date === today ? 'bg-butter text-ink' : 'bg-leaf-dark text-white'}`}>
                  <span className="font-bold"><span className="xl:hidden"><span className="lg:hidden">{formatWeekday(day.date)}</span><span className="hidden lg:inline">{formatWeekdayShort(day.date)}</span></span><span className="hidden xl:inline">{formatWeekday(day.date)}</span></span>
                  <span className="text-sm font-semibold whitespace-nowrap">{formatDayMonth(day.date)}{day.date === today && <span className="lg:sr-only">, today</span>}</span>
                </h2>
                <ul className="mx-1 space-y-3 lg:mx-0">
                  {day.entries.map((entry) => (
                    <Ticket
                      key={entry.id} entry={entry} onOpen={setDialog}
                      // Let the browser take its drag image before the drop zones appear.
                      onDragStart={() => setTimeout(() => setDragged(entry))} onDragEnd={() => setDragged(undefined)}
                    />
                  ))}
                </ul>
                <button
                  type="button" onClick={() => setDialog({ kind: 'add', date: day.date })}
                  className="mt-2 flex min-h-12 w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-edge font-semibold text-leaf hover:bg-leaf-tint"
                >
                  <Icon name="plus" className="size-4" /> Add meal<span className="sr-only"> on {formatWeekday(day.date)}</span>
                </button>
                {dragged && <DropZones date={day.date} onDrop={drop} />}
              </li>
            ))}
          </ol>
          <LabelReminder className="mt-6 max-w-prose" />
        </>
      )}

      {dialog?.kind === 'add' && <MenuEntryDialog preset={{ date: dialog.date, mealType: 'dinner' }} onClose={close} />}
      {dialog?.kind === 'edit' && <MenuEntryDialog entry={dialog.entry} onClose={close} />}
      {dialog?.kind === 'move' && (
        <MoveDialog entry={dialog.entry} onClose={close} onMove={(to) => { close(); move.mutate({ entry: dialog.entry, to }); }} />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={`Take ${dialog.entry.title} off the menu?`} confirmLabel="Remove meal" onClose={close}
          onConfirm={async () => {
            await api.deleteEntry(household.id, dialog.entry.id);
            void invalidate.menu(client, household.id);
            close();
            toast(`${dialog.entry.title} is off the menu.`);
          }}
        >
          <p>This removes it from {formatWeekday(dialog.entry.date)} {dialog.entry.mealType} for everyone. {dialog.entry.recipe && 'The recipe itself is kept.'}</p>
        </ConfirmDialog>
      )}
    </>
  );
}

/** A meal, drawn like an order ticket hanging from the day's rail. */
function Ticket({
  entry, onOpen, onDragStart, onDragEnd,
}: {
  entry: MenuEntry; onOpen: (dialog: OpenDialog) => void; onDragStart: () => void; onDragEnd: () => void;
}) {
  const { household } = useHousehold();
  const who = entry.attendeeIds === null
    ? `Everyone (${entry.attendees.length})`
    : entry.attendees.length > 0 ? joinNames(entry.attendees.map(({ name }) => name)) : 'Nobody';
  return (
    <li
      id={`entry-${entry.id}`} draggable onDragEnd={onDragEnd}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', entry.title);
        onDragStart();
      }}
      className={`scroll-mt-24 border-x border-b bg-paper shadow-sm target:ring-4 target:ring-butter lg:cursor-grab ${hasConflict(entry) ? 'border-2 border-tomato' : 'border-line'}`}
    >
      <p className="flex flex-wrap justify-between gap-x-2 border-b border-dashed border-edge px-3 py-1.5 text-sm lg:px-2">
        <strong>{capitalize(entry.mealType)}</strong>
        {entry.recipe?.totalMinutes != null && <span className="text-soft">{formatMinutes(entry.recipe.totalMinutes)}</span>}
      </p>
      <div className="space-y-2 p-3 lg:p-2">
        <h3 className="text-lg leading-tight font-bold wrap-anywhere">
          {entry.recipe
            ? <Link draggable={false} to={`/h/${household.id}/recipes/${entry.recipe.id}`} className="underline decoration-line decoration-2 underline-offset-4 hover:decoration-leaf">{entry.title}</Link>
            : entry.title}
        </h3>
        <dl className="space-y-1 text-sm">
          <div className="flex items-start gap-1.5">
            <dt><Icon name="chef" className="size-5" /><span className="sr-only">Cooking</span></dt>
            <dd className="min-w-0 wrap-anywhere">{entry.cook ? <><strong>{entry.cook.name}</strong> cooks</> : <em>No cook yet</em>}</dd>
          </div>
          <div className="flex items-start gap-1.5">
            <dt><Icon name="people" className="size-5" /><span className="sr-only">Eating</span></dt>
            <dd className="min-w-0 wrap-anywhere">{who}{entry.servings !== entry.attendees.length && <span className="block text-soft">{plural(entry.servings, 'serving')}</span>}</dd>
          </div>
        </dl>
        {entry.notes && <p className="text-sm whitespace-pre-line wrap-anywhere text-soft">{entry.notes}</p>}
        <EntryDietStatus entry={entry} />
      </div>
      <div className="flex justify-end border-t border-line lg:justify-between">
        <IconButton icon="edit" label={`Edit ${entry.title}`} className="lg:w-10" onClick={() => onOpen({ kind: 'edit', entry })} />
        <IconButton icon="move" label={`Move ${entry.title}`} className="lg:w-10" onClick={() => onOpen({ kind: 'move', entry })} />
        <IconButton icon="trash" label={`Remove ${entry.title}`} className="lg:w-10" onClick={() => onOpen({ kind: 'delete', entry })} />
      </div>
    </li>
  );
}

/** Covers a day while a meal is being dragged. Everyone else uses the Move button. */
function DropZones({ date, onDrop }: { date: string; onDrop: (to: Target) => void }) {
  const [over, setOver] = useState<MealType>();
  const allow = (event: DragEvent, type: MealType) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setOver(type);
  };
  return (
    <div className="absolute inset-0 top-10 z-10 grid max-h-[26rem] grid-rows-4 gap-1 bg-tile/90 p-1" aria-hidden="true">
      {MEAL_TYPES.map((type) => (
        <div
          key={type} onDragEnter={(event) => allow(event, type)} onDragOver={(event) => allow(event, type)}
          onDragLeave={() => setOver((current) => (current === type ? undefined : current))}
          onDrop={(event) => { event.preventDefault(); onDrop({ date, mealType: type }); }}
          className={`flex items-center justify-center rounded-md border-2 border-dashed font-semibold ${over === type ? 'border-leaf bg-leaf text-white' : 'border-edge bg-paper'}`}
        >
          {capitalize(type)}
        </div>
      ))}
    </div>
  );
}

function MoveDialog({ entry, onMove, onClose }: { entry: MenuEntry; onMove: (to: Target) => void; onClose: () => void }) {
  const [date, setDate] = useState(entry.date);
  const [mealType, setMealType] = useState(entry.mealType);
  const [error, setError] = useState<string>();
  return (
    <Dialog title={`Move ${entry.title}`} onClose={onClose}>
      <form
        noValidate className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!isCalendarDate(date)) setError('Pick a day');
          else if (date === entry.date && mealType === entry.mealType) onClose();
          else onMove({ date, mealType });
        }}
      >
        <fieldset>
          <legend className="mb-1 font-semibold">Day this week</legend>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
            {Array.from({ length: 7 }, (_, index) => addDays(mondayOf(entry.date), index)).map((day) => (
              <button
                key={day} type="button" aria-pressed={day === date} aria-label={formatLongDate(day)}
                onClick={() => { setDate(day); setError(undefined); }}
                className={`min-h-13 rounded-md border leading-tight ${day === date ? 'border-leaf bg-leaf font-bold text-white' : 'border-edge hover:bg-leaf-tint'}`}
              >
                {formatWeekdayShort(day)}<br />{formatDayNumber(day)}
              </button>
            ))}
          </div>
        </fieldset>
        <Field label="Or any date" error={error}>
          {(props) => <input {...props} type="date" value={date} className="control" onChange={(event) => { setDate(event.target.value); setError(undefined); }} />}
        </Field>
        <Field label="Meal">
          {(props) => (
            <select {...props} value={mealType} className="control" onChange={(event) => setMealType(event.target.value as MealType)}>
              {MEAL_TYPES.map((type) => <option key={type} value={type}>{capitalize(type)}</option>)}
            </select>
          )}
        </Field>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit">Move meal</Button>
        </div>
      </form>
    </Dialog>
  );
}

function EmptyWeek({ onAdd }: { onAdd: () => void }) {
  const { household } = useHousehold();
  const base = `/h/${household.id}`;
  return (
    <div className="mb-5">
      <EmptyState title="Nothing planned this week">
        <p>Plan a few meals and say who's cooking. Their recipes then fill in your shopping list.</p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Button icon="plus" onClick={onAdd}>Plan a meal</Button>
          <TextLink to={`${base}/recipes`}>Browse recipes</TextLink>
          {household.members.length === 1 && <TextLink to={`${base}/settings`}>Invite roommates</TextLink>}
        </div>
      </EmptyState>
    </div>
  );
}
