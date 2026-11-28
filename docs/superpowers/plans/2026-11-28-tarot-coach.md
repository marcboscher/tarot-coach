# Tarot Coach Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An offline iPad-friendly web game of French Tarot (4 players, FFT rules) where one human plays against three computer players, with a coach that explains strategy using only the human's information.

**Architecture:** A pure TypeScript engine (cards, legality with reasons, scoring, game reducer) underneath a strategy layer (information sets, hand evaluation, a registry of explainable heuristics sourced from the knowledge base). The computer players and the coach both call the same `decide()`; the coach formats its reasons. A Preact UI renders the classic 1898 Grimaud cards on a Belle Époque table, persists to localStorage, and ships as a PWA on GitHub Pages.

**Tech Stack:** TypeScript 5, Vite 6, Preact 10 (`@preact/preset-vite`), Vitest 3, `vite-plugin-pwa`, `sharp` (dev only, card image pipeline), GitHub Actions → GitHub Pages.

**Spec:** `docs/design.md`. Strategy and rule source: `docs/research/strategy-knowledge-base.md` (cited below as KB §n or by heuristic ID such as `DEF-27`).

## Global Constraints

- No network calls at runtime. No server, no LLM. Everything in the built bundle; service worker precaches all assets, including all 79 card images.
- All user-facing text in French with standard Tarot vocabulary (preneur, chien, écart, garde, poignée, Petit au bout, Excuse, atout, fournir, couper, monter, pisser, défausse).
- Rulebook text written in our own words, citing "Règlement officiel FFT (1er juillet 2012)" as source; never pasted from the FFT PDF.
- The coach and the computer players only read an `InfoSet` (Task 10), never `GameState.hands` of other seats or an unrevealed chien.
- Rules: Prise ×1, Garde ×2, Garde Sans ×4, Garde Contre ×6. Petit sec → deal cancelled and redealt. Excuse on the last trick goes to the trick winner except during a chelem. Trump discards only when forced, and shown.
- Card art: 1898 Grimaud scans only (public domain, BnF Gallica via Wikimedia Commons). Credit in "À propos" and README.
- Repo: `github.com/marcboscher/tarot-coach`, public. Commits use the GitHub no-reply email already set in local git config. No personal context (who the app is for) in code, docs, commits or the README.
- Target: iPad Safari (landscape and portrait) and desktop Chrome/Safari. Tap targets ≥ 44 px.
- Seats: `0` = human (bottom of screen). Play order passes to the right: next seat is `(s + 1) % 4`; on screen 1 = right, 2 = top, 3 = left. The player on the dealer's right, `(dealer + 1) % 4`, bids first and leads first.

## Review Focus

1. **Coach leaking hidden information.** Swapping the unplayed cards of two opponents must not change any coach output or computer decision of another seat. → test in Task 15 and Task 20.
2. **Safari reload mid-deal.** Killing the page at any moment (mid-trick, during écart, while a computer is "thinking") and reopening must restore the exact position and continue. → test in Task 17.
3. **Excuse edge cases.** Excuse led (next card sets the suit), Excuse as the only card so far, Excuse on the last trick, Excuse when its side has no trick yet (deferred half-point exchange). → tests in Tasks 4, 6 and 8.
4. **Forced trump discards.** A 24-card taker hand with fewer than 6 cards that are not kings, trumps or the Excuse must allow exactly the required number of non-oudler trumps and flag them as shown. → test in Task 5.
5. **Undo across computer moves.** Undo must return to the human's last decision point (bid, écart, or card), rewinding any computer plays made since, not just the last computer card. → test in Task 17.

---

## File Structure

```
index.html, vite.config.ts, tsconfig.json, package.json, README.md
.github/workflows/deploy.yml
scripts/fetch-cards.mjs          # exists: downloads scans to art-src/ (gitignored)
scripts/build-cards.mjs          # crops/normalizes scans → public/cards/*.webp (committed)
public/cards/<CardId>.webp, back.webp, public/icons/*
src/engine/cards.ts   rng.ts   deal.ts   legality.ts   ecart.ts   trick.ts   poignee.ts   scoring.ts   game.ts
src/rules/rulebook.ts            # sections + RuleId union
src/knowledge/infoset.ts   inference.ts
src/strategy/types.ts   handEval.ts   bidding.ts   ecartAdvice.ts   announce.ts   play.ts   decide.ts   plans.ts
src/strategy/heuristics/taker.ts   defense.ts   general.ts   index.ts
src/coach/coach.ts   review.ts   phrases.ts
src/app/match.ts   store.ts   settings.ts   controller.ts
src/ui/App.tsx  Table.tsx  Hand.tsx  CardView.tsx  TrickArea.tsx  BidPanel.tsx  EcartPanel.tsx
src/ui/AnnouncePanel.tsx  CoachPanel.tsx  BidGuide.tsx  RulePopover.tsx  Rulebook.tsx
src/ui/DealSummary.tsx  ScoreSheet.tsx  Review.tsx  Settings.tsx  About.tsx  theme.css
tests/** mirrors src/** ; tests/sim/selfplay.test.ts ; tests/benchmark/*.test.ts
```

---

## STAGE 1: Playable core

### Task 1: Project scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/ui/App.tsx`, `tests/smoke.test.ts`

**Interfaces:**
- Produces: `npm test` (vitest run), `npm run dev`, `npm run build` (outputs `dist/`), Vite `base: '/tarot-coach/'`.

- [ ] **Step 1:** `npm init -y`; install `preact`; dev: `vite @preact/preset-vite typescript vitest vite-plugin-pwa sharp @types/node`. Scripts: `dev`, `build` (`tsc --noEmit && vite build`), `test` (`vitest run`), `cards` (`node scripts/build-cards.mjs`).
- [ ] **Step 2:** Write `tests/smoke.test.ts`: `expect(1 + 1).toBe(2)`; run `npm test` → PASS.
- [ ] **Step 3:** `App.tsx` renders `<h1>Tarot</h1>`; `npm run build` → exit 0, `dist/index.html` exists.
- [ ] **Step 4:** Commit `chore: scaffold vite + preact + vitest`.

