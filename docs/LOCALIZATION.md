# Four Years — Localization guide

Languages: English (source, default), Simplified Chinese (`zh-CN`), Spanish (`es`), German (`de`),
Russian (`ru`), French (`fr`), Japanese (`ja`).

## How text works

- **Game content** (events, choices, outcomes, dialogue, memories, endings, planner reports, data
  tables) is written in English in `src/game/**` and wrapped in `t`. `scripts/i18n-extract.ts --write`
  collects every wrapped string into `src/i18n/catalog/en.json` (id → English pattern) and
  `src/i18n/catalog/context.json` (pattern → files and the code behind each placeholder).
  The English pattern *is* the key (gettext style). Translations live in
  `src/i18n/locales/<locale>/content.json` as `{ "<English pattern>": "<translation>" }`.
- **Interface** strings use semantic keys in `src/i18n/locales/en/ui.json`; translations in
  `src/i18n/locales/<locale>/ui.json`.
- Saves store language-neutral references (pattern id + arguments), never translated text, so
  switching language re-renders everything, including old memories and endings.
- Anything missing in a locale falls back to English for that one string. Raw keys are never shown.
- `npx vite-node scripts/i18n-kit.ts chunks` → work files; `… check <file> <chunk>` validates one
  translator file; `… merge` merges `i18n-work/out/<locale>/*.json` into the locale files;
  `npx vite-node scripts/i18n-report.ts` writes `docs/LOCALIZATION_REPORT.md`.

## Message format (ICU subset)

- `{0}`, `{1}` … are values inserted by the game. **Every placeholder in the English pattern must
  appear in the translation** (as `{0}` or as the head of a select/plural). Move them freely to fit
  the target grammar.
- `context.json` / chunk `args` shows the code behind each placeholder:
  - `friend.name`, `who.name`, `name`: a person's name. Never translate names.
  - `x.p.sub`, `x.p.obj`, `x.p.pos`, `x.p.cap`: an English pronoun of that person. Raw values are
    `she/he/they`, `her/him/them`, `her/his/their`, `She/He/They`. Do **not** print English pronouns.
    Use a select to choose the right form, or restructure to use the name:
    `{1, select, she {elle} he {il} other {iel}}`. For `.p.pos`, the raw value is `her`, `his`, or
    `their`.
  - `dollars(...)`: an amount of money (the game formats it for the locale). `gpaText(...)`: a GPA.
    Plain numbers (`s.applications`, `weeks`) are numbers; use plural when needed:
    `{0, plural, one {# entrevista} other {# entrevistas}}` (Russian: `one few many other`;
    Japanese/Chinese: just `{0}`).
  - A placeholder whose code contains `t\`…\`` or `t('…')` inserts **another translated sentence
    or fragment** (translated separately). Treat it as opaque text; keep spacing sensible
    (CJK: usually no space).
  - A placeholder whose code is `cond ? 'word' : 'other word'` with plain lowercase English
    words (e.g. `'interview' : 'interviews'`, `'piece' : 'project'`) inserts that raw English word.
    Never print it; select on it: `{2, select, interview {entretien} other {entretiens}}`.
- **`{you}`** is always available (not in the English): the player's pronoun id `she`, `he`, or
  `they`. Use it where your grammar must agree with the player ("you were tired"):
  `{you, select, she {cansada} he {cansado} other {cansade}}`. For `other` (non-binary player) use a
  neutral construction where natural (es/fr may restructure; ru may use a gender-neutral phrasing or
  plural; de usually needs nothing).
- Literal `{` `}` `#` must not appear except as syntax (`#` only inside plural branches).
- Keep `\n\n` paragraph breaks exactly where they are.

## Voice and tone

Second person ("you"), present tense, dry, literary satire about college, money, and being 18–22.
Short punchy sentences. Wit should land in the target language — rewrite jokes rather than
translating them word-for-word. Keep the emotional beats sincere where the English is sincere.

NPCs keep distinct voices: close friends and roommates are casual; the networking classmate talks
like a LinkedIn post; professors are measured and dry; landlords, the university, employers, and
Student Conduct speak in corporate/institutional language. Keep those registers.

Choice labels and stat names are UI-length: keep them short. Event titles are headings.

### Per language

- **zh-CN**: Simplified Chinese, natural modern written Chinese, 你 for the player. Full-width
  punctuation（，。！？：；）and “ ” quotes. No translationese; restructure freely.
- **es**: neutral international Spanish, **tú** for the player; NPC strangers/officials use
  **usted**. Avoid *vosotros*; use *ustedes*. Gender agreement with the player via `{you}`.
- **de**: **du** for the player and between friends; professors, officials, landlords, employers
  use **Sie**. Gender-neutral phrasing for the player where possible; `{you}` if needed.
- **ru**: **ты** for the player and friends; **вы** for officials, professors, employers. Past
  tense and short adjectives agree with the player through `{you}` (`{you, select, she {устала} he {устал} other {устали}}`).
- **fr**: **tu** for the player and friends; **vous** for professors, officials, employers.
  Agreement with the player through `{you}`; épicène words help. French typography: non-breaking
  space before `? ! : ;` is optional; use « » for dialogue quotes or keep “ ”, consistently « ».
