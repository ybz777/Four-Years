# Background art still needed

Image generation failed in this pass, so no new paintings were added. The game still uses the 15 existing place paintings in `public/art/places/`, each 1280×720 JPEG.

The registry in `src/game/scenes.ts` accepts a new file as soon as it is dropped into `public/art/places/` and given an entry with location, season, weather, time of day, category, or event tags. Missing files are not referenced, so the game keeps working until the paintings exist.

Each painting should be a separate 16:9 hand-painted gouache scene, eye level, warm muted campus palette, no people, no readable text, and open space in the lower left for the event card. Do not replace the existing paintings. Do not use a collage.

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