### Task 2: Cards, RNG, deal

**Files:**
- Create: `src/engine/cards.ts`, `src/engine/rng.ts`, `src/engine/deal.ts`
- Test: `tests/engine/cards.test.ts`, `tests/engine/deal.test.ts`

**Interfaces:**
- Produces:
  - `type Suit = 'S'|'H'|'D'|'C'` (Pique, Cœur, Carreau, Trèfle)
  - `type CardId = string`. Formats: suit card `${Suit}${rank 2-digit}` with rank 1–14 (11 Valet, 12 Cavalier, 13 Dame, 14 Roi), e.g. `'H14'`; trump `T01`–`T21`; Excuse `'EX'`.
  - `ALL_CARDS: readonly CardId[]` (78), `suitOf(c): Suit|'T'|'E'`, `rankOf(c): number` (Excuse → 0), `points(c): number`, `isOudler(c)`, `isTrump(c)` (false for EX), `isKing(c)`, `cardName(c): string`, `sortHand(cards): CardId[]` (trumps descending, then suits S, H, C, D alternating colors, each descending, Excuse first).
  - `makeRng(seed: number): () => number` (mulberry32), `shuffle<T>(arr, rng): T[]`.
  - `deal(rng, dealer: number): { hands: CardId[][]; chien: CardId[] }` (18 each, chien 6).
  - `isPetitSec(hand): boolean` (holds T01, no other trump, no Excuse).

- [ ] **Step 1: Write failing tests**
  - `ALL_CARDS.length === 78`, unique; total `points` sum `=== 91`.
  - `points`: oudlers (T01, T21, EX) and kings 4.5, Dame 3.5, Cavalier 2.5, Valet 1.5, every other card 0.5.
  - `cardName('H14') === 'Roi de Cœur'`, `'S12'` → `'Cavalier de Pique'`, `'D07'` → `'7 de Carreau'`, `'T01'` → `'Petit'`, `'T21'` → `'21 d\'atout'`, `'T14'` → `'14 d\'atout'`, `'EX'` → `'Excuse'`, `'C01'` → `'As de Trèfle'`.
  - `deal(makeRng(1), 0)`: 4×18 + 6 = 78 distinct cards; same seed → same deal.
  - `isPetitSec(['T01','H02',...])` true; with `'EX'` added → false; with `'T05'` → false.
- [ ] **Step 2:** Run `npx vitest run tests/engine` → FAIL (modules missing).
- [ ] **Step 3:** Implement the three modules.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(engine): cards, rng, deal`.

### Task 3: Rulebook content

**Files:**
- Create: `src/rules/rulebook.ts`
- Test: `tests/rules/rulebook.test.ts`

**Interfaces:**
- Produces:
  - `type RuleId = 'regle.cartes'|'regle.donne'|'regle.petit-sec'|'regle.encheres'|'regle.contrats'|'regle.chien'|'regle.ecart'|'regle.fournir'|'regle.couper'|'regle.monter'|'regle.defausse'|'regle.excuse'|'regle.poignee'|'regle.chelem'|'regle.petit-au-bout'|'regle.points'|'regle.contrat-rempli'|'regle.score'`
  - `RULEBOOK: { id: RuleId; title: string; body: string /* short paragraphs, may use **bold** and - lists */; source: string }[]` in reading order.
  - `rule(id: RuleId)` returns the section.

- [ ] **Step 1: Failing test:** every `RuleId` in the union has exactly one section (keep a `RULE_IDS` const array exported alongside the type and assert set equality); every body is non-empty; every section's `source` mentions `FFT`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Write the sections in French in our own words from KB §1.1–§1.10. Must state the exact values: card points (KB §1.1), needed points 56/51/41/36 for 0/1/2/3 oudlers, multipliers ×1/×2/×4/×6, poignée 10/13/15 atouts → 20/30/40 (not multiplied, goes to the winning side), Petit au bout 10 × multiplicateur, chelem +400 announced and made / +200 unannounced / −200 announced and failed, score formula `(25 + écart + Petit au bout) × multiplicateur + poignée + chelem`, taker scores 3× (KB §1.10).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(rules): French rulebook sections`.

### Task 4: Play legality with reasons

**Files:**
- Create: `src/engine/legality.ts`
- Test: `tests/engine/legality.test.ts`

**Interfaces:**
- Consumes: Task 2 card helpers; `RuleId` (Task 3).
- Produces:
  - `type Played = { seat: number; card: CardId }`
  - `type Forbidden = { rule: RuleId; message: string }`
  - `ledSuit(trick: Played[]): Suit|'T'|null` (first non-Excuse card; null if empty or only Excuse)
  - `legalPlays(hand: CardId[], trick: Played[]): { legal: CardId[]; forbidden: Record<CardId, Forbidden> }`

Exact messages (`X` = suit name with article as below, `N` = highest trump in trick):
- must follow: `rule: 'regle.fournir'`, `"Vous devez fournir à ${suitName}."` (Pique, Cœur, Carreau, Trèfle).
- must trump: `'regle.couper'`, `"Vous n'avez plus de ${suitName} : vous devez couper avec un atout."`
- must overtrump: `'regle.monter'`, `"Vous devez monter : vous avez un atout plus fort que le ${N}."`
- trump led and must play a trump: `'regle.fournir'`, `"L'entame est atout : vous devez jouer atout."`

