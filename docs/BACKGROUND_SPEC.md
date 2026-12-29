# Background paintings

The game ships 81 paintings in `public/art/places/`: the 15 originals and 66 added by the background expansion. Each is a separate 1280×720 JPEG. Open `docs/background-gallery.html` in a browser to review them.

## How the new paintings were made

The editor's built-in image generator failed again, so they were generated locally in ComfyUI with SDXL 1.0 base (`sd_xl_base_1.0`) and IP-Adapter Plus SDXL (`ip-adapter-plus_sdxl_vit-h`, CLIP ViT-H) in style-transfer mode. Each one used an original painting as its style reference. Generation was at 1344×768 (DPM++ 2M Karras, 26–32 steps, CFG 6); results were cropped to 16:9, resized to 1280×720, and saved as progressive JPEGs. Every candidate was inspected, and 56 were rejected for weak subject, wrong lighting, repetition, artifacts, or an unwanted figure.

New paintings should stay separate 16:9 scenes in the same oil and gouache manner: eye level, warm muted palette, no readable text, and no prominent figures. The dialogue card covers the lower left.

## Selection

`src/game/scenes.ts` holds the registry and the selector. To add a painting, put the file in `public/art/places/` and add an entry.

- A painting belongs to one `location`. A few have `hosts` for events that are staged at one location but describe another, such as meeting someone at a party, which the engine stages on the quad, or being stopped after class about an opening. A hosted painting appears only for its listed cues.
- `sceneCues` derives cues from saved state: the event id, `event#variant`, season, weather, `major:<id>`, age band, and tags such as `evening`, `results`, `orientation`, `holiday`, `festival`, `fair`, `lobby`, `pub`, `games`, and `date:<place>`. It never uses the game's random stream.
- `fixed` cues claim a scene. `cues` rank a painting above general ones. `favors` triples its share. `within` limits season, weather, or major without raising rank. `only` keeps a painting out of general rotation.
- Dating scenes that name no place rotate through the walk, bench, rooftop, cinema, and river settings. Harder conversations, including breakups, stay at the walk, bench, and river. The student pub is used only from age 21.
- Menus keep the original quad. Commencement uses the ceremony stage; the ending shows the commencement hall on one step and the original lawn on the other. Events with their own art in `public/art/events/` still use it.

## Avoiding repetition

- History covers the last 24 paintings of a life and is filtered to the current pool, so scenes at other locations do not erase it.
- In a pool of up to four, all but one rest until the cycle completes. Larger pools rest about 60%, up to six.
- A lone specialist rests for two scenes when others are available, and a pair of specialists yields after two in a row.
- Meeting someone at a party continues on the party painting just shown, because it is the same party.
- `pickBackdrop` is deterministic for a given seed and history.
- One painting holds for the whole scene, including its outcome. History is kept per life under the `four-years-backdrop-memory` key (the four most recent lives) in the same storage as settings, so reloading a save shows the same painting. Save files are unchanged, and without that history the choice still follows from the saved state.


## Original paintings (15)

Unchanged. Each still anchors its location and is the fallback if another file fails to load.

| File | Location | Used for |
|---|---|---|
| `quad.jpg` | Quad | Campus scenes; title, saves, credits, and character creation |
| `dorm.jpg` | Dorm room | Freshman housing |
| `apartment.jpg` | Apartment | Later housing |
| `library.jpg` | Library | Study scenes |
| `lecture.jpg` | Lecture hall | Classes and exams |
| `office.jpg` | Office hours | Faculty meetings |
| `dining.jpg` | Dining hall | Meals |
| `cafe.jpg` | Corner cafe | Cafe scenes |
| `party.jpg` | House near campus | Parties and night social scenes |
| `career.jpg` | Career fair | Career-fair scenes |
| `street.jpg` | College street | Street scenes |
| `store.jpg` | Campus store | Shopping |
| `clinic.jpg` | Campus clinic | Health scenes |
| `bus.jpg` | Bus stop | Travel |
| `graduation.jpg` | Graduation lawn | Ceremony or diploma, and the ending summary |

## Newly generated paintings (66)

| Category | Target | Generated and accepted |
|---|---|---|
| Classrooms | 10 | 10 |
| Dorms and apartments | 10 | 10 |
| Campus and outdoors | 12 | 12 |
| Library and study | 8 | 8 |
| Social and party | 8 | 8 |
| Career and work | 6 | 6 |
| Romance and dating | 6 | 6 |
| Special events | 6 | 6 |
| **Total** | **66** | **66** |

## Integrated and verified paintings

All 81 paintings (15 original, 66 new) are registered in `BACKDROPS` in `src/game/scenes.ts`. `tests/background-qa.test.ts` and `tests/release-menu.test.ts` check that each file exists and matches the registry, and `tests/painting.test.ts` checks the rendered component. All 81 loaded in the packaged Windows app, where representative classroom, dorm, campus, library, party, career, romance, special-event, and graduation scenes were played. A location in parentheses is a host: the painting appears there only for the listed cues.

