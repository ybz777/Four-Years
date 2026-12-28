# Weekly Planner dependency assessment

Written before the life-choice redesign.

## Systems that stand on their own

- Story events (`src/game/events/*`): about 80 authored events with prerequisites, flags, queues, and outcomes. Classic pace already runs them as a read-choose-outcome loop.
- Calendar (`calendar.ts`): 31 story beats over four years, with fall, spring, summer, midterms, finals, and graduation.
- Academics (`academics.ts`): `termScore` becomes a term GPA at finals; probation and dismissal follow.
- Economy (`economy.ts`): weekly spending, allowance, rent, job pay, tuition, and debt.
- Stats and traits (`effects.ts`, `traits.ts`).
- Story cast and the existing romance arc (`stage`, `cast.interest`, `events/personal.ts`), including intimacy, pregnancy, STI, breakup, and reconciliation events.
- NPC world (`npc/*`): personalities, voices, routines, bonds, memories, and ties between NPCs.
- Phone: messages, calls, invites, feed, and notifications.
- Saves, slots, localization, Auto Simulation, and endings. No achievement system exists.

## What depends on the Weekly Planner

- Time between story beats on the `weekly` pace: 129 turns, each lived by `liveWeek` → `runTurn`.
- Background study effort, skipped classes, rest, exercise, parties, clubs, side projects, career prep, job hunting, extra shifts, and quitting.
- In-person time with cast members and NPCs, and friendship drift when they are not seen.
- Meeting new NPCs: only planner activities call `meetSomeone`.
- Accepted phone invitations: only the planner places and settles them. On classic pace they stay accepted.
- NPC availability is expressed in planner slots (`npcFree`, `unavailable`).
- Phone calls cost energy only on the `weekly` pace.
- The UI: `PlayScreen` renders `WeekPlanner` for `phase === 'week'`, new lives default to `weekly`, and the tutorial explains the planner.

## Plan

Keep `runTurn`, `advanceSocial`, the calendar, and every story event. Add a `life` pace that fills the same weeks with short daily-life choice events. Each choice steers a background week that `runTurn` still simulates. Leave `classic` and `weekly` in the engine so existing tests and behavior stay intact, and move the player-facing flow onto `life`.