- [ ] **Step 1: Failing tests** (one `it` each):
  - empty trick → all cards legal.
  - trick `[EX]` only → all legal (Excuse led, next card sets suit).
  - led H, hand has H05 & T03 & S02 & EX → legal = H05, EX; S02 forbidden with `regle.fournir` message `"Vous devez fournir à Cœur."`.
  - led H, no hearts, has T03, T10, S02 → legal T03, T10 (+EX if held); S02 forbidden `regle.couper`.
  - led H, someone trumped T08; hand T03, T10, S02 → legal T10 only (+EX); T03 forbidden `regle.monter` message containing `"le 8"`.
  - led H, someone trumped T12; hand T03, T10 → both legal (pisser).
  - led trump T08, hand T05, T11 → legal T11 (must overtrump even if partner winning).
  - led trump T08, hand T05 only trumps → T05 legal.
  - led S, no spades, no trumps → every card legal.
  - EX always in `legal` when held.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(engine): play legality with reasons`.

### Task 5: Écart legality

**Files:**
- Create: `src/engine/ecart.ts`
- Test: `tests/engine/ecart.test.ts`

**Interfaces:**
- Produces: `ecartRules(hand24: CardId[]): { allowed: Set<CardId>; forbidden: Record<CardId, Forbidden>; trumpsRequired: number }` and `validateEcart(hand24, chosen: CardId[]): { ok: boolean; error?: string; shownTrumps: CardId[] }`.
- Rules: kings and oudlers never (`'regle.ecart'`, messages `"On ne peut pas écarter un Roi."` / `"On ne peut pas écarter un bout (Petit, 21, Excuse)."`). Let `n` = count of cards that are not kings, not trumps, not EX. If `n >= 6`: trumps forbidden (`"Vous ne pouvez écarter un atout que si vous n'avez pas assez d'autres cartes."`). If `n < 6`: non-oudler trumps allowed, `trumpsRequired = 6 - n`, and every chosen trump goes in `shownTrumps`.

- [ ] **Step 1: Failing tests:** normal hand → kings, oudlers, trumps forbidden; `validateEcart` with 6 valid cards → ok. Forced case (Review Focus 4): hand24 = 4 kings + 17 trumps (incl. T01, T21) + EX + 2 low cards → `trumpsRequired === 4`; choosing the 2 low cards + 4 non-oudler trumps → ok with `shownTrumps.length === 4`; choosing 2 low + 3 trumps + T21 → not ok. Choosing 5 cards → not ok, error `"Choisissez exactement 6 cartes."`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(engine): écart legality`.

### Task 6: Trick resolution and piles

**Files:**
- Create: `src/engine/trick.ts`
- Test: `tests/engine/trick.test.ts`

**Interfaces:**
- Produces:
  - `trickWinner(trick: Played[], opts?: { excuseWins?: boolean }): number` (seat). Highest trump wins, else highest card of led suit; Excuse never wins unless `excuseWins` (chelem, last trick, led by the chelem player).
  - `type Side = 'taker'|'defense'`
  - `collectPiles(tricks: { cards: Played[]; winner: number }[], taker: number, opts: { chelemAnnounced: boolean }): { taker: CardId[]; defense: CardId[]; excuseAdjust: { taker: number; defense: number } }`. Excuse rule: not the last trick → Excuse goes to its owner's side; the owner's side gives 0.5 to the winner's side (`excuseAdjust` −0.5/+0.5; applies even if the owner's side has no trick yet; the écart counts as the taker's pile). Last trick, no chelem → Excuse goes to the trick winner's side. Last trick during a chelem → Excuse wins the trick.

