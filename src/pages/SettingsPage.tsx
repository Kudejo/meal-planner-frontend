import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { api } from '../api/endpoints';
import { invalidate, keys, queries } from '../api/queries';
import type { Invite, InviteStatus, Member } from '../api/types';
import { ConfirmDialog } from '../components/Dialog';
import { Icon } from '../components/icons';
import { useToast } from '../components/toast';
import { Button, ErrorState, Field, FormError, Loading, PageHeader, Panel, TextLink } from '../components/ui';
import { formatInstant, formatInstantDate } from '../lib/dates';
import { applyServerError, emailText, requiredText, wholeNumberText } from '../lib/forms';
import { useHousehold } from '../lib/household';
import { lastHousehold } from '../lib/session';
import { capitalize } from '../lib/text';

export function SettingsPage() {
  const { household, isOwner } = useHousehold();
  return (
    <>
      <PageHeader title={household.name} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Members />
        <div className="space-y-4">
          <Invites />
          {isOwner && <Rename />}
          <LeaveOrDelete />
        </div>
      </div>
    </>
  );
}

type MemberAction = { kind: 'remove' | 'transfer'; member: Member };

function Members() {
  const { household, me, isOwner } = useHousehold();
  const client = useQueryClient();
  const toast = useToast();
  const needs = useQuery(queries.memberNeeds(household.id));
  const [action, setAction] = useState<MemberAction>();

  return (
    <Panel>
      <h2 className="mb-2 text-xl font-bold">Who lives here</h2>
      {needs.error && !needs.data && (
        <div className="mb-3"><ErrorState title="Dietary needs didn't load" error={needs.error} onRetry={() => void needs.refetch()} /></div>
      )}
      <ul className="divide-y divide-line">
        {household.members.map((member) => {
          const isMe = member.userId === me.id;
          const theirs = needs.data?.find(({ userId }) => userId === member.userId)?.dietaryNeeds;
          return (
            <li key={member.userId} className="py-4">
              <p className="wrap-anywhere">
                <strong className="text-lg">{member.name}</strong>{isMe && ' (you)'}
                {member.role === 'owner' && <span className="ml-2 rounded-sm bg-butter px-2 py-0.5 text-sm font-semibold">Owner</span>}
              </p>
              <p className="text-sm wrap-anywhere text-soft">{member.email} · Joined {formatInstantDate(member.joinedAt)}</p>
              {theirs && theirs.length > 0 && (
                <ul aria-label={`${member.name}'s dietary needs`} className="mt-2 flex flex-wrap gap-1.5">
                  {theirs.map((need) => (
                    <li
                      key={`${need.type}-${need.name}`}
                      className={`flex items-center gap-1 rounded-sm px-2 py-0.5 text-sm ${need.type === 'allergy' ? 'bg-tomato-tint text-tomato-dark' : 'bg-leaf-tint text-leaf-dark'}`}
                    >
                      {need.type === 'allergy' && <Icon name="alert" className="size-4" />}
                      <span><strong>{capitalize(need.type)}:</strong> {need.name}</span>
                    </li>
                  ))}
                </ul>
              )}
              {theirs?.length === 0 && (
                <p className="mt-2 text-sm text-soft">
                  No dietary needs recorded. {isMe && <TextLink to="/profile">Add yours</TextLink>}
                </p>
              )}
              {isOwner && !isMe && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => setAction({ kind: 'transfer', member })}>Make {member.name} the owner</Button>
                  <Button variant="secondary" className="text-tomato" onClick={() => setAction({ kind: 'remove', member })}>Remove {member.name}</Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {action?.kind === 'remove' && (
        <ConfirmDialog
          title={`Remove ${action.member.name}?`} confirmLabel={`Remove ${action.member.name}`}
          onClose={() => setAction(undefined)}
          onConfirm={async () => {
            await api.removeMember(household.id, action.member.userId);
            void invalidate.members(client, household.id);
            setAction(undefined);
            toast(`${action.member.name} is no longer in the household.`);
          }}
        >
          <p>They'll lose access straight away. Their cooking turns, places at meals and assigned shopping items are cleared, and any invites they made stop working.</p>
        </ConfirmDialog>
      )}
      {action?.kind === 'transfer' && (
        <ConfirmDialog
          title={`Make ${action.member.name} the owner?`} confirmLabel="Transfer ownership" danger={false}
          onClose={() => setAction(undefined)}
          onConfirm={async () => {
            const updated = await api.transferOwnership(household.id, action.member.userId);
            client.setQueryData(keys.household(household.id), updated);
            void invalidate.members(client, household.id);
            setAction(undefined);
            toast(`${action.member.name} is now the owner.`);
          }}
        >
          <p>They'll be able to rename or delete the household and remove members. You'll stay as a regular member, and only they can hand ownership back.</p>
        </ConfirmDialog>
      )}
    </Panel>
  );
}

const inviteSchema = z.object({
  email: z.union([z.literal(''), emailText]),
  maxUses: wholeNumberText(1, 100),
  expiresInDays: wholeNumberText(1, 90, 'Enter the number of days'),
});
const STATUS: Record<InviteStatus, string> = {
  valid: 'Active', revoked: 'Cancelled', expired: 'Expired', used_up: 'Used up',
};

function Invites() {
  const { household } = useHousehold();
  const client = useQueryClient();
  const toast = useToast();
  const { data: invites, error, refetch } = useQuery(queries.invites(household.id));
  const [revoking, setRevoking] = useState<Invite>();
  const form = useForm({
    resolver: zodResolver(inviteSchema), defaultValues: { email: '', maxUses: '', expiresInDays: '7' },
  });
  const { errors } = form.formState;
  const create = useMutation({
    mutationFn: (values: z.output<typeof inviteSchema>) =>
      api.createInvite(household.id, {
        ...(values.email && { email: values.email }),
        ...(values.maxUses && { maxUses: Number(values.maxUses) }),
        expiresInDays: Number(values.expiresInDays),
      }),
    onSuccess: (invite) => {
      client.setQueryData<Invite[]>(keys.invites(household.id), (old) => [invite, ...(old ?? [])]);
      void client.invalidateQueries({ queryKey: keys.invites(household.id) });
      form.reset();
      toast('Invite link ready. Copy it and send it yourself.');
    },
    onError: (reason) => applyServerError(reason, form.setError, ['email', 'maxUses', 'expiresInDays']),
  });
  const active = invites?.filter(({ status }) => status === 'valid') ?? [];
  const ended = invites?.filter(({ status }) => status !== 'valid') ?? [];

  return (
    <Panel>
      <h2 className="text-xl font-bold">Invite roommates</h2>
      <p className="mt-1 mb-4 text-soft">Make a link, then copy it and send it to them yourself.</p>
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => create.mutate(values))}>
        <details className="rounded-md border border-line px-3" open={Object.keys(errors).length > 0 || undefined}>
          <summary className="flex min-h-12 items-center font-semibold">Limit who can use it, and for how long</summary>
          <div className="grid gap-4 pb-4 sm:grid-cols-2">
            <Field label="Only for this email (optional)" hint="Their account must use this address. We don't email them." error={errors.email?.message} className="sm:col-span-2">
              {(props) => <input {...props} {...form.register('email')} type="email" autoComplete="off" className="control" />}
            </Field>
            <Field label="Number of uses (optional)" hint="10 if empty, or 1 with an email." error={errors.maxUses?.message}>
              {(props) => <input {...props} {...form.register('maxUses')} inputMode="numeric" autoComplete="off" className="control" />}
            </Field>
            <Field label="Days until it expires" hint="From 1 to 90." error={errors.expiresInDays?.message}>
              {(props) => <input {...props} {...form.register('expiresInDays')} inputMode="numeric" autoComplete="off" className="control" />}
            </Field>
          </div>
        </details>
        <FormError message={errors.root?.server?.message} />
        <Button type="submit" icon="plus" pending={create.isPending}>Make invite link</Button>
      </form>

      <div className="mt-5">
        {!invites && (error
          ? <ErrorState title="Invites didn't load" error={error} onRetry={() => void refetch()} />
          : <Loading label="Loading invites" rows={1} />)}
        {invites && active.length === 0 && <p className="text-soft">No active invite links.</p>}
        <ul className="space-y-3">
          {active.map((invite) => <InviteRow key={invite.id} invite={invite} onRevoke={() => setRevoking(invite)} />)}
        </ul>
        {ended.length > 0 && (
          <details className="mt-3">
            <summary className="flex min-h-12 items-center font-semibold">Old invites ({ended.length})</summary>
            <ul className="space-y-3">{ended.map((invite) => <InviteRow key={invite.id} invite={invite} />)}</ul>
          </details>
        )}
      </div>
      {revoking && (
        <ConfirmDialog
          title="Cancel this invite?" confirmLabel="Cancel invite" onClose={() => setRevoking(undefined)}
          onConfirm={async () => {
            await api.revokeInvite(household.id, revoking.id);
            void client.invalidateQueries({ queryKey: keys.invites(household.id) });
            setRevoking(undefined);
            toast('Invite cancelled.');
          }}
        >
          <p>The link will stop working for anyone who hasn't joined yet. People who already joined stay.</p>
        </ConfirmDialog>
      )}
    </Panel>
  );
}

function InviteRow({ invite, onRevoke }: { invite: Invite; onRevoke?: () => void }) {
  const { me, isOwner, nameOf } = useHousehold();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(invite.url);
      toast('Link copied.');
    } catch {
      inputRef.current?.select();
      toast("Couldn't copy automatically. The link is selected, so copy it from there.", { kind: 'error' });
    }
  };
  return (
    <li className="rounded-md border border-line p-3">
      <p className="text-sm">
        <strong>{STATUS[invite.status]}</strong> · Used {invite.uses} of {invite.maxUses}
        {invite.status !== 'revoked' && ` · ${invite.status === 'expired' ? 'Expired' : 'Expires'} ${formatInstant(invite.expiresAt)}`}
        {invite.createdBy && ` · Made by ${invite.createdBy === me.id ? 'you' : nameOf(invite.createdBy)}`}
      </p>
      {invite.email && <p className="text-sm wrap-anywhere">Only for <strong>{invite.email}</strong></p>}
      {onRevoke && (
        <div className="mt-2 flex flex-wrap gap-2">
          <input ref={inputRef} readOnly value={invite.url} aria-label="Invite link" className="control min-w-40 flex-1 basis-48 text-sm" onFocus={(event) => event.target.select()} />
          <Button variant="secondary" icon="copy" onClick={() => void copy()}>Copy link</Button>
          {(isOwner || invite.createdBy === me.id) && <Button variant="quiet" className="text-tomato" onClick={onRevoke}>Cancel invite</Button>}
        </div>
      )}
    </li>
  );
}