### Classrooms

| File | Scene | Location | Selection |
|---|---|---|---|
| `lecture-hall.jpg` | Large university lecture hall | lecture | Likelier: lecture-nod, meet-someone, daily-meet; General rotation |
| `lecture-small.jpg` | Small traditional classroom | lecture | Likelier: daily-missed-quiz; General rotation |
| `lecture-seminar.jpg` | Seminar discussion room | lecture | Likelier: major:history, major:political-science, major:communications, notes-ask; General rotation |
| `lecture-cs.jpg` | Computer science classroom | lecture | Likelier: major:cs; Only majors: cs, engineering, undeclared; General rotation |
| `lecture-lab.jpg` | Science laboratory | lecture | Likelier: major:biology, major:engineering; Only majors: biology, engineering, psychology, undeclared; General rotation |
| `lecture-business.jpg` | Business classroom | lecture | Likelier: major:business, major:economics; Only majors: business, economics, communications, undeclared; General rotation |
| `lecture-studio.jpg` | Art studio | lecture | Likelier: major:art; Only majors: art; General rotation |
| `lecture-empty.jpg` | Empty classroom after lectures | lecture (+office) | Preferred: daily-romance-notice, daily-opportunity; Likelier: golden; General rotation |
| `lecture-evening.jpg` | Evening classroom | lecture | Preferred: evening |
| `lecture-exam.jpg` | University examination room | lecture | Always: daily-tired-exam, dropped-exam; Preferred: exam-class |

### Dorms and apartments

| File | Scene | Location | Selection |
|---|---|---|---|
| `dorm-shared.jpg` | Shared freshman dorm room | dorm | Always: move-in; Likelier: leftovers; General rotation |
| `dorm-single.jpg` | Single dorm bedroom | dorm | Likelier: daily-sick, flu, daily-late; General rotation |
| `dorm-messy.jpg` | Messy student dorm | dorm | Preferred: daily-burnout, daily-recover; Likelier: exam-season; General rotation |
| `dorm-clean.jpg` | Clean, organized student dorm | dorm | Likelier: daily-family, week-planner; General rotation |
| `apartment-living.jpg` | Shared apartment living room | apartment | Likelier: daily-text, daily-invite, daily-family; General rotation |
| `apartment-bedroom.jpg` | Apartment bedroom | apartment | Preferred: apartment-august, intimacy; Likelier: daily-sick, daily-recover; General rotation |
| `apartment-kitchen.jpg` | Student apartment kitchen | apartment | Preferred: leftovers, daily-meet; General rotation |
| `dorm-desk-night.jpg` | Late-night study desk | dorm | Always: energy-drinks; Preferred: daily-exhausted, evening |
| `apartment-offcampus.jpg` | Off-campus student apartment | apartment | Likelier: daily-party, daily-evening; General rotation |
| `dorm-hallway.jpg` | University dorm hallway | dorm | Always: daily-meet, package-theft; Preferred: daily-party#0 |

### Campus and outdoors

| File | Scene | Location | Selection |
|---|---|---|---|
| `quad-autumn.jpg` | Main quad in autumn | quad | Only seasons: fall; Only weather: clear, golden, overcast; General rotation |
| `quad-spring.jpg` | Main quad in spring | quad | Only seasons: spring; Only weather: clear, golden, overcast; General rotation |
| `quad-summer.jpg` | Summer campus | quad | Preferred: summer-fork; Only seasons: summer; Only weather: clear, golden, overcast; General rotation |
| `quad-winter.jpg` | Winter campus | quad (+street) | Preferred: winter, snow, winter-break; Only weather: clear, overcast, snow, golden, night |
| `quad-rain.jpg` | Rainy campus walkway | quad | Preferred: rain |
| `quad-sunset.jpg` | Campus at sunset | quad | Always: quad-light; Preferred: sunset; Only seasons: fall, spring, summer; Only weather: clear, golden, overcast |
| `campus-courtyard.jpg` | University courtyard | quad | Likelier: morning; Only seasons: fall, spring, summer; Only weather: clear, golden, overcast; General rotation |
| `campus-union.jpg` | Student union exterior | quad | Likelier: daily-meet#mutual, daily-favor, almost-offer; Only seasons: fall, spring, summer; Only weather: clear, golden, overcast; General rotation |
| `campus-fountain.jpg` | Campus fountain plaza | quad | Likelier: daily-meet#campus; Only seasons: fall, spring, summer; Only weather: clear, golden, overcast; General rotation |
| `campus-lawn.jpg` | University lawn | quad | Likelier: daily-hangout#3; Only seasons: fall, spring, summer; Only weather: clear, golden, overcast; General rotation |
| `campus-entrance.jpg` | University entrance | quad | Likelier: early-term; Only seasons: fall, spring, summer; Only weather: clear, golden, overcast; General rotation |
| `campus-walkway.jpg` | Campus walkway with distant students | quad | Likelier: daily-drift, ordinary-week; Only seasons: fall, spring, summer; Only weather: clear, golden, overcast; General rotation |