- [ ] **Step 1: Failing tests:** trump beats ace-high suit; off-suit King loses to led-suit 2; Excuse led then H02, H10, S14 → winner is H10's seat; Excuse played by defender on trick 5 won by taker → defense pile has EX, `excuseAdjust` = `{taker:+0.5, defense:-0.5}`; Excuse on trick 18 won by the other side → EX in the winner's pile, no adjust.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(engine): trick winner and piles with Excuse rules`.

### Task 7: Poignée

**Files:**
- Create: `src/engine/poignee.ts`
- Test: `tests/engine/poignee.test.ts`

**Interfaces:**
- Produces: `type PoigneeSize = 'simple'|'double'|'triple'`; `POIGNEE = { simple: { trumps: 10, bonus: 20 }, double: { trumps: 13, bonus: 30 }, triple: { trumps: 15, bonus: 40 } }`; `availablePoignees(hand): PoigneeSize[]`; `validatePoignee(hand, shown: CardId[]): { ok: boolean; size?: PoigneeSize; error?: string }`; `defaultPoigneeSelection(hand, size): CardId[]` (lowest trumps, Excuse included only if needed to reach the count).
- Rule: shown count must be exactly 10/13/15; EX may be shown only if the hand holds no trump that is not shown.

- [ ] **Step 1: Failing tests:** 11 trumps → `['simple']`; showing 10 of 11 trumps → ok simple; 9 trumps + EX → simple available, shown must include all 9 + EX; 10 trumps + EX, showing 9 trumps + EX → error (Excuse shown while a trump is hidden); 13 trumps → simple & double.
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5:** Commit `feat(engine): poignée`.

### Task 8: Scoring

**Files:**
- Create: `src/engine/scoring.ts`
- Test: `tests/engine/scoring.test.ts`

**Interfaces:**
- Consumes: Tasks 6, 7.
- Produces:
  - `type Contract = 'prise'|'garde'|'garde_sans'|'garde_contre'`; `MULT: Record<Contract, number> = {prise:1, garde:2, garde_sans:4, garde_contre:6}`; `NEEDED = [56, 51, 41, 36]`.
  - `scoreDeal(input: { contract; taker: number; takerPile: CardId[]; excuseAdjust: number /* taker side */; petitAuBout: Side|null; poignees: { seat: number; size: PoigneeSize }[]; chelem: { announced: boolean; madeBy: Side|null } }): DealScore`
  - `DealScore = { takerPoints; oudlers; needed; diff; won: boolean; mult; lines: { label: string; value: number; rule: RuleId }[]; perDefender: number /* S, taker gets +3S */; deltas: [number, number, number, number] }`
  - Formula (KB §1.10): `base=(25+diff)*mult`; `sign=won?1:-1`; `pab=±10*mult` by side holding Petit au bout, independent of the result; `poignee=sum(bonus)*sign`; chelem +400 / +200 / −200; defense chelem −200 to S; `S = sign*base + pab + poignee + chelem`; taker `+3S`, each defender `−S`.
  - `takerPoints` = points of takerPile + excuseAdjust. Oudlers counted in takerPile. Exactly reaching `needed` = won with diff 0.

- [ ] **Step 1: Failing tests** (FFT worked examples, KB §1.10):
  - Prise lost by 7, poignée simple, Petit au bout by the taker's side → `S = -(25+7) + 10 - 20 = -42`: taker `-126`, each defender `+42`.
  - Garde won by 8 with 2 oudlers, poignée simple, Petit au bout taker → `S = (25+8)*2 + 20 + 20 = 106`, taker `+318`.
  - Exactly 41 points with 2 oudlers on Prise → won, diff 0, `S = 25`.
  - `deltas` sum to 0 in every test.
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5:** Commit `feat(engine): FFT scoring`.

### Task 9: Game reducer

**Files:**
- Create: `src/engine/game.ts`
- Test: `tests/engine/game.test.ts`

**Interfaces:**
- Consumes: Tasks 2–8.
- Produces:
  - `type Phase = 'bidding'|'ecart'|'announce'|'play'|'done'|'redeal'`
  - `type Bid = Contract|'passe'`
  - `type Action = { type:'bid'; seat; bid: Bid } | { type:'ecart'; seat; cards: CardId[] } | { type:'chelem'; seat; announce: boolean } | { type:'poignee'; seat; cards: CardId[] | null } | { type:'play'; seat; card: CardId }`
  - `interface GameState { seed: number; dealer: number; hands: CardId[][]; chien: CardId[]; bids: {seat; bid: Bid}[]; contract: Contract|null; taker: number|null; ecart: CardId[]; shownEcartTrumps: CardId[]; chelemAnnounced: boolean; poignees: {seat; cards: CardId[]; size: PoigneeSize}[]; poigneeDecided: boolean[]; tricks: {leader; cards: Played[]; winner: number|null}[]; turn: number; phase: Phase; redealReason?: 'all-pass'|'petit-sec'; score?: DealScore }`
  - `newDeal(seed: number, dealer: number): GameState` (sets `phase:'redeal'` with reason `'petit-sec'` if any hand is Petit sec)
  - `apply(s: GameState, a: Action): GameState` (pure; throws `class IllegalAction extends Error { forbidden?: Forbidden }` with the `Forbidden` message for illegal actions)
  - `pendingActor(s): number|null`, `legalActions(s): Action[]`
- Flow: bidding from `(dealer+1)%4`, one round, each bid must exceed the current; all pass → `redeal` `'all-pass'`. Prise/Garde → `ecart` (taker hand becomes 24 incl. chien). Garde Sans → chien to taker pile; Garde Contre → chien to defense pile; both skip écart. Then `announce` for the taker's chelem decision (taker only). Then `play`: a seat's first play must be preceded by its `poignee` action (null = no declaration) if `availablePoignees(hand)` is non-empty. Leader of trick 1 is `(dealer+1)%4` unless a chelem is announced (taker leads). After 18 tricks: compute Petit au bout (last trick, or trick 17 if chelem announced and the taker plays EX last), piles, score → `done`.

- [ ] **Step 1: Failing tests:** all-pass → `redeal`; overbid enforced (Prise after Garde throws); Garde → `ecart` with 24-card taker hand; Garde Contre → chien in defense pile at the end; random full deal with `legalActions()[0]` chosen each step from seeds 1..50 reaches `done` with `takerPoints + defensePoints === 91` and `deltas` summing to 0.
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5:** Commit `feat(engine): game state machine`.

### Task 10: Information sets and inference

**Files:**
- Create: `src/knowledge/infoset.ts`, `src/knowledge/inference.ts`
- Test: `tests/knowledge/infoset.test.ts`, `tests/knowledge/inference.test.ts`

**Interfaces:**
- Produces:
  - `interface InfoSet { seat; dealer; hand: CardId[]; contract; taker; bids; chienSeen: CardId[] /* only if revealed (prise/garde) */; myEcart: CardId[] /* taker only */; shownEcartTrumps; poignees; chelemAnnounced; tricks: {leader; cards: Played[]; winner}[]; phase }`
  - `infoSet(s: GameState, seat: number): InfoSet` (only data a real player at that seat knows)
  - `interface Inferences { played: Set<CardId>; unseen: CardId[] /* not in hand, not played, not known écart/chien */; trumpsOut: number; voids: Record<number, Set<Suit|'T'>>; trumpCeiling: Record<number, number|null> /* a seat that undertrumped holds no trump above this */; kingsOut: CardId[]; oudlersOut: CardId[]; pointsWon: { taker: number; defense: number } }`
  - `infer(info: InfoSet): Inferences` (KB §5 rules: failing to follow → void in suit; failing to follow and not trumping → void in trumps; undertrumping → no trump above the highest trump in that trick)
- [ ] **Step 1: Failing tests:** `infoSet(s, 0)` on a Garde Sans has empty `chienSeen`; other seats' hands are never present (assert the returned object, serialized, contains none of seat 1's unplayed cards); a seat discarding S on an H lead → voids H and T; undertrumping T06 under T15 → `trumpCeiling` 15; `trumpsOut` = 21 − own trumps − played trumps − seen chien/écart trumps.
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5:** Commit `feat(knowledge): info sets and inference`.

### Task 11: Hand evaluation and bidding

**Files:**
- Create: `src/strategy/types.ts`, `src/strategy/handEval.ts`, `src/strategy/bidding.ts`
- Test: `tests/strategy/handEval.test.ts`, `tests/strategy/bidding.test.ts`

**Interfaces:**
- Produces:
  - `interface Reason { id: string /* KB heuristic id, e.g. 'BID-03' */; text: string /* French, about this hand */; rule?: RuleId; weight: number; confidence: 'sourced'|'own'|'disputed' }`
  - `handPoints(hand18: CardId[]): { total: number; withShape: number; lines: { label: string; pts: number }[] }`: KB §2.1 Scale A exactly (21 = 10, Excuse = 7, Petit 8/7/6/0 by trump length ≥7/6/5/≤4, each trump 2, big trump 16–21 +2, big trump in sequence +1, Roi 6, Dame 3, Cavalier 2, Valet 1, Roi+Dame same suit 10 instead of 9, long suit 5 cards 5 +2 per extra card). Shape points (void 5, singleton 3, doubleton 1) go in `withShape` only (Garde Sans / Contre).
  - `BID_THRESHOLDS = { prise: 40, garde: 56, garde_sans: 71, garde_contre: 81 }`
  - `bidAdvice(info: InfoSet): { recommended: Bid; options: { bid: Bid; verdict: 'recommandé'|'limite'|'déconseillé'|'impossible'; mult: number; chien: string; vsPrevious: string; stakeMin: number /* 25*mult */; petitAuBoutValue: number /* 10*mult */; score: number; threshold: number; reasons: Reason[] }[] }`. Bids already exceeded by the auction are `'impossible'`. `'limite'` = within 4 points below or above the threshold. Qualitative overrides from KB BID-02…BID-17 (e.g. Petit ≤ 4 trumps → lower verdict), each as a `Reason`.
- [ ] **Step 1: Failing tests:** a hand with T21, EX, T01 + 8 other trumps incl. T16–T20, R♥, D♥ scores ≥ 81 and `bidAdvice` recommends `garde_contre` or `garde_sans`; a hand with 4 small trumps and no honours → `passe`; handPoints lines sum to total; stakeMin Garde = 50.
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5:** Commit `feat(strategy): hand evaluation and bid advice`.

### Task 12: Heuristic framework, écart and announcement advice

**Files:**
- Create: `src/strategy/heuristics/index.ts`, `src/strategy/ecartAdvice.ts`, `src/strategy/announce.ts`
- Test: `tests/strategy/ecartAdvice.test.ts`, `tests/strategy/announce.test.ts`

**Interfaces:**
- Produces:
  - `interface Heuristic { id: string; role: 'taker'|'defense'|'any'; phase: 'lead'|'follow'|'endgame'; confidence: 'sourced'|'own'|'disputed'; score(ctx: PlayCtx, card: CardId): Reason|null /* weight = score contribution */ }`
  - `interface PlayCtx { info: InfoSet; inf: Inferences; legal: CardId[]; trick: Played[]; role: 'taker'|'defense'; seatPosition: 0|1|2|3 /* order in this trick */; partnerWinning: boolean; trickNo: number }`
  - `HEURISTICS: Heuristic[]`, `registerHeuristics(list: Heuristic[])`.
  - `suggestEcart(hand24: CardId[], contract: Contract): { cards: CardId[]; reasons: Reason[] }`: implements ECA-01…ECA-14 (create a void when trumps allow, keep king guards, discard points rather than small cards when safe, never two voids with ≤ 7 trumps, etc.). Output must pass `validateEcart`.
  - `poigneeAdvice(info): { declare: boolean; size?: PoigneeSize; cards?: CardId[]; reasons: Reason[] }` (TKR-16, MIS-14), `chelemAdvice(info): { announce: boolean; reasons: Reason[] }` (TKR-17, TKR-18).
- `disputed` heuristics have their weight multiplied by 0.5.
- [ ] **Step 1: Failing tests:** `suggestEcart` output always valid on 200 random Garde hands (seeds 1..200); with a 2-card spade suit and ≥ 8 trumps the suggestion makes spades void (ECA void rule); never discards a Dame when its Roi is also held and the suit has ≤ 3 cards (keep the guard); 10 trumps on a strong Garde → `poigneeAdvice.declare === true`.
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5:** Commit `feat(strategy): heuristic framework, écart and announcement advice`.

### Task 13: Taker card-play heuristics

**Files:**
- Create: `src/strategy/heuristics/taker.ts`, `src/strategy/heuristics/general.ts`
- Test: `tests/strategy/taker.test.ts`

**Interfaces:**
- Consumes: Task 12 `Heuristic`, `PlayCtx`.
- Produces: exported `TAKER_HEURISTICS: Heuristic[]` covering KB TKR-01…TKR-21 and `GENERAL_HEURISTICS` covering GEN-01…GEN-12 (Excuse timing MIS-05, counting-based play, last-player economy). Each heuristic's `id` equals its KB id; `text` names the actual cards ("Votre Roi de Pique est maître : les 3 autres Rois sont tombés").
- [ ] **Step 1: Failing tests** (situations built with a small `buildCtx()` test helper in `tests/strategy/helpers.ts`):
  - taker with unprotected Petit, void in led suit, legal T01 among trumps → top-scoring card is `T01` with a reason id `TKR-14`.
  - taker plays 4th to H02, H05, T10 (a defender ruffed); taker is void in Cœur with T12, T15, T21 → plays T12 (smallest winning trump in last seat).
  - Excuse held, trick 16 → Excuse scores above other options (MIS-05: don't keep it to the end).
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5:** Commit `feat(strategy): taker play heuristics`.

### Task 14: Defense card-play heuristics

**Files:**
- Create: `src/strategy/heuristics/defense.ts`
- Test: `tests/strategy/defense.test.ts`

**Interfaces:**
- Produces: `DEFENSE_HEURISTICS: Heuristic[]` covering DEF-01…DEF-64 that are encodable as card scores (signals per FFT system, KB §4.4; charging when the defense surely wins DEF-47; chasse au Petit DEF-24/31/60; Petit protection DEF-55/57; Excuse KB §4.7; opening leads by position KB §4.2). Where KB §4.8 records disagreement, encode the FFT option and set `confidence: 'disputed'` for the alternative only if encoded.
- [ ] **Step 1: Failing tests:**
  - partner (defender) is winning with T19 and taker already played; I am last; I hold H14 in hearts led → plays H14 (charger, DEF-47).
  - taker still to play after me, partner winning with H10 → do not charge the King (MIS-10).
  - defender holding Petit with 3 trumps, void in led suit, taker has not played yet and a partner's T20 is in the trick → play T01 under the partner's master trump (Petit protection).
  - first lead from the seat just after the taker with no information → does not lead a suit where I hold the King alone (MIS-07 style).
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5:** Commit `feat(strategy): defense play heuristics`.

### Task 15: decide(), computer players, self-play

**Files:**
- Create: `src/strategy/play.ts`, `src/strategy/decide.ts`
- Test: `tests/strategy/decide.test.ts`, `tests/sim/selfplay.test.ts`

**Interfaces:**
- Produces:
  - `rankPlays(info: InfoSet): { card: CardId; score: number; reasons: Reason[] }[]` (descending)
  - `interface Decision { action: Action; ranked: { action: Action; score: number; reasons: Reason[] }[]; summary: Reason[] /* top 3 reasons of the chosen action */ }`
  - `decide(info: InfoSet, opts: { rng?: () => number; noise?: number }): Decision`. Covers bid, écart, chelem, poignée, play. With `rng`, picks randomly among options within `noise` (default 0.05) of the best score; without `rng`, deterministic best (the coach uses this).
- [ ] **Step 1: Failing tests:**
  - **Hidden info (Review Focus 1):** build a mid-deal `GameState`; make a copy that swaps two unplayed cards between seats 1 and 2 (keeping each seat's legal history consistent: only swap cards of a suit both seats still hold or that neither has shown void in); `decide(infoSet(s,0))` and `decide(infoSet(s2,0))` are deep-equal; same for seat 3.
  - Self-play: 500 deals, seeds 1..500, all four seats `decide(infoSet(s, seat), {rng})`: never throws `IllegalAction`, every deal reaches `done` or `redeal`, pile points total 91, deltas sum 0. Report contract distribution and taker win rate to console (sanity: taker wins between 35% and 75%).
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5:** Commit `feat(strategy): decide and self-play`.

### Task 16: Card art pipeline and card view

**Files:**
- Create: `scripts/build-cards.mjs`, `public/cards/*.webp`, `src/ui/CardView.tsx`, `src/ui/theme.css`
- Test: `tests/ui/cardAssets.test.ts`

**Interfaces:**
- Consumes: `art-src/<Suit>-<Rank>.jpg` from `scripts/fetch-cards.mjs` (names like `Hearts-King.jpg`, `Clubs-02.jpg`, `Trumps-21.jpg`, `Trumps-Excuse.jpg`, `Backside.jpg`).
- Produces: `public/cards/<CardId>.webp` (78) + `back.webp`, width 480 px, quality 80; `cardImage(c: CardId): string` (respects Vite `base`); `<CardView card={c} size="hand"|"trick"|"small" dimmed? selected? showIndex? onTap?/>` with the corner index overlay (`R♥`, `D♠`, `C♣`, `V♦`, `21`, `★` for Excuse) shown when `showIndex` (default on; overlay is needed for court cards and suit cards, trumps already show numbers so overlay is a small pill only if setting "toujours" is on).
- Pipeline: trim scan borders (sharp `trim` with threshold), resize, normalize (`normalise()` + slight warm tint so all cards share the same ivory), round corners via an SVG mask, export WebP. Total `public/cards` < 6 MB.
- [ ] **Step 1: Failing test:** every `ALL_CARDS` id plus `back` has a file in `public/cards`, and total size < 6 MB.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Write the script, run `npm run cards`; visually inspect 6 cards (Roi de Cœur, Dame de Pique, Cavalier de Trèfle, 7 de Carreau, 21, Excuse) by opening them; fix crop if any border remains. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(ui): card images from 1898 Grimaud scans` (images included).

### Task 17: Match, persistence, undo

**Files:**
- Create: `src/app/match.ts`, `src/app/store.ts`, `src/app/settings.ts`, `src/app/controller.ts`
- Test: `tests/app/store.test.ts`, `tests/app/controller.test.ts`

**Interfaces:**
- Produces:
  - `interface Match { id: string; deals: { seed; dealer; contract; taker; deltas: number[] }[]; totals: number[]; current: GameState; snapshots: GameState[] /* one per human decision point */; decisions: DecisionRecord[] }`
  - `interface DecisionRecord { dealIndex; phase; humanAction: Action; coachAction: Action; coachReasons: Reason[]; undone: boolean }` (filled by Task 21; Task 17 stores the human action only)
  - `interface Settings { coachLevel: 'conseil'|'auto'; bidGuide: boolean; liveFlags: boolean; showIndex: 'auto'|'toujours'|'jamais'; aiSpeedMs: number /* default 700 */ }`
  - `save(m: Match)`, `load(): Match|null` (localStorage key `'tarot-coach/v1'`), `loadSettings()`, `saveSettings()`.
  - `controller`: `humanAct(m, a): Match` (applies the action after snapshotting the state before the human action, then runs computer seats until the human must act or the deal ends; each computer step saved), `undo(m): Match` (restores the last snapshot, marks decision `undone`), `nextDeal(m): Match` (dealer rotates to `(dealer+1)%4`; redeal keeps the same dealer).
  - Computer steps are applied one at a time with `aiSpeedMs` delay by the UI calling `stepComputer(m): Match`, so a reload during "thinking" resumes by calling `stepComputer` again.
- [ ] **Step 1: Failing tests:**
  - **Reload (Review Focus 2):** run a match to a random mid-trick point, `save`, `load` → deep-equal; continuing from the loaded match equals continuing from the original (same seeds).
  - **Undo (Review Focus 5):** human plays a card, three computer plays follow and a new trick starts; `undo` restores the state just before the human's card, with all four cards back in hands.
  - Corrupt localStorage JSON → `load()` returns null (new match), no throw.
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5:** Commit `feat(app): match state, persistence, undo`.

### Task 18: Table UI and play flow

**Files:**
- Create: `src/ui/App.tsx` (replace), `Table.tsx`, `Hand.tsx`, `TrickArea.tsx`, `BidPanel.tsx`, `EcartPanel.tsx`, `AnnouncePanel.tsx`, `DealSummary.tsx`, `ScoreSheet.tsx`, `RulePopover.tsx`, `Rulebook.tsx`, `Settings.tsx`, `About.tsx`
- Test: `tests/ui/hand.test.tsx` (Preact testing via `@testing-library/preact` + `happy-dom`)

**Interfaces:**
- Consumes: controller (Task 17), `legalPlays`, `ecartRules`, `rule()`, `CardView`.
- Layout: Belle Époque table (radial-gradient green felt, wooden rail with gilt line, inner vignette); seats with name plates ("Vous", "Est", "Nord", "Ouest") showing bids and the taker's crown; center trick area; human hand fanned at the bottom, overlapping so 18 cards fit at 768 px portrait width with ≥ 44 px tap width per card (24 during écart: two rows). Top bar: score, "Règles", "Conseil" (disabled until Stage 2), menu (Paramètres, Nouvelle partie, Annuler, À propos). Chien revealed face up center for all on Prise/Garde. Serif typography (bundled font, e.g. "Cormorant Garamond" woff2 in `public/fonts`, OFL, no network).
- Interaction: tap a legal card → it is played; tap a dimmed card → `RulePopover` with the `Forbidden.message` and a "Voir la règle" link opening `Rulebook` scrolled to that `RuleId`. Écart: tap to toggle selection, forbidden cards explain why, "Valider l'écart" enabled at exactly 6; shown trumps are announced. Poignée prompt before the human's first card when available, with the default selection. Chelem prompt for the taker. Deal summary lists `DealScore.lines` each with its rule link; score sheet shows all deals.
- [ ] **Step 1: Failing tests:** rendering `Hand` with a hand and trick where `legalPlays` forbids S02 → S02 has `aria-disabled="true"`; tapping it shows the text `"Vous devez fournir à Cœur."`; tapping a legal card calls `onPlay` with its id.
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5: Manual check:** `npm run dev`; in the browser pane at 1024×768 and 768×1024, play a full deal as taker and one as defender; verify écart, poignée prompt, illegal tap explanations, rule links, deal summary, reload mid-trick resumes. Screenshot both orientations.
- [ ] **Step 6:** Commit `feat(ui): table, play flow, rulebook`.

### Task 19: PWA and GitHub Pages

**Files:**
- Modify: `vite.config.ts` (VitePWA: `registerType: 'autoUpdate'`, `globPatterns: ['**/*.{js,css,html,webp,woff2,png,svg}']`, `maximumFileSizeToCacheInBytes` ≥ 3 MB, manifest name "Tarot Coach", `display: 'standalone'`, `orientation: 'any'`, theme color `#1a4a2c`, icons 192/512 + apple-touch-icon from the Excuse card)
- Create: `.github/workflows/deploy.yml` (on push to `main`: `npm ci`, `npm test`, `npm run build`, `actions/upload-pages-artifact`, `actions/deploy-pages`), `README.md` (what it is, how to play/install on iPad, credits: cards BnF Gallica / Wikimedia Commons public domain, rules after FFT)
- [ ] **Step 1:** `npm run build && npx vite preview --base /tarot-coach/`; in the browser pane load it, then stop the preview server and reload → app still loads (service worker offline).
- [ ] **Step 2:** `gh repo create marcboscher/tarot-coach --public --source . --push`; `gh api -X POST repos/marcboscher/tarot-coach/pages -f build_type=workflow`.
- [ ] **Step 3:** Watch the workflow (`gh run watch`) → success; open `https://marcboscher.github.io/tarot-coach/` in the browser pane and play one trick.
- [ ] **Step 4:** Commit any fixes; tell the owner Stage 1 is live with install instructions (Safari → Partager → Sur l'écran d'accueil).