const nameSchema = z.object({ name: requiredText(80, 'Give the household a name') });

function Rename() {
  const { household } = useHousehold();
  const client = useQueryClient();
  const toast = useToast();
  const form = useForm({ resolver: zodResolver(nameSchema), defaultValues: { name: household.name } });
  const { errors } = form.formState;
  const rename = useMutation({
    mutationFn: (values: { name: string }) => api.renameHousehold(household.id, values),
    onSuccess: (updated) => {
      client.setQueryData(keys.household(household.id), updated);
      void client.invalidateQueries({ queryKey: keys.households });
      form.reset({ name: updated.name });
      toast('Household renamed.');
    },
    onError: (error) => applyServerError(error, form.setError, ['name']),
  });
  return (
    <Panel>
      <h2 className="mb-3 text-xl font-bold">Rename household</h2>
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => rename.mutate(values))}>
        <Field label="Household name" error={errors.name?.message}>
          {(props) => <input {...props} {...form.register('name')} autoComplete="off" className="control" />}
        </Field>
        <FormError message={errors.root?.server?.message} />
        <Button type="submit" variant="secondary" pending={rename.isPending}>Save name</Button>
      </form>
    </Panel>
  );
}

function LeaveOrDelete() {
  const { household, me, isOwner } = useHousehold();
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState<'leave' | 'delete'>();
  const isAlone = household.members.length === 1;
  const mustTransfer = isOwner && !isAlone;

  const finish = async (request: Promise<void>, message: string) => {
    await request;
    lastHousehold.forget(household.id);
    toast(message);
    await navigate('/households', { replace: true });
    client.removeQueries({ queryKey: keys.inHousehold(household.id) });
    await client.invalidateQueries({ queryKey: keys.households });
  };
  const leave = async () => {
    try {
      await finish(
        api.removeMember(household.id, me.id),
        isAlone ? `${household.name} was deleted.` : `You left ${household.name}.`,
      );
    } catch (error) {
      // For example, someone joined or ownership moved while this was open.
      void invalidate.members(client, household.id);
      throw error;
    }
  };

  return (
    <Panel>
      <h2 className="mb-2 text-xl font-bold">Leave{isOwner && ' or delete'}</h2>
      {mustTransfer && <p className="mb-3">You own this household. To leave, first make someone else the owner in the member list.</p>}
      {isAlone && <p className="mb-3">You're the only one here, so leaving deletes the household and everything in it.</p>}
      <div className="flex flex-wrap gap-2">
        {!mustTransfer && !isAlone && <Button variant="secondary" className="text-tomato" onClick={() => setOpen('leave')}>Leave household</Button>}
        {isAlone && <Button variant="secondary" className="text-tomato" onClick={() => setOpen('leave')}>Leave and delete household</Button>}
        {mustTransfer && <Button variant="secondary" className="text-tomato" onClick={() => setOpen('delete')}>Delete household</Button>}
      </div>
      {open === 'leave' && (
        <ConfirmDialog
          title={isAlone ? `Leave and delete ${household.name}?` : `Leave ${household.name}?`}
          confirmLabel={isAlone ? 'Delete everything' : 'Leave household'} onClose={() => setOpen(undefined)} onConfirm={leave}
        >
          {isAlone
            ? <p>You're the last member. Leaving <strong>permanently deletes</strong> the household with all its recipes, menus and shopping lists. This can't be undone.</p>
            : <p>You'll lose access to its recipes, menu and lists. Your cooking turns and assigned items are cleared, and invites you made stop working. You'll need a new invite to come back.</p>}
        </ConfirmDialog>
      )}
      {open === 'delete' && (
        <ConfirmDialog
          title={`Delete ${household.name}?`} confirmLabel="Delete household" onClose={() => setOpen(undefined)}
          onConfirm={() => finish(api.deleteHousehold(household.id), `${household.name} was deleted.`)}
        >
          <p>This <strong>permanently deletes</strong> all recipes, menus and shopping lists, for all {household.members.length} members. This can't be undone.</p>
        </ConfirmDialog>
      )}
    </Panel>
  );
}
