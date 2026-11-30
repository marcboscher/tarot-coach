import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { RULEBOOK, type RuleId } from '../rules/rulebook';
import { useDialog } from './useDialog';

/** `**bold**` spans as JSX (no HTML injection). */
function inline(text: string): ComponentChildren[] {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : part));
}

/** A paragraph that opens an example (« **Exemple :** », « **Exemples :** »): it and the list right after it sit in a box. */
const isExample = (para: string) => para.startsWith('**Exemple');

/** Rule body: blank-line separated blocks; lines starting with "- " become list items; examples are boxed. */
export function RuleBody({ body }: { body: string }) {
  type Block = { kind: 'p' | 'ul'; lines: string[] };
  const blocks: Block[] = [];
  let para: string[] = [];
  let items: string[] = [];
  const flushPara = () => {
    if (para.length) blocks.push({ kind: 'p', lines: [para.join(' ')] });
    para = [];
  };
  const flushList = () => {
    if (items.length) blocks.push({ kind: 'ul', lines: items });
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

  const node = (b: Block, key: number) =>
    b.kind === 'p' ? <p key={key}>{inline(b.lines[0])}</p> : <ul key={key}>{b.lines.map((it, i) => <li key={i}>{inline(it)}</li>)}</ul>;
  const out: ComponentChildren[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.kind === 'p' && isExample(b.lines[0])) {
      const inside = [node(b, 0)];
      if (blocks[i + 1]?.kind === 'ul') inside.push(node(blocks[++i], 1));
      out.push(
        <div key={i} class="rule__example">
          {inside}
        </div>,
      );
    } else out.push(node(b, i));
  }
  return <>{out}</>;
}

/** Where to learn the game from scratch (the rulebook is a reference, not a course). */
export const LEARN_LINKS = [
  {
    url: 'https://www.regles-du-jeu.net/regles-du-tarot/',
    title: 'Les règles du Tarot pas à pas',
    site: 'regles-du-jeu.net',
    about: 'Un guide complet pour débutants : cartes, enchères, chien, plis et calcul des points, avec des exemples.',
  },
  {
    url: 'https://fr.wikipedia.org/wiki/Tarot_fran%C3%A7ais',
    title: 'Tarot français',
    site: 'Wikipédia',
    about: 'Les règles à 4 joueurs d’après le règlement de la Fédération, en version plus condensée.',
  },
] as const;

/** The table of contents, in four groups (titles come from the rulebook). */
const GROUPS: { title: string; ids: RuleId[] }[] = [
  { title: 'Avant de jouer', ids: ['regle.cartes', 'regle.donne', 'regle.petit-sec', 'regle.encheres', 'regle.contrats', 'regle.chien', 'regle.ecart'] },
  { title: 'Les plis', ids: ['regle.fournir', 'regle.couper', 'regle.monter', 'regle.defausse', 'regle.excuse'] },
  { title: 'Annonces et primes', ids: ['regle.poignee', 'regle.chelem', 'regle.petit-au-bout'] },
  { title: 'Compter les points', ids: ['regle.points', 'regle.contrat-rempli', 'regle.score'] },
];
const titleOf = new Map(RULEBOOK.map((s) => [s.id, s.title]));

export interface RulebookProps {
  focus?: RuleId | null;
  onClose: () => void;
}

export function Rulebook({ focus, onClose }: RulebookProps) {
  const ref = useDialog<HTMLDivElement>(onClose);
  const body = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState<RuleId | null>(focus ?? null);
  /** Phones: the contents fold into a « Sommaire » button. */
  const [tocOpen, setTocOpen] = useState(false);

  useEffect(() => {
    if (focus) document.getElementById(focus)?.scrollIntoView?.({ block: 'start' });
  }, [focus]);

  // The section being read (the last one whose title has reached the top) is marked in the contents.
  useEffect(() => {
    const root = body.current;
    if (!root) return;
    const onScroll = () => {
      const top = root.getBoundingClientRect().top + 90; // below the sticky « Sommaire » bar on phones
      let at: RuleId | null = null;
      for (const el of root.querySelectorAll<HTMLElement>('.rule')) {
        if (el.getBoundingClientRect().top <= top) at = el.id as RuleId;
        else break;
      }
      setCurrent(at); // above the first rule (the intro): no current section
    };
    root.addEventListener('scroll', onScroll, { passive: true });
    return () => root.removeEventListener('scroll', onScroll);
  }, []);

  const go = (id: RuleId) => (e: Event) => {
    e.preventDefault();
    setTocOpen(false);
    setCurrent(id);
    document.getElementById(id)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  };

  return (
    <div ref={ref} tabIndex={-1} class="screen" role="dialog" aria-modal="true" aria-label="Règles du Tarot">
      <header class="screen__head">
        <h1>Règles du Tarot</h1>
        <button type="button" class="btn" onClick={onClose}>
          Retour à la table
        </button>
      </header>
      <div ref={body} class="screen__body rulebook">
        <nav class={`rulebook__toc${tocOpen ? ' rulebook__toc--open' : ''}`} aria-label="Sommaire">
          <button type="button" class="rulebook__toc-toggle" aria-expanded={tocOpen} onClick={() => setTocOpen(!tocOpen)}>
            <span>Sommaire</span>
            {current && <span class="rulebook__toc-current">{titleOf.get(current)}</span>}
            <span class="rulebook__toc-caret" aria-hidden="true">
              ▾
            </span>
          </button>
          <div class="rulebook__toc-list">
            {GROUPS.map((g) => (
              <div key={g.title} class="rulebook__toc-group">
                <p class="rulebook__toc-title">{g.title}</p>
                <ul>
                  {g.ids.map((id) => (
                    <li key={id}>
                      <a href={`#${id}`} aria-current={id === current ? 'location' : undefined} onClick={go(id)}>
                        {titleOf.get(id)}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>
        <div class="rulebook__main">
          <section class="rulebook__intro">
            <p>
              Ces règles sont un <strong>aide-mémoire</strong> : elles supposent que vous connaissez déjà le principe du Tarot. Vous découvrez le jeu ? Commencez par l’un de
              ces guides, puis revenez ici pendant vos parties.
            </p>
            <ul class="rulebook__learn">
              {LEARN_LINKS.map((l) => (
                <li key={l.url}>
                  <a href={l.url} target="_blank" rel="noopener noreferrer">
                    {l.title}
                  </a>{' '}
                  <span class="rulebook__site">({l.site})</span> — {l.about}
                </li>
              ))}
            </ul>
            <p class="rulebook__note">Ces liens ouvrent un site extérieur (connexion internet nécessaire).</p>
          </section>
          {RULEBOOK.map((s) => (
            <section key={s.id} id={s.id} class={`rule${s.id === focus ? ' rule--focus' : ''}`}>
              <h2>{s.title}</h2>
              <RuleBody body={s.body} />
              <p class="rule__source">Source : {s.source}</p>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
