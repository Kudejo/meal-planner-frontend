import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { z } from 'zod';
import { ApiError, errorMessage } from '../api/client';
import { parseQuantity } from './quantity';

export const requiredText = (max: number, message: string) =>
  z.string().trim().min(1, message).max(max, `Use at most ${max} characters`);
export const optionalText = (max: number) =>
  z.string().trim().max(max, `Use at most ${max} characters`);
export const emailText = z
  .string().trim().min(1, 'Enter your email').max(254, 'Use at most 254 characters')
  .pipe(z.email('Enter a full email address, like name@example.com'));

/** A text input that holds a whole number. Empty is allowed only if `required` has no message. */
export const wholeNumberText = (min: number, max: number, required?: string) =>
  z.string().trim().superRefine((value, ctx) => {
    if (!value) {
      if (required) ctx.addIssue({ code: 'custom', message: required });
      return;
    }
    if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) {
      ctx.addIssue({ code: 'custom', message: `Enter a whole number from ${min} to ${max}` });
    }
  });

export const quantityText = z.string().trim().superRefine((value, ctx) => {
  const quantity = parseQuantity(value);
  if (quantity === null) return;
  if (quantity === undefined) {
    ctx.addIssue({ code: 'custom', message: 'Enter a number, like 2, 1.5 or 1/2' });
  } else if (quantity <= 0 || quantity > 1_000_000) {
    ctx.addIssue({ code: 'custom', message: 'Enter more than 0, or leave it empty' });
  }
});

export const webUrlText = z.string().trim().max(2000, 'Use at most 2000 characters').refine(
  (value) => {
    if (!value) return true;
    try {
      return /^https?:$/.test(new URL(value).protocol);
    } catch {
      return false;
    }
  },
  'Enter a full web address, starting with https://',
);

export const toNumber = (text: string): number | null => (text.trim() ? Number(text) : null);

type Issue = { path: (string | number)[]; message: string };
const isIssue = (value: unknown): value is Issue =>
  typeof value === 'object' && value !== null &&
  Array.isArray((value as Issue).path) && typeof (value as Issue).message === 'string';

/**
 * Puts a failed request's errors next to the fields they belong to. Whatever has no field in
 * the form goes to `root.server`, which FormError shows. The user's input is left alone.
 */
export function applyServerError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: (keyof T & string)[],
): void {
  const toRoot = (message: string) => setError('root.server', { type: 'server', message });
  const isField = (name: unknown): name is keyof T & string =>
    (fields as unknown[]).includes(name);

  if (!(error instanceof ApiError) || error.status !== 400) {
    toRoot(errorMessage(error));
    return;
  }
  const { details } = error;
  if (Array.isArray(details) && details.some(isIssue)) {
    const unplaced: string[] = [];
    let focused = false;
    for (const issue of details.filter(isIssue)) {
      if (isField(issue.path[0])) {
        setError(
          issue.path.join('.') as Path<T>,
          { type: 'server', message: issue.message },
          { shouldFocus: !focused },
        );
        focused = true;
      } else {
        unplaced.push([issue.path.join('.'), issue.message].filter(Boolean).join(': '));
      }
    }
    if (unplaced.length > 0) toRoot(unplaced.join('. '));
    return;
  }
  const field = (details as { field?: unknown } | null)?.field;
  if (isField(field)) {
    setError(field as string as Path<T>, { type: 'server', message: error.message }, { shouldFocus: true });
  } else {
    toRoot(error.message);
  }
}
