import { Component, type ComponentChildren } from 'preact';
import { clear } from '../app/store';

interface Props {
  children: ComponentChildren;
  /** Restarts the app after the choice (a full page reload by default). */
  onRestart?: () => void;
}

interface State {
  crashed: boolean;
}

/**
 * Last line of defence: if the app fails to draw (for example a saved game damaged or from an older shape),
 * show a plain screen instead of a blank page. "Nouvelle partie" forgets the saved game; "Réessayer" keeps it.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { crashed: false };

  static getDerivedStateFromError(): State {
    return { crashed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Tarot Coach: affichage impossible', error);
  }

  private restart = () => (this.props.onRestart ?? (() => location.reload()))();

  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <div class="modal-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="crash-title">
        <div class="modal">
          <header class="modal__head">
            <h2 id="crash-title">Un problème est survenu</h2>
          </header>
          <div class="modal__body">
            <p>La partie enregistrée ne peut pas être affichée. Vous pouvez réessayer, ou commencer une nouvelle partie.</p>
            <p>
              <button
                type="button"
                class="btn btn--primary"
                onClick={() => {
                  clear();
                  this.restart();
                }}
              >
                Nouvelle partie
              </button>{' '}
              <button type="button" class="btn" onClick={this.restart}>
                Réessayer
              </button>
            </p>
          </div>
        </div>
      </div>
    );
  }
}
