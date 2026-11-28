# Tarot Coach — Design

Date: 2026-11-28 · Status: draft for approval

## Intent

A French Tarot (78-card *tarot nouveau*, 4 players, FFT rules) game for a player to **practice and improve their strategy** by playing solo on an iPad against computer players. The player already knows the core rules. The value is the **coach**: it watches the game (only what the player can legitimately know) and explains, on request, what to do and *why*. It must also be fully testable in a desktop browser.

## Goals

1. Full 4-player FFT game: deal, bidding, chien/écart, poignée, play, Petit au bout, chelem, scoring, running scores across deals.
2. **Illegal moves are impossible.** Unplayable cards are dimmed; tapping one explains in French why it can't be played ("Vous devez fournir à Cœur", "Vous devez monter sur le 14", ...). Same for an illegal écart card.
3. **Hand plan on first sight of the hand:** a short coach panel with the hand's strength, a recommended bid, and the general approach for this deal (e.g. "Main de défense: gardez le Petit protégé, cherchez vos coupes à Pique").
4. **Coach on request** ("Conseil" button) at every decision: bid, écart, poignée announcement, each card played. It gives a recommended action, the 1–3 main reasons, and what it's tracking (trumps remaining, kings fallen, who's void where).
5. Strong-enough computer players that play *the way the coach teaches*: they use the same rule base.
6. Works fully offline on iPad Safari after first load; installable to the home screen. Testable in any desktop browser.
7. **Built-in rulebook.** The complete FFT 4-player rules are stored in the app as structured sections with stable IDs (e.g. `regle.fournir`, `regle.monter`, `regle.excuse`, `regle.ecart`, `regle.poignee`, `regle.petit-au-bout`, `regle.score`). Any explanation that rests on a rule (illegal-card message, écart restriction, scoring line, coach reason) includes a "Voir la règle" link that opens that section in place. A "Règles" screen lets the player browse the whole rulebook. The text is written in our own words, not copied from the FFT rulebook (copyright), with the FFT as the cited source.
8. **Classic look.** The cards are the classic *Tarot Nouveau* of B.-P. Grimaud (1898): real scans from the BnF (Gallica), published on Wikimedia Commons, all 78 cards plus the back, all public domain. The table is the "Belle Époque" environment: green felt, wooden rail with a gilt line, soft vignette lighting, ivory-and-gold UI elements, serif typography. Smooth card animations (deal, play, trick collection).
9. **Bidding guide when the hand is shown (optional, toggleable).** Next to the hand plan, a panel lists every bid (Passe, Prise, Garde, Garde Sans, Garde Contre) with:
   - its multiplier (×1, ×2, ×4, ×6) and what happens to the chien (revealed and used / kept unseen for the taker / given to the defence),
   - what changes compared with the bid below (risk, reward, why players choose it),
   - the stake for this hand: points won or lost per defender at the minimum (25 × multiplier), plus the bonuses it multiplies (Petit au bout),
   - the hand's evaluation score versus that bid's typical threshold, and a verdict (recommandé / limite / déconseillé) with the reasons.
   It links to `regle.contrats` and `regle.score`. A setting turns it off for players who want to decide without help.

## Non-goals