---

## STAGE 2: Full coach

### Task 20: Coach core: hand plan and bidding guide

**Files:**
- Create: `src/strategy/plans.ts`, `src/coach/coach.ts`, `src/coach/phrases.ts`, `src/ui/CoachPanel.tsx`, `src/ui/BidGuide.tsx`
- Test: `tests/coach/handPlan.test.ts`

**Interfaces:**
- Produces:
  - `handPlan(info: InfoSet): { profile: string /* 'T1'…'T10' or 'D1'…'D9' */; title: string; strength: { points: number; lines }; plan: string[] /* 2–4 bullet sentences */; reasons: Reason[] }`: picks the KB §6 template from the features listed there (T, big, O, petitSafe, long, voids, singletons, honourPts). Before the auction it describes both "si vous prenez" and "en défense" outlooks; after the chien it refines (taker templates after écart, defender templates D8/D9 after chien).
  - `bidGuide(info)` = `bidAdvice` (Task 11) formatted: a row per bid with multiplier, chien handling ("Prise/Garde : le chien est montré puis vous écartez 6 cartes"; "Garde Sans : le chien vous revient sans être vu"; "Garde Contre : le chien va à la défense"), `vsPrevious` copy, "Mise minimale : 25 × m = … points par adversaire, Petit au bout : 10 × m", score vs threshold bar, verdict chip, reasons; links to `regle.contrats` and `regle.score`.
  - `CoachPanel` (slide-over, ivory paper style) shows hand plan at deal start (auto when `coachLevel === 'auto'`, else a "Plan de jeu" chip), `BidGuide` during bidding when `settings.bidGuide`.
