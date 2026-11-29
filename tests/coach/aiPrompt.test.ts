import { afterEach, describe, expect, it } from 'vitest';
import { humanAct, isHumanTurn, nextDeal, stepComputer } from '../../src/app/controller';
import { type Match, newMatch } from '../../src/app/match';
import { advise } from '../../src/coach/advise';
import { aiPrompt } from '../../src/coach/aiPrompt';
import { cardName } from '../../src/engine/cards';
import { type GameState, poigneePending } from '../../src/engine/game';
import { legalPlays } from '../../src/engine/legality';
import { DEFAULT_NAMES, setSeatNames } from '../../src/engine/seats';
import { infoSet } from '../../src/knowledge/infoset';
import { decide } from '../../src/strategy/decide';
import { handPlan } from '../../src/strategy/plans';

afterEach(() => setSeatNames([...DEFAULT_NAMES]));

const step = (m: Match): Match =>
  m.current.phase === 'redeal' ? nextDeal(m) : isHumanTurn(m) ? humanAct(m, decide(infoSet(m.current, 0)).action) : stepComputer(m);

/** First state, over a few matches, where the human is to act and `want` holds. */
function find(want: (s: GameState) => boolean): GameState {
  for (let seed = 1; seed < 200; seed++) {
    let m = newMatch(seed, 3);
    for (let guard = 0; guard < 400 && m.current.phase !== 'done'; guard++) {
      if (isHumanTurn(m) && want(m.current)) return m.current;
      m = step(m);
    }
  }
  throw new Error('state not found');
}

const prompt = (s: GameState) => aiPrompt(infoSet(s, 0), advise(infoSet(s, 0)), handPlan(infoSet(s, 0)));

describe('aiPrompt', () => {
  it('mid-play: the game, the contract, the tricks, the hand, the legal cards, the advice and the request', () => {
    const s = find((x) => x.phase === 'play' && !poigneePending(x, 0) && x.tricks.length >= 3);
    const text = prompt(s);
    expect(text).toMatch(/^Bonjour ! Je joue au tarot à 4 joueurs \(règles officielles de la Fédération Française de Tarot\)/);
    expect(text).toContain('## Le contrat');
    expect(text).toMatch(/Pli 1 \(entame : .*\) → .* Remporté par /);
    expect(text).toContain(`## Ma main (${s.hands[0].length} cartes)`);
    const trick = s.tricks[s.tricks.length - 1].cards;
    for (const c of legalPlays(s.hands[0], trick).legal) expect(text).toContain(cardName(c));
    expect(text).toContain("C'est à moi de jouer une carte.");
    expect(text).toMatch(/Recommandation : Jouer (le |la |l')/);
    expect(text).toContain('## Ce que je te demande');
    expect(text).toContain('Réponds en français');
  });

  it("never depends on the other players' hidden cards", () => {
    const s = find((x) => x.phase === 'play' && !poigneePending(x, 0) && x.tricks.length >= 2);
    // Shuffle the unseen cards among the other three hands: the prompt must not change.
    const others = [1, 2, 3].map((i) => s.hands[i]);
    const rotated: GameState = { ...s, hands: [s.hands[0], others[1], others[2], others[0]] };
    const advice = advise(infoSet(s, 0));
    expect(aiPrompt(infoSet(rotated, 0), advice)).toBe(aiPrompt(infoSet(s, 0), advice));
  });

  it('describes seats by position, never by the names given in the settings', () => {
    setSeatNames(['Camille', 'Zoé', 'Bertrand', 'Hugo']);
    // Late enough that some player is known to be void (the coach's tracking names them).
    const s = find((x) => x.phase === 'play' && x.tricks.length >= 8);
    const text = prompt(s);
    expect(text).toMatch(/n'a plus /);
    for (const n of ['Camille', 'Zoé', 'Bertrand', 'Hugo']) expect(text).not.toContain(n);
    expect(text).toMatch(/Joueur de droite|Joueur d'en face|Joueur de gauche/);
  });

  it('at the auction: the bids so far and the bids open to the player, no tricks', () => {
    const s = find((x) => x.phase === 'bidding');
    const text = prompt(s);
    expect(text).toContain("C'est à moi d'enchérir. Annonces possibles : Passe");
    expect(text).toContain('## Les enchères');
    expect(text).not.toContain('## Les plis joués');
    expect(text).toContain('Aucun contrat pour le moment');
  });

  it("at the écart: the chien, the 24-card hand and the écart's rules", () => {
    const s = find((x) => x.phase === 'ecart' && x.taker === 0);
    const text = prompt(s);
    expect(text).toContain("C'est moi le preneur");
    expect(text).toContain(`Le chien, montré à tous : `);
    for (const c of s.chien) expect(text).toContain(cardName(c));
    expect(text).toContain('## Ma main (24 cartes)');
    expect(text).toContain('je dois maintenant écarter 6 cartes');
    expect(text).toMatch(/Recommandation : Écarter : /);
  });
});
