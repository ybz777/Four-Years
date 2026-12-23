# Four Years — Steam Release Audit and Implementation Plan

Audited commit: `b37bc7e` (`final-project`, now also `main`). Date: 2026-12-23.
Status: **audit only, no gameplay code changed.** Implementation waits for approval of section 12.

## 0. Verification run on the audited commit

| Check | Result |
|---|---|
| `npm test` (Vitest) | 95 passed in 12 files (~16 s) |
| `npm run typecheck` (`tsc --noEmit`, strict) | clean |
| `npm run build` | clean; JS 458 KB (147 KB gzip), CSS 17 KB |
| Lint | not configured (no ESLint/Prettier) |
| `scripts/simulate.ts` (120 scripted runs) | 0 stuck runs, 2 deaths; endings spread across employed / grad school / unemployed / uncertain |

Nothing is broken. The issues below are gaps in scope, not failing code.

## 1. Architecture overview

- **Stack:** React 19 + TypeScript 5.8 + Vite 6. Only runtime dependencies are `react` and `react-dom`.
- **Pure engine** in `src/game/` (no React imports). The UI calls three functions:
  `startGame(draft)`, `choose(state, choiceId)`, `continueGame(state)`. Each returns a new
  `GameState` (`structuredClone`), which makes the engine easy to test and to drive from Auto.
- **Determinism:** one seeded RNG (`rng.ts`); its state is stored in `GameState.rng`, so a save
  replays identically.
- **Screens:** `App.tsx` switches between `TitleScreen`, `CreateScreen`, `PlayScreen` (which also
  renders `EndingScreen`). No router, no global store; `App` holds the state and saves on every change.
- **Presentation:** `Painting.tsx` (location art + weather/season grading), `Figures.tsx` (people in
  the scene), `Portrait.tsx` (18 illustrated looks), Web Audio generative soundtrack (`audio/cues.ts`,
  no audio files).

## 2. Existing systems and reusable pieces

| System | Files | Reuse in the release plan |
|---|---|---|
| Calendar: 31 "beats" (8 per year, 7 in Year 4), each spanning 1–12 weeks | `calendar.ts` | Becomes the term skeleton; weeks inside each beat become playable |
| Event engine: eligibility (`years`, `terms`, `focuses`, `once`, `when`, declarative `requires`), queue, weighted draw with category cooldown | `engine.ts`, `prereq.ts`, `events/*` | Keep as the "story event" layer; activities and messages can queue events |
| 78 events (66 original + 12 final-project), ~228 choices, 8 fatal outcomes | `events/*.ts` | Keep all; extend and interconnect |
| Character: 17 traits (4 core), 5 backgrounds, 11 majors, luck, car | `traits.ts`, `backgrounds.ts`, `majors.ts`, `create.ts` | Reused directly by activities, NPC reactions, Auto |
| Stats: energy, stress, health, happiness, social, reputation, skills, network; money/debt; term score → GPA | `types.ts`, `effects.ts`, `academics.ts`, `economy.ts` | All activity costs/benefits map onto these; no new stat needed except time |
| Cast: 5 fixed roles (roommate, friend, network, interest, mentor) with affection, trust, known, 4 memories, archetype; friendship lifecycle (ended/restored) | `types.ts`, `effects.ts`, `friendship.ts` | Kept as-is; new NPC layer attaches to it |
| Romance stages (`none/talking/dating/serious/ex`) | `GameState.stage` | Reused by NPC dialogue rules |
| Auto Simulation: evaluates each choice at 7 fixed probability levels, scores 16 features with personality weights + current needs | `auto.ts` | The same feature/weight model will score weekly activities |
| Finale: outlook score → offer / grad admission; ending with yearly chapters from memories | `finale.ts` | Base for the expanded graduation summary |
| Saves: single `localStorage` key, v1→v2 migration, unreadable saves backed up | `save.ts` | Extend with v2→v3 migration and a storage adapter |
| Tests: scenario, reachability, regression baseline, migration, formula, Auto behavior | `tests/*` | Keep; add suites per new system |

