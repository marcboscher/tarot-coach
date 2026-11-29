import { useEffect, useRef } from 'preact/hooks';

/** The table's common actions: icon buttons with a label, a one-line description and a keyboard shortcut. */
export const SHORTCUTS = {
  conseil: { label: 'Conseil', hint: 'Le coach vous dit quoi faire, et pourquoi.', key: 'C', aria: 'C' },
  plan: { label: 'Plan de jeu', hint: 'Le plan du coach pour cette donne.', key: 'P', aria: 'P' },
  dernier: { label: 'Dernier pli', hint: 'Revoir les cartes du dernier pli.', key: 'D', aria: 'D' },
  continuer: { label: 'Continuer', hint: 'Ramasser le pli et poursuivre.', key: 'Espace', aria: 'Space Enter' },
} as const;

export type ShortcutId = keyof typeof SHORTCUTS;

/** Shown in « Paramètres » (Escape is handled by the dialogs themselves). */
export const SHORTCUT_HELP: readonly { keys: readonly string[]; does: string }[] = [
  { keys: ['C'], does: 'Conseil' },
  { keys: ['P'], does: 'Plan de jeu' },
  { keys: ['D'], does: 'Dernier pli' },
  { keys: ['Espace', 'Entrée'], does: 'Continuer (ramasser le pli)' },
  { keys: ['Échap'], does: 'Fermer la fenêtre ouverte' },
];

const LETTERS: Record<string, ShortcutId> = { c: 'conseil', p: 'plan', d: 'dernier' };

/** True while a dialog or the menu is open: the table's shortcuts wait (Escape closes the dialog, see useDialog). */
const dialogOpen = () => !!document.querySelector('[aria-modal="true"], [role="menu"]');

/**
 * Keyboard shortcuts of the table. An action that is missing (null, undefined, false) is unavailable now: its key does nothing.
 * Nothing fires while typing in a field, with Ctrl/Alt/Cmd held, or while a dialog is open.
 * Space and Enter keep their normal meaning on a focused button, link or card.
 */
export function useShortcuts(actions: Partial<Record<ShortcutId, (() => void) | null | undefined | false>>): void {
  const latest = useRef(actions);
  latest.current = actions;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      const tag = t && t !== document.body ? (t.tagName ?? '') : '';
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(tag) || t?.isContentEditable) return;
      let id: ShortcutId | undefined;
      if (e.key === ' ' || e.key === 'Enter') {
        if (/^(BUTTON|A|SUMMARY)$/.test(tag) || (tag && t?.getAttribute?.('role') === 'button')) return;
        id = 'continuer';
      } else if (e.key.length === 1) id = LETTERS[e.key.toLowerCase()];
      const run = id && latest.current[id];
      if (!run || dialogOpen()) return;
      e.preventDefault();
      run();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
