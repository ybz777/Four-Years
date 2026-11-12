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

```bash
npm install
npm run dev      # play at http://localhost:5173
npm test         # automated tests
npm run build    # type-check and production build
```
