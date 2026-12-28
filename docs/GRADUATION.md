# Graduation, degrees and Latin honors

All rules live in one place: `CALDER.academics` and `CALDER.degrees` in `src/game/world.ts`.

## Graduation

A student graduates with a cumulative GPA of at least 2.0 and at least 105 credits, unless dismissed.

## Latin honors

Honors use the final cumulative GPA.

| Honor | Minimum cumulative GPA |
|---|---|
| Summa Cum Laude | 3.8 |
| Magna Cum Laude | 3.6 |
| Cum Laude | 3.4 |

Honors are withheld when the student did not graduate, has a disciplinary record (`record`), or has a conduct warning (`flags.conductWarning`).

The thresholds are set slightly below the common 3.5 / 3.7 / 3.9 scale because simulated lives in this game rarely finish above 3.7.

## Degrees

| Major | Degree |
|---|---|
| Computer Science, Engineering, Biology, Economics | Bachelor of Science |
| Business | Bachelor of Business Administration |
| Art | Bachelor of Fine Arts |
| Psychology, Communications, History, Political Science, Undeclared | Bachelor of Arts |

The graduation sequence and diploma are derived from the finished game state by `src/game/graduation.ts`, so older saves show them too.
