import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-700.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
// Candidate pairings under review (?font=a|b|c): keep only the chosen one once the owner has decided.
import '@fontsource/eb-garamond/latin-500.css';
import '@fontsource/eb-garamond/latin-600.css';
import '@fontsource/eb-garamond/latin-700.css';
import '@fontsource/eb-garamond/latin-500-italic.css';
import '@fontsource/playfair-display/latin-700.css';
import '@fontsource/libre-baskerville/latin-400.css';
import '@fontsource/libre-baskerville/latin-700.css';
import '@fontsource/libre-baskerville/latin-400-italic.css';
import '@fontsource/im-fell-english/latin-400.css';
import './ui/theme.css';
import './ui/table.css';
import './ui/hand.css';
import './ui/panels.css';
import './ui/dialogs.css';
import './ui/coach.css';
import { render } from 'preact';
import { App } from './ui/App';
import { applyFontChoice } from './ui/fontChoice';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { registerSW } from 'virtual:pwa-register';

applyFontChoice();

render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
  document.getElementById('app')!,
);

registerSW({ immediate: true });
