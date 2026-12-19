import type { RouteObject } from 'react-router';
import { AppShell, HomeRedirect, HouseholdLayout, NotFound, RequireAuth, Root, RouteCrash } from './components/layout';
import { HouseholdsPage } from './pages/HouseholdsPage';
import { ImportPage } from './pages/ImportPage';
import { JoinPage } from './pages/JoinPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { MenuPage } from './pages/MenuPage';
import { ProfilePage } from './pages/ProfilePage';
import { EditRecipePage, NewRecipePage } from './pages/RecipeFormPage';
import { RecipePage } from './pages/RecipePage';
import { RecipesPage } from './pages/RecipesPage';
import { SettingsPage } from './pages/SettingsPage';
import { ShoppingListPage } from './pages/ShoppingListPage';
import { ShoppingListsPage } from './pages/ShoppingListsPage';

export const routes: RouteObject[] = [
  {
    element: <Root />,
    errorElement: <RouteCrash />,
    children: [
      { path: 'login', element: <LoginPage /> },
      { path: 'register', element: <RegisterPage /> },
      { path: 'join/:code', element: <JoinPage /> },
      {
        element: <RequireAuth />,
        children: [
          { index: true, element: <HomeRedirect /> },
          {
            element: <AppShell />,
            children: [
              { path: 'households', element: <HouseholdsPage /> },
              { path: 'profile', element: <ProfilePage /> },
              {
                path: 'h/:householdId',
                element: <HouseholdLayout />,
                children: [
                  { index: true, element: <HomeRedirect /> },
                  { path: 'menu', element: <MenuPage /> },
                  { path: 'recipes', element: <RecipesPage /> },
                  { path: 'recipes/new', element: <NewRecipePage /> },
                  { path: 'recipes/import', element: <ImportPage /> },
                  { path: 'recipes/:recipeId', element: <RecipePage /> },
                  { path: 'recipes/:recipeId/edit', element: <EditRecipePage /> },
                  { path: 'shopping', element: <ShoppingListsPage /> },
                  { path: 'shopping/:listId', element: <ShoppingListPage /> },
                  { path: 'settings', element: <SettingsPage /> },
                ],
              },
            ],
          },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
];
