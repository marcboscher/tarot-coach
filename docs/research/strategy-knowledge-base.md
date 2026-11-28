# French Tarot (4 players) — Rules & Strategy Knowledge Base

Purpose: rule-ready reference for (a) AI opponents and (b) a coach explaining *why*. Scope: jeu de tarot (tarot nouveau, 78 cards), 4 players, FFT rules. Not divination.

Research date: 2026-11-28. Every heuristic has an ID, tags (`role`, `phase`), a condition (IF), an action (THEN), a learner-facing reason (WHY), and source keys (resolved to URLs in §0).

**Confidence markers**
- `[FFT]`: official FFT rulebook text.
- `[src]`: one or more strategy sources state it.
- `[OWN]`: my own knowledge or derivation. **Not verified by a source.** Treat it as a default to tune.
- `[DISPUTED]`: sources disagree. Both positions are given and a default is proposed.

---

## 0. Sources

| Key | URL | Notes |
|---|---|---|
| FFT12 | https://www.fftarot.fr/assets/documents/R-RO201206.pdf | **Primary.** FFT *Règlement officiel*, version of 1 July 2012 (rectificatif 2). Includes the FFT-recommended signalling system on p.28. This is the latest version I found. A newer one may exist (unverified). |
| FFT08 | https://fftarot.fr/assets/documents/ReglementFFT_DonnesLibres.pdf | FFT chapter 1, *donnes libres*. Same rules, plus worked scoring examples. |
| PAGAT | https://www.pagat.com/tarot/frtarot.html | English rules plus a catalogue of variants. |
| LT-EVAL | https://www.le-tarot.fr/quel-contrat-choisir/ | Numeric hand-evaluation scale. |
| LT-MAIN | https://www.le-tarot.fr/strategie/preneur/main/ | Hand evaluation, qualitative. |
| LT-CONTRAT | https://www.le-tarot.fr/strategie/preneur/choix-du-contrat/ | Choosing a contract. |
| LT-ECART | https://www.le-tarot.fr/strategie/preneur/lecart/ | Building the écart. |
| LT-PLAN | https://www.le-tarot.fr/strategie/preneur/preneur-conseils/ | Taker's play plan. |
| LT-ENTAME | https://www.le-tarot.fr/strategie/defense/entame/ | Defensive opening lead (thin). |
| LT-SIG | https://www.le-tarot.fr/strategie/defense/signalisation/ | Signalling conventions. |
| LT-DEFAUS | https://www.le-tarot.fr/strategie/defense/defausses/ | Discards. |
| LT-LONGUE | https://www.le-tarot.fr/strategie/defense/main-longue/ | Defender with long trumps. |
| LT-DEF | https://www.le-tarot.fr/strategie/defense/plan-defense/ | Defensive plan. |
| AAT | https://amicalealreennedetarot.sitew.fr/Conseils_pour_jouer.E.htm | Club advice (Amicale Alréenne): bidding, écart, attack, defence, FFT signals. |
| MICHEL | http://tarot-club-chateau-olonne.e-monsite.com/medias/files/tarot-conseils-michel.pdf | Club sheet (Château d'Olonne): leads by seat, trump play, écart, attack. Very concrete. |
| OLONNE-D | https://tarot-club-chateau-olonne.e-monsite.com/medias/files/les-defauses.pdf | Club sheet on defensive discards. |
| JTEL-DEF | https://www.jeu-tarot-en-ligne.com/forum-sujet/5240/ | Forum training thread, "Recommandations pour bien défendre" (single main author). |
| JTEL-DEFAUS | https://www.jeu-tarot-en-ligne.com/forum-sujet/3280/ | Forum thread "Les défausses". |
| JTEL-FOND | https://www.jeu-tarot-en-ligne.com/forum-sujet/3868/ | Forum thread "La position du fond et entame". |
| SHX-DEF | https://shogix.net/en-defense | Shogix: defence analysis. |
| SHX-2P1 | https://shogix.net/2pour1 | Shogix: the "2 pour 1". |
| SHX-GDK | https://shogix.net/glossaire-dk | Shogix glossary D–K. |
| SHX-GRZ | https://shogix.net/glossaire-rz | Shogix glossary R–Z. |
| MATT | http://matt.78.free.fr/Tarots/TarotStrategieMainD.html | Defence essay with its **own, explicitly anti-FFT** conventions. Used to document disagreements. |
| LUDI | https://www.ludicash.com/jeu-de-tarot/strategies-tarot/prise-et-garde-au-tarot | Alternative evaluation scale and thresholds. |
| EXOTY | https://exoty.com/blog/garde-garde-sans-ou-garde-contre-comment-choisir-son-enchere-au-tarot | Crude trump and oudler minimums. **Contains rule errors** (it mixes up who gets the chien in Garde Sans, and its "petit chelem" is not FFT). Low trust. |

Sources I could not use: the Wikipedia FR article (not found or no strategy content), normandie-tarot.org (geo-blocked), and books such as Jeannin-Naltet (no accessible summary found). Strategy content in books is therefore **not** represented here.

**Seat vocabulary** (FFT12, duplicate section). Play is **counter-clockwise**, so each player passes to their right.
- **Devant**: the taker's **left** neighbour. Plays **immediately before** the taker. When devant leads, the taker plays 2nd and two defenders play after him. Many sources treat this as the best seat to open suits (MATT calls it "l'ouvreur").
- **Milieu**: opposite the taker.
- **Fond**: the taker's **right** neighbour. Plays **immediately after** the taker. When fond leads, the taker plays 4th (last).
- Forum sources sometimes use these words loosely. The engine should use the FFT definitions above.

---

## 1. Official FFT rules (4 players)

All of this section is `[FFT]` from FFT12/FFT08, unless a line is marked otherwise.

### 1.1 Cards and values
- 78 cards: 4 suits × 14 (R, D, C, V, then 10 down to As), 21 trumps (1 to 21), and the Excuse.
- **Oudlers (bouts)**: 1 (*le Petit*), 21, Excuse.

| Card | Points |
|---|---|
| Oudler | 4.5 |
| King (Roi) | 4.5 |
| Queen (Dame) | 3.5 |
| Cavalier | 2.5 |
| Valet | 1.5 |
| Any other card | 0.5 |
| **Total** | **91** |

- FFT counts in pairs (honour + small card = an integer).
- **Integer property** `[OWN, derived]`: every card is worth n + 0.5. The taker's pile always holds an even number of cards (4 per trick + 6 écart, and Excuse exchanges are one-for-one). So the taker's total is always an integer, and **no rounding rule is needed**.
- The one special case: on a chelem made by a taker who does not hold the Excuse, the Excuse stays with the defence and counts **4** points. In the FFT example the taker therefore makes 87.

