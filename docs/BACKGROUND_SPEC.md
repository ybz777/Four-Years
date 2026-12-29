# Background paintings

The game uses the paintings that actually exist in `public/art/places/`. Each file is a separate 1280×720 JPEG. No new paintings were added in this pass: the image generator returned `Failed to generate image, error: Error` and wrote no files.

## Completed assets

| File | Location | Used for |
|---|---|---|
| `quad.jpg` | Quad | Campus scenes, title, menu, credits, character creation |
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
| `graduation.jpg` | Graduation lawn | Ceremony and diploma |

The selector in `src/game/scenes.ts` stays locked to the scene location. Season, weather, time of day, category, and event tags can choose among paintings for that same location. A missing painting falls back to the location file. Until extra files exist, each location has one painting, and season or weather changes the tint and outdoor overlay rather than swapping art.

## Still needed

These files are planned and are not registered, because the files do not exist.

| File | Category | Scene |
|---|---|---|
| `lecture-hall.jpg` | Classroom | Large lecture hall |
| `lecture-small.jpg` | Classroom | Small classroom |
| `lecture-seminar.jpg` | Classroom | Seminar room |
| `lecture-cs.jpg` | Classroom | Computer science classroom |
| `lecture-lab.jpg` | Classroom | Science laboratory |
| `lecture-business.jpg` | Classroom | Business classroom |
| `lecture-studio.jpg` | Classroom | Art studio |
| `lecture-empty.jpg` | Classroom | Empty classroom |
| `lecture-evening.jpg` | Classroom | Evening classroom |
| `lecture-exam.jpg` | Classroom | Exam room |
| `dorm-shared.jpg` | Housing | Shared freshman dorm |
| `dorm-single.jpg` | Housing | Single dorm room |
| `dorm-messy.jpg` | Housing | Messy dorm |
| `dorm-clean.jpg` | Housing | Clean dorm |
| `apartment-living.jpg` | Housing | Shared apartment living room |
| `apartment-bedroom.jpg` | Housing | Apartment bedroom |
| `apartment-kitchen.jpg` | Housing | Apartment kitchen |
| `dorm-desk-night.jpg` | Housing | Late-night study desk |
| `apartment-offcampus.jpg` | Housing | Off-campus apartment |
| `dorm-hallway.jpg` | Housing | Dorm hallway |
| `quad-autumn.jpg` | Campus | Main quad in autumn |
| `quad-spring.jpg` | Campus | Main quad in spring |
| `quad-summer.jpg` | Campus | Summer campus |
| `quad-winter.jpg` | Campus | Winter campus |
| `quad-rain.jpg` | Campus | Rainy campus |
| `quad-sunset.jpg` | Campus | Sunset campus |
| `campus-walkway.jpg` | Campus | Campus walkway |
| `campus-union.jpg` | Campus | Student union exterior |
| `campus-fountain.jpg` | Campus | Fountain plaza |
| `campus-lawn.jpg` | Campus | Campus lawn |
| `campus-courtyard.jpg` | Campus | Campus courtyard |
| `campus-entrance.jpg` | Campus | University entrance |
| `library-reading.jpg` | Library | Quiet reading area |
| `library-group.jpg` | Library | Group study room |
| `library-computers.jpg` | Library | Computer stations |
| `library-night.jpg` | Library | Late-night library |
| `library-hall.jpg` | Library | Study hall |
| `library-exterior.jpg` | Library | Library exterior |
| `library-lounge.jpg` | Library | Small campus study lounge |
| `party-dorm.jpg` | Social | Dorm party |
| `party-pub.jpg` | Social | Student pub |
| `social-club.jpg` | Social | Campus club meeting |
| `social-gamenight.jpg` | Social | Game night |
| `social-org.jpg` | Social | Student organization event |
| `social-outdoor.jpg` | Social | Outdoor gathering |
| `career-interview.jpg` | Career | Interview room |
| `career-lobby.jpg` | Career | Corporate office lobby |
| `career-intern.jpg` | Career | Internship workplace |
| `career-center.jpg` | Career | Campus career center |
| `career-network.jpg` | Career | Professional networking event |
| `romance-walk.jpg` | Romance | Campus evening walk |
| `romance-bench.jpg` | Romance | Park bench |
| `romance-roof.jpg` | Romance | Rooftop city view |
| `romance-cafe.jpg` | Romance | Cafe date |
| `romance-cinema.jpg` | Romance | Movie theater |
| `romance-river.jpg` | Romance | River walk |
| `event-orientation.jpg` | Special | Orientation |
| `event-results.jpg` | Special | Exam results |
| `graduation-hall.jpg` | Special | Commencement hall |
| `event-holiday.jpg` | Special | Holiday gathering |
| `event-springfest.jpg` | Special | Spring festival |

Each new painting should be a separate 16:9 hand-painted scene in the existing campus style: eye level, warm muted palette, no people, and no readable text. Do not replace the existing paintings. Do not use a collage.
