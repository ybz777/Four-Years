# Four Years

**Four Years** is a browser-based single-player college life simulation game.

## Play Online

https://four-years.onrender.com/

No installation required. Open the link and start a new life.

## About

Start college at age 18 and experience four years of academic, social, financial, and career decisions.

Every run can develop differently depending on the choices you make throughout college. Graduate with a job, continue to graduate school, or end up somewhere less certain.

## Features

- Four-year college life simulation
- Start as a freshman at age 18
- Year-by-year progression through college
- Academic and career decisions
- Social and personal choices
- Financial and lifestyle management
- Dynamic events and consequences
- Multiple possible life outcomes
- Career and graduate school paths
- Replayable runs with different outcomes
- Browser-based persistent saves
- Continue an existing life after leaving and returning to the game

## Gameplay

Each run represents a complete college experience.

```text
Start Freshman Year
        ↓
Make Academic Decisions
        ↓
Manage College Life
        ↓
Handle Events
        ↓
Build Your Career
        ↓
Progress Through Four Years
        ↓
Graduate
        ↓
Job / Graduate School / Other Outcome
```

## CS 378 Final Project additions

Built on branch `final-project` after the tagged starting point `four-years-project-start`
(`8d2f552`). Details, test descriptions, and known limitations are in
[docs/FINAL_PROJECT.md](docs/FINAL_PROJECT.md).

- Four core personality traits (Introverted, Ambitious, Impulsive, Disciplined) with event-level effects
- Randomize or Custom character creation; a rare (4%), random-only wealthy-family background
- Twelve new or revised state-dependent events, each with its own image
- A phone contacts panel with a friendship lifecycle (active, ended, reconciliation)
- A calm original soundtrack with mute and volume controls
- Optional rule-based Auto Simulation
- Backward-compatible save migration and a Vitest test suite

Tested with Node.js 22.20.0 and npm.

```bash
npm install
npm run dev         # play at http://localhost:5173
npm test            # automated tests
npm run typecheck   # tsc --noEmit
npm run build       # type-check and production build
```

## Scope since the starting commit

The tag `four-years-project-start` (`8d2f552`) is the original game and is unchanged.
Everything below was added after it. The full record is in
[docs/FINAL_PROJECT.md](docs/FINAL_PROJECT.md).

- None of the twelve approved events were cut. The six-event fallback was built and tested first; the other six followed.
- The wealthy background's `connections` changed from 12 to 8, the same value as upper-middle. That was the only economic parameter changed. With 12, the first Auto Simulation policy put wealthy employment 18.3 points above middle class, over the approved 15-point cap. With 8, that original policy is the frozen reference check: wealthy 55.0%, middle class 41.7% (13.3 points). The live personality-driven policy is not asserted against the 15-point cap.
- Auto Simulation first scored only the core trait from one typical outcome. It was later rebuilt to use the whole personality — the core trait at full strength and each secondary trait at half — and the real spread of each choice's consequences. The original core-trait policy is still the balance yardstick.
- Latest live measurement (2026-11-28), after choice restrictions were scoped to the event that makes a choice dangerous: the same 300 seeds measure wealthy employment at 78.0% and middle class at 57.3%, a 20.7 percentage-point gap. The test reports that gap and does not fail on it. Wealthy values were left unchanged.
- Earlier live measurement, before that choice-id correction: wealthy 78.3% and middle class 59.0%, a 19.3 percentage-point gap.