## 3. Current smartphone implementation

`PhonePanel.tsx` (79 lines) is a **read-only contact list**: up to 5 known cast members, each
with portrait, role label, bond word, an affection meter, **raw affection and trust numbers**,
Active/Ended pill and the latest memory line. Toggled by the Phone button or `P`.

Gaps against the plan: no messaging, calls, social feed, notifications, or contact detail
view; it exposes exact internal numbers (conflicts with the hidden-information goal in §5.1);
it can only ever show 5 people.

## 4. NPC and relationship architecture

- `Person { name, pronouns, role, archetype, affection, trust, known, memories[4], portrait, status }`.
- Events address people **by role** (`who(state, 'friend')`, `cast.friend.status` in `requires`).
  This is the main constraint: the 78 events assume exactly these 5 roles exist.
- Archetypes (`genuine`, `party`, `manipulative`, …) are the only personality data, and they are
  changed by events, not owned by the NPC.
- NPCs have no mood, schedule, goals, secrets, money, or relationships with each other. They only
  act when an event references them.

## 5. Auto Simulation

Deterministic and personality-driven (`auto.ts`). It picks one choice per event, never a
week plan. Known balance note carried over from the class project: under Auto, wealthy
characters are employed 78% vs 57% for middle-class (reported by a test, not asserted).

## 6. Event and progression systems

Each beat = one event + passive weekly drift (`applyWeeks`: allowance, spending, rent, job pay,
stress/energy/happiness drift). A run is ~31 event choices plus queued follow-ups and the
finale. **Estimated pacing (~35 decisions at 30–60 s each): roughly 20–35 minutes per run.** The player never chooses how to
spend a week; time passes between events in 1–12 week jumps. This is the single biggest
gap between the current game and the "live four years" vision.

## 7. Save compatibility risks

1. `GameState.version` is the literal type `2`; adding fields requires v3 and a v2→v3 migration
   (pattern already exists in `save.ts`).
2. **Pinned RNG fixtures.** `regression.test.ts` (120 recorded states), `reachability.json`,
   and the Moving Out scenario (seed 1002, exact $2,572) depend on the exact sequence of RNG
   draws. Any new code that draws from the main RNG, or any new event in the pool, will change
   those sequences. Mitigation: the life-sim layer uses its **own RNG stream** stored in the
   save, and fixture regeneration is done deliberately in a dedicated commit with a diff report.
3. Mid-beat saves: a v2 save sits at "event presented"; v3 adds "week in progress". Migration
   puts v2 saves at the start of the next week plan with an empty phone and generated NPC profiles
   (seeded from `seed`, so they are stable).
4. Single save slot in `localStorage`; desktop needs file-based saves (see §11).
5. Memories cap at 32 and person memories at 4 — the graduation summary needs a separate,
   compact history log so it can reference the whole run.

## 8. Gameplay weaknesses (prioritized)

1. **Run length and agency:** ~30 decisions per four years; no control of time.
2. **People are numbers:** relationships move only through scripted events; the phone shows meters.
3. **Content coverage:** 78 events but a run sees ~35; several are rare by design (Academic
   Warning needed a hand-found seed to prove reachability).
4. **Thin consequence chains:** most events are standalone; few read earlier choices.
5. **Economy:** average debt at graduation is $69k–$112k for non-wealthy backgrounds and money
   gives few interesting decisions week to week (no spending choices besides events).
6. **Graduation outcomes:** 6 ending kinds; the summary does not cover friendships, missed
   opportunities or social/financial archetypes ("rich but lonely" etc.).
7. **Background balance:** wealthy advantage under Auto (see §5).

## 9. UI/UX weaknesses

