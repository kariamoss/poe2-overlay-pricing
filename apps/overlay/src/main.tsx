import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { InspectorWindowApp } from './InspectorWindowApp.js';
import './styles.css';

const isInspectorWindow =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('window') === 'inspector';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      {isInspectorWindow ? <InspectorWindowApp /> : <App />}
    </StrictMode>,
  );
}
