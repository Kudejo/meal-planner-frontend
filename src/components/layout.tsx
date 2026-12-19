import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Link, Navigate, NavLink, Outlet, ScrollRestoration, useLocation, useNavigate, useParams,
  useRouteError,
} from 'react-router';
import { ApiError } from '../api/client';
import { queries } from '../api/queries';
import { HouseholdContext, type HouseholdContextValue } from '../lib/household';
import { withNext } from '../lib/redirect';
import { lastHousehold, session, useToken } from '../lib/session';
import { Icon, type IconName } from './icons';
import { ToastProvider } from './toast';
import { Button, ButtonLink, ErrorState, Loading, TextLink } from './ui';

export function Root() {
  return (
    <ToastProvider>
      <Outlet />
      <ScrollRestoration />
    </ToastProvider>
  );
}

export function RequireAuth() {
  const token = useToken();
  const { pathname, search, hash } = useLocation();
  if (token) return <Outlet />;
  // After logging out on purpose, the next person should start fresh.
  const next = session.getEndReason() === 'logout' ? '/' : pathname + search + hash;
  return <Navigate to={withNext('/login', next)} replace />;
}

/** Opens the last household used, or the first one, or the onboarding page. */
export function HomeRedirect() {
  const { householdId } = useParams();
  const { data, error, refetch } = useQuery({ ...queries.households(), enabled: !householdId });
  if (householdId) return <Navigate to={`/h/${householdId}/menu`} replace />;
  if (error && !data) return <Centered><ErrorState error={error} onRetry={() => void refetch()} /></Centered>;
  if (!data) return <Centered><Loading label="Opening your kitchen" /></Centered>;
  const last = lastHousehold.get();
  const target = data.find(({ id }) => id === last) ?? data[0];
  return <Navigate to={target ? `/h/${target.id}/menu` : '/households'} replace />;
}

const Centered = ({ children }: { children: React.ReactNode }) => (
  <main className="mx-auto max-w-xl p-4 pt-16">{children}</main>
);

export const Brand = () => (
  <span className="inline-flex items-center gap-2 font-display text-xl font-bold tracking-tight">
    <svg viewBox="0 0 24 24" className="size-7" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="12" r="4.5" fill="currentColor" />
    </svg>
    Shared Table
  </span>
);

const SECTIONS: { to: string; label: string; icon: IconName }[] = [
  { to: 'menu', label: 'Menu', icon: 'calendar' },
  { to: 'recipes', label: 'Recipes', icon: 'book' },
  { to: 'shopping', label: 'Shopping', icon: 'basket' },
  { to: 'settings', label: 'Household', icon: 'home' },
];

function HouseholdSwitcher({ currentId }: { currentId?: string }) {
  const { data = [] } = useQuery(queries.households());
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { key } = useLocation();
  useEffect(() => setOpen(false), [key]);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const current = data.find(({ id }) => id === currentId);
  return (
    <div
      ref={ref} className="relative min-w-0"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false);
          buttonRef.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !ref.current?.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef} type="button" aria-expanded={open} aria-controls="household-switcher"
        onClick={() => setOpen(!open)}
        className="flex min-h-12 max-w-full items-center gap-1.5 rounded-md px-3 font-semibold hover:bg-leaf-dark"
      >
        <span className="sr-only">Household: </span>
        <span className="truncate">{current?.name ?? 'Choose household'}</span>
        <Icon name="down" className="size-4" />
      </button>
      {open && (
        <nav
          id="household-switcher" aria-label="Switch household"
          className="absolute right-0 z-40 mt-1 w-72 max-w-[calc(100vw-1.5rem)] rounded-md border border-line bg-paper p-1 text-ink shadow-xl md:right-auto md:left-0"
        >
          <ul>
            {data.map(({ id, name, memberCount }) => (
              <li key={id}>
                <Link
                  to={`/h/${id}/menu`} aria-current={id === currentId || undefined}
                  className="flex min-h-12 items-center justify-between gap-2 rounded-sm px-3 py-2 hover:bg-leaf-tint"
                >
                  <span className="min-w-0 wrap-anywhere">
                    <span className="block font-semibold">{name}</span>
                    <span className="text-sm text-soft">{memberCount === 1 ? 'Just you' : `${memberCount} people`}</span>
                  </span>
                  {id === currentId && <Icon name="check" className="size-5 text-leaf" />}
                </Link>
              </li>
            ))}
          </ul>
          <Link to="/households" className="mt-1 flex min-h-12 items-center border-t border-line px-3 font-semibold text-leaf hover:bg-leaf-tint">
            All households
          </Link>
        </nav>
      )}
    </div>
  );
}

