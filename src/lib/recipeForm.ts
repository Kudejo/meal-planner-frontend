import { z } from 'zod';
import { CATEGORIES, type Category, type IngredientInput, type Recipe, type RecipeInput } from '../api/types';
import { optionalText, quantityText, requiredText, toNumber, webUrlText, wholeNumberText } from './forms';
import { parseQuantity } from './quantity';
import { splitCsv } from './text';

export const KNOWN_DIETS = [
  'vegetarian', 'vegan', 'pescatarian', 'gluten-free', 'dairy-free', 'nut-free', 'egg-free',
  'halal', 'kosher',
];

export const recipeFormSchema = z.object({
  title: requiredText(200, 'Give the recipe a title'),
  description: optionalText(2000),
  instructions: optionalText(20_000),
  servings: wholeNumberText(1, 100, 'Enter how many people it feeds'),
  prepMinutes: wholeNumberText(0, 10_000),
  cookMinutes: wholeNumberText(0, 10_000),
  dietTags: z.array(z.string()),
  otherTags: z.string().refine(
    (value) => splitCsv(value).every((tag) => tag.length <= 40), 'Keep each tag under 40 characters',
  ).refine((value) => splitCsv(value).length <= 20, 'Use at most 20 tags'),
  sourceUrl: webUrlText,
  imageUrl: webUrlText,
  ingredients: z.array(z.object({
    name: requiredText(120, 'Name this ingredient, or remove the row'),
    quantity: quantityText,
    unit: optionalText(30),
    /** Empty means the API picks one. */
    category: z.enum(['', ...CATEGORIES]),
    note: optionalText(200),
  })).min(1, 'Add at least one ingredient').max(100, 'Use at most 100 ingredients'),
});
export type RecipeFormValues = z.input<typeof recipeFormSchema>;

export const EMPTY_INGREDIENT: RecipeFormValues['ingredients'][number] = {
  name: '', quantity: '', unit: '', category: '', note: '',
};

const text = (value: string | number | null) => (value === null ? '' : String(value));

/** Tags come from `declaredDietTags`. `dietTags` is computed, so saving it back would be wrong. */
export function toFormValues(recipe?: Recipe): RecipeFormValues {
  if (!recipe) {
    return {
      title: '', description: '', instructions: '', servings: '', prepMinutes: '', cookMinutes: '',
      dietTags: [], otherTags: '', sourceUrl: '', imageUrl: '', ingredients: [{ ...EMPTY_INGREDIENT }],
    };
  }
  return {
    title: recipe.title,
    description: text(recipe.description),
    instructions: text(recipe.instructions),
    servings: text(recipe.servings),
    prepMinutes: text(recipe.prepMinutes),
    cookMinutes: text(recipe.cookMinutes),
    dietTags: recipe.declaredDietTags.filter((tag) => KNOWN_DIETS.includes(tag)),
    otherTags: recipe.declaredDietTags.filter((tag) => !KNOWN_DIETS.includes(tag)).join(', '),
    sourceUrl: text(recipe.sourceUrl),
    imageUrl: text(recipe.imageUrl),
    ingredients: recipe.ingredients.map((ingredient) => ({
      name: ingredient.name,
      quantity: text(ingredient.quantity),
      unit: text(ingredient.unit),
      category: ingredient.category,
      note: text(ingredient.note),
    })),
  };
}

function toIngredient(row: RecipeFormValues['ingredients'][number]): IngredientInput {
  return {
    name: row.name.trim(),
    quantity: parseQuantity(row.quantity) ?? null,
    unit: row.unit.trim() || null,
    ...(row.category && { category: row.category as Category }),
    note: row.note.trim() || null,
  };
}

export function toRecipeInput(values: RecipeFormValues): Required<RecipeInput> {
  return {
    title: values.title.trim(),
    description: values.description.trim() || null,
    instructions: values.instructions.trim() || null,
    servings: Number(values.servings),
    prepMinutes: toNumber(values.prepMinutes),
    cookMinutes: toNumber(values.cookMinutes),
    dietTags: [...new Set([...values.dietTags, ...splitCsv(values.otherTags)])],
    sourceUrl: values.sourceUrl.trim() || null,
    imageUrl: values.imageUrl.trim() || null,
    ingredients: values.ingredients.map(toIngredient),
  };
}

/** Only what changed. If any ingredient did, every row goes, because the API replaces the list. */
export function toRecipePatch(
  before: RecipeFormValues, after: RecipeFormValues,
): Partial<RecipeInput> {
  const old = toRecipeInput(before);
  return Object.fromEntries(
    Object.entries(toRecipeInput(after)).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(old[key as keyof RecipeInput]),
    ),
  );
}
