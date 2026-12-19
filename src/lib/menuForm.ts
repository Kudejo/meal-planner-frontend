import { z } from 'zod';
import { MEAL_TYPES, type Menu, type MenuEntry, type MenuEntryInput } from '../api/types';
import { isCalendarDate } from './dates';
import { optionalText, wholeNumberText } from './forms';

export const entryFormSchema = z.object({
  date: z.string().refine(isCalendarDate, 'Pick a day'),
  mealType: z.enum(MEAL_TYPES),
  kind: z.enum(['recipe', 'other']),
  recipeId: z.string(),
  /** The chosen recipe's own title, to tell whether the menu title was customised. */
  recipeTitle: z.string(),
  title: optionalText(200),
  servings: wholeNumberText(1, 100),
  cookId: z.string(),
  everyone: z.boolean(),
  attendeeIds: z.array(z.string()),
  notes: optionalText(1000),
}).superRefine((values, ctx) => {
  if (values.kind === 'recipe' && !values.recipeId) {
    ctx.addIssue({ code: 'custom', path: ['recipeId'], message: 'Choose a recipe' });
  }
  if (values.kind === 'other' && !values.title) {
    ctx.addIssue({ code: 'custom', path: ['title'], message: 'Say what you are having' });
  }
  if (!values.everyone && values.attendeeIds.length === 0) {
    ctx.addIssue({ code: 'custom', path: ['attendeeIds'], message: 'Choose at least one person' });
  }
});
export type EntryFormValues = z.input<typeof entryFormSchema>;

export function entryToForm(entry: MenuEntry): EntryFormValues {
  return {
    date: entry.date,
    mealType: entry.mealType,
    kind: entry.recipeId ? 'recipe' : 'other',
    recipeId: entry.recipeId ?? '',
    recipeTitle: entry.recipe?.title ?? '',
    title: entry.title,
    servings: String(entry.servings),
    cookId: entry.cookId ?? '',
    everyone: entry.attendeeIds === null,
    attendeeIds: entry.attendeeIds ?? [],
    notes: entry.notes ?? '',
  };
}

const headcount = (values: EntryFormValues, memberCount: number) =>
  values.everyone ? memberCount : values.attendeeIds.length;

/** Leaves `servings` out unless the user set it, so that the API uses the headcount. */
export function toEntryInput(values: EntryFormValues): MenuEntryInput {
  const isRecipe = values.kind === 'recipe';
  const title = values.title.trim();
  return {
    date: values.date,
    mealType: values.mealType,
    ...(isRecipe && { recipeId: values.recipeId }),
    ...(title && (!isRecipe || title !== values.recipeTitle) && { title }),
    ...(values.servings.trim() && { servings: Number(values.servings) }),
    ...(values.cookId && { cookId: values.cookId }),
    ...(!values.everyone && { attendeeIds: values.attendeeIds }),
    ...(values.notes.trim() && { notes: values.notes.trim() }),
  };
}

const sameIds = (a: string[] | null, b: string[] | null): boolean =>
  a === null || b === null
    ? a === b
    : a.length === b.length && a.every((id) => b.includes(id));

/** Only the changed fields. Untouched servings must stay out, or they stop following attendance. */
export function toEntryPatch(
  entry: MenuEntry, values: EntryFormValues, memberCount: number,
): Partial<MenuEntryInput> {
  const patch: Partial<MenuEntryInput> = {};
  if (values.date !== entry.date) patch.date = values.date;
  if (values.mealType !== entry.mealType) patch.mealType = values.mealType;

  const recipeId = values.kind === 'recipe' ? values.recipeId : null;
  const title = values.title.trim() || values.recipeTitle;
  // The title the entry will have if the patch does not mention one.
  let titleAfter = entry.title;
  if (recipeId !== entry.recipeId) {
    patch.recipeId = recipeId;
    if (recipeId) titleAfter = values.recipeTitle;
  }
  if (title && title !== titleAfter) patch.title = title;

  const cookId = values.cookId || null;
  if (cookId !== entry.cookId) patch.cookId = cookId;
  const attendeeIds = values.everyone ? null : values.attendeeIds;
  if (!sameIds(attendeeIds, entry.attendeeIds)) patch.attendeeIds = attendeeIds;
  // Clearing the field means "go back to the headcount".
  const servings = values.servings.trim()
    ? Number(values.servings)
    : Math.max(1, headcount(values, memberCount));
  if (servings !== entry.servings) patch.servings = servings;
  const notes = values.notes.trim() || null;
  if (notes !== entry.notes) patch.notes = notes;
  return patch;
}

/** The menu as it will look once an entry has moved, for showing a move straight away. */
export function moveInMenu(
  menu: Menu, entryId: string, to: Pick<MenuEntry, 'date' | 'mealType'>,
): Menu {
  const entry = menu.days.flatMap((day) => day.entries).find(({ id }) => id === entryId);
  if (!entry) return menu;
  return {
    ...menu,
    days: menu.days.map((day) => {
      const entries = day.entries.filter(({ id }) => id !== entryId);
      if (day.date === to.date) entries.push({ ...entry, ...to });
      entries.sort((a, b) => MEAL_TYPES.indexOf(a.mealType) - MEAL_TYPES.indexOf(b.mealType));
      return { ...day, entries };
    }),
  };
}