export function AppShell() {
  const { householdId } = useParams();
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const lastPath = useRef(pathname);
  // Pages without a household in the URL still lead back to the one last used.
  const { data: households } = useQuery(queries.households());
  const remembered = households?.find(({ id }) => id === lastHousehold.get());
  const navId = householdId ?? remembered?.id;

  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only z-50 rounded-md bg-paper p-3 font-bold focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to content
      </a>
      <header className="bg-leaf text-white">
        <div className="mx-auto flex max-w-[92rem] items-center gap-2 px-3 py-1.5 md:gap-4 md:px-6">
          <Link to="/" aria-label="Shared Table home" className="flex min-h-12 items-center rounded-md px-1 text-butter">
            <Brand />
          </Link>
          <div className="ml-auto min-w-0 md:ml-0"><HouseholdSwitcher currentId={navId} /></div>
          {navId && (
            <nav aria-label="Main" className="ml-auto hidden gap-1 md:flex">
              {SECTIONS.map(({ to, label, icon }) => (
                <NavLink
                  key={to} to={`/h/${navId}/${to}`}
                  className={({ isActive }) => `flex min-h-12 items-center gap-2 rounded-md px-3 font-semibold ${isActive ? 'bg-butter text-ink' : 'hover:bg-leaf-dark'}`}
                >
                  <Icon name={icon} /> {label}
                </NavLink>
              ))}
            </nav>
          )}
          <NavLink
            to="/profile" aria-label="Your profile" title="Your profile"
            className={({ isActive }) => `flex size-12 shrink-0 items-center justify-center rounded-md ${navId ? '' : 'md:ml-auto'} ${isActive ? 'bg-butter text-ink' : 'hover:bg-leaf-dark'}`}
          >
            <Icon name="user" className="size-6" />
          </NavLink>
        </div>
        <div className="gingham" />
      </header>
      <main id="main" ref={mainRef} tabIndex={-1} className="mx-auto max-w-[92rem] px-3 pt-5 pb-28 md:px-6 md:pt-8 md:pb-12">
        <Outlet />
      </main>
      {navId && (
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] md:hidden">
          <ul className="grid grid-cols-4">
            {SECTIONS.map(({ to, label, icon }) => (
              <li key={to}>
                <NavLink
                  to={`/h/${navId}/${to}`}
                  className={({ isActive }) => `flex h-16 flex-col items-center justify-center gap-0.5 border-t-4 text-sm font-semibold ${isActive ? 'border-leaf bg-leaf-tint text-leaf-dark' : 'border-transparent text-soft'}`}
                >
                  <Icon name={icon} className="size-6" /> {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}

export function HouseholdLayout() {
  const { householdId = '' } = useParams();
  const household = useQuery(queries.household(householdId));
  const me = useQuery(queries.me());
  const isLoaded = Boolean(household.data);
  const isMissing = household.error instanceof ApiError && household.error.status === 404;

  useEffect(() => {
    if (isMissing) lastHousehold.forget(householdId);
    else if (isLoaded) lastHousehold.set(householdId);
  }, [householdId, isLoaded, isMissing]);

  const value = useMemo<HouseholdContextValue | null>(() => {
    if (!household.data || !me.data) return null;
    const names = new Map(household.data.members.map(({ userId, name }) => [userId, name]));
    return {
      household: household.data,
      me: me.data,
      isOwner: household.data.members.some(
        ({ userId, role }) => userId === me.data.id && role === 'owner',
      ),
      nameOf: (userId) => names.get(userId) ?? 'Someone who left',
    };
  }, [household.data, me.data]);

  if (isMissing) {
    return (
      <div className="max-w-xl rounded-lg border border-line bg-paper p-6">
        <title>Household not found · Shared Table</title>
        <h1 className="text-2xl font-bold">You can't open this household</h1>
        <p className="mt-2 mb-4">It may have been deleted, or you may no longer be a member. Ask someone who lives there for a new invite link.</p>
        <ButtonLink to="/households">See your households</ButtonLink>
      </div>
    );
  }
  if (!value) {
    const error = household.error ?? me.error;
    return error
      ? <ErrorState error={error} onRetry={() => { void household.refetch(); void me.refetch(); }} />
      : <Loading label="Loading household" />;
  }
  // The key gives each household its own page state.
  return <HouseholdContext key={householdId} value={value}><Outlet /></HouseholdContext>;
}

export function NotFound() {
  return (
    <Centered>
      <title>Page not found · Shared Table</title>
      <h1 className="text-3xl font-bold">There's nothing on this plate</h1>
      <p className="mt-2 mb-4">The page doesn't exist, or the address has a typo.</p>
      <ButtonLink to="/">Go to the menu</ButtonLink>
    </Centered>
  );
}

export function RouteCrash() {
  console.error(useRouteError());
  const navigate = useNavigate();
  return (
    <Centered>
      <title>Something broke · Shared Table</title>
      <h1 className="text-3xl font-bold">Something broke on this page</h1>
      <p className="mt-2 mb-4">Reloading usually fixes it. Anything already saved is safe.</p>
      <div className="flex items-center gap-4">
        <Button onClick={() => navigate(0)}>Reload</Button>
        <TextLink to="/">Go to the menu</TextLink>
      </div>
    </Centered>
  );
}