- No settings screen (fullscreen, window size, text size, text speed, reduce motion toggle).
- Single save slot; "Leave this life" deletes it; no confirm on New Game overwriting a save.
- Choices are keyboard (1–9) or mouse only; no controller/focus navigation.
- Phone panel overlaps the card on 800–960 px widths (handled by CSS breakpoints but cramped).
- Event card is the only interaction surface; there is no "home" view of the week.

## 10. Performance and technical issues

- Fine for the current scale. `autoDecide` resolves every choice 7× and `peoplePresent`
  re-runs narration functions every render; both are cheap now but should be memoized once
  the phone and planner add re-renders.
- `public/` is 17.4 MB (46 files, mostly 400–900 KB PNG/JPG). Converting to WebP would cut
  this roughly in half; not urgent for desktop.
- No lint configuration.

## 11. Steam release blockers

| # | Blocker | Fix |
|---|---|---|
| 1 | No desktop build | Electron (keeps React/Vite unchanged); `electron-builder` for Windows x64 |
| 2 | **Fonts load from Google at runtime** — game breaks typography offline | Self-host Fraunces and Outfit (both OFL) in `public/fonts` |
| 3 | Saves only in `localStorage` | Storage adapter: browser → `localStorage`; Electron → JSON files in `%APPDATA%/FourYears/saves` with atomic write + rotating backup; Steam Auto-Cloud on that folder |
| 4 | Playtime (~30 min) far below the 2–4 h target | Weekly planning layer (§12) |
| 5 | No achievements / Steamworks | `steamworks.js` in the Electron main process, behind an IPC bridge; game runs without Steam present |
| 6 | Mature content: pregnancy, STI, drugs/pills, drunk driving, violence, character death | Must be declared in the Steam Content Survey; consider a content-warning toggle |
| 7 | **Art provenance** of `public/art/places` and `public/art/people` is undocumented | Owner must confirm origin; Steam requires disclosure if any of it is AI-generated |
| 8 | No settings, no multiple save slots, no app icon/capsules | Part of Phase Seven/Eight |

## 12. Implementation plan

### 12.1 Design decisions

**A. Time model — "weeks with time slots", not literal days.**
A literal day-by-day loop over ~128 school weeks would be ~900 days; too long and repetitive
for a $3.99, 2–4 h game. Instead, each week the player fills **slots**:
weekday afternoons, weekday evenings and the weekend (≈ 9 slots, energy permitting). Classes
are a default slot commitment that can be skipped (attendance → term score). The existing
beats stay as the term skeleton: a beat with `span: 5` becomes 5 playable weeks, then its
story event fires. Long beats (summer, `span: 12`) get a condensed 3–4-week plan.
At ~45–90 s per week this lands at **~2–3 h per run**, matching the target.

**B. Keep `cast` and add an NPC layer next to it.** The 5 role-based people stay exactly where
events expect them. Each gets an `NpcProfile` keyed by the same id, and up to ~6 additional
NPCs (classmates, a coworker, a club member, a rival, a second roommate) are generated per run.
No event has to change to keep working.

**C. Two layers of NPC information.** Internal data lives in `npcs`; the UI reads only
`knowledge`. The phone shows discovered facts and fuzzy bond words, never raw scores.

**D. One simulation, two drivers.** `runWeek(state, plan)` is the only code path that advances
a week. Manual mode builds `plan` from the planner UI; Auto builds it with
`autoPlanWeek(state)` using the existing `personalityOf` weights and `needsAdjusted`.

**E. Authored, deterministic dialogue.** Rule tables of line variants, selected by conditions
(personality, mood, bond, trust, history flags, availability) and an RNG, with a per-NPC
recently-used list to avoid repeats. No AI APIs, no network.

### 12.2 Recommended data structures (save v3)