- Multiplayer, accounts, online anything. No server, no LLM calls.
- 3- and 5-player variants (could come later; engine shouldn't preclude them).
- Champion-level AI. The bar is "a solid club player who explains itself".

## Anti-goals (would be a failure even if it works)

- The coach **cheats**: it must never use hidden information (other hands, the chien before it is revealed). Advice that relies on peeking teaches nothing.
- Advice without reasons, or generic reasons that don't reference the player's actual cards/situation.
- Computer players that play differently from what the coach recommends (contradictory teaching).
- Beauty at the expense of legibility: card rank/suit must stay readable at a glance on an iPad in a fanned hand. The 1898 court cards and some pips have no corner index, so the app overlays a small discreet index (e.g. "R♥", "21") in the visible corner; it can be turned off in settings.
- Awkward on iPad: tiny tap targets, needs a keyboard, breaks in portrait, loses the game when Safari reloads.

## Constraints

- Offline-only at runtime. Hosted on GitHub Pages under a personal GitHub account (public repo, required for free Pages).
- Runs in iPad Safari (touch, landscape + portrait) and desktop browsers.
- UI and coach text in **French**, using standard Tarot vocabulary (preneur, chien, écart, garde, poignée, Petit au bout, Excuse...).

## Approaches considered

**Engine for coach and AI:**
- **A. Expert rule base (chosen).** Hand-written heuristics sourced from FFT rules and published strategy (see `docs/research/strategy-knowledge-base.md`). Each heuristic produces a score *and* a human explanation, so advice is naturally explainable and the AI plays the same doctrine. Weakness: quality bounded by the rules encoded. Requirement: make the collection solid and research-backed.
- B. Monte Carlo simulation. Stronger raw play, but explanations are just win percentages. Rejected: doesn't teach.
- C. A + simulation check. Deferred; can be added later if advice feels weak.

**Delivery:**
- **Static PWA on GitHub Pages (chosen).** Open once, Add to Home Screen, then offline.
- claude.ai artifact: rejected, needs login/connectivity.
- Side-loading an HTML file onto an iPad: rejected, unreliable.

## Design

### Game flow (per deal)
1. Deal 18 cards each + 6-card chien (3 by 3, chien cards dealt singly per FFT). Dealer rotates. Petit sec → redeal option offered.
2. **Hand plan** panel appears (dismissable, re-openable).
3. Bidding in turn order: Passe / Prise / Garde / Garde Sans / Garde Contre; each bid must exceed the previous. All pass → redeal.
4. If Prise/Garde: chien revealed to all; taker builds écart of 6 under FFT constraints (no kings, no oudlers, trumps only if forced and shown). Coach can suggest an écart.
5. Poignée declared at the player's first card play; optional chelem announce by the taker before the first trick.
6. 18 tricks with full legality enforcement (follow suit, trump if void, overtrump if possible, Excuse anytime).
7. Deal summary: contract, oudlers, points made vs needed, Petit au bout, poignée, chelem, score per player, and the écart/chien shown.
8. Running score table across deals; game state persisted to localStorage so a Safari reload resumes mid-deal.

### Coach
- Sees exactly the human's information set: their hand, the chien if revealed, their own écart, every card played and by whom, bids, announced poignées.
- Maintains derived knowledge: trumps remaining outside their hand, which kings/oudlers have fallen, inferred voids (player didn't follow suit or didn't trump), rough count of points captured by each side.
- Output per request: **recommended action**, **why** (top contributing heuristics phrased for their situation), **what I'm tracking** (counts), and, when relevant, the runner-up option and why it's worse.
- Triggers: hand plan (auto at deal), and the Conseil button at bid / écart / poignée / each card.

### Heuristic engine
- A registry of rules. Each rule: `id`, `role` (taker / defender / any), `phase` (bid / écart / lead / follow / endgame), `applies(state)`, `score(option, state)`, `explain(option, state) → French sentence`, and a source reference.
- A decision = evaluate all legal options, sum rule scores, pick the max. Explanations = the highest-weight contributing rules for the chosen option.
- Bidding uses a published point-count system plus qualitative overrides.
- Computer players call the same engine with their own information set (no cheating for them either). A small randomness on near-ties keeps them from being robotic.

### Architecture (modules)
- `engine/`: cards, deck, deal, legality (returns allowed cards plus a reason per forbidden card), trick resolution, scoring. Pure, no UI.
- `rules/`: the rulebook content (French, sectioned, stable IDs) plus a lookup used by engine messages and coach reasons.
- `knowledge/`: information-set tracking (what a given seat knows).
- `strategy/`: heuristic registry, bidding evaluator, écart builder, card-play scorer.
- `coach/`: formats strategy output into hand-plan / advice panels.
- `ui/`: rulebook screen and inline rule popovers, bidding guide panel, table view, hand, trick area, bidding/écart dialogs, coach panel, score sheet.
- `app/`: state machine, persistence, PWA service worker.

### Tech (builder's call, recorded)
TypeScript + Vite, minimal or no UI framework, `vite-plugin-pwa` for offline, Vitest for tests. A GitHub Actions workflow builds and deploys to Pages.

### Testing
- Unit tests for legality (every follow/trump/overtrump/Excuse case), écart constraints, and scoring (worked examples from FFT rules).
- A test that every rule ID referenced by the engine, scoring or coach exists in the rulebook.
- Unit tests for key heuristics (given hand → expected bid / card + explanation present).
- Headless simulation: thousands of AI-only deals must finish with no illegal move, no crash, and points always totaling 91.
- Manual check in desktop Chrome/Safari at iPad viewport sizes (both orientations) before publishing.

## Rule decisions (FFT defaults, builder's calls; override if wanted)
Source for all rules: `docs/research/strategy-knowledge-base.md` §1 (FFT rulebook, 1 July 2012), §8 for the open points.
- Prise is allowed. Multipliers ×1 / ×2 / ×4 / ×6 (Garde Contre ×6).
- Petit sec (Petit as the only trump, no Excuse): the deal is cancelled and redealt.
- Poignée with 11, 12, 14 or 16 trumps: the player picks which trumps to show; the engine pre-selects (lowest trumps, keeping the Excuse hidden unless needed) and the coach explains. Computer players declare a poignée when the strategy rules say to.
- The Excuse played to the last trick goes to the trick's winner, except in a chelem. In a chelem, the Petit on the second-to-last trick counts as au bout.
- Trump discards in the écart only when forced (fewer than 6 discardable cards), and they're shown.
- Defence signalling: computer players and the coach use the FFT-recommended signalling system (§4.4). Where sources disagree (§4.8), the coach mentions the alternative as such rather than presenting it as a rule.

## Strategy content
- The heuristic registry is built from `docs/research/strategy-knowledge-base.md`: 124 tagged heuristics (role, phase, IF/THEN/WHY, source) plus 18 common mistakes and 19 game-plan templates. Each registry rule keeps the knowledge-base reference so its source is traceable.
- Bidding uses the le-tarot.fr point scale from §2.1 (thresholds roughly 40 Prise / 56 Garde / 71 Garde Sans / 81 Garde Contre), with the qualitative overrides from §2.2.
- Rules marked `[OWN]` or `[DISPUTED]` in the knowledge base are encoded with lower weight, and the coach never presents them as certainties.

## Card art pipeline
- Source: Wikimedia Commons files `Tarot nouveau - Grimaud - 1898 - <Suit> - <Rank>.jpg` (79 files, ~39 MB originals, ~1490×2650 px, all tagged Public domain, original source BnF Gallica ark:/12148/btv1b10510159t).
- A one-off script downloads them, crops to the card edge, normalizes color/whiteness so the scans match, rounds corners, and exports WebP at about 2× display size (~500 px wide). Target total under 6 MB so the offline install stays light.
- Credits (BnF/Gallica via Wikimedia Commons, public domain) shown in an "À propos" screen and in the repo README.
- Modern Grimaud/France Cartes printings are not used (copyrighted).

## Coaching beyond the Conseil button (builder's calls; reviewer asked)
- **End-of-deal review:** after each deal, a short list of the player's decisions that differed from the coach's recommendation, with the reason and the cost when measurable (e.g. "le Petit est tombé"). Every human decision and the coach's recommendation at that moment are recorded, so this is cheap to build in from the start.
- **Undo:** take back the last decision (bid, écart, card) to try the recommended option. Game-state snapshots per decision. Undone decisions are marked in the review.
- **Explain computer moves:** tap a card just played by a computer player to see the main reason, phrased using only public information (no hidden-hand leaks).
- **Live mistake flag:** off by default; a setting shows a discreet note right after a play that went against the advice.

## Validation of advice (builder's call)
- A benchmark of reference situations taken from the knowledge base (hand → expected bid, situation → expected card/reason). The engine must pass it.
- Headless simulation for legality/consistency and weight tuning.
- The owner play-tests and reports advice that looks wrong; a "Signaler ce conseil" button logs the full situation (copyable text) to make that easy.

## Delivery stages (builder's call)
1. Playable core: engine, legality with explanations, rulebook, computer players, classic cards, offline install, published to GitHub Pages.
2. Full coach: hand plan, bidding guide, Conseil at every decision, end-of-deal review, undo, explain computer moves.
3. Polish: animations, tuning against the benchmark, remaining heuristics.
Each stage is published so it can be tested on the iPad as it lands.

## Left to the builder
Visual styling, animation, exact heuristic weights (to be tuned via simulation), card rendering details, and the folder/file layout within the modules above.