- [ ] **Step 1: Failing tests:** a hand with Petit + 4 trumps → profile `D3` or `T7` with text mentioning "Petit"; a 3-oudler, 9-trump hand → T6; every reason id exists in the KB id list (export `KB_IDS` from `src/strategy/plans.ts`, generated by a test-time parse of `docs/research/strategy-knowledge-base.md` headings `**XXX-nn`).
  - Hidden info: `handPlan` and `bidGuide` equal across the opponent-swap fixture from Task 15.
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5:** Commit `feat(coach): hand plan and bidding guide`.

### Task 21: Conseil at every decision, explain computer moves, decision log

**Files:**
- Modify: `src/coach/coach.ts`, `src/app/controller.ts`, `src/ui/CoachPanel.tsx`, `src/ui/TrickArea.tsx`
- Test: `tests/coach/advise.test.ts`

**Interfaces:**
- Produces:
  - `advise(info): { recommended: Action; why: Reason[] /* top 3 */; tracking: string[] /* e.g. "Atouts restants chez les autres : 7", "Rois tombés : ♥ ♣", "Est n'a plus de Pique" */; alternative?: { action: Action; whyWorse: string } }`, built on `decide(info)` without rng.
  - `explainMove(s: GameState, trickIndex: number, seat: number): { text: string; reasons: Reason[] }`: re-runs `decide` on the public information available to the human, from that seat's perspective, using only cards publicly known (it may not read that seat's hidden hand; it phrases as "probablement" and explains the visible logic, e.g. "Ouest a chargé son Roi parce que son partenaire était maître").
  - Controller records a `DecisionRecord` with `coachAction`/`coachReasons` for every human decision (computed silently).
  - UI: "Conseil" button opens `advise` for the current decision; the recommended card glows in the hand; reasons have rule links when `Reason.rule` is set. Tapping a card in the trick area opens `explainMove`.
