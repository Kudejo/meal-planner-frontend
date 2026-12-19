import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { createQueryClient } from './api/queries';
import { App } from './App';
import './index.css';
import { routes } from './routes';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App router={createBrowserRouter(routes)} client={createQueryClient()} />
  </StrictMode>,
);
