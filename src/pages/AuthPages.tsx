import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { api } from '../api/endpoints';
import { Brand } from '../components/layout';
import { Button, Field, FormError, TextLink } from '../components/ui';
import { applyServerError, emailText, requiredText } from '../lib/forms';
import { safeNext, withNext } from '../lib/redirect';
import { session, useToken } from '../lib/session';

const loginSchema = z.object({
  email: emailText,
  password: z.string().min(1, 'Enter your password').max(200, 'Use at most 200 characters'),
});
const registerSchema = z.object({
  name: requiredText(80, 'Enter the name your roommates know you by'),
  email: emailText,
  password: z.string().min(8, 'Use at least 8 characters').refine(
    (value) => new TextEncoder().encode(value).length <= 72, 'Use a shorter password (72 bytes at most)',
  ),
});

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[minmax(20rem,2fr)_3fr]">
      <title>{`${title} · Shared Table`}</title>
      <div className="bg-leaf text-butter md:flex md:flex-col md:justify-between">
        <div className="p-5 md:p-10">
          <Brand />
          <p className="mt-10 hidden max-w-xs font-display text-4xl leading-tight font-bold text-white md:block">
            One menu, one shopping list, everyone fed.
          </p>
        </div>
        <div className="gingham md:h-24" />
      </div>
      <main className="mx-auto w-full max-w-md p-5 pt-8 md:self-center">
        <h1 className="mb-5 text-3xl font-bold">{title}</h1>
        {children}
      </main>
    </div>
  );
}

export function LoginPage() {
  const token = useToken();
  const next = safeNext(useSearchParams()[0].get('next'));
  const form = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });
  const { errors } = form.formState;
  const login = useMutation({
    mutationFn: api.login,
    onSuccess: ({ token: newToken }) => session.start(newToken),
    onError: (error) => applyServerError(error, form.setError, ['email', 'password']),
  });
  if (token) return <Navigate to={next} replace />;

  return (
    <AuthLayout title="Log in">
      {session.getEndReason() === 'expired' && !form.formState.isSubmitted && (
        <p role="status" className="mb-4 rounded-md bg-butter-tint p-3 text-butter-ink">
          You've been logged out. Log in again to pick up where you were.
        </p>
      )}
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => login.mutate(values))}>
        <Field label="Email" error={errors.email?.message}>
          {(props) => <input {...props} {...form.register('email')} type="email" autoComplete="email" className="control" />}
        </Field>
        <Field label="Password" error={errors.password?.message}>
          {(props) => <input {...props} {...form.register('password')} type="password" autoComplete="current-password" className="control" />}
        </Field>
        <FormError message={errors.root?.server?.message} />
        <Button type="submit" className="w-full" pending={login.isPending}>Log in</Button>
      </form>
      <p className="mt-6">New here? <TextLink to={withNext('/register', next)}>Create an account</TextLink></p>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const token = useToken();
  const next = safeNext(useSearchParams()[0].get('next'));
  const form = useForm({
    resolver: zodResolver(registerSchema), defaultValues: { name: '', email: '', password: '' },
  });
  const { errors } = form.formState;
  const register = useMutation({
    mutationFn: api.register,
    onSuccess: ({ token: newToken }) => session.start(newToken),
    onError: (error) => applyServerError(error, form.setError, ['name', 'email', 'password']),
  });
  if (token) return <Navigate to={next} replace />;

  return (
    <AuthLayout title="Create an account">
      <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => register.mutate(values))}>
        <Field label="Your name" hint="Shown to the people you live with." error={errors.name?.message}>
          {(props) => <input {...props} {...form.register('name')} autoComplete="name" className="control" />}
        </Field>
        <Field label="Email" error={errors.email?.message}>
          {(props) => <input {...props} {...form.register('email')} type="email" autoComplete="email" className="control" />}
        </Field>
        <Field
          label="Password" error={errors.password?.message}
          hint="At least 8 characters. It can't be changed or reset later, so save it somewhere safe."
        >
          {(props) => <input {...props} {...form.register('password')} type="password" autoComplete="new-password" className="control" />}
        </Field>
        <FormError message={errors.root?.server?.message} />
        <Button type="submit" className="w-full" pending={register.isPending}>Create account</Button>
      </form>
      <p className="mt-6">Already have an account? <TextLink to={withNext('/login', next)}>Log in</TextLink></p>
    </AuthLayout>
  );
}
