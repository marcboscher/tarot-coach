import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-700.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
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