```ts
type NpcId = CastRole | `x${number}`;           // existing roles keep their ids

interface NpcProfile {                           // internal, generated once from the seed
  id: NpcId;
  traits: { outgoing: number; warmth: number; competitive: number; diligence: number; volatility: number }; // -2..2
  interests: InterestId[];                       // gaming, running, film, cooking, …
  goals: { academic: 'coast' | 'solid' | 'top'; career: string };
  budget: 'tight' | 'ok' | 'comfortable';
  routine: RoutineId;                            // early-riser, night-owl, works-evenings, athlete…
  secrets: FactId[];                             // e.g. 'failing-chem', 'secret-band', 'family-pressure'
  replyStyle: { speed: 'instant' | 'hours' | 'slow'; ghostChance: number };
}

interface NpcLife {                              // internal, changes every week
  mood: number;                                  // -3..3
  busy: ActivityId | null;                       // this week's main commitment
  ties: Partial<Record<NpcId, number>>;          // NPC–NPC relationships
  lastContactWeek: number;
}

interface Knowledge { facts: Partial<Record<NpcId, FactId[]>>; }  // what the player has discovered

interface PhoneState {
  threads: Thread[];                             // { id, members: NpcId[], messages: Message[], unread }
  pending: PendingReply[];                       // { npcId, threadId, dueWeek, dueSlot, ruleId }
  calls: CallLog[];
  feed: Post[];                                  // { id, author, week, kind, text, likes, reveals?: FactId }
}

interface WeekState {
  index: number;                                 // absolute week number 1..~128
  plan: (ActivityId | null)[];                   // one entry per slot
  log: WeekLogEntry[];                           // drives the weekly summary
}

interface History { entries: HistoryEntry[] }    // compact, uncapped record for the graduation summary
```

`GameState` gains `npcs`, `life`, `knowledge`, `phone`, `week`, `history`, `simRng`
(separate RNG stream) and `mode: 'manual' | 'auto'`. Activities and dialogue rules are static
data tables (`src/game/activities.ts`, `src/game/dialogue/*.ts`), like events today.

### 12.3 Implementation order and complexity

| Step | Work | Complexity |
|---|---|---|
| 1 | Release hygiene: self-host fonts, ESLint, storage adapter interface, save v3 scaffolding + migration tests | S |
| 2 | Weekly loop core: `runWeek`, activity table (~14 activities), slot/energy rules, NPC schedules stub; beats expand into weeks; separate `simRng`; regenerate pinned fixtures in one documented commit | L |
| 3 | Weekly planner UI (week view, slot picker, "repeat last week", summary card) inside the existing card/dock style | M |
| 4 | One fully realized NPC (the close friend): profile, life, knowledge, 40–60 dialogue rules, message/call flows, invitations | M |
| 5 | Phone v2: Contacts (discovered info only), Messages (threads, delayed replies, group chat), Calls, notifications | L |
| 6 | Extend the NPC model to the other four roles + generated extras; NPC–NPC ties and weekly NPC life simulation | L |
| 7 | Social feed: post generators driven by NPC life, campus events and gossip; posts can reveal facts and queue events | M |
| 8 | Auto v2: `autoPlanWeek` with the same personality weights; weekly summary with missed opportunities | M |
| 9 | Content pass: 78 → ~110 events, consequence chains, rivalries, roommate arc, clubs/sports/internship lines | XL (ongoing) |
| 10 | Graduation v2: new outcome archetypes and detailed summary from `history` | M |
| 11 | Presentation: main menu, settings, transitions, phone animations, UI sounds | M |
| 12 | Electron packaging, file saves, offline test, Steamworks achievements + Cloud, demo build flag | M |
| 13 | QA: long Auto soak runs (thousands of seeds), balance report, save fuzzing | M |
| 14 | Store assets: capsules, screenshots, trailer capture, description, content survey | M (mostly owner work) |

S ≈ under a day, M ≈ 1–3 days, L ≈ 3–6 days, XL ≈ 1–2+ weeks of focused work.

### 12.4 Testing strategy

- **Keep every existing test.** Where a pinned RNG fixture must change, regenerate it in its own
  commit and record why.
- **Unit:** activity effects, slot/energy limits, reply-delay rules, dialogue rule selection
  (no repeats within N messages), knowledge reveal (UI selectors never read `npcs`).