- [ ] **Step 1: Failing tests:** `advise` at a bid returns `bidAdvice.recommended`; at play returns a legal card; `tracking` includes trumps outstanding equal to `infer().trumpsOut`; `explainMove` output equal across the opponent-swap fixture.
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5:** Commit `feat(coach): advice, move explanations, decision log`.

### Task 22: End-of-deal review, live flags, report button

**Files:**
- Create: `src/coach/review.ts`, `src/ui/Review.tsx`
- Modify: `src/ui/DealSummary.tsx`, `src/ui/Settings.tsx`
- Test: `tests/coach/review.test.ts`

**Interfaces:**
- Produces:
  - `reviewDeal(m: Match, dealIndex: number): { items: { phase; trickNo?: number; played: Action; advised: Action; why: Reason[]; cost?: string }[]; summary: string }`: lists decisions where `humanAction` ≠ `coachAction` and score gap > 10% of the best (skip trivial differences); `cost` filled when an outcome is attributable ("le Petit a été pris au pli 12", "Roi de Cœur coupé par le preneur"); undone decisions marked "(annulé)". Empty list → "Aucune décision contraire au conseil. Bien joué !".
  - Live flag: when `settings.liveFlags`, after a human play that differs (same threshold), a small toast "Le coach aurait joué X — Pourquoi ?" opening the advice.
  - "Signaler ce conseil" in `CoachPanel`: copies a text block (seed, dealer, actions so far, the advice and reasons) to the clipboard for the owner to paste in an issue.
