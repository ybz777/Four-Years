# Event images — sources and license

All twelve images in this folder were produced for the Four Years final project by
`scripts/compose-event-art.mjs`. No external or third-party artwork was used.

| File | Base painting (this repository) | Added elements |
|---|---|---|
| `underage-party-incident.webp` | `public/art/places/party.jpg` | Red/blue light wash, flashlight beam, incident report |
| `academic-warning.webp` | `public/art/places/office.jpg` | Cold grade, graded paper with a circled "D" |
| `scholarship.webp` | `public/art/places/office.jpg` | Warm grade, light rays, sealed envelope |
| `unexpected-expense.webp` | `public/art/places/street.jpg` | Hazard-light glows, long receipt |
| `roommate-conflict.webp` | `public/art/places/dorm.jpg` | Split warm/cold grade, laptop glow, tape line |
| `internship-offer.webp` | `public/art/places/career.jpg` | Lanyard and ID badge |
| `moving-out.webp` | `public/art/places/apartment.jpg` | Stacked moving boxes |
| `graduation-job-offer.webp` | `public/art/places/graduation.jpg` | Phone with an offer notification, bokeh |
| `friend-crashout.webp` | `public/art/places/dorm.jpg` | Night grade, rain, glowing phone with messages |
| `friendship-conflict.webp` | `public/art/places/cafe.jpg` | Cold grade, two cups apart, crack line |
| `friend-reconcile.webp` | `public/art/places/quad.jpg` (cropped) | Golden grade, two cups side by side |
| `friend-support.webp` | `public/art/places/dining.jpg` | Tray, bowl of soup with steam, folded envelope |

**Method.** Each image starts from one of the game's existing location paintings, re-cropped
and re-graded with canvas filters. Event-specific elements are then drawn with the Canvas 2D
API (shapes, gradients, and shadows), softened, and unified with film grain. Output is
1280×720 WebP at quality 0.8; every file is under 200 KB.

**License.** The base paintings belong to this project (they were already in the repository at
the starting commit `8d2f552`), and the added elements are original drawing code in this
repository. The images are distributed under the same terms as the rest of the project.

**Regenerate.** `node scripts/compose-event-art.mjs "<path to chrome executable>"`

**Known limitation.** These are composites, not new hand-painted scenes: the added objects are
simpler than the surrounding paintings. Any image can be replaced by a new painting with the
same file name without code changes.
