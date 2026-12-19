import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import { session } from '../lib/session';
import { API, emptyMenu, fail, maya, renderApp } from './helpers';
import { server } from './setup';

const menu = http.get(`${API}/households/h1/menu`, ({ request }) =>
  HttpResponse.json(emptyMenu(new URL(request.url).searchParams.get('week')!)));
const login = http.post(`${API}/auth/login`, async ({ request }) => {
  const { password } = (await request.json()) as { password: string };
  return password === 'right-password'
    ? HttpResponse.json({ token: 'token-2', user: maya })
    : fail(401, 'Incorrect email or password');
});
const preview = (over: object = {}) =>
  http.get(`${API}/invites/:code`, ({ request }) =>
    request.headers.has('authorization')
      ? fail(500, 'This endpoint takes no token')
      : HttpResponse.json({
          invite: {
            householdName: 'Demo Flat', inviterName: 'Maya', memberCount: 2, valid: true, status: 'valid',
            expiresAt: '2099-01-01T00:00:00.000Z', emailLocked: false, ...over,
          },
        }));

it('returns to the page that asked for a login, and keeps input after a wrong password', async () => {
  const { router, user } = renderApp('/h/h1/menu?week=2026-03-02', { signedIn: false, handlers: [menu, login] });
  await user.type(await screen.findByLabelText('Email'), 'maya@example.com');
  await user.type(screen.getByLabelText('Password'), 'wrong-password');
  await user.click(screen.getByRole('button', { name: 'Log in' }));
  expect(await screen.findByText('Incorrect email or password')).toBeVisible();
  expect(screen.getByLabelText('Email')).toHaveValue('maya@example.com');

  await user.clear(screen.getByLabelText('Password'));
  await user.type(screen.getByLabelText('Password'), 'right-password');
  await user.click(screen.getByRole('button', { name: 'Log in' }));
  expect(await screen.findByRole('heading', { name: 'Weekly menu' })).toBeVisible();
  expect(router.state.location.pathname + router.state.location.search).toBe('/h/h1/menu?week=2026-03-02');
});

it('ends the session on a 401 and clears cached data', async () => {
  const { router, client } = renderApp('/h/h1/menu', {
    handlers: [http.get(`${API}/households/h1/menu`, () => fail(401, 'Invalid or expired token'))],
  });
  expect(await screen.findByText(/been logged out/)).toBeVisible();
  expect(session.getToken()).toBeNull();
  expect(router.state.location.search).toContain('next=');
  await waitFor(() => expect(client.getQueryData(['me'])).toBeUndefined());
});

it('logs out without sending the next person to the same page', async () => {
  const { router, user } = renderApp('/profile');
  await user.click(await screen.findByRole('button', { name: 'Log out' }));
  expect(await screen.findByRole('heading', { name: 'Log in' })).toBeVisible();
  expect(router.state.location.search).toBe('');
});

it('lets a signed-out person register from an invite, come back and join', async () => {
  const { router, user } = renderApp('/join/abc123', {
    signedIn: false,
    handlers: [
      menu, preview({ emailLocked: true }),
      http.post(`${API}/auth/register`, () => HttpResponse.json({ token: 'token-3', user: maya }, { status: 201 })),
      http.post(`${API}/invites/abc123/accept`, ({ request }) =>
        request.headers.get('authorization') === 'Bearer token-3'
          ? HttpResponse.json({ householdId: 'h1', alreadyMember: false })
          : fail(401, 'Authentication required')),
    ],
  });
  expect(await screen.findByText(/for one email address/)).toBeVisible();
  await user.click(screen.getByRole('link', { name: 'Create an account to join' }));
  await user.type(await screen.findByLabelText('Your name'), 'Maya');
  await user.type(screen.getByLabelText('Email'), 'maya@example.com');
  await user.type(screen.getByLabelText('Password'), 'long-enough');
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  await user.click(await screen.findByRole('button', { name: 'Join household' }));
  expect(await screen.findByRole('heading', { name: 'Weekly menu' })).toBeVisible();
  expect(router.state.location.pathname).toBe('/h/h1/menu');
});

it.each([
  ['revoked', 'This invite was cancelled'], ['expired', 'This invite has expired'], ['used_up', 'This invite has been used up'],
])('explains a %s invite and offers no way to accept it', async (status, title) => {
  renderApp('/join/abc123', { signedIn: false, handlers: [preview({ valid: false, status })] });
  expect(await screen.findByRole('heading', { name: title })).toBeVisible();
  expect(screen.queryByRole('link', { name: /to join/ })).toBeNull();
});

it('explains an invite that dies while the page is open, and one for another email', async () => {
  const { user } = renderApp('/join/abc123', {
    handlers: [preview(), http.post(`${API}/invites/abc123/accept`, () => fail(403, 'This invite is for a different email address'))],
  });
  await user.click(await screen.findByRole('button', { name: 'Join household' }));
  expect(await screen.findByText('This invite is for a different email address')).toBeVisible();

  server.use(
    preview({ valid: false, status: 'revoked' }),
    http.post(`${API}/invites/abc123/accept`, () => fail(410, 'This invite has been revoked')),
  );
  await user.click(screen.getByRole('button', { name: 'Join household' }));
  expect(await screen.findByRole('heading', { name: 'This invite was cancelled' })).toBeVisible();
});
