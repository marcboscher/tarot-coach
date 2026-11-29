// Typography: Playfair Display (titles) and EB Garamond (text), bundled (OFL).
import '@fontsource/eb-garamond/latin-500.css';
import '@fontsource/eb-garamond/latin-600.css';
import '@fontsource/eb-garamond/latin-700.css';
import '@fontsource/eb-garamond/latin-500-italic.css';
import '@fontsource/playfair-display/latin-700.css';
import './ui/theme.css';
import './ui/table.css';
import './ui/hand.css';
import './ui/panels.css';
import './ui/dialogs.css';
import './ui/coach.css';
import { render } from 'preact';
import { App } from './ui/App';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { registerSW } from 'virtual:pwa-register';


render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
  document.getElementById('app')!,
);

registerSW({ immediate: true });
