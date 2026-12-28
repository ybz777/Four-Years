# Background art still needed

Image generation was unavailable during this pass, so no new paintings were added. The game still uses the 15 existing place paintings in `public/art/places/`. The registry in `src/game/scenes.ts` can take new files without replacing the current ones.

Each painting should be a 16:9 hand-painted gouache scene, eye level, warm muted campus palette, no people, no readable text, and open space in the lower left for the event card.

| File | Scene | Why |
|---|---|---|
| `lecture-afternoon.jpg` | Classroom, late-day light | Classes and exams reuse one lecture painting |
| `lecture-evening.jpg` | Classroom after dark | Night classes and late study |
| `library-stacks.jpg` | Library stacks | Exams and all-nighters |
| `library-night.jpg` | Library at night | Cramming |
| `dorm-night.jpg` | Dorm room at night | Evening and phone scenes |
| `apartment-night.jpg` | Apartment at night | Later-year housing |
| `quad-winter.jpg` | Quad in winter | Seasonal campus exterior |
| `quad-rain.jpg` | Quad in rain | Weather variety |
| `career-interview.jpg` | Small interview room | Job and career interviews |
| `party-house.jpg` | House party | Parties currently share one night scene |
| `dining-evening.jpg` | Dining hall in the evening | Meals |
| `graduation-stage.jpg` | Commencement stage | Ceremony close view |
| `cafe-evening.jpg` | Cafe in the evening | Dates and conversations |

Drop each file in `public/art/places/` and add a registry entry with the matching location, season, weather, or event tags. Do not replace the existing paintings.
