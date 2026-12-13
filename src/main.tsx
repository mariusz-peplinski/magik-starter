import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// The three Magik imports, once, in this order: styles, behaviours, then components where used.
import 'magik-design-system/dist/magik.css';
import 'magik-design-system';
import './app.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