- [ ] **Step 1: Failing tests:** a match where the human followed all advice → empty review; one deviation → one item with `advised` equal to the recorded `coachAction`.
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5:** Manual: play a deal ignoring advice twice; review shows both; publish (push to `main`), confirm Pages deploy.
- [ ] **Step 6:** Commit `feat(coach): end-of-deal review and live flags`.

---

## STAGE 3: Quality and polish

### Task 23: Advice benchmark and weight tuning

**Files:**
- Create: `tests/benchmark/situations.ts`, `tests/benchmark/benchmark.test.ts`, `scripts/tune.mjs`
- Modify: weights in `src/strategy/heuristics/*.ts`

**Interfaces:**
- `situations.ts`: ≥ 40 reference situations, each `{ id; kb: string; build: () => GameState; seat: number; expect: CardId | Bid | ((a: Action) => boolean); note: string }`, one per KB heuristic with a clear correct answer (bidding thresholds, Petit protection, charging, Excuse timing, écart voids, signals, MIS-01…MIS-18 situations).
- `benchmark.test.ts`: all `'sourced'` situations must pass; reports the pass rate of `'own'`/`'disputed'` without failing.
- `scripts/tune.mjs`: runs 5 000 self-play deals with a weight vector and prints taker win rate per contract and average score; used to adjust weights so the benchmark stays green and taker win rates per contract sit roughly in 55–70%.
- [ ] Steps: write situations → run (some fail) → adjust heuristics/weights → all sourced pass → commit `test: advice benchmark` and `tune: heuristic weights`.

### Task 24: Animations, polish, iPad verification

**Files:**
- Modify: `src/ui/*.tsx`, `src/ui/theme.css`

- [ ] Card animations (CSS transforms, ≤ 300 ms): deal, play to center, trick sweep to the winner's side, chien reveal; respect `prefers-reduced-motion`.
- [ ] "À propos": credits (B.-P. Grimaud 1898, BnF Gallica ark:/12148/btv1b10510159t, Wikimedia Commons, public domain; rules after the FFT official rulebook), version.
- [ ] Browser-pane checks at 1180×820, 820×1180, 1024×768, 768×1024 and desktop 1440×900: hand fits, tap targets ≥ 44 px, panels scroll, no horizontal page scroll. Screenshots attached to the final report.
- [ ] Full test suite + build green; push; Pages deploy succeeds; commit `polish: animations and layout`.
