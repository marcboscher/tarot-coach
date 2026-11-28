import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { RULEBOOK, type RuleId } from '../rules/rulebook';
import { useDialog } from './useDialog';

/** `**bold**` spans as JSX (no HTML injection). */
function inline(text: string): ComponentChildren[] {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : part));
}

/** Rule body: blank-line separated blocks; lines starting with "- " become list items. */
export function RuleBody({ body }: { body: string }) {
  const out: ComponentChildren[] = [];
  let para: string[] = [];
  let items: string[] = [];
  const flushPara = () => {
    if (para.length) out.push(<p key={out.length}>{inline(para.join(' '))}</p>);
    para = [];
  };
  const flushList = () => {
    if (items.length) out.push(<ul key={out.length}>{items.map((it, i) => <li key={i}>{inline(it)}</li>)}</ul>);
    items = [];
  };
  for (const line of body.split('\n')) {
    const t = line.trim();
    if (t.startsWith('- ')) {
      flushPara();
      items.push(t.slice(2));
    } else {
      flushList();
      if (t) para.push(t);
      else flushPara();
    }
  }
  flushPara();
  flushList();
  return <>{out}</>;
}

export interface RulebookProps {
  focus?: RuleId | null;
  onClose: () => void;
}

export function Rulebook({ focus, onClose }: RulebookProps) {
  const ref = useDialog<HTMLDivElement>(onClose);
  useEffect(() => {
    if (focus) document.getElementById(focus)?.scrollIntoView?.({ block: 'start' });
  }, [focus]);

  return (
    <div ref={ref} tabIndex={-1} class="screen" role="dialog" aria-modal="true" aria-label="Règles du Tarot">
      <header class="screen__head">
        <h1>Règles du Tarot</h1>
        <button type="button" class="btn" onClick={onClose}>
          Retour à la table
        </button>
      </header>
      <div class="screen__body rulebook">
        <nav class="rulebook__toc" aria-label="Sommaire">
          {RULEBOOK.map((s) => (
            <a key={s.id} href={`#${s.id}`} onClick={(e) => {
              e.preventDefault();
              document.getElementById(s.id)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
            }}>
              {s.title}
            </a>
          ))}
        </nav>
        {RULEBOOK.map((s) => (
          <section key={s.id} id={s.id} class={`rule${s.id === focus ? ' rule--focus' : ''}`}>
            <h2>{s.title}</h2>
            <RuleBody body={s.body} />
            <p class="rule__source">Source : {s.source}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
