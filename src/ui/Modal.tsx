import type { ComponentChildren } from 'preact';

export interface ModalProps {
  title: string;
  onClose?: () => void;
  children: ComponentChildren;
  actions?: ComponentChildren;
  wide?: boolean;
}

/** Ivory-and-gold dialog card over a dimmed table. */
export function Modal({ title, onClose, children, actions, wide }: ModalProps) {
  return (
    <div class="modal-backdrop" onClick={onClose}>
      <div class={`modal${wide ? ' modal--wide' : ''}`} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header class="modal__head">
          <h2>{title}</h2>
          {onClose && (
            <button type="button" class="btn btn--quiet btn--icon" aria-label="Fermer" onClick={onClose}>
              ✕
            </button>
          )}
        </header>
        <div class="modal__body">{children}</div>
        {actions && <footer class="modal__actions">{actions}</footer>}
      </div>
    </div>
  );
}