- **ja**: narration in plain form (〜る／〜た), subject usually omitted; use あなた only when
  unavoidable. Dialogue politeness follows the relationship: close friend, roommate, partner →
  casual タメ口; classmates you just met → light です／ます; professors, staff, officials,
  landlords, employers, recruiters → 丁寧語／敬語 (companies use ビジネス敬語). Use 「」 for quotes.

## Glossary

| English | zh-CN | es | de | ru | fr | ja |
|---|---|---|---|---|---|---|
| Four Years | 四年 | Cuatro años | Vier Jahre | Четыре года | Quatre ans | 四年間 |
| Calder University | 卡尔德大学 | Universidad Calder | Calder-Universität | Университет Колдера | Université Calder | カルダー大学 |
| Calder | 卡尔德 | Calder | Calder | Колдер | Calder | カルダー |
| Harborbend | 哈伯本德 | Harborbend | Harborbend | Харборбенд | Harborbend | ハーバーベンド |
| Freshman / Sophomore / Junior / Senior | 大一 / 大二 / 大三 / 大四 | Primer año / Segundo año / Tercer año / Último año | Erstes Jahr / Zweites Jahr / Drittes Jahr / Letztes Jahr | Первый курс / Второй курс / Третий курс / Четвёртый курс | Première année / Deuxième année / Troisième année / Dernière année | 1年生 / 2年生 / 3年生 / 4年生 |
| Fall / Spring / Summer / Winter (terms) | 秋季 / 春季 / 夏季 / 冬季 | Otoño / Primavera / Verano / Invierno | Herbst / Frühling / Sommer / Winter | Осень / Весна / Лето / Зима | Automne / Printemps / Été / Hiver | 秋学期 / 春学期 / 夏 / 冬 |
| Week 3 | 第3周 | Semana 3 | Woche 3 | Неделя 3 | Semaine 3 | 第3週 |
| Midterms / Finals | 期中考试 / 期末考试 | Parciales / Finales | Zwischenprüfungen / Abschlussprüfungen | Промежуточные экзамены / Сессия | Partiels / Examens finaux | 中間試験 / 期末試験 |
| Move-in week | 入住周 | Semana de mudanza | Einzugswoche | Неделя заселения | Semaine d'emménagement | 入寮週間 |
| GPA | 绩点 | promedio | Notenschnitt | средний балл | moyenne | GPA |
| Energy / Stress / Mood / Health | 精力 / 压力 / 心情 / 健康 | Energía / Estrés / Ánimo / Salud | Energie / Stress / Stimmung / Gesundheit | Энергия / Стресс / Настроение / Здоровье | Énergie / Stress / Moral / Santé | 体力 / ストレス / 気分 / 健康 |
| Social / Skill / Network / Reputation | 社交 / 技能 / 人脉 / 名声 | Social / Habilidad / Contactos / Reputación | Soziales / Können / Netzwerk / Ruf | Общение / Навыки / Связи / Репутация | Social / Compétences / Réseau / Réputation | 交友 / スキル / 人脈 / 評判 |
| Money / Debt | 钱 / 债务 | Dinero / Deuda | Geld / Schulden | Деньги / Долг | Argent / Dette | お金 / 借金 |
| dorm / roommate | 宿舍 / 室友 | residencia / compañero de cuarto | Wohnheim / Mitbewohner | общежитие / сосед по комнате | résidence / coloc | 寮 / ルームメイト |
| internship / scholarship | 实习 / 奖学金 | prácticas / beca | Praktikum / Stipendium | стажировка / стипендия | stage / bourse | インターンシップ / 奨学金 |
| financial aid | 助学金 | ayuda financiera | Studienförderung | финансовая помощь | aide financière | 学費支援 |
| academic probation / Academic Warning | 学业察看 / 学业警告 | período de prueba académica / Advertencia académica | akademische Bewährung / Akademische Verwarnung | академический испытательный срок / Академическое предупреждение | probation académique / Avertissement académique | 学業観察処分 / 学業警告 |
| office hours | 答疑时间 | horas de tutoría | Sprechstunde | консультация | permanence | オフィスアワー |
| career fair | 招聘会 | feria de empleo | Karrieremesse | ярмарка вакансий | salon de l'emploi | 就職フェア |
| Commencement | 毕业典礼 | Graduación | Abschlussfeier | Выпускной | Remise des diplômes | 卒業式 |
| Student Conduct | 学生纪律办公室 | Oficina de Disciplina Estudiantil | Disziplinarstelle | Дисциплинарный отдел | Service de discipline | 学生指導課 |
| shift / job | 班 / 工作 | turno / trabajo | Schicht / Job | смена / работа | service / job | シフト / バイト |
| club | 社团 | club | Club / AG | клуб | club | サークル |
| party (going out) | 派对 | fiesta | Party | вечеринка | soirée | パーティー |

Company, housing, and product names (Northline Systems, CampusPrime, UrbanNest, The Marlowe …)
stay in Latin script in every language. Person names are never translated.
