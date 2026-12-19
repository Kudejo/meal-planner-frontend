export type User = { id: string; email: string; name: string; createdAt: string };
export type NeedType = 'diet' | 'allergy' | 'dislike';
export type DietaryNeed = { id: string; type: NeedType; name: string; createdAt: string };
export type Me = User & { dietaryNeeds: DietaryNeed[] };
export type Role = 'owner' | 'member';
export type Member = { userId: string; name: string; email: string; role: Role; joinedAt: string };
export type HouseholdSummary = {
  id: string; name: string; role: Role; memberCount: number; createdAt: string; updatedAt: string;
};
export type Household = {
  id: string; name: string; createdAt: string; updatedAt: string; members: Member[];
};
export type MemberNeeds = {
  userId: string; name: string; dietaryNeeds: { type: NeedType; name: string }[];
};

export type InviteStatus = 'valid' | 'revoked' | 'expired' | 'used_up';
export type Invite = {
  id: string; householdId: string; code: string; url: string; createdBy: string | null;
  email: string | null; maxUses: number; uses: number; expiresAt: string; revokedAt: string | null;
  createdAt: string; status: InviteStatus;
};
export type InvitePreview = {
  householdName: string; inviterName: string | null; memberCount: number; expiresAt: string;
  valid: boolean; status: InviteStatus; emailLocked: boolean;
};

/** In aisle order. */
export const CATEGORIES = [
  'produce', 'meat & fish', 'dairy & eggs', 'bakery', 'pantry', 'spices & condiments',
  'frozen', 'drinks', 'household', 'other',
] as const;
export type Category = (typeof CATEGORIES)[number];

export type Ingredient = {
  id: string; name: string; quantity: number | null; unit: string | null; category: Category;
  note: string | null;
};
export type DietIssue = {
  severity: 'conflict' | 'warning'; userId: string; userName: string; type: NeedType; need: string;
  ingredients: string[]; message: string;
};
export type Compatibility = { compatible: boolean; issues: DietIssue[] };
export type Recipe = {
  id: string; householdId: string; title: string; description: string | null;
  instructions: string | null; servings: number; prepMinutes: number | null;
  cookMinutes: number | null; totalMinutes: number | null; declaredDietTags: string[];
  dietTags: string[]; sourceUrl: string | null; imageUrl: string | null; externalId: string | null;
  createdBy: string | null; createdAt: string; updatedAt: string; ingredients: Ingredient[];
  /** Only present in searches that used `compatibleFor`. */
  compatibility?: Compatibility;
};
export type IngredientInput = {
  name: string; quantity?: number | null; unit?: string | null; category?: Category;
  note?: string | null;
};
export type RecipeInput = {
  title: string; servings: number; ingredients: IngredientInput[]; description?: string | null;
  instructions?: string | null; prepMinutes?: number | null; cookMinutes?: number | null;
  dietTags?: string[]; sourceUrl?: string | null; imageUrl?: string | null;
};
export type RecipePage = { recipes: Recipe[]; total: number; limit: number; offset: number };
export type ExternalRecipe = {
  externalId: string; title: string; category: string | null; area: string | null;
  imageUrl: string | null;
};

export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type MealType = (typeof MEAL_TYPES)[number];
export type Person = { userId: string; name: string };
export type MenuEntry = {
  id: string; date: string; mealType: MealType; title: string; servings: number;
  notes: string | null; recipeId: string | null;
  recipe: Pick<Recipe, 'id' | 'title' | 'servings' | 'totalMinutes' | 'dietTags' | 'imageUrl'> | null;
  cookId: string | null; cook: Person | null;
  /** Null means everyone. It can be empty if the only people selected have left. */
  attendeeIds: string[] | null;
  attendees: Person[]; dietaryIssues: DietIssue[]; createdAt: string; updatedAt: string;
};
export type Menu = {
  weekStart: string; weekEnd: string; days: { date: string; entries: MenuEntry[] }[];
};
export type MenuEntryInput = {
  date: string; mealType: MealType; recipeId?: string | null; title?: string; servings?: number;
  cookId?: string | null; attendeeIds?: string[] | null; notes?: string | null;
};

export type ShoppingItem = {
  id: string; listId: string; name: string; quantity: number | null; unit: string | null;
  category: Category; checked: boolean; checkedBy: string | null; assignedTo: string | null;
  notes: string | null; source: 'generated' | 'manual'; edited: boolean; recipeIds: string[];
  createdAt: string; updatedAt: string;
};
export type ShoppingItemInput = {
  name: string; quantity?: number | null; unit?: string | null; category?: Category;
  assignedTo?: string | null; notes?: string | null;
};
export type ShoppingListSummary = {
  id: string; householdId: string; name: string; weekStart: string | null; itemCount: number;
  checkedCount: number; createdAt: string; updatedAt: string;
};
export type ShoppingList = ShoppingListSummary & {
  categories: { category: Category; items: ShoppingItem[] }[];
};
export type GenerateSummary = { added: number; updated: number; removed: number; keptEdited: number };