- **Determinism:** same seed + same plans → identical state after N weeks.
- **Equivalence:** Manual and Auto produce identical states when given the same plans
  (proves the shared code path).
- **Migration:** v1 fixture → v3, v2 snapshot → v3, round-trip.
- **Soak:** 1,000+ Auto runs per background/personality; no stuck states, no exceptions, ending
  distribution and debt/GPA reported in CI output.
- **Component tests** (happy-dom, already installed) for phone and planner interactions.
- **Desktop smoke test:** launch packaged build with networking disabled; save, quit, relaunch.

## 13. Progress

Owner decisions (2026-12-23): weekly slots; deliver steps 1–3 as a playable build first; art
provenance is mixed/unsure (must be resolved before the Steam AI-content disclosure); keep the
mature content, declare it, and add an optional content-warning setting.

### Done: steps 1–3 (weekly life, planner, Auto weeks)

- **Offline fonts.** Fraunces and Outfit are bundled through `@fontsource-variable/*`; the Google
  Fonts links are gone, so the game renders identically without a network.
- **Save v3** (`save.ts`). Adds `pace`, `simRng`, `week`, `life`. v1 and v2 saves migrate with
  `pace = 'classic'` and keep playing exactly as before. `setSaveStorage()` lets a desktop shell
  replace `localStorage` with a file-backed store.
- **Pace.** `LifeDraft.pace`: `weekly` (new default from the menus) or `classic`. The engine
  default stays `classic`, so every existing test, pinned RNG fixture and recorded baseline is
  unchanged. Character creation offers "Full life · plan every week" / "Quick life · story only".
- **Weekly layer** (`week.ts`). Each beat's weeks become turns (129 per run; summer is three
  four-week turns, winter break one). Nine slots a week (weekday evenings, weekend day/night);
  14 activities; job shifts lock slots by load; parties only on Thu/Fri/Sat night. Study sessions
  move the term score with diminishing returns (one session a week holds steady). People have
  deterministic busy slots with reasons; ended friends and weekend office hours are unavailable;
  time together raises affection and trust with diminishing returns; friends and partners drift
  after four weeks apart. Looking for work can land a job; six project sessions finish a
  project; three club visits join a club; career prep sends applications in Years 3–4; parties
  and exploring can queue existing story events (`party`, `meet-someone`). Mood settles toward a
  baseline each week. The weekly layer has its own RNG stream (`simRng`).
- **One code path.** `liveWeek(state, plan)` in `engine.ts` is the only way a week advances.
  After the last turn, the beat's story event is drawn exactly as in classic pace.
- **Auto weeks** (`weekAuto.ts`). Fills slots with the existing personality weights and needs
  from `auto.ts`, with diminishing returns, an energy floor and projected stress/mood. The Auto
  button plans weeks and decides events; "Plan for me" and "Auto until <beat>" are in the planner.
- **Planner UI** (`WeekPlanner.tsx`): slot grid in the existing card style, last-week report,
  plan preview, skip-classes and quit-job toggles.
- **Fix found on the way:** negative money deltas rendered as "Money −−$87" everywhere.
- **Tests:** 112 passing (95 existing + 17 in `tests/weekly.test.ts`); `scripts/simulate-weekly.ts`
  prints a weekly-vs-classic balance report.

### Known issues / next balance pass

- Under Auto, weekly pace raises employment for Introverted (85% vs 57% classic) and Impulsive
  (80% vs 57%) lives, mainly through higher skills and GPA. Disciplined and Ambitious are close to
  classic. Tune before release; the shared career formula in `finale.ts` was not changed.
- Auto rests generously, so energy often ends near 100 while stress stays high.
- Not started yet from step 1: ESLint config and the content-warning setting.

## 14. Branches

- `main` was fast-forwarded to `final-project` (`b37bc7e`); both contain the latest game.
- `final-project` is left untouched as the record of the class submission.
- Release work happens on `steam-release`.
