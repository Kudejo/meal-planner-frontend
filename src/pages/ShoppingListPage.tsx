import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useLocation, useNavigate, useParams } from 'react-router';
import { z } from 'zod';
import { errorMessage } from '../api/client';
import { api } from '../api/endpoints';
import { invalidate, keys, queries } from '../api/queries';
import { CATEGORIES, type ShoppingItem, type ShoppingList } from '../api/types';
import { ConfirmDialog, Dialog } from '../components/Dialog';
import { Icon } from '../components/icons';
import { useToast } from '../components/toast';
import { Button, ButtonLink, EmptyState, ErrorState, Field, FormError, IconButton, Loading, PageHeader, StaleNotice, TextLink } from '../components/ui';
import { describeWeek, formatWeek } from '../lib/dates';
import { applyServerError, requiredText } from '../lib/forms';
import { useHousehold } from '../lib/household';
import { formatQuantity } from '../lib/quantity';
import { describeSummary, itemFormSchema, itemToForm, toItemInput, toItemPatch, type ItemFormValues } from '../lib/shoppingForm';
import { capitalize, plural } from '../lib/text';
import { useCheckOff } from '../lib/useCheckOff';
import { useGenerateList, type ListPageState } from '../lib/useGenerateList';

type OpenDialog =
  | { kind: 'clear' | 'rename' | 'delete' }
  | { kind: 'add'; name: string; onAdded: () => void }
  | { kind: 'edit'; item: ShoppingItem };

export function ShoppingListPage() {
  const { household, me } = useHousehold();
  const { listId = '' } = useParams();
  const query = useQuery(queries.shoppingList(listId));
  const toast = useToast();
  // Lets the "try again" button in an old message use the current list.
  const retryRef = useRef<(item: ShoppingItem, checked: boolean) => void>(() => {});
  const onCheckError = useCallback(
    (item: ShoppingItem, wanted: boolean, message: string) =>
      toast(`${item.name} wasn't ${wanted ? 'ticked off' : 'put back'}. ${message}`, {
        kind: 'error',
        action: { label: 'Try again', onClick: () => retryRef.current(item, wanted) },
      }),
    [toast],
  );
  const { list, setChecked, isSaving } = useCheckOff(query.data, me.id, onCheckError);
  retryRef.current = setChecked;

  const back = <TextLink to={`/h/${household.id}/shopping`} className="inline-flex min-h-11 items-center">All lists</TextLink>;
  // The API finds a list by its id alone, so it could belong to another of my households.
  if (list && list.householdId !== household.id) {
    return (
      <>
        {back}
        <EmptyState title="This list is in another household">
          <ButtonLink to={`/h/${list.householdId}/shopping/${list.id}`}>Open it there</ButtonLink>
        </EmptyState>
      </>
    );
  }
  if (!list) {
    return (
      <>
        {back}
        {query.error
          ? <ErrorState title="This list didn't load" error={query.error} onRetry={() => void query.refetch()} />
          : <Loading label="Loading shopping list" rows={5} />}
      </>
    );
  }
  return (
    <ListView
      key={list.id} list={list} back={back} setChecked={setChecked} isSaving={isSaving}
      isStale={query.isRefetchError} onRefetch={() => void query.refetch()}
    />
  );
}

