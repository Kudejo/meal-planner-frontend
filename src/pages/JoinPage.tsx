import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import { ApiError, errorMessage } from '../api/client';
import { api } from '../api/endpoints';
import { invalidate, queries } from '../api/queries';
import type { InviteStatus } from '../api/types';
import { useToast } from '../components/toast';
import { Button, ButtonLink, ErrorState, FormError, Loading, TextLink } from '../components/ui';
import { formatInstant } from '../lib/dates';
import { withNext } from '../lib/redirect';
import { session, useToken } from '../lib/session';
import { plural } from '../lib/text';
import { AuthLayout } from './AuthPages';

const DEAD: Record<Exclude<InviteStatus, 'valid'>, { title: string; text: string }> = {
  revoked: { title: 'This invite was cancelled', text: 'Someone in the household turned this link off.' },
  expired: { title: 'This invite has expired', text: 'Invite links only work for a limited time.' },
  used_up: { title: 'This invite has been used up', text: 'It has already let in as many people as it allows.' },
};

export function JoinPage() {
  const { code = '' } = useParams();
  const token = useToken();
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const here = `/join/${encodeURIComponent(code)}`;
  const { data: invite, error, refetch } = useQuery(queries.invite(code));
  const { data: me } = useQuery({ ...queries.me(), enabled: Boolean(token) });

  const accept = useMutation({
    mutationFn: () => api.acceptInvite(code),
    onSuccess: async ({ householdId, alreadyMember }) => {
      void invalidate.members(client, householdId);
      const needsDiet = !alreadyMember && me?.dietaryNeeds.length === 0;
      toast(
        alreadyMember ? "You're already a member here." : `Welcome to ${invite?.householdName ?? 'the household'}.`,
        needsDiet ? { link: { label: 'Add dietary needs', to: '/profile' } } : {},
      );
      await navigate(`/h/${householdId}/menu`, { replace: true });
    },
    onError: (reason) => {
      // It died while the page was open, so show the reason the preview gives.
      if (reason instanceof ApiError && reason.status === 410) void refetch();
    },
  });

  const switchAccount = () => {
    session.end('logout');
    void navigate(withNext('/login', here));
  };

  if (!invite) {
    if (!error) return <AuthLayout title="Opening your invite"><Loading label="Loading invite" rows={2} /></AuthLayout>;
    const isMissing = error instanceof ApiError && error.status === 404;
    return (
      <AuthLayout title={isMissing ? "We can't find this invite" : "The invite didn't load"}>
        {isMissing
          ? <div className="space-y-4">
              <p>Check that you have the whole link, or ask for a new one.</p>
              <ButtonLink to="/" variant="secondary">Go to Shared Table</ButtonLink>
            </div>
          : <ErrorState error={error} onRetry={() => void refetch()} />}
      </AuthLayout>
    );
  }

  if (!invite.valid) {
    const { title, text } = DEAD[invite.status === 'valid' ? 'expired' : invite.status];
    return (
      <AuthLayout title={title}>
        <div className="space-y-4">
          <p>{text} Ask someone in <strong>{invite.householdName}</strong> to send you a new one.</p>
          <p>If you've already joined, you don't need the link again.</p>
          <ButtonLink to={token ? '/households' : '/login'} variant="secondary">
            {token ? 'See your households' : 'Log in'}
          </ButtonLink>
        </div>
      </AuthLayout>
    );
  }

  const isWrongAccount = accept.error instanceof ApiError && accept.error.status === 403;
  return (
    <AuthLayout title={`Join ${invite.householdName}`}>
      <div className="space-y-4">
        <p>
          {invite.inviterName ? <><strong>{invite.inviterName}</strong> invited you</> : "You're invited"} to plan
          meals and share a shopping list with {plural(invite.memberCount, 'person', 'people')}.
        </p>
        <p className="text-soft">The invite works until {formatInstant(invite.expiresAt)}.</p>
        {invite.emailLocked && (
          <p className="rounded-md border border-butter-ink bg-butter-tint p-3 text-butter-ink">
            <strong>This invite is for one email address.</strong> Your account must use the address it was made for.
          </p>
        )}
        {token ? (
          <>
            {me && <p>You're logged in as <strong className="wrap-anywhere">{me.name} ({me.email})</strong>.</p>}
            <FormError message={accept.error ? errorMessage(accept.error) : undefined} />
            <Button className="w-full" pending={accept.isPending} onClick={() => accept.mutate()}>Join household</Button>
            <Button className="w-full" variant={isWrongAccount ? 'secondary' : 'quiet'} onClick={switchAccount}>
              Use a different account
            </Button>
          </>
        ) : (
          <>
            <ButtonLink className="w-full" to={withNext('/register', here)}>Create an account to join</ButtonLink>
            <p>Already have an account? <TextLink to={withNext('/login', here)}>Log in to join</TextLink></p>
          </>
        )}
      </div>
    </AuthLayout>
  );
}
