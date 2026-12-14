import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// UX4G Design System 3.x: official npm package (preferred over CDN for production).
import 'ux4g-web-components/styles.css';
import 'ux4g-web-components/design-system';
import './theme.css';
import './app.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
