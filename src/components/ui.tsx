import { useId, type ComponentProps, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ApiError, errorMessage } from '../api/client';
import { Icon, type IconName } from './icons';

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-leaf text-white hover:bg-leaf-dark',
  secondary: 'border border-edge bg-paper text-ink hover:bg-leaf-tint',
  quiet: 'text-leaf hover:bg-leaf-tint',
  danger: 'bg-tomato text-white hover:bg-tomato-dark',
};
const buttonClass = (variant: Variant, className = '') =>
  `inline-flex min-h-12 items-center justify-center gap-2 rounded-md px-4 py-2 text-center font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]} ${className}`;

type ButtonProps = ComponentProps<'button'> & { variant?: Variant; icon?: IconName; pending?: boolean };
export function Button({
  variant = 'primary', icon, pending = false, className, children, disabled, ...rest
}: ButtonProps) {
  return (
    <button
      type="button" {...rest} disabled={disabled || pending} aria-busy={pending || undefined}
      className={buttonClass(variant, className)}
    >
      {icon && <Icon name={icon} />}
      {children}
      {pending && <span aria-hidden="true">…</span>}
    </button>
  );
}

export function ButtonLink({
  variant = 'primary', icon, className, children, ...rest
}: ComponentProps<typeof Link> & { variant?: Variant; icon?: IconName }) {
  return (
    <Link {...rest} className={buttonClass(variant, className as string | undefined)}>
      {icon && <Icon name={icon} />}
      {children}
    </Link>
  );
}

export function IconButton({
  icon, label, className = '', ...rest
}: ComponentProps<'button'> & { icon: IconName; label: string }) {
  return (
    <button
      type="button" aria-label={label} title={label} {...rest}
      className={`inline-flex size-12 shrink-0 items-center justify-center rounded-md text-soft hover:bg-leaf-tint hover:text-ink disabled:opacity-50 ${className}`}
    >
      <Icon name={icon} />
    </button>
  );
}

export const TextLink = ({ className = '', ...rest }: ComponentProps<typeof Link>) => (
  <Link {...rest} className={`font-semibold text-leaf underline underline-offset-4 hover:text-leaf-dark ${className}`} />
);

type ControlProps = { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true };

export function Field({
  label, hint, error, children, className = '', hideLabel = false,
}: {
  label: string; hint?: ReactNode; error?: string; className?: string; hideLabel?: boolean;
  children: (props: ControlProps) => ReactNode;
}) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div className={className}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'mb-1 block font-semibold'}>{label}</label>
      {children({
        id,
        ...(describedBy && { 'aria-describedby': describedBy }),
        ...(error && { 'aria-invalid': true }),
      })}
      {hint && <p id={`${id}-hint`} className="mt-1 text-sm text-soft">{hint}</p>}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}

export const FieldError = ({ id, children }: { id?: string; children: ReactNode }) => (
  <p id={id} role="alert" className="mt-1 flex items-start gap-1.5 text-sm font-semibold text-tomato">
    <Icon name="alert" className="mt-0.5 size-4" /> <span>{children}</span>
  </p>
);

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-md border border-tomato bg-tomato-tint p-3 font-semibold text-tomato-dark">
      <Icon name="alert" className="mt-0.5" /> <span>{message}</span>
    </p>
  );
}

/** Sets the tab title and the page's only h1. */
export function PageHeader({
  title, children, above,
}: { title: string; children?: ReactNode; above?: ReactNode }) {
  return (
    <header className="mb-5">
      <title>{`${title} · Shared Table`}</title>
      {above}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="min-w-0 text-3xl font-bold tracking-tight wrap-anywhere md:text-4xl">{title}</h1>
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
      </div>
    </header>
  );
}

export const Panel = ({ className = '', ...rest }: ComponentProps<'section'>) => (
  <section {...rest} className={`rounded-lg border border-line bg-paper p-4 md:p-6 ${className}`} />
);

export function Loading({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-20 animate-pulse rounded-lg bg-line/60" />
      ))}
    </div>
  );
}

export function ErrorState({
  error, onRetry, title = "This didn't load", children,
}: { error: unknown; onRetry?: () => void; title?: string; children?: ReactNode }) {
  const isMissing = error instanceof ApiError && error.status === 404;
  return (
    <div role="alert" className="rounded-lg border border-tomato bg-paper p-6">
      <h2 className="flex items-center gap-2 text-xl font-bold"><Icon name="alert" className="size-6 text-tomato" />{title}</h2>
      <p className="mt-2">{errorMessage(error)}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {onRetry && !isMissing && <Button icon="refresh" onClick={onRetry}>Try again</Button>}
        {children}
      </div>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border-2 border-dashed border-edge/60 p-6 md:p-8">
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="mt-2 max-w-prose space-y-4">{children}</div>
    </div>
  );
}

/** For polled pages: old data is still useful, as long as people know it is old. */
export function StaleNotice({ show, onRetry }: { show: boolean; onRetry: () => void }) {
  if (!show) return null;
  return (
    <div role="status" className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-butter-ink bg-butter-tint px-3 py-1 text-butter-ink">
      <p className="font-semibold">Can't refresh. You're seeing the last version that loaded.</p>
      <button type="button" onClick={onRetry} className="min-h-11 font-bold underline underline-offset-4">Try again</button>
    </div>
  );
}