### 1.2 Deal
- The deal is counter-clockwise, **3 cards at a time**.
- The dealer builds a 6-card **chien** one card at a time during the deal. The first and last cards of the pack may not go to the chien.
- Each player receives 18 cards. The shuffle is done by the player opposite the dealer, and the cut by the dealer's left neighbour (more than 3 cards taken or left).
- The deal rotates counter-clockwise. For the engine, a uniform random deal of 18/18/18/18/6 is equivalent.
- **Petit sec**: a player whose only trump is the Petit, and who does not hold the Excuse, **must** announce it and show their hand. The deal is cancelled. If it is discovered during play, the deal is also cancelled. The next dealer (the dealer's right neighbour) redeals.
- **All pass**: the dealer's right neighbour redeals. Nothing is scored.

### 1.3 Bidding
- The dealer's right neighbour speaks first, then the auction goes counter-clockwise and ends with the dealer.
- **Each player speaks once.** A bid must be higher than the previous one.

| Bid | Multiplier | Chien |
|---|---|---|
| Prise (also called Petite) | ×1 | Taker shows it, takes it into hand, makes an écart |
| Garde | ×2 | Same |
| Garde Sans (le chien) | ×4 | Face down, **counts for the taker**. An oudler in it counts toward the taker's oudler total |
| Garde Contre (le chien) | ×6 | Face down, **counts for the defence** (given to the player opposite the taker) |

- FFT's own description of the contracts:
  - *Prise*: about 50% chance of success, often relying on a good chien.
  - *Garde*: chances "très supérieures" to the risks.
  - *Sans*: very strong hand.
  - *Contre*: exceptional hand.

### 1.4 Chien and écart (Prise and Garde only)
- The chien is shown to all players, then taken into the taker's hand. The taker discards 6 cards face down. They count for the taker.
- **Never discard a King or an oudler.**
- **Trumps** may be discarded only if indispensable, and must be **shown** to the defence.
- Engine rule `[OWN interpretation]`: trump discards are legal only when the 24-card hand holds fewer than 6 cards that are neither kings nor trumps/Excuse. In that case discard exactly 6 − that count non-oudler trumps, and reveal them.
- The écart is fixed once the taker says "jeu" (or once the first card is played, if the count was wrong).

### 1.5 Play
- The player to the dealer's right leads the first trick (except on an announced chelem). The winner of each trick leads the next.
- **Suit led**: you must follow suit. You do not have to play higher.
- **Void in the suit led**: you **must trump**. If a trump has already been played to the trick, you must **overtrump** if you can. Otherwise you play any lower trump ("pisser").
- **Trump led**: you must play a trump **higher than the highest trump already in the trick, even if your partner is winning**. If you cannot, you play any trump.
- **No card of the suit and no trump**: discard any card (défausse).
- **Excuse**:
  - It may be played at any time instead of the required card.
  - If it is led, the next card played sets the suit.
  - It never wins a trick (except in the chelem case below).
  - It stays with its owner's side. The owner takes it back into their pile and gives the trick's winner a low card (0.5) from that side's tricks. If that side has no trick yet, the transfer is made at the first opportunity.
  - **Played to the last trick, it changes sides** (it goes to whoever wins that trick), **except during a chelem**.
- **"Excuse exchange half-point"** `[OWN, derived]`: the side that played the Excuse keeps 4.5 points and gives up 0.5, so it nets 4. The trick's winner nets 0.5. That is why the FFT chelem case counts the Excuse as 4.

### 1.6 Poignée
- **Thresholds**: Simple = **10** trumps (+20). Double = **13** (+30). Triple = **15** (+40).
- **Bonus**:
  - It is **not** multiplied by the contract.
  - It goes to the **side that wins the deal**, whoever showed it. If a defender shows one and the taker wins, the taker collects it.
- **Announcing**: optional. The player announces and shows it just before playing **their own** first card. The trumps are shown sorted.
- **Exact count required**: with 11, 12, 14 or 16 trumps, the player hides as many as they choose to show exactly 10, 13 or 15.
- **Excuse**: it can replace a missing trump. But **showing the Excuse means the player has no other trump**. In other words, the Excuse may be counted only if every trump the player holds is also shown.
- **Taker with 4 Kings and 15 trumps**: the trump(s) he was forced to discard must be shown again with the triple poignée, which is then scored.
- Only a declared poignée scores.

### 1.7 Petit au bout
- If the Petit is in the **last trick**, the side that wins that trick gets **10 × multiplier**, whatever the result of the deal. It can be won by either side.
- **Chelem case**: a chelem-maker who holds the Excuse must play it last. The Petit then counts as au bout if it was played in the **second-to-last** trick.

### 1.8 Chelem (slam = all tricks)
- It is announced after the contract.
- **Bonuses** (not multiplied):
  - Announced and made: **+400**.
  - Not announced but made: **+200**.
  - Announced and failed: **−200**.
- After an announcement, **the announcer leads the first trick**, whoever dealt.
- The chelem-maker must win every trick. If he holds the Excuse, it is played last and wins.
- If the taker makes a chelem without holding the Excuse, the Excuse stays with the defence (4 pts).
- **Defence chelem** (the taker wins no trick): each defender receives **+200** on top of the normal score.

### 1.9 Points needed by oudlers in the taker's final pile (tricks + écart, or + chien on a Sans)

| Oudlers | Points needed |
|---|---|
| 0 | 56 |
| 1 | 51 |
| 2 | 41 |
| 3 | 36 |

- **Exactly reaching the target** ("juste fait") is a win with difference 0.

### 1.10 Scoring
```
diff     = |taker_points - needed|
won      = taker_points >= needed
base     = (25 + diff) * mult                    # mult: 1/2/4/6
sign     = +1 if won else -1
pab      = +10*mult if Petit au bout won by taker side
           -10*mult if won by defence; 0 otherwise   # independent of result
poignee  = sum(declared poignée bonuses) * sign     # goes to the winning side
chelem   = +400 / +200 / -200 as above; -200 if the defence made the chelem
S        = sign*base + pab + poignee + chelem       # taker's per-defender score
taker   += 3*S ; each defender -= S                 # zero-sum
```
- FFT check: a Prise failed by 7, with a poignée of 10 and the taker's Petit au bout: 25 + 7 + 20 − 10 = 42 to each defender, −126 to the taker. ✔
- FFT check: a Garde won by 8 with 2 oudlers, a poignée and Petit au bout: (25 + 8) × 2 + 20 + 20 = 106. The taker scores +318. ✔

### 1.11 Common variants that differ (PAGAT; not FFT)
- *Pousse* bid between Prise and Garde. With pousse, multipliers become ×1/×2/×4/×8/×12.
- No Prise: Garde is the lowest bid. Common in tournaments and in team duplicate, where passing is not allowed.
- Garde Contre ×5 instead of ×6. Fixed-value scoring: 80/160/320.
- Poignée values 10/20/40 or 10/20/30 (older).
- **Petit imprenable**: instead of cancelling a deal with the Petit sec, it is played like an Excuse.
- Cancelling a deal when the Excuse is the only trump.
- Misère bonus. "Petit chelem" bonuses.
- A version where an Excuse played to the last trick simply goes to the winner. In effect this is the same as FFT.
- Older "pass if not confident" advice: some players never declare a poignée they might lose (PAGAT).

---

## 2. Hand evaluation and bidding

### 2.1 Published numeric scales

**Scale A, le-tarot.fr** (LT-EVAL). It is evaluated on the 18 initial cards.

| Component | Points |
|---|---|
| **21** | 10 |
| **Excuse** | 7 |
| **Petit**, 7th trump or more (length incl. Petit) | 8 |
| **Petit**, 6th trump | 7 |
| **Petit**, 5th trump | 6 |
| **Petit**, ≤ 4 trumps | 0 |
| Each trump | 2 |
| Each big trump (16–21) | +2 |
| Each big trump in a sequence | +1 |
| King | 6 |
| Queen | 3 |
| Cavalier | 2 |
| Valet | 1 |
| King + Queen same suit (mariage) | 10 total (instead of 9) |
| Long suit (5 cards) | 5, +2 per card beyond the 5th |
| Void | 5 (only for Garde Sans / Contre) |
| Singleton | 3 (only for Garde Sans / Contre) |
| Doubleton | 1 (only for Garde Sans / Contre) |

- Short suits count only for Sans and Contre because the chien can change the shape.

| Bid | Threshold (Scale A) |
|---|---|
| Prise | ≥ 40 |
| Garde | ≥ 56 |
| Garde Sans | ≥ 71 |
| Garde Contre | ≥ 81 |

**Scale B, Ludicash** (LUDI). Thresholds are the same as Scale A, but the components differ.
- +2 per trump beyond the 4th.
- +2 per major trump (16–21).
- King 4.5 ("a likely trick worth ≥ 6").
- Queen 3.5.
- Mariage 11 or more.
- Oudlers carry no numeric weight. They change the target instead.
- Bands: < 40 pass, 40–55 Prise, 56–70 Garde, 71–80 Sans, > 80 Contre.

**Scale C, AAT rough count** (AAT): ≈6 for the 21 and for each King. ≈5 for a Queen protected by its King. 3–4 for each trump beyond the 6th.

**Crude minimums** (EXOTY, low trust):
- Garde: ≥ 7 trumps, ≥ 2 oudlers, strong in ≥ 2 suits.
- Sans: 8–9 trumps and 3 oudlers (or 2 with very long trumps).
- Contre: ≥ 10 trumps and 3 oudlers.

**Engine default** `[OWN]`: use Scale A, because it is the most complete and explicit. Calibrate the thresholds by self-play. Expose the per-component breakdown to the coach so it can explain the total.

### 2.2 Bidding heuristics

**BID-01 · taker · bid** · LT-EVAL, LUDI
- IF Scale A total < 40, THEN pass.
- IF 40–55, THEN Prise (see BID-02). IF 56–70, THEN Garde. IF 71–80, THEN Garde Sans. IF ≥ 81, THEN Garde Contre.
- WHY: the scale estimates how many points your hand will actually win against three opponents.

**BID-02 · taker · bid** · LT-CONTRAT, AAT. `[DISPUTED]` MATT argues Prise should stay allowed.
- IF the hand is only Prise-level, THEN either pass or bid Garde when it is close to Garde strength. Avoid Prise in competitive play.
- WHY: Prise has the same winning conditions as Garde but pays half, and it tells the defence your hand is weak.
- Engine: make this a parameter (`allowPrise`, `priseAggression`).

**BID-03 · taker · bid** · LT-MAIN
- IF you are choosing between hands, THEN value trump *height* over trump *count*. Five big trumps beat seven small ones.
- WHY: high trumps win tricks and protect your Petit. Low trumps just get overtrumped.

**BID-04 · taker · bid** · LT-MAIN
- IF you have no suit of 5 or more cards, THEN reduce your evaluation (Scale A already gives it 0). Prefer to pass a borderline hand.
- WHY: a long suit is what strips the defenders of trumps and stops you from being "débordé" (out-trumped).

**BID-05 · taker · bid** · LT-EVAL, AAT
- IF you hold the Petit with ≤ 4 trumps (after expecting ~1.5 from the chien), THEN give it 0 value and treat it as a liability.
- IF you will have fewer than 6 trumps after the écart, THEN plan to lose the Petit, or to use it early to trump.
- WHY: a poorly protected Petit is usually hunted and captured. You then lose 4.5 points, the oudler, and need 5–10 more points to win.

**BID-06 · taker · bid** · AAT
- IF you hold all three oudlers but have weak trumps, THEN do not treat the hand as automatic. Assume the Petit will be lost.
- WHY: oudlers lower your target, but without trump control the Petit falls and the 36 target becomes 41.

**BID-07 · taker · bid** · AAT
- Required suit control by oudler count:
  - 3 oudlers: you control 1 suit.
  - 2 oudlers: 2 suits.
  - 1 oudler: 3 suits.
  - 0 oudlers: 3 suits, and the defence held to 4–5 tricks.
- IF the hand falls short of this, THEN downgrade by one level or pass.
- WHY: each missing oudler costs 5–15 points of target, which only tricks in the side suits can make up.

**BID-08 · taker · bid** · LT-CONTRAT, AAT. Formula is `[OWN, derived]`.
- When evaluating a Garde, treat the chien as average.
- Expected trumps in the chien = 6 × (22 − T_hand) / 60, where T counts the Excuse.
- Expected points in the chien = 6 × (91 − P_hand) / 60.
- Sources give ~1.5 trumps and 5–7 points.
- WHY: you are bidding on 24 cards, but 6 of them are unknown. Hoping for a miracle chien is how takers fail.

**BID-09 · taker · bid** · LT-CONTRAT, FFT12
- IF considering Garde Sans, THEN count the chien's expected points as yours (a reserve), but **no écart**: your 18 cards must win on their own shape.
- WHY: a Sans gets the chien's points but not its cards, so you cannot fix your weaknesses.

**BID-10 · taker · bid** · LT-CONTRAT, FFT12
- IF considering Garde Contre, THEN bid it only if your 18 cards plus the points you can take from the defence reach the target **while the chien's points (~5–7) go to the defence**.
- WHY: the chien works against you, and the ×6 multiplier makes a failure very expensive.

**BID-11 · taker · bid** · LT-CONTRAT
- IF you are tempted by Sans or Contre *because you have a void*, THEN require a safe Petit as well: either a singleton Petit you can play early, or a large trump holding.
- WHY: a void alone does not make an overbid, and losing the Petit is multiplied by 4 or 6.

**BID-12 · taker · bid** · LT-CONTRAT. The EV framing is `[OWN]`.
- IF Garde and Garde Sans both look winnable, THEN compare EV. Sans doubles the base and the Petit au bout, but removes the écart and your control over the chien.
- WHY: the poignée bonus is the same at every contract. A marginal Sans can be worth less than a safe Garde.

**BID-13 · taker · bid** · AAT
- IF you are unsure between two levels, THEN pick the lower one. Never bid Sans or Contre on hope.
- WHY: beginners overbid, fail, and then swing to over-caution. Steady bidding wins more over many deals.

**BID-14 · taker · bid** · AAT
- IF your trumps are weak but your honours are strong (kings, K-Q pairs), THEN count only the side-suit **entries** (K, K-Q, D-C sequences) as real value.
- WHY: without trump control you need ways back into your hand, or your long suit dies.

**BID-15 · taker · bid** · LUDI
- IF two strong criteria are present (for example 7+ trumps *and* a strong long suit), THEN a Garde is usually justified even if raw honour points are modest.
- WHY: trump length plus a long suit is the classic winning engine.

**BID-16 · any · bid** `[OWN]`
- IF an earlier player bid, THEN overbid only with a real overbid hand. Their bid tells you the trumps and oudlers are concentrated in their hand.
- WHY: a bidder ahead of you means a strong opponent sitting in the defence. Your hand is worth less than its count suggests.

**BID-17 · any · bid** `[OWN]`
- IF all players before you passed and you are the last to speak with a borderline Prise/Garde hand, THEN lean toward bidding.
- WHY: the alternative is a redeal worth 0. Three passes also suggest no single opponent is very strong.
- Weak heuristic. Tune it in self-play.

---

## 3. Taker strategy

### 3.1 Écart construction

**ECA-01 · taker · écart** · AAT, LT-ECART
- Decide your play plan first (which suit to establish, how many trumps you need), *then* choose the six cards.
- WHY: the écart serves the plan. Discards chosen at random produce a hand with no plan.

**ECA-02 · taker · écart** · MICHEL, LT-ECART
- IF it is possible, THEN create one void (coupe). Discard first from a **dead suit** (couleur morte, no honours).
- WHY: a void lets you trump the defence's points in that suit and saves your own losers.

**ECA-03 · taker · écart** · MICHEL, LT-ECART, SHX-GDK
- IF you have fewer than 8 trumps and no very solid long suit, THEN do **not** create two voids. Even one can be risky with a medium trump holding.
- WHY: every trump you use to ruff shortens you. The defence then out-trumps you ("débordé") and runs your long suit.

**ECA-04 · taker · écart** · MICHEL
- IF you hold only 2 safe oudlers with 5 trumps and the chien brought nothing, THEN avoid creating a void.
- WHY: you will be out-trumped very quickly.

**ECA-05 · taker · écart** · MICHEL
- IF your long suit has 6 or more cards, THEN keep it **whole**, cavalier and valet included. Prefer to keep it over a singleton elsewhere.
- WHY: losing a cavalier in a long suit that pulls trumps beats keeping a singleton that may lose a K, Q or C.

**ECA-06 · taker · écart** · MICHEL
- IF you hold a small mariage (Q-C or Q-C-V) in a side suit, THEN keep it, unless your trumps are huge and it is your only loser.
- WHY: once the King has fallen, Q-C becomes two tricks. Discarding it throws away future points.

**ECA-07 · taker · écart** · AAT, LT-ECART. Banking logic is `[OWN]`.
- Put **fragile points** in the écart: an unguarded Queen or Cavalier (singleton or doubleton), or a Valet in a short suit.
- WHY: écart points are yours for sure. A lone Queen played at the table is usually captured.

**ECA-08 · taker · écart** · LT-ECART
- IF your trumps are weak and the chien suggests the defence will lead trumps, THEN keep your honours.
- IF the defence is unlikely to lead trumps, THEN discard intermediate honours instead.
- WHY: if trumps get drawn early, your honours later win tricks. Otherwise they get ruffed.

**ECA-09 · taker · écart** · LT-ECART, MICHEL
- To aim for Petit au bout (Petit in a holding of at least 7 trumps), THEN make at most one void. You may keep a non-King singleton or a King doubleton.
- WHY: you must still hold trumps at the end. Ruffing too often uses them up.

**ECA-10 · taker · écart** · LT-ECART
- Keep a **singleton King** (it controls the first round, then you ruff). A **K-Q-x** holding with a medium trump hand is good.
- With non-touching honours (K-C, D-V, K-10), do not lead the suit yourself. Wait for the defence to lead it, then finesse (impasse).
- WHY: these holdings win the most points when someone else opens the suit.

**ECA-11 · taker · écart** · MICHEL
- IF you hold 3 oudlers with 9 trumps but no long suit and few side points, THEN make only one void and keep the other three suits at 3 cards each.
- WHY: with 36 needed, the few points in the écart plus the points you trump in your void can be enough. Shape matters more than voids.

**ECA-12 · taker · écart** · SHX-GDK
- Discard from **gappy** suits rather than connected ones. Keep isolated honours only if needed, especially ones the defence saw in the chien.
- WHY: connected cards (D-C-V) make tricks. Gaps lose to the defence's honours.

**ECA-13 · taker · lead** · MICHEL
- IF you discarded 1–2 cards of a suit (it is now short), THEN play that suit early.
- WHY: you get rid of losers before the defence reads your plan, and you set up ruffs.

**ECA-14 · taker · écart** · AAT. Defence-side inference.
- Remember what the defence infers from the shown chien:
  - No trumps in the chien → they expect you to hunt their Petit.
  - 3 or more trumps in the chien → they will protect it.
  - A suit with ≥ 3 cards in the chien → they avoid leading it.
- WHY: discarding against the defence's expectations helps you mislead them.

### 3.2 Card play (attack)

**TKR-01 · taker · lead** · LT-PLAN. Plan matrix.
- Strong trumps + strong points → lead trumps to exhaust the defence, preferably from within a sequence. Play your rare losers early. Petit au bout is likely.
- Strong trumps + weak points → **do not** draw trumps until your side losers are gone. Once your long suit is established, draw trumps. Petit au bout is possible if your trumps are masters.
- Weak trumps + strong points → play your **long suit** to exhaust the defence's trumps. Do not play your short suits. Petit au bout only if conditions are favourable.
- Weak trumps + weak points → play the long suit every time you get the lead. **Use the Petit to trump at the first chance.** You need help from the defence's mistakes.
- WHY: you exploit your strengths and cover your weaknesses. The type of hand decides the whole plan.

**TKR-02 · taker · lead** · MICHEL
- Never start by cashing all your Kings and master trumps.
- WHY: it removes your entries and sets up the defence's cards. You end up giving the lead back with only losers left.

**TKR-03 · taker · lead** · MICHEL, AAT
- IF your trump count is medium and you have a strong long suit, THEN lead the long suit and keep leading it.
- WHY: each round forces defenders to trump or discard. Their trumps go, and your low cards become winners.

**TKR-04 · taker · lead** · MICHEL
- IF you have a strong long suit *and* a fine trump hand, THEN use one of two plans:
  - (a) lead one middle trump (10–13) "to see", then establish the suit, then draw trumps once you are sure to close;
  - (b) establish the suit first, then draw trumps at a level that drops the defence's big ones.
- WHY: you find out where the trumps are before you commit the master trumps.

**TKR-05 · taker · lead** · MICHEL, AAT
- Never play all your trumps before you have eliminated your losers in side suits.
- WHY: once you are out of trumps, the defence cashes every loser you still hold.

**TKR-06 · taker · lead** · MICHEL
- After showing a poignée, assume each defender may hold about 4 trumps. Cash master trumps from the top only if you hold the **4 highest**. Otherwise lead **under** first:
  - once if you hold the top 3;
  - twice if you hold the top 2;
  - three times if you hold only one of the top 4.
- Watch for 2–3 big trumps falling together.
- WHY: you make the defenders spend their high trumps on each other before your masters come out.

**TKR-07 · taker · lead** · AAT
- Do not lead trumps unless you control the side suits, even with strong trumps.
- WHY: drawing trumps just lets defenders discard their points safely in your unprotected suits.

**TKR-08 · taker · lead** · AAT
- Do not lead a singleton King or from honour doubletons.
- WHY: those cards are your entries. Leading them early wastes them.

**TKR-09 · taker · follow** · AAT
- IF you lack trump control, THEN give up points in order to ruff.
- WHY: those points were lost anyway. The ruffs keep you in the fight for trump control.

**TKR-10 · taker · lead** · LT-PLAN, SHX-GDK
- With a very strong hand you may **"enfumer"**: lead a short suit as if it were long, or a suit whose honours you discarded.
- WHY: the defence keeps its honours back thinking you will run the suit. Then you trump them later.

**TKR-11 · taker · follow** · AAT
- IF a defender trumps your King, THEN do not panic.
- WHY: the ruffer may be short of trumps, which helps you take control later.

**TKR-12 · taker · any** · AAT, SHX-GDK
- Play the **Excuse early**. Good moments:
  - on a defence trump lead;
  - on a trick you cannot win ("Excuse gratuite", for example when a defender leads the 21);
  - when following would cost you points.
- Never keep it for the last trick.
- WHY: an Excuse played at the last trick goes to the opponents (FFT). Waiting only reduces your chances to play it for free.

**TKR-13 · taker · endgame** · AAT. Mechanics are `[OWN]`.
- Petit au bout is worth only 10 × multiplier (20 on a Garde). Go for it only when it is nearly safe:
  - at trick 17, the defenders' trumps are known to be 0 (by counting);
  - you can win trick 17 and keep the Petit for trick 18, or you are void in the suit that will be led.
- WHY: trying for it puts more points at risk than it earns. If it fails, the defence gets the bonus *and* the oudler.

**TKR-14 · taker · lead** `[OWN]`
- IF your Petit is threatened (few trumps), THEN use it to trump early in a defence suit (with the 0.5–4.5 points of the trick), or play it under a master trump you lead, when the defence has no higher trump left to play.
- WHY: an oudler secured early is worth 4.5 points plus 5–10 points off your target.
- Related source: LT-PLAN "couper le Petit à la première occasion".

**TKR-15 · taker · lead** · AAT
- IF you are not holding the Petit but have strong top trumps (21-20-19), THEN hunt the Petit by leading high trumps, *only if your side suits are safe*.
- WHY: otherwise the defence out-trumps you late and you win nothing.

**TKR-16 · taker · bid / announce** · FFT12, PAGAT. EV is `[OWN]`.
- Poignée: announce if P(win) is clearly above 0.5. The bonus goes to the winner, so for 20 points it is an EV of +20 × (2P − 1) per defender.
- Subtract an "information cost": showing 10+ trumps tells the defence your exact trump holding.
- Default: announce when P(win) ≥ 0.65, and always with masters (where the information barely helps them).
- WHY: a poignée on a losing deal pays the defence. It also tells them which trumps you lack.

**TKR-17 · taker · bid / announce** · SHX-GDK (search snippet), FFT12. EV is `[OWN]`.
- Chelem: announce only if the hand after the écart has no possible loser. That means a master sequence in trumps long enough to strip the defence, and every side suit either void or headed by master cards long enough to run.
- EV versus not announcing: +200 if it succeeds, −200 if it fails, plus the first lead. So announce when P ≥ ~0.5 *and* the lead helps. In practice, announce only near-certain hands.
- WHY: a chelem is very rare with 4 players. Announcing a doubtful one turns a big win into a loss of 200 × 3.

**TKR-18 · taker · endgame** · FFT12
- When going for a chelem with the Excuse, keep it for the **last trick** (it wins). Bring the Petit au bout in the **second-to-last** trick.
- WHY: this is the special chelem rule. Elsewhere, an Excuse played last is lost.

**TKR-19 · taker · follow** · SHX-GRZ
- Endplay ("remise en main"): late in the deal, give the lead to a defender who has to open a suit that helps you.
- WHY: your honours then win tricks they could not win by leading them yourself.

**TKR-20 · taker · lead** · AAT
- Keep your hand hidden. Watch for defence signals and mix up your play. Do not run one suit mechanically when you are short of trumps.
- WHY: the defence relies on signals and inferences, and you can disrupt them.

**TKR-21 · taker · follow** · SHX-GDK
- Second to play behind a defender who leads low in a suit where you hold a non-touching honour: let it run (filer) or finesse with the lower honour, based on what has already been played.
- WHY: you play last among the remaining honour holders, so you can win cheaply.

---

## 4. Defence strategy

### 4.1 Global principles

**DEF-01 · defender · any** · LT-DEF
- Defend actively ("la meilleure défense, c'est l'attaque"): aim to take the taker's points, not only to save yours.
- WHY: passive defence lets the taker keep everything he already has.

**DEF-02 · defender · any** · MATT, AAT `[src]`
- The cards the taker does not hold, the defence holds.
- IF you have many trumps and few points, THEN assume your partners hold points and few trumps, and the reverse also holds.
- Use this to decide your role: trump-keeper, point-supplier, or suit-holder.
- WHY: the three defending hands complement each other. Playing as a team beats three separate duels.

**DEF-03 · defender · any** · JTEL-DEFAUS, MATT
- Roles:
  - the defender with the most trumps keeps them to protect honours (the "capitaine");
  - the honour-rich defender supplies the points;
  - the defender with a long suit keeps it and discards the others.
- Partners do not discard the same suit a teammate has discarded.
- WHY: the hands should complement each other, not overlap. Someone must keep a stopper in every suit.

**DEF-04 · defender · any** · FFT12, MICHEL
- **Main forte** (strong defensive hand). It shows itself by one of:
  - leading a King;
  - leading the suit of a King seen in the chien, or the chien's long suit;
  - an odd trump lead;
  - "disobedience" (not returning partner's suit when taking the lead).
- Partners then follow its line strictly.
- WHY: the defence needs a single plan, and the strongest hand chooses it.

**DEF-05 · defender · follow** · MICHEL
- When the main forte leads a suit, the other defenders keep playing that suit while they can.
- IF the main forte trumps a defence suit with a small trump, THEN stop leading that suit.
- WHY: you support its plan, and its small ruff says "this suit hurts my hand".

**DEF-06 · defender · any** · AAT
- You are "strong" with ≥ 5 trumps plus a held suit (tenue). Otherwise you are a support hand.
- WHY: this short classification decides your leads (DEF-10/11) and whether you take the lead.

### 4.2 Opening leads and seat play

**DEF-10 · defender · lead** · AAT, MICHEL
- Strong hand → lead your **longest/dominant** suit.
- Weak hand → lead a **short** suit, or a card from a doubleton (Q-C or C-V).
- WHY: the strong hand looks for the taker's void and sets up its trumps. The weak hand avoids leading away the points the strong hand needs.

**DEF-11 · defender · lead** · JTEL-DEF
- Priority lead: the suit of your King.
  - IF you hold fewer than 4 cards in that suit, or ≥ 6 trumps, THEN lead the King.
  - IF you hold more than 4 cards in it, THEN lead small.
  - Without a King, lead your long suit.
- WHY: you put yourself in the taker's shoes ("double faculté"). A King left alone in a suit the defence is long in usually marks the taker's void.

**DEF-12 · defender · lead (fond)** · MICHEL, JTEL-FOND
- Fond's obvious leads:
  - your dominant suit, if you hold the main forte;
  - a trump, if you hold ≥ 6 trumps including one big one (protecting the Petit);
  - a trump, if the chien held a Petit 3rd/4th and you hold the Excuse;
  - the Queen from a K-Q suit of ≥ 4 cards, to look for the taker's void.
- WHY: fond's lead should find the void, weaken the taker, give away no free trick, and not hinder the main forte.

**DEF-13 · defender · lead** · MICHEL, JTEL-FOND. Forbidden leads.
- a suit where you hold a doubleton Queen (Q-x);
- a very long suit with no honour (especially when you are weak in trumps);
- a big trump without being the main forte;
- the suit of a King seen in the chien (unless you are the main forte);
- a suit headed by a Queen and/or Cavalier (unless main forte);
- a suit shown heavily in the chien;
- a trump when the chien held many trumps or points;
- a suit where you hold K-3rd or K-4th with no other honour;
- the 21 (in principle);
- a singleton (unless your Petit is in great danger).
- WHY: each of these either sets up the taker's honours, wastes your stoppers, or gives him a free trick.

**DEF-14 · defender · lead (milieu)** · MICHEL
- Lead the 21 if you hold no other big trump to protect it. Lead a medium suit without its King when your hand is weak. Avoid showing an honour with your lead.
- WHY `[OWN interpretation of MICHEL]`: the 21 can never be captured. Played early, it gives a partner who holds the Petit a safe trick to drop it under. With no other big trump, you have no better time to play it.

**DEF-15 · defender · lead (devant)** · MICHEL. `[DISPUTED]` FFT/AAT signal honours with low leads (see DEF-30).
- Do not announce an honour with your lead, because the taker plays right after you.
- Lead the 21 if you are short in trumps with no big trump to protect it, or if you are short and hold the Petit.
- Default lead: the suit where the chien held a lone or 2nd Queen, or lead under a King-4th when weak in trumps.
- WHY: the taker plays right after you and can use your signal against you.

**DEF-16 · defender · lead** · JTEL-FOND, AAT, MICHEL. `[DISPUTED]` MATT leads small trumps by default.
- Do not lead trumps unless you **protect the Petit** (you hold 19, 20 or 21, maybe the 18) and have enough trumps.
- Exception (JTEL-FOND): the "three trumps" rule, when the chien and the taker's play suggest it and there is no obvious suit lead.
- WHY: a trump lead without protection may push your own side's Petit into the taker's trumps.
- See D-1 in §4.8.

**DEF-17 · defender · lead** · AAT
- Avoid leading suits the taker discarded into (seen as void in the chien analysis), or suits where the chien showed the King.
- WHY: those suits give the taker free tricks or entries.

**DEF-18 · defender · lead** · MATT `[src]`
- Seat economics:
  - Only devant (the opener, before the taker) should open new suits where it does *not* hold the honours. Partners behind the taker then catch his intermediate honours.
  - Milieu/fond suit leads cost up to 2 pts per low card and gain nothing (by MATT's model).
- WHY: when devant leads, the taker must commit before two defenders play. When fond leads, the taker plays last and sees everything.
- `[DISPUTED]` in strength, but consistent with MICHEL's seat-specific rules.

**DEF-19 · defender · follow** · MICHEL, AAT
- Do not return to a suit the taker led, unless you are sure your side can ruff it, or you hold the suit with trump control.
- WHY: it is his long suit, and returning it helps him establish it.

**DEF-20 · defender · follow** · MICHEL
- Never play your King in a suit the taker led, unless you hold K-Q.
- WHY: he probably led it to drive out the King. Keep it for when he is void, or use it as a later entry.

**DEF-21 · defender · follow** · MICHEL
- When the taker leads and you are not the main forte, avoid taking the lead. But never let him have a free trick: cover his 10 with a Valet, his 9 with a 10.
- Unload your honours in his suit by the 2nd round at the latest, unless you hold the suit.
- WHY: you deny him cheap tricks without taking the lead, which would force you to open a suit.

**DEF-22 · defender · lead** · JTEL-DEF, SHX-DEF
- Avoid opening every suit. IF you already know the taker's two voids and his long suit, THEN never lead the fourth suit.
- WHY: each new suit you open lets him make intermediate honours.

### 4.3 Trump play in defence

**DEF-23 · defender · lead / follow** · JTEL-DEF, LT-SIG
- Make the taker **ruff first**. Lead his void suit ("jouer dans la coupe") without handing him the lead for nothing.
- WHY: every ruff shortens his trumps. Fewer trumps means less chance of hunting the Petit and of controlling the end.

**DEF-24 · defender · lead** · SHX-2P1, JTEL-DEF, AAT. **2 pour 1.**
- Conditions: the taker's void is known *and* a partner sits behind him with big trumps.
- Pattern:
  1. lead his void suit;
  2. he ruffs;
  3. the partner over-ruffs;
  4. lead a trump back;
  5. repeat.
- Use it when: the taker ruffed low early; or the chien showed no trumps; or a defender promised a strong hand (odd trump lead); or you hold several big trumps.
- Not when: the taker's trumps look strong; or partner's trump lead said "no plan"; or partners have no clear understanding.
- WHY: the taker spends two trumps for each one of yours and loses control.

**DEF-25 · defender · follow** · MICHEL
- After a trump lead by fond (with Petit protection), the last defender before the taker (devant) plays their **biggest** trump, unless they are the main forte protecting their hand. The others should not lead trumps again.
- WHY: this forces the taker's high trumps out under pressure, and the Petit can then be played under a partner's big trump.

**DEF-26 · defender · follow** · MICHEL
- On a trump led or re-led by milieu, devant does **not** play a big trump (16–20), unless they hold the Excuse, and even if they hold the Petit.
- WHY: the big trump is worth more later behind the taker. Wasting it lets him win the trick cheaply.

**DEF-27 · defender · follow** · MICHEL
- The main forte never leads its big/master trumps. It leads **small** trumps to strip its partners. The weak hands then dump their big trumps and later charge points on the main forte's master trumps.
- WHY: you move the trump power into one hand so that partners are free to discard (charge).

**DEF-28 · defender · follow** · MICHEL
- IF you must ruff early, THEN ruff with an **intermediate** trump (12–17).
- WHY: you save your small trumps for over/under-ruff tactics and your big ones for the main forte. You do not block partners.

**DEF-29 · defender · follow** · MICHEL, AAT. The taker leads trumps.
- With the Petit: play the minimum needed to overtrump ("monter à la pointure"). Always do so if you are the only one able to defend it (≥ 5 trumps including 2 big).
- Without the Petit: play the minimum needed, or the Excuse; or a big trump if the chien or a poignée gave clues.
- Beware a low trump lead by the taker: it may be a preliminary round before he cashes 2–3 masters to catch the Petit.
- AAT: IF you ruffed in front of the taker and he over-ruffs, THEN next time play your highest trump.
- WHY: you keep the trumps that matter and avoid falling into the hunt.

### 4.4 Signalling (FFT recommended system + common additions)

**DEF-30 · defender · lead** · FFT12, LT-SIG, AAT
- Suit lead of **As–5** = promises a **King or Queen** in that suit. Lead of **6–10** = denies both.
- WHY: your partners can tell whether to keep or unload their honours in that suit.

**DEF-31 · defender · lead** · FFT12, LT-SIG, AAT
- **Odd** trump lead = "I hold ≥ 7 trumps, play trumps".
- **Even** trump lead (early) = fewer than 7, a "proposal" only.
- AAT details: the trump **4** = < 7 trumps + one of the 3 big ones + two held suits. The trump **5** = ≥ 7 trumps + one of the 3 big ones + one held suit.
- WHY: the odd/even code tells partners whether to keep playing trumps.

**DEF-32 · defender · follow** · FFT12
- In the **taker's** suit, playing **descending** (high then low) = "I hold 5 cards (tenue 5e), lead trumps".
- WHY: once one defender holds the suit, the others can trump or discard safely. Drawing trumps stops the taker's long suit.

**DEF-33 · defender · follow** · FFT12, LT-SIG
- In a **defence** suit, playing **descending** = doubleton. It accepts that the suit be continued so you can over- or under-ruff on the 3rd round.
- WHY: your partner knows you will trump the third round.

**DEF-34 · defender · follow** · FFT12, AAT
- **Excuse** on the taker's suit lead (1st or 2nd round) = "I hold the suit, lead trumps".
- **Excuse** on the defence's first trump lead = **"stop trumps"**.
- AAT: the Excuse on a *later* trump round shows a higher trump, so partners do not waste two big ones.
- WHY: the Excuse costs no trick, so it is a free signal.

**DEF-35 · defender · follow** · LT-SIG, MICHEL, MATT. `[DISPUTED]` AAT warns against this signal.
- To signal that you hold the **Petit**: play your **biggest** trump on the first trump round, then the rest in descending order. Michel also allows putting the Excuse on the first trump round, or ruffing the taker's suit with your biggest trump.
- WHY: partners stop hunting and try to protect it. You also free yourself to play the Petit under their big trump.
- AAT's warning: unloading big trumps can cost the very trump that would have saved the Petit, and a big trump in front of the taker does not reliably mean you hold the Petit.

**DEF-36 · defender · lead / follow** · LT-SIG
- Trump sequences:
  - When leading from a sequence, lead the **top** of it. It promises the next one down and denies the one above.
  - When ruffing, use the **bottom** of the sequence (it denies the next one below).
- WHY: partners can tell exactly which big trumps you hold.

**DEF-37 · defender · follow** · JTEL-DEFAUS, OLONNE-D
- With master trumps, ascending order = "I am out-trumping (débordant) the taker. Do not charge; discard your losers in his suits". Descending order = "I am not out-trumping him. Charge now".
- WHY: partners learn whether the trick-taking will continue on your side.

**DEF-38 · defender · lead** · SHX-GRZ
- Voluntarily leading a King shows a fairly strong defensive hand.
- WHY: this is the same main-forte signal as in FFT12.

### 4.5 Discards (défausses) and charging

**DEF-40 · defender · follow** · LT-DEFAUS, JTEL-DEF
- Discard the cards that will never make a trick.
  - IF the taker is about to be out-trumped (débordé), THEN keep every point card that will make a trick.
  - IF he keeps trump control, THEN discard (charge) the points you will never make onto your partners' winning tricks.
- WHY: discarding converts points that would otherwise be lost into points for the defence.

**DEF-41 · defender · follow** · OLONNE-D, JTEL-DEFAUS
- Discard the **most endangered** points first: a lone Queen or Cavalier, a doubleton Cavalier, a King that does not hold its suit (K-2nd).
- IF the taker has two voids, THEN charge the most endangered points first.
- WHY: points that can still be saved later can wait. Points under threat cannot.

**DEF-42 · defender · follow** · OLONNE-D, JTEL-DEFAUS
- Discard first in the suits the **taker trumps** (his voids).
- WHY: he will never let those points win. Discarding is the only way to save them.

**DEF-43 · defender · follow** · OLONNE-D, JTEL-DEFAUS, AAT
- Do **not** discard points in a suit nobody has played yet. Exceptions: the cards are very short (a lone Queen or Cavalier), or the taker followed in the 3 other suits so the last one must be his void.
- WHY: he may hold that suit, and your Queen-5th would then have been a trick.

**DEF-44 · defender · follow** · OLONNE-D. Positive appel.
- Discard the King of a K-Q (or the Queen of a Q-C) in an unopened suit = "this is the taker's 2nd weakness, and I still hold it. Lead it".
- WHY: partners learn where to attack without anyone having to guess.

**DEF-45 · defender · follow** · OLONNE-D, MATT
- With no points to charge and no stopper to keep, discard one card per suit, starting with your **shortest** suit.
- WHY: your discards tell partners which suits you do *not* hold, so they keep those stoppers.

**DEF-46 · defender · follow** · MATT, JTEL-DEFAUS
- You may discard a master card so that you cannot be forced to take the lead.
- WHY: winning a trick you cannot exit from hands the taker his suit back.

**DEF-47 · defender · follow** · JTEL-DEF, AAT, OLONNE-D. **Charge.**
- When a defence partner is **sure** to win the trick, play your highest-value card (King > Queen > Cavalier > Valet) to that trick.
- Engine "safe-to-charge" test `[OWN]`: true when either
  - the taker has already played to the trick and a defender is currently winning, and every player still to play is a defender; or
  - the winning card is a master that the remaining players cannot beat (by count).
- WHY: the defence wins the trick anyway, so loading it with points is free.

**DEF-48 · defender · follow** · JTEL-DEF
- Against a poignée, unload your points **as early as possible**. The first honours to go are those in the taker's first void found.
- WHY: a taker with 10+ trumps will win most tricks late. Your points are only safe now.

**DEF-49 · defender · follow** · JTEL-DEFAUS, OLONNE-D. `[DISPUTED]` (see §4.8)
- Appel conventions disagree. Engine default:
  - "discard what you do not hold" (negative discard);
  - plus DEF-44's King/Queen appel;
  - no low-card positive appel.
- WHY: the simple negative system is understood by most players.

**DEF-50 · defender · endgame** · MICHEL
- Against a big hand or a chelem threat:
  - each defender first discards suits where they have no chance of a trick (a Valet-4th can make a trick only if kept 4th);
  - keep the Excuse as long as possible;
  - watch partners' discards so that someone keeps master cards in every suit the taker might hold;
  - remember the chien.
- WHY: a single trick stops the chelem, and a missing guard lets the taker run his suit.

### 4.6 The Petit in defence and the chasse au Petit

**DEF-55 · defender · any** · JTEL-DEF
- You hold the Petit:
  - with ≤ 4 trumps (Petit included), rely on partners to save it;
  - with ≥ 5 trumps, try to save it alone, especially with two big trumps (make the taker "pay" with his masters);
  - with ≥ 6 trumps and a strong hand, aim for the **defence's** Petit au bout.
- WHY: the right plan depends on whether you can outlast the taker in trumps.

**DEF-56 · defender · any** · JTEL-DEF
- Do not save the Petit at any cost. Forcing the taker to ruff many times can be worth more overall.
- WHY: if the Petit falls after the taker has used all his trumps, the defence often wins on points anyway.

**DEF-57 · defender · lead** · LT-SIG
- If you hold the Petit: tell partners (DEF-35), play into the taker's void (each ruff costs him a trump), and very rarely lead a short suit, especially if it is also short for the taker.
- WHY: an unknown Petit gets hunted by your own partners. A taker who ruffs a lot cannot catch it.

**DEF-58 · defender · lead / follow** · MATT
- If you hold the Petit, try to win the taker's lead tricks so you have the lead. Partners without the Petit let you take them.
- WHY: you then lead toward your plan (your short suit, or the taker's void) instead of reacting to his.

**DEF-59 · defender · lead** · MICHEL, MATT
- A defender holding the 21 but not the Petit may cash the 21 early so that a partner can drop the Petit under it, then lead a trump to show they do not hold the Petit.
- WHY: the 21 is the safest card to play the Petit under.

**DEF-60 · defender · lead** · MATT, AAT
- Read the chien:
  - Prise/Garde with 0–1 trumps in the chien → the taker is likely short, so hunting the Petit is attractive.
  - 3 or more trumps in the chien → he probably has a poignée. Stop playing trumps and protect your Petit.
- WHY: the chien tells you how long his trumps are.

**DEF-61 · defender · any** · MATT, JTEL-DEF
- If a poignée is shown:
  - the defence usually stops leading trumps;
  - note which big trumps are missing from it;
  - **Excuse included** in a 10-card poignée ("fermée") → he holds no other trump, so you know them exactly, and you count down his 8 side cards;
  - **10 trumps without the Excuse** ("ouverte") → he may hold more.
- WHY: you can count his hand exactly and stop wasting trumps.

**DEF-62 · defender · follow** · MICHEL
- A defender may **sacrifice the Petit** to keep 1–2 big trumps that will win tricks charged by partners.
- WHY: two big trumps loaded with Kings can be worth more than the 4.5 + target effect of the Petit (decide by count).

**DEF-63 · defender · lead** · SHX-DEF
- Against a double poignée, forcing the taker to ruff rarely works. If he is not drawing trumps, a trump lead may be better, hoping he still has losers you can discard on. Do not make either option a fixed rule.
- WHY: with 13+ trumps he can afford to ruff everything, but drawing trumps strips him of ruffs.

**DEF-64 · defender · follow** · LT-LONGUE
- As the capitaine (most trumps in defence):
  - be offensive;
  - lead trumps if you hold the taker's long suit;
  - if his long suit is your short suit, lead your long suit (preferably one with honours) instead;
  - over-ruff your long suit when a partner ruffs it (this drops his big trumps and strips your partner so they can discard), **except** if a partner signalled the Petit.
- WHY: your trumps are the defence's weapon. Use them to break his control, not to win cheap tricks.

**DEF-65 · defender · any** · AAT
- Do not stop a partner's ruff by trumping in yourself.
- WHY: you waste a trump and show the taker where the defence's strength is.

### 4.7 Excuse in defence

**DEF-70 · defender · any** · AAT
- Show the Excuse early. It tells partners whether the defence holds 1, 2 or 3 oudlers.
- WHY: the target shifts with the oudler count, so partners can judge how many points the defence needs.

**DEF-71 · defender · follow** · AAT
- Do not let the Excuse go "for free" to the taker's benefit, for example by playing it on a trick the defence would win anyway when it could have saved a point card later.
- WHY: the result of the contract often depends on it.
- (JTEL-DEF: with a "closed" poignée, never let the taker play the Excuse gratuitously.)

**DEF-72 · defender · endgame** · MICHEL, FFT12
- Against big hands, keep the Excuse to "lengthen" yourself in a suit. Never play it to the last trick (it changes sides).
- WHY: the Excuse is a safe exit and a stopper substitute. At trick 18 it becomes the taker's.

### 4.8 Where sources disagree (defence)

- **D-1 (trump leads).**
  - FFT-school (MICHEL, JTEL-FOND, AAT): no trump lead without Petit protection (19–21).
  - MATT: the defence leads a **small trump by default** (odd = play trumps, even = not), unless it holds the 21 or the chien showed ≥ 3 trumps. Its reason: "leading a suit gives the taker his Petit".
  - Engine default: FFT-school. Optionally make MATT an "aggressive defence" personality.
- **D-2 (showing honours on the lead from devant).** FFT/AAT: As–5 shows a King or Queen. MICHEL: from devant, do not announce an honour. Default: apply the FFT code from fond and milieu, and suppress it from devant.
- **D-3 (Petit signal by big trump).** LT-SIG, MICHEL and MATT support it. AAT says it costs the protective trump and does not reliably mean "Petit". Default: signal only when you hold ≥ 1 other big trump or the Excuse.
- **D-4 (positive appel).** Discarding a King/Queen honour (JTEL-DEFAUS case 1, OLONNE-D) versus discarding one low card in a suit you hold (JTEL-DEFAUS case 2). OLONNE-D notes that FFT signalling defines **no** discard-based honour signal, and recommends a team agreement (direct, or indirect by suit order). Default: DEF-49.
- **D-5 (excuse on the first trump round).** FFT says "demand stop". JTEL-DEF says it is a Petit-saving signal. These are compatible: stop *because* you hold or protect the Petit.
- **D-6 (Prise allowed).** LT-CONTRAT and AAT discourage it. MATT wants it kept. FFT allows it.

---

## 5. General card-play skills (counting and inference)

**GEN-01 · any · any** · FFT12. Inference rules (hard facts).
- A player who does not follow suit → void in that suit.
- A player who discards a non-trump on a suit lead → void in the suit **and** out of trumps.
- A player who plays a trump lower than the current best on a trump lead, or while over-ruffing is required → holds **no higher trump** than the current best.
- Store these facts per player.
- WHY: the rules force these plays, so they reveal hidden hands with certainty.

**GEN-02 · any · any** · FFT12. The count is `[OWN]`.
- Track 22 trump-like cards (21 trumps + Excuse): yours, those seen in the chien, those shown in a poignée or the écart, those played.
- Outstanding trumps = 21 − yours − played − seen (in the chien, on a Prise/Garde) − shown.
- WHY: knowing when the opponents are out of trumps decides when your Kings and long-suit cards become winners, and when the Petit is safe.

**GEN-03 · any · any** `[OWN]`
- Track the 4 Kings and 4 Queens per suit, and points played per side. Running target: taker_needed(oudlers) − taker_points_so_far versus points still in play.
- WHY: the contract is decided by points, not tricks. A trick with 0.5-point cards rarely matters.

**GEN-04 · any · any** · MATT. Card values in defence.
- In defence, low trumps are worth little: about 0.67 pts per trump while all 3 defenders still hold trumps.
- Once partners are void and can discard, the last defender's trumps can bring back up to ~10 pts each (two Kings charged).
- WHY: trumps matter because they let partners discard, not because they win a 2-point trick.

**GEN-05 · any · follow** `[OWN]`. Position in the trick.
- 2nd to play, nothing to protect → play low.
- 3rd → play enough to beat the 2nd card if your side needs the trick.
- 4th → win as cheaply as possible, or, if your side wins anyway, charge points (defence) or play your lowest losing card.
- WHY: the later you play, the more you know. Do not spend high cards before you have to.

**GEN-06 · defender · follow** · JTEL-FOND, MICHEL
- Defender 4th to play after the taker, with the taker winning: play your least valuable card (unless overtrumping wins it).
- Defender playing before the taker in a trick a partner leads: do not put points there unless the trick is guaranteed for the defence.
- WHY: points played in front of the taker are exposed to his ruff or his higher card.

**GEN-07 · any · endgame** · SHX-GRZ
- Keep an **exit card** so that you cannot be thrown in (endplayed). Unblock suits the taker may run.
- WHY: late in the deal, being forced to lead often costs a guarded honour.

**GEN-08 · any · endgame** · SHX-GRZ
- Squeeze: when an opponent must keep guards in two suits with fewer cards than needed, run your master cards so that they have to discard a guard.
- WHY: they cannot keep everything, so one guard has to go.

**GEN-09 · any · any** · SHX-GRZ
- Value **entries** (K, K-Q, master trumps, trump sequences). Q-x and C-x-x are unreliable entries. Spend tempo only when it builds your long suit.
- WHY: in close deals, trump control turns on who can regain the lead.

**GEN-10 · taker · endgame** `[OWN]`
- "Fermer": when the count shows the defence cannot win another trick (no trumps left, and your side suits are masters), run everything from the top.
- If it is not certain, keep the master trumps for last.
- WHY: closing early guarantees the remaining points. Doing it too early lets a hidden trump take a King.

**GEN-11 · any · any** · LT-PLAN
- Law of symmetry: if your own hand has a very irregular shape (two singletons), expect irregular distributions elsewhere (bad trump splits, voids).
- WHY: unusual shapes cluster in the same deal, so plan for bad splits.

**GEN-12 · any · any** · LT-ENTAME
- Before the first lead, compare the chien with your hand. The chien reveals the taker's void about 4 times in 5.
- WHY: the cards shown in the chien are the best early information you get.

---

## 6. Hand-level game plan templates (coach "first look")

Compute these features, pick the matching template, and show its plan along with the IDs of the heuristics it relies on.

Features:
- `T` = trumps (Excuse excluded)
- `big` = trumps ≥ 16
- `O` = oudlers
- `petitSafe` = Petit in a holding of 7 or more trumps, or Petit absent
- `long` = longest suit length
- `voids`, `singletons`
- `honourPts` = K/Q/C/V points
- Main-forte test (defence): `T ≥ 5` plus a held suit (DEF-06)

### 6.1 Taker templates (after the écart)

| # | Profile | Plan | Key IDs |
|---|---|---|---|
| T1 | Strong trumps (T ≥ 9, big ≥ 3) + strong points | Draw trumps from a sequence. Clear your few losers. Aim for Petit au bout. Consider a poignée. | TKR-01, TKR-06, TKR-13, TKR-16 |
| T2 | Strong trumps + weak points | Clear your losers and establish the long suit first. Draw trumps only after that. | TKR-01, TKR-05, TKR-04 |
| T3 | Medium trumps (6–8) + good long suit (≥ 5) | Run the long suit to strip trumps. Ruff once. Keep masters for control. | TKR-03, ECA-03, ECA-05 |
| T4 | Weak trumps (≤ 6) + strong honours | Run the long suit. Keep entries. Avoid short suits. Petit au bout unlikely. | TKR-01, TKR-08, TKR-09 |
| T5 | Weak trumps + weak points | Damage control. Use the Petit to ruff ASAP. Long suit at every lead. Play the Excuse early. | TKR-01, TKR-14, TKR-12 |
| T6 | 3 oudlers, ~9 trumps, no long suit | One void, the other suits kept 3 long. The 36 target is met by the écart plus the points you trump. | ECA-11 |
| T7 | Petit unprotected (≤ 5 trumps incl. Petit) | Play to secure the Petit early (ruff with it, or play it under your own master). | TKR-14, BID-05 |
| T8 | Petit missing, top trumps held (21-20-19) | Hunt the Petit with top trumps only after your side suits are secure. | TKR-15, TKR-07 |
| T9 | Poignée shown | Lead under your top trumps the right number of times. Expect up to ~4 trumps per defender. | TKR-06 |
| T10 | Near-perfect hand | Check the chelem conditions. Announce only if there is no loser. | TKR-17, TKR-18 |

### 6.2 Defender templates (at first sight + after the chien)

| # | Profile | Plan | Key IDs |
|---|---|---|---|
| D1 | Main forte (T ≥ 5, big trump, held suit) | Lead your dominant suit or a King (signal strength). Lead small trumps to strip partners. Keep your masters. | DEF-04, DEF-10, DEF-27 |
| D2 | Capitaine (most trumps), taker's long suit held | Lead trumps. Over-ruff your long suit. Guard the Petit if it was signalled. | DEF-64, DEF-32 |
| D3 | Holding the Petit, T ≤ 4 | Signal it. Play into the taker's void. Let partners protect it. Never lead your short suit. | DEF-55, DEF-57, DEF-35 |
| D4 | Holding the Petit, T ≥ 5 with 2 big | Defend it alone. Overtrump with the minimum. Aim for the defence's Petit au bout if T ≥ 6. | DEF-55, DEF-29 |
| D5 | Honour-rich, few trumps | Point supplier. Find the taker's void early. Charge on partners' sure tricks. Discard the endangered honours first. | DEF-41, DEF-42, DEF-47 |
| D6 | Weak hand (few trumps, few points) | Lead short suits or doubletons. Ruff with intermediate trumps. Do not take the lead on the taker's lead. | DEF-10, DEF-28, DEF-21 |
| D7 | Taker showed a poignée | Stop trumps. Count his side cards. Unload points early. Keep the Excuse. | DEF-61, DEF-48, DEF-63 |
| D8 | Chien with 0–1 trumps, taker on Prise/Garde | Hunt the Petit (odd trump, 2-pour-1) if you protect it. | DEF-60, DEF-24, DEF-31 |
| D9 | Chien with ≥ 3 trumps | Expect a poignée. Hide or protect the Petit. Lead suits, not trumps. | DEF-60 |

---

## 7. Common beginner/intermediate mistakes (coach corrections)

| ID | Mistake | Correction (why) | Sources |
|---|---|---|---|
| MIS-01 | Bidding on oudler count alone ("I have 2 bouts, I take") | Oudlers lower the target, but trumps and a long suit actually win the points. Evaluate everything. | AAT, LT-MAIN |
| MIS-02 | Bidding Garde with a Petit 4th hoping for 2 trumps in the chien | On average the chien holds about 1.5 trumps, and a weak Petit gets hunted. | MATT, BID-08 |
| MIS-03 | Two voids with 6–7 trumps | You get out-trumped, the defence runs your long suit. Make one void at most. | MICHEL, LT-ECART |
| MIS-04 | Cashing all Kings and top trumps first | You lose your entries and set up the defence. Clear your losers first. | MICHEL |
| MIS-05 | Keeping the Excuse to the end | Played to the last trick it goes to the opponents. Play it early, ideally for free. | FFT12, AAT |
| MIS-06 | Chasing Petit au bout at any price | It is worth only 10 × multiplier, and a failure gives the bonus and the oudler away. | AAT |
| MIS-07 | Defender opening a new suit from the wrong seat | Suits led from fond or milieu give the taker free intermediate honours. Let devant open suits. | MATT, MICHEL |
| MIS-08 | Leading trumps in defence without protecting the Petit | Your own side's Petit may fall. Lead trumps only with 19–21 behind it. | JTEL-FOND, AAT |
| MIS-09 | Returning the taker's suit | It helps establish his long suit. Return it only to make him ruff, or with a 5-card holding and trump control. | MICHEL, AAT |
| MIS-10 | Charging points before the trick is safe | Points in front of the taker get trumped. Charge only when the defence surely wins (DEF-47). | JTEL-DEF, OLONNE-D |
| MIS-11 | Discarding honours in a suit nobody has played | The taker may hold that suit. Discard in his voids first. | OLONNE-D, JTEL-DEFAUS |
| MIS-12 | Two defenders discarding the same suit | Nobody guards it any more, and he runs it. Complement each other. | JTEL-DEFAUS, MATT |
| MIS-13 | Defender trumping in on a partner's ruff | It wastes a trump and reveals strength. Let the partner win. | AAT |
| MIS-14 | Showing a poignée on a doubtful contract | The bonus goes to the winner, and showing reveals your trumps. | PAGAT, TKR-16 |
| MIS-15 | Ignoring the chien when choosing the lead | The chien shows the taker's void 4 times in 5, and shows which suits to avoid. | LT-ENTAME, AAT |
| MIS-16 | Signalling inconsistently | Every card should carry a meaning. Use one system (FFT §4.4). | LT-SIG, FFT12 |
| MIS-17 | Playing the King on the taker's lead in his suit | He led it to drop your King. Keep it unless you hold K-Q. | MICHEL |
| MIS-18 | Saving the Petit at any cost | Making the taker ruff repeatedly often wins the deal even if the Petit falls. | JTEL-DEF |

---

## 8. Rule decisions the engine must fix

1. **Prise allowed?** FFT allows it. Some tables and team play drop it. Default: allowed.
2. **Garde Contre multiplier**: ×6 (FFT) or ×5 (variant). Default: ×6.
3. **Petit sec**: cancel and redeal (FFT), or "petit imprenable" (variant). Default: FFT. Also decide whether the engine auto-detects it, which is simplest.
4. **Excuse at the last trick**: FFT says it changes sides (except during a chelem). Confirm this and the chelem exception (the Excuse led last wins; the Petit at the second-to-last trick counts as au bout).
5. **Trump discards**: they must be shown. The engine should reveal them to all players, so they also enter the counting models.
6. **Poignée**:
   - exact 10/13/15 (hide the extras; does the engine pick which to hide, or the player?);
   - the Excuse may be shown only if no other trump is held;
   - the bonus goes to the winning side;
   - announced at the player's own first card;
   - the "4 Kings + 15 trumps" re-show case.
7. **Chelem**:
   - announcement timing (after the contract, before the first lead) and who leads (the announcer);
   - −200 on failure;
   - +200 unannounced;
   - +200 per defender on a defence chelem;
   - the Excuse counts 4 for the defence on a taker chelem without it.
8. **Excuse with no trick yet**: the low-card transfer is deferred (FFT). The écart counts as the taker's pile for this purpose `[OWN interpretation]`.
9. **Scoring granularity**: the FFT total is always an integer (§1.1). No rounding rule is needed unless you allow variants.
10. **Deal mechanics**: 3-by-3 with the chien built one card at a time, versus a uniform random deal. Statistically equivalent. Decide whether to show the deal animation.
11. **Signalling convention set** the bots use: FFT §4.4 (default), with MATT available as an alternative "aggressive" personality. The coach should name the convention it assumes.