function ListView({
  list, back, setChecked, isSaving, isStale, onRefetch,
}: {
  list: ShoppingList; back: React.ReactNode; isSaving: boolean; isStale: boolean; onRefetch: () => void;
  setChecked: (item: ShoppingItem, checked: boolean) => void;
}) {
  const { household, me, nameOf } = useHousehold();
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const location = useLocation();
  const summary = (location.state as ListPageState)?.summary;
  const generate = useGenerateList(household.id);
  const [dialog, setDialog] = useState<OpenDialog>();
  const [hideTicked, setHideTicked] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);
  const close = () => setDialog(undefined);
  const refresh = () => invalidate.shopping(client, household.id, list.id);

  const items = list.categories.flatMap((section) => section.items);
  const ticked = items.filter(({ checked }) => checked).length;
  const hasMine = items.some(({ assignedTo }) => assignedTo === me.id);
  const isVisible = (item: ShoppingItem) =>
    !(hideTicked && item.checked) && !(onlyMine && item.assignedTo !== me.id);
  const sections = list.categories
    .map((section) => ({ ...section, items: section.items.filter(isVisible) }))
    .filter((section) => section.items.length > 0);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={list.name} above={back}>
        {list.weekStart && (
          <Button variant="secondary" icon="refresh" pending={generate.isPending} disabled={isSaving} onClick={() => generate.mutate(list.weekStart!)}>
            Update from menu
          </Button>
        )}
      </PageHeader>
      {list.weekStart && <p className="-mt-3 mb-4 text-soft">{describeWeek(list.weekStart)}, {formatWeek(list.weekStart)}</p>}
      <StaleNotice show={isStale} onRetry={onRefetch} />
      {generate.error && <div className="mb-4"><FormError message={`The list wasn't updated. ${errorMessage(generate.error)}`} /></div>}
      {summary && (
        <div role="status" className="mb-4 flex items-center gap-2 rounded-md bg-leaf-tint py-1 pl-4 text-leaf-dark">
          <p className="grow"><strong>Updated from the menu:</strong> {describeSummary(summary)}.</p>
          <IconButton icon="close" label="Dismiss summary" onClick={() => void navigate(location.pathname, { replace: true, state: null, preventScrollReset: true })} />
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState title="This list is empty">
          <p>
            {summary
              ? "That week's menu had no ingredients to add. Only meals with a recipe put things on the list, so leftovers and takeaways don't count."
              : list.weekStart
                ? 'Add items below, or update it from the menu. Only meals with a recipe put things on the list.'
                : 'Add your first item below.'}
          </p>
          {list.weekStart && <ButtonLink variant="secondary" to={`/h/${household.id}/menu?week=${list.weekStart}`}>Open that week's menu</ButtonLink>}
        </EmptyState>
      ) : (
        <>
          <div className="mb-4">
            <p className="mb-1.5 text-lg"><strong>{ticked} of {items.length}</strong> in the basket</p>
            <div className="h-3 overflow-hidden rounded-full bg-line" aria-hidden="true">
              <div className="h-full bg-leaf transition-[width]" style={{ width: `${(ticked / items.length) * 100}%` }} />
            </div>
            <div className="mt-1 flex flex-wrap gap-x-6">
              <Toggle label="Hide ticked" checked={hideTicked} onChange={setHideTicked} />
              {(hasMine || onlyMine) && <Toggle label="Only mine" checked={onlyMine} onChange={setOnlyMine} />}
            </div>
          </div>
          {sections.length === 0 && (
            <p className="rounded-lg bg-paper p-6 text-center text-lg font-semibold">
              {onlyMine && !hasMine ? 'Nothing is assigned to you.' : 'Everything here is ticked off.'}
            </p>
          )}
          {sections.map(({ category, items: shown }) => (
            <section key={category} aria-label={capitalize(category)} className="mb-5">
              <h2 className="mb-1 text-lg font-bold">{capitalize(category)}</h2>
              <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-paper">
                {shown.map((item) => (
                  <ItemRow key={item.id} item={item} nameOf={nameOf} myId={me.id} onCheck={setChecked} onEdit={() => setDialog({ kind: 'edit', item })} />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      <QuickAdd list={list} onMore={(name, onAdded) => setDialog({ kind: 'add', name, onAdded })} />

      <section aria-label="List actions" className="mt-8 border-t border-line pt-5">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={ticked === 0 || isSaving} onClick={() => setDialog({ kind: 'clear' })}>Clear checked ({ticked})</Button>
          <Button variant="secondary" onClick={() => setDialog({ kind: 'rename' })}>Rename list</Button>
          <Button variant="secondary" className="text-tomato" onClick={() => setDialog({ kind: 'delete' })}>Delete list</Button>
        </div>
        {list.weekStart && (
          <p className="mt-3 max-w-prose text-sm text-soft">
            Cleared or deleted items come back when you update from the menu, if a planned meal still needs them. To keep something from coming back, leave it ticked.
          </p>
        )}
      </section>

      {dialog?.kind === 'clear' && (
        <ConfirmDialog
          title={`Clear ${plural(ticked, 'ticked item')}?`} confirmLabel="Clear checked" onClose={close}
          onConfirm={async () => {
            const { removed } = await api.clearChecked(list.id);
            void refresh();
            close();
            toast(`${plural(removed, 'item')} cleared.`);
          }}
        >
          <p>They're removed for everyone, including anything a roommate has just ticked.</p>
          {list.weekStart && <p>If you update from the menu later, items its meals still need will come back unticked.</p>}
        </ConfirmDialog>
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={`Delete ${list.name}?`} confirmLabel="Delete list" onClose={close}
          onConfirm={async () => {
            await api.deleteList(list.id);
            toast(`Deleted ${list.name}.`);
            await navigate(`/h/${household.id}/shopping`, { replace: true });
            client.removeQueries({ queryKey: keys.shoppingList(list.id) });
            void invalidate.shopping(client, household.id);
          }}
        >
          <p>The list and all {plural(items.length, 'item')} are deleted for everyone. The menu isn't affected.</p>
        </ConfirmDialog>
      )}
      {dialog?.kind === 'rename' && <RenameDialog list={list} onClose={close} />}
      {dialog?.kind === 'add' && <ItemDialog list={list} name={dialog.name} onAdded={dialog.onAdded} onClose={close} />}
      {dialog?.kind === 'edit' && <ItemDialog list={list} item={dialog.item} onClose={close} />}
    </div>
  );
}

const Toggle = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) => (
  <label className="flex min-h-12 items-center gap-2.5 font-semibold">
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-5 accent-leaf" /> {label}
  </label>
);

function ItemRow({
  item, nameOf, myId, onCheck, onEdit,
}: {
  item: ShoppingItem; nameOf: (id: string) => string; myId: string; onEdit: () => void;
  onCheck: (item: ShoppingItem, checked: boolean) => void;
}) {
  const person = (id: string) => (id === myId ? 'you' : nameOf(id));
  const amount = formatQuantity(item.quantity, item.unit);
  const details = [
    item.checked && item.checkedBy && `Ticked by ${person(item.checkedBy)}`,
    !item.checked && item.assignedTo && `For ${person(item.assignedTo)} to get`,
    item.edited && 'Edited, so menu updates leave it alone',
  ].filter(Boolean);
  return (
    <li className={`flex items-stretch ${item.checked ? 'bg-tile' : ''}`}>
      {/* The whole row ticks the item, so it works with one thumb. */}
      <label className="flex min-h-16 min-w-0 grow touch-manipulation items-center gap-4 py-2 pl-4 select-none">
        <input type="checkbox" checked={item.checked} onChange={(event) => onCheck(item, event.target.checked)} className="peer sr-only" />
        <span aria-hidden="true" className={`flex size-8 shrink-0 items-center justify-center rounded-md border-2 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink ${item.checked ? 'border-leaf bg-leaf text-white' : 'border-edge bg-paper'}`}>
          {item.checked && <Icon name="check" className="size-6" />}
        </span>
        <span className="min-w-0 grow">
          <span className={`flex flex-wrap items-baseline justify-between gap-x-3 text-lg ${item.checked ? 'text-soft line-through' : 'font-semibold'}`}>
            <span className="min-w-0 wrap-anywhere">{item.name}</span>{' '}
            {amount && <span className="tabular-nums">{amount}</span>}
          </span>
          {item.notes && <span className="block text-sm wrap-anywhere text-soft">{item.notes}</span>}
          {details.length > 0 && <span className="block text-sm text-soft">{details.join(' · ')}</span>}
        </span>
      </label>
      <IconButton icon="edit" label={`Edit ${item.name}`} onClick={onEdit} className="h-auto w-14 self-stretch rounded-none" />
    </li>
  );
}

/** Stays within thumb reach at the bottom of the screen. */
function QuickAdd({ list, onMore }: { list: ShoppingList; onMore: (name: string, onAdded: () => void) => void }) {
  const client = useQueryClient();
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const add = useMutation({
    mutationFn: (text: string) => api.addItem(list.id, { name: text }),
    onSuccess: (_item, sent) => {
      // Keep whatever was typed while this one was being saved.
      setName((current) => (current.trim() === sent ? '' : current));
      void invalidate.shopping(client, list.householdId, list.id);
    },
    onError: (reason) => setError(errorMessage(reason)),
  });
  return (
    <form
      noValidate
      className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 mt-5 rounded-lg border border-edge bg-paper p-2 shadow-lg md:bottom-4"
      onSubmit={(event) => {
        event.preventDefault();
        setError(undefined);
        if (!name.trim()) setError('Type an item first');
        else if (!add.isPending) add.mutate(name.trim());
      }}
    >
      <Field label="Add an item" hideLabel error={error}>
        {(props) => (
          <div className="flex gap-2">
            <input
              {...props} value={name} maxLength={120} placeholder="Add an item" autoComplete="off" enterKeyHint="done" className="control min-w-0"
              onChange={(event) => { setName(event.target.value); setError(undefined); }}
            />
            <Button type="submit" aria-label="Add item" className="px-3" disabled={add.isPending}><Icon name="plus" /></Button>
            <Button variant="quiet" className="px-2" aria-label="Add with amount and details" onClick={() => onMore(name.trim(), () => setName(''))}>Details</Button>
          </div>
        )}
      </Field>
    </form>
  );
}

function ItemDialog({
  list, item, name, onAdded, onClose,
}: { list: ShoppingList; item?: ShoppingItem; name?: string; onAdded?: () => void; onClose: () => void }) {
  const { household, nameOf } = useHousehold();
  const client = useQueryClient();
  const toast = useToast();
  const [initial] = useState(() => itemToForm(item, name));
  const form = useForm<ItemFormValues>({ resolver: zodResolver(itemFormSchema), defaultValues: initial });
  const { errors } = form.formState;
  const [confirming, setConfirming] = useState(false);
  const refresh = () => invalidate.shopping(client, list.householdId, list.id);
  const save = useMutation({
    mutationFn: async (values: ItemFormValues) => {
      if (!item) return api.addItem(list.id, toItemInput(values));
      const patch = toItemPatch(initial, values);
      return Object.keys(patch).length > 0 ? api.updateItem(list.id, item.id, patch) : item;
    },
    onSuccess: (saved) => {
      void refresh();
      toast(`${saved.name} ${item ? 'saved' : 'added'}.`);
      onAdded?.();
      onClose();
    },
    onError: (error) => applyServerError(error, form.setError, ['name', 'quantity', 'unit', 'category', 'assignedTo', 'notes']),
  });

  if (confirming && item) {
    return (
      <ConfirmDialog
        title={`Delete ${item.name}?`} confirmLabel="Delete item" onClose={() => setConfirming(false)}
        onConfirm={async () => {
          await api.deleteItem(list.id, item.id);
          void refresh();
          toast(`${item.name} deleted.`);
          onClose();
        }}
      >
        <p>It's removed from the list for everyone.</p>
        {item.source === 'generated' && <p>It came from the menu, so it will return at the next menu update if a meal still needs it.</p>}
      </ConfirmDialog>
    );
  }
  return (
    <Dialog title={item ? `Edit ${item.name}` : 'Add an item'} onClose={onClose}>
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => save.mutate(values))}>
        <Field label="Item" error={errors.name?.message}>
          {(props) => <input {...props} {...form.register('name')} autoComplete="off" className="control" />}
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Amount" error={errors.quantity?.message}>
            {(props) => <input {...props} {...form.register('quantity')} autoComplete="off" className="control" />}
          </Field>
          <Field label="Unit" error={errors.unit?.message}>
            {(props) => <input {...props} {...form.register('unit')} autoComplete="off" autoCapitalize="none" className="control" />}
          </Field>
        </div>
        <Field label="Aisle" error={errors.category?.message}>
          {(props) => (
            <select {...props} {...form.register('category')} className="control">
              {!item && <option value="">Choose for me</option>}
              {CATEGORIES.map((category) => <option key={category} value={category}>{capitalize(category)}</option>)}
            </select>
          )}
        </Field>
        <Field label="Who's getting it?" error={errors.assignedTo?.message}>
          {(props) => (
            <select {...props} {...form.register('assignedTo')} className="control">
              <option value="">Anyone</option>
              {household.members.map(({ userId, name: memberName }) => <option key={userId} value={userId}>{memberName}</option>)}
              {initial.assignedTo && !household.members.some(({ userId }) => userId === initial.assignedTo) && (
                <option value={initial.assignedTo}>{nameOf(initial.assignedTo)}</option>
              )}
            </select>
          )}
        </Field>
        <Field label="Notes" error={errors.notes?.message}>
          {(props) => <textarea {...props} {...form.register('notes')} rows={2} className="control" />}
        </Field>
        {item?.source === 'generated' && !item.edited && (
          <p className="text-sm text-soft">This came from the menu. If you change anything except who's getting it, later menu updates will leave it alone.</p>
        )}
        <FormError message={errors.root?.server?.message} />
        <div className="flex flex-wrap justify-end gap-2">
          {item && <Button variant="quiet" className="mr-auto text-tomato" onClick={() => setConfirming(true)}>Delete item</Button>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" pending={save.isPending}>{item ? 'Save item' : 'Add item'}</Button>
        </div>
      </form>
    </Dialog>
  );
}

const renameSchema = z.object({ name: requiredText(120, 'Name the list') });

function RenameDialog({ list, onClose }: { list: ShoppingList; onClose: () => void }) {
  const client = useQueryClient();
  const toast = useToast();
  const form = useForm({ resolver: zodResolver(renameSchema), defaultValues: { name: list.name } });
  const { errors } = form.formState;
  const rename = useMutation({
    mutationFn: (values: { name: string }) => api.renameList(list.id, values),
    onSuccess: () => {
      void invalidate.shopping(client, list.householdId, list.id);
      toast('List renamed.');
      onClose();
    },
    onError: (error) => applyServerError(error, form.setError, ['name']),
  });
  return (
    <Dialog title="Rename list" onClose={onClose}>
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => rename.mutate(values))}>
        <Field label="List name" error={errors.name?.message}>
          {(props) => <input {...props} {...form.register('name')} autoComplete="off" className="control" />}
        </Field>
        <FormError message={errors.root?.server?.message} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" pending={rename.isPending}>Save name</Button>
        </div>
      </form>
    </Dialog>
  );
}