### Library and study

| File | Scene | Location | Selection |
|---|---|---|---|
| `library-main.jpg` | Main university library | library | Likelier: vague-spec, daily-exam#0; General rotation |
| `library-reading.jpg` | Quiet reading area | library | Always: rain-friend; Likelier: daily-assignment#3; General rotation |
| `library-group.jpg` | Group study room | library | Always: group-project; Likelier: daily-exam#1; General rotation |
| `library-computers.jpg` | Computer study stations | library | Preferred: entry-level, daily-assignment#1; Likelier: printing, daily-project; General rotation |
| `library-night.jpg` | Late-night library | library | Always: finals-night, leetcode, senior-grind; Preferred: evening |
| `library-hall.jpg` | Traditional study hall | library | Preferred: midterm-wall; Likelier: exam-season, daily-exam#2; General rotation |
| `library-exterior.jpg` | Library exterior | library | Preferred: ordinary-week, daily-assignment#0; Only seasons: fall, spring, summer; Only weather: clear, golden, overcast; General rotation |
| `library-lounge.jpg` | Small campus study lounge | library | Likelier: daily-assignment#2, daily-exam#1; General rotation |

### Social and party

| File | Scene | Location | Selection |
|---|---|---|---|
| `party-house.jpg` | Student house party | party (+quad) | Always: daily-meet#party; Preferred: party, daily-party-night#1; General rotation |
| `party-dorm.jpg` | Dorm party | party (+quad) | Always: daily-meet#party; Preferred: dorm-party; Likelier: under-21; General rotation |
| `party-pub.jpg` | Student pub interior | cafe (+party) | Preferred: pub |
| `social-club.jpg` | Campus club meeting | lecture (+quad) | Always: daily-club-meeting, daily-club-lead; Preferred: club-inside |
| `social-cafe.jpg` | Campus cafe hangout | cafe | Likelier: daily-new-friend, referral, daily-job; General rotation |
| `social-gamenight.jpg` | Game night | party (+dorm, apartment) | Always: daily-party-night#2; Preferred: games |
| `social-org.jpg` | Student organization gathering | quad | Always: club-fair, daily-meet#club; Preferred: club-outside |
| `social-outdoor.jpg` | Outdoor student gathering | quad | Preferred: daily-hangout#3, daily-new-friend; Only seasons: fall, spring, summer; Only weather: clear, golden, overcast |

### Career and work

| File | Scene | Location | Selection |
|---|---|---|---|
| `career-fair.jpg` | University career fair | career | Always: fair |
| `career-interview.jpg` | Professional interview room | office (+store) | Always: daily-career-interview, daily-job-interview |
| `career-lobby.jpg` | Corporate office lobby | career | Preferred: lobby |
| `career-intern.jpg` | Internship workplace | office (+career) | Always: unpaid, internship-offer; Preferred: daily-career#0 |
| `career-center.jpg` | Campus career center | office (+career) | Always: career-center, daily-job#3; Preferred: daily-career#2, daily-opportunity |
| `career-network.jpg` | Professional networking event | career | Always: future-leaders |

### Romance and dating

| File | Scene | Location | Selection |
|---|---|---|---|
| `romance-walk.jpg` | Evening campus walk | street (+cafe) | Always: date:walk |
| `romance-bench.jpg` | Park bench | street (+cafe) | Always: date:bench |
| `romance-roof.jpg` | Rooftop city view | street (+cafe) | Always: date:roof |
| `romance-cafe.jpg` | Cozy cafe date | cafe | Always: awkward-date, daily-romance-date |
| `romance-cinema.jpg` | Movie theater | street (+cafe) | Always: date:cinema |
| `romance-river.jpg` | Riverside walk | street (+cafe) | Always: date:river |

### Special events

| File | Scene | Location | Selection |
|---|---|---|---|
| `event-orientation.jpg` | Freshman orientation | quad | Preferred: orientation; Only weather: clear, golden, overcast |
| `event-results.jpg` | Examination results board | library (+lecture) | Always: results |
| `graduation-ceremony.jpg` | Graduation ceremony | graduation | Always: ceremony |
| `graduation-hall.jpg` | University commencement hall | graduation | Always: graduation-hall |
| `event-holiday.jpg` | Winter holiday gathering | dorm (+apartment, street, dining) | Preferred: holiday |
| `event-springfest.jpg` | Spring campus festival | quad | Always: festival; Only seasons: spring; Only weather: clear, golden, overcast |

## Remaining planned paintings

None. All 66 targets exist and `PLANNED_BACKDROPS` is empty. The campus store, dining hall, clinic, and bus stop have one painting each and are the likeliest candidates for a later pass.
