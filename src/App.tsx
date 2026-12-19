import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { session } from './lib/session';

export function App({
  router, client,
}: { router: ReturnType<typeof createBrowserRouter>; client: QueryClient }) {
  useEffect(() => {
    let token = session.getToken();
    return session.subscribe(() => {
      if (session.getToken() === token) return;
      token = session.getToken();
      // Nothing one person loaded may be shown to the next.
      client.clear();
    });
  }, [client]);

  return (
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
