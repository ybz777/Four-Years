# Four Years — CS 378 Final Project Implementation Notes

**Starting point:** https://github.com/ybz777/Four-Years at commit
`8d2f55231386d240f68c33910775b6ec34a68fbe`, tag `four-years-project-start`. All work below was
committed on branch `final-project` after that commit. `git log four-years-project-start..final-project`
lists it.

## Run, test, build

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest suite
npm run build      # type-check + production build
```

- **Regenerate the reachability fixtures:** `FINDER=1 npx vitest run`
- **Regenerate the event images:** `node scripts/compose-event-art.mjs "<chrome executable>"`

## What was built

### Existing at the starting commit, and reused

- Event engine: eligibility by year, term, focus, `once`, and `when`; queued follow-ups; weighted random draw.
- 66 events.
- 15 traits (including Ambitious and Impulsive).
- Seeded random characters.
- Five backgrounds.
- Affection and trust for five cast members.
- JSON saves in `localStorage`.

### Added in this project

| Area | Implementation |
|---|---|
| Personality | Introverted and Disciplined added; Ambitious and Impulsive keep their values. Every randomized character has exactly one of the four core traits (slot 1). Each core trait has event-level effects (below). |
| Character creation | **Randomize** (traits, background, and major locked for the run) and **Custom** (four ordinary backgrounds; direct core-trait choice). A pinned **Start Life** button is enabled only for a complete character (`draftProblem`) and starts the real engine with every chosen attribute. |
| Backgrounds | Wealthy is random-only at 4%; each ordinary background is 24%. `startGame` rejects a custom wealthy draft. |
| Events | 12 events, each with an image, data-declared prerequisites, and tests (table below). |
| Friendship | `Person.status` (`active`/`ended`). It ends when the player chooses "Cut them off", or automatically at affection ≤ −40. While ended, positive changes are ignored and friend-dependent events and choices are gated. Only Reconciliation restores it. |
| Phone | A toggleable side panel (Phone button or **P**) listing contacts with role, relationship strength, affection and trust meter, Active/Ended status, and latest memory. |
| Save migration | v1 → v2 with documented defaults; unreadable saves are backed up, never deleted. |
| Images | 12 event images composed from the project's own paintings (`public/art/events/CREDITS.md`). |
| Audio | One continuous original Web Audio soundtrack replaces the per-category loops. Mute and volume apply on every screen. |
| Text | Targeted fixes to existing event text; gameplay effects are verified unchanged. |
| Auto Simulation | Deterministic, personality-driven (no machine learning, no randomness). It evaluates each choice's real consequences at seven fixed probability levels (probability-weighted, finer near zero so rare disasters count), scores them with weights from the whole trait profile (core trait at full strength, secondary traits at half), adjusts for current needs, then executes the best choice through the engine and continues automatically. Auto button or **A**; adjustable speed; "Take over" returns manual control. |
| Tests | 89 Vitest tests in 10 files (below). |

## The 12 events

Prerequisites are declared as data (`requires`, `maxAge`) and checked by `meetsPrerequisites`.
Every numeric value is a design value from the approved proposal unless noted.

| Event (id) | Prerequisites | Choices and consequences |
|---|---|---|
| Underage Party Incident (`underage-party-incident`) | Queued after "Getting Home" when the existing party's **Drink** choice is made at age ≤ 20; once | **Cooperate:** conduct warning, reputation −2, stress +6. **Talk your way out:** chance = clamp(0.40 + 0.15·Charming + 0.10·Disciplined − 0.15·Impulsive, 0.10, 0.70); failure gives a warning, reputation −5, stress +10. **Ask your friend to vouch:** requires an active friend. A warning costs 3 points of the final career score. |
| Academic Warning (`academic-warning`) | Midterm beat; projected term score < 52; once per term | **Tutoring:** grade +10 (Disciplined +14), $60. **Cut work hours** (if employed): quit the job, grade +8. **Ignore:** grade −2, stress +4. |
| Scholarship Opportunity (`scholarship`, revised) | "Life" beat; Years 2–3; GPA ≥ 3.0; not wealthy; once | **Essay** or **Mentor letter** (requires mentor affection ≥ 8). Chance = clamp(0.35 + 0.30(GPA − 3.0) + 0.10·min(recs, 2) + 0.15·letter, 0.20, 0.85). The award ($4,500 / $2,200 / $1,500 / $800 by background) reduces debt first. |
| Unexpected Expense (`unexpected-expense`) | Life or midterm beat; fall or spring; once per year; competes in the normal weighted draw | Costs $680 with a car, $260 without. **Pay** (Disciplined: no stress), **call home** (the background's existing emergency chance), or **credit card** (+$25). |
| Roommate Conflict (`roommate-conflict`) | Years 1–2; roommate affection < 20; once | **Talk** (+10/+8), **mediate** (−4/+2), **passive-aggressive note** (−10/−8), **headphones** (Introverted only). |
| Internship Opportunity (`internship-offer`) | Spring of Year 2 or 3; GPA ≥ 2.8; ≥ 1 project or network ≥ 25; once | **Accept:** paid internship, +$1,200. **Negotiate:** chance = clamp(0.50 + 0.20·Ambitious + 0.05·min(projects, 2), 0.30, 0.80); success gives +$1,600 on better terms, failure loses the offer. **Decline.** |
| Moving Out (`moving-out`) | Year 1 spring; in the dorm; money ≥ $1,500; once | **Shared lease** (requires an active friend with affection ≥ 30; $500 deposit; $780/month = $195/week). **Solo studio** ($700 deposit; $1,160/month = $290/week; Introverted +6 happiness). **Stay in the dorm** for Year 2. Rent is charged by the existing `applyWeeks` as rent / 4 × (1 − rentHelp). |
| Graduation Job Offer (`graduation-job-offer`) | Year 4 spring; ≥ 12 applications; ≥ 1 interview; GPA ≥ 2.0; not previously rescinded; once | **Accept:** the offer becomes the graduation offer **only if** the student graduates. **Negotiate:** chance = clamp(0.45 + 0.20·Ambitious + 0.05·min(interviews, 3) + 0.10·[internship], 0.25, 0.85); failure sets the existing `rescinded` flag. **Decline:** applications +5. |
| Friend's Crashout (`friend-crashout`) | Years 2–4; midterm or finals; active friend with affection ≥ 20; once | **Support** (+10/+8), **avoid** (−6/−6), **respond negatively** (−18/−12). |
| Friendship Conflict (`friendship-conflict`) | Active friend with trust ≤ 10; once per year | **Apologize** (+8/+6), **defend yourself** (−10; Impulsive −14), **cut them off** (−35/−20, friendship ends). |
| Reconciliation (`friend-reconcile`) | Friendship ended; affection > −30; ≥ 3 beats since it ended; once | **Reconnect** (active, affection 10, trust 0) or **decline** (stays ended). |
| Unexpected Support from a Friend (`friend-support`) | Active friend with affection ≥ 40 and trust ≥ 25; stress ≥ 70 or money < $150; once per year | **Accept** ($200 if money < $150, otherwise stress −12; affection +4), **decline politely**, or **refuse defensively** (affection −6). |

## Personality and randomization

| Trait | stressMul | study | socialMul | spendMul | Start stress/happiness/skills | Event effects |
|---|---|---|---|---|---|---|
| Introverted (new) | 1.00 | +1 | 0.90 | 0.95 | 0 / 0 / +1 | Headphones choice; solo studio +6 happiness |
| Ambitious (existing) | 1.08 | +2 | 1.00 | 1.00 | +4 / 0 / +2 | +0.20 to negotiation chances |
| Impulsive (existing) | 1.00 | −1 | 1.05 | 1.12 | 0 / +3 / 0 | −0.15 talk-out chance; "Defend yourself" −14 |
| Disciplined (new) | 0.95 | +2 | 1.00 | 0.90 | 0 / 0 / +1 | +0.10 talk-out chance; tutoring +14; paying an expense adds no stress |

**`rollLife(seed)` is deterministic.**
- Slot 1 is one of the four core traits, each with probability 1/4.
- Slots 2–3 are two of the 13 existing traits.
- The background is wealthy if the roll is < 0.04; otherwise one of the four ordinary backgrounds at 24% each.

## Save migration (v1 → v2)

- The save key is unchanged (`four-years-save-v1`), so existing saves are found.
- **Version 1 saves** get:
  - `character.origin = 'custom'`;
  - every `Person.status = 'active'`, except a friend whose affection is already ≤ −40, which becomes `ended` with `flags.friendEndedBeat = beatIndex`.
- **Unchanged:** all existing progress is copied as-is (money, debt, GPA, credits, terms, time, beat, choices, flags, relationships, memories).
- **New flags** need no defaults; an absent flag means "not set".
- **Unknown events:** a current event that no longer exists falls back to `fallback-week`.
- **Unreadable saves:** invalid JSON, a missing field, or an unsupported version returns nothing and copies the raw save to `four-years-save-backup`. The original save is not deleted.
- **Title screen:** reports an upgraded or unreadable save.

The test fixture `tests/fixtures/save-v1.json` is a **genuine save written by the starting commit**, captured mid-Year 2 with a job, debt, a relationship, and a queued event. It was generated by running the tagged baseline code.

## Tests (`npm test` → 89 passed, 10 files)

| File | What it proves |
|---|---|
| `scenario-underage.test.ts` | **Test 1.** At age 19 (Year 1 spring, February, beat 4), Drink → Getting Home (beat 5) → incident (beat 6). The prerequisite holds at 19 and 20 and fails at 21. At age 21 (beat 20), only Getting Home follows. The incident never repeats. |
| `scenario-moving-out.test.ts` | **Test 2.** Deterministic replay (seed 1002): low income, dorm, $300, take the dining job. Each beat adds exactly 142 × span (+568, +710, +994); the intermediate events (lecture-nod → "notes", finals-night → "sleep") cost $0; the final balance is exactly **$2,572** at Year 1 spring, February. Not offered at $1,499, in the fall, after moving, or once seen. |
| `scenario-friendship.test.ts` | **Test 3.** "Cut them off" at Year 2 fall, September (beat 9) gives affection −5 and Ended. Reconciliation is absent at beats 10–11 (Midterms, Finals) and eligible at beat 12 (Year 2 spring, February). Active-friend events and choices are excluded. The −39/−40 automatic boundary holds, and positive changes do not restore. |
| `prerequisites.test.ts` | Every prerequisite path and flag exists. A deliberately broken fixture is caught. Existing `when` conditions read only real fields (strict proxy). Every written flag is registered. |
| `reachability.test.ts` | Each of the 12 events is actually presented (`currentEventId`) by replaying legal choices from a new game. All its choices resolve, the save round-trips, and play continues to an ending. |
| `formulas.test.ts` | Every planned probability and cost, the rent plans (−$53 and −$148 per week with the dining job), the early-offer rule, and each core trait's effect. |
| `generation.test.ts` | Across 10,000 seeds: wealthy 3–5%; each ordinary background 22–26%; exactly one core trait; locking; custom cannot be wealthy. |
| `migration.test.ts` | Progress preserved, defaults set, −45/−40/−39 status initialization, play to an ending, malformed saves backed up, unknown event fallback, v2 round-trip. |
| `regression.test.ts` | Every recorded baseline decision (120 states from the tag, more than 300 choices) has identical gameplay effects. The only intentional changes are the revised Scholarship and the age-dependent party follow-up. Full runs still reach endings. |
| `auto.test.ts` | Deterministic; four core personalities make different, rule-consistent decisions on the same events; secondary and combined traits change decisions; state awareness; queued follow-ups run automatically; when every option is dangerous it picks the lowest chance of disaster; whole runs from the same seed differ by personality and finish without repeated actions; over 30 seeds Disciplined has the highest GPA, Ambitious the strongest career record, Impulsive the most spontaneous choices and highest happiness, Introverted attends fewer parties; wealthy balance check. |

## Deviations, decisions, and known limitations

- **Balance check yardstick.** The wealthy balance check uses a frozen copy of the first Auto Simulation rule set (`tests/reference-policy.ts`): 55.0% vs 41.7% employment, a 13.3-point gap. The improved personality-driven engine makes better choices for everyone and widens the gap to 19.3 points (78.3% vs 59.0%; 19.6 before the final risk-weighting fix); the test logs this but does not assert it. Same game values and seeds in both measurements, so the difference comes from the decision policy. Breakdown over 300 runs each: wealthy characters receive a graduation job offer in 270 runs versus 187 for middle class, and 19 wealthy runs (about 6 points) end in the existing "family office" option that the starting commit offers only to wealthy and upper-middle characters. No calculation error was found. Lowering wealthy `connections` further does not close the gap (15.3 points even at 4). **Decision (owner):** keep the reference-policy check and leave the wealthy background's values unchanged; the live engine's gap stays reported in the test output.

- **Clarification, 2026-11-28.** The 19.3-point live gap and the count of 89 tests above are the record from before the second development pass. They are left as written. After Auto stopped applying a fatal-choice id ban to a different event's safe choice, the same 300 seeds log wealthy employment at 78.0% and middle class at 57.3% (20.7 points). The frozen reference policy is unchanged at 55.0% versus 41.7% (13.3 points). The live gap is still reported and is not asserted against the 15-point cap. Wealthy economic values were not changed. The suite is 92 tests in the same 10 files; the three additions are the Year 4 February reconciliation boundary, the per-event choice restriction, and the once-only scholarship wording.

- **Balance change (one existing value).** The wealthy background's `connections` went from 12 to 8, equal to upper-middle. The approved proposal requires that wealthy employment under Auto Simulation exceed middle class by at most 15 points across 300 runs. With 12 the gap was 18.3 points; with 8 it is 13.3 (55.0% vs 41.7%). It is a separate commit (`aeb61c8`).
- **"Projected term score."** Academic Warning uses the deterministic part of `resolveTerm`'s formula (term score, luck, job load, research, stress, and energy adjustments), not the raw term score. The raw score almost never falls below 52 by a midterm beat, so the event would otherwise be practically unreachable. It is still rare in ordinary play; its reachability witness needed seed 3179.
- **Event images are composites.** They are built from the existing paintings plus drawn elements, not new hand-painted scenes. The drawn objects are simpler than the paintings around them. Any file can be replaced by a new painting under the same name.
- **Reachability.** Each test shows the event *can* occur along one legal path. It does not show how often it occurs.
- **Moving Out test.** The test pins the events drawn by seed 1002. A future content change that alters those draws will fail the test, and the sequence must then be re-derived rather than loosened.
- **Unexpected Expense costs** are scaled by the existing `spendMul` trait multiplier, like every other negative money effect in the game.
- **Scope and fallback.** The six-event fallback the professor recommended (Underage Party Incident, Academic Warning, Moving Out, Friend's Crashout, Friendship Conflict, Reconciliation) was built and tested first as a complete playable milestone (`26a285a`, `145c360`); the remaining six events followed (`5bdcf59`).
- **Not implemented / out of scope:** none of the planned features were cut.

## Dependencies and asset licenses

- **New dependency:** `vitest` (development only). No runtime dependencies were added.
- **Event images:** derived from the project's own paintings; same license as the project (see `public/art/events/CREDITS.md`).
- **Soundtrack:** original Web Audio synthesis in `src/audio/cues.ts`; there are no audio files and no third-party music.

## Commit history after the baseline

```
ac221e4 Record the decision to keep the reference-policy balance check
939654f Rebuild Auto Simulation as a personality-driven decision system
c4f8b36 Fix character creation: pinned Start Life button and contained panel content
1457048 Document the final project: features, events, tests, deviations, and history
4e7fe5a Add optional rule-based Auto Simulation
aeb61c8 Balance: lower wealthy connections from 12 to 8 (equal to upper-middle)
4778cfc Revise unclear or ungrammatical existing event text
9f7f050 Replace per-category sound loops with a calm generative soundtrack; add mute and volume
95ea92e Add an individual image for each of the 12 events
5bdcf59 Phase 2: remaining six events, early job offer, formula tests
145c360 Phase 1 UI: Randomize/Custom creation, phone contacts panel, event images
26a285a Phase 1 engine: prerequisites, friendship lifecycle, save migration, six events
8d2f552 Update README.md   ← four-years-project-start
```

The final audit commit (layout fixes with the phone open, probability-weighted risk in Auto Simulation, and these notes) follows `ac221e4`; `git log --oneline four-years-project-start..final-project` shows the complete list.
