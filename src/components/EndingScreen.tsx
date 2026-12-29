import { useMemo, useState } from 'react';
import { playSfx } from '../audio/cues';
import { useI18n } from '../i18n/react';
import { graduationOf, type Graduation } from '../game/graduation';
import { graduationContext } from '../game/scenes';
import { gpaText } from '../game/text';
import type { Ending, GameState } from '../game/types';
import { commencementDate, Diploma } from './Diploma';
import { Painting } from './Painting';
import '../styles/graduation.css';

type Step = 'ceremony' | 'diploma' | 'summary';

function Confetti() {
  const colors = ['#e8c46a', '#f4efe4', '#c8553d', '#4f7cac', '#7aa874'];
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 46 }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 37) % 100}%`,
            background: colors[i % colors.length],
            animationDelay: `${(i % 12) * 0.12}s`,
            animationDuration: `${2.6 + (i % 5) * 0.35}s`,
          }}
        />
      ))}
    </div>
  );
}

function Ceremony({ g, onNext }: { g: Graduation; onNext: () => void }) {
  const { tr, ui, num, locale } = useI18n();
  return (
    <div className="grad-stage">
      {g.graduated && <Confetti />}
      <article className={`grad-card ${g.graduated ? 'celebrate' : 'somber'}`}>
        <p className="ending-kicker">{ui('grad.kicker', { university: tr(g.institution.name), year: String(g.classOf) })}</p>
        <h2 className="grad-title">{tr(g.title)}</h2>
        <p className="grad-name">{g.name}</p>
        <div className="grad-story">
          {g.story.map((line, i) => (
            <p key={i} style={{ animationDelay: `${0.5 + i * 0.55}s` }}>{tr(line)}</p>
          ))}
        </div>
        <dl className="facts grad-facts">
          {g.graduated && <div><dt>{ui('grad.degree')}</dt><dd>{tr(g.degree)}</dd></div>}
          <div><dt>{ui('ending.major')}</dt><dd>{tr(g.major)}</dd></div>
          <div><dt>{ui('ending.gpa')}</dt><dd>{g.gpa === null ? gpaText(null) : num(g.gpa, 2)}</dd></div>
          {g.honors && <div><dt>{ui('grad.honors')}</dt><dd>{tr(g.honors.name)}</dd></div>}
          <div><dt>{ui('grad.date')}</dt><dd>{commencementDate(g, locale)}</dd></div>
        </dl>
        <button className="primary" type="button" onClick={onNext}>{ui(g.graduated ? 'grad.receive' : 'grad.summary')}</button>
      </article>
    </div>
  );
}

export function EndingScreen({ ending, state, onNewLife }: { ending: Ending; state?: GameState; onNewLife: () => void }) {
  const { tr, ui, money, num } = useI18n();
  const dead = ending.kind === 'death';
  const g = useMemo(() => (state ? graduationOf(state) : null), [state]);
  const sequence = g && !dead && ending.kind !== 'dismissed';
  const [step, setStep] = useState<Step>(sequence ? 'ceremony' : 'summary');

  if (g && step === 'ceremony') {
    return (
      <div className="stage">
        <Painting location={g.graduated ? 'graduation' : 'quad'} season="spring" weather={g.graduated ? 'golden' : 'overcast'} year={4} scene={g.graduated ? 'ceremony' : undefined} context={g.graduated ? graduationContext('ceremony', ending.seed) : undefined} />
        <div className="grain" />
        <div className="vignette" />
        <Ceremony
          g={g}
          onNext={() => {
            if (g.graduated) {
              playSfx('paper');
              setStep('diploma');
            } else setStep('summary');
          }}
        />
      </div>
    );
  }

  if (g && step === 'diploma') {
    return (
      <div className="stage">
        <Painting location="graduation" season="spring" weather="golden" year={4} scene="diploma" context={graduationContext('diploma', ending.seed)} />
        <div className="grain" />
        <div className="vignette" />
        <div className="grad-stage">
          <div className="diploma-reveal">
            <Diploma g={g} />
            <button className="primary" type="button" onClick={() => setStep('summary')}>{ui('grad.summary')}</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="stage">
      <Painting
        location={dead ? 'street' : ending.kind === 'gradschool' ? 'library' : ending.kind === 'employed' ? 'quad' : 'graduation'}
        season={dead ? 'winter' : 'summer'}
        weather={dead ? 'night' : ending.kind === 'unemployed' ? 'rain' : 'golden'}
        year={4}
      />
      <div className="grain" />
      <div className="vignette" />
      <div className="dock">
        <article className="card">
          <div className="card-scroll">
            <p className="ending-kicker">{ui('ending.kicker')}</p>
            <h2 className="ending-title">{tr(ending.headline)}</h2>
            <p className="prose">
              {ui('ending.entered', { age: ending.ageStart })} {dead ? ui('ending.were', { age: ending.ageEnd }) : ui('ending.left', { age: ending.ageEnd })}
            </p>
            <dl className="facts">
              {g?.graduated && <div><dt>{ui('grad.degree')}</dt><dd>{tr(g.degree)}</dd></div>}
              <div><dt>{ui('ending.major')}</dt><dd>{tr(ending.major)}</dd></div>
              <div><dt>{ui('ending.gpa')}</dt><dd>{ending.gpa === null ? gpaText(null) : num(ending.gpa, 2)}</dd></div>
              {g?.honors && <div><dt>{ui('grad.honors')}</dt><dd>{tr(g.honors.name)}</dd></div>}
              <div><dt>{ui('ending.debt')}</dt><dd>{money(ending.debt)}</dd></div>
              <div><dt>{ui('ending.relationships')}</dt><dd>{num(ending.relationships)}</dd></div>
              <div><dt>{ui('ending.internships')}</dt><dd>{num(ending.internships)}</dd></div>
              <div><dt>{ui('ending.applications')}</dt><dd>{num(ending.applications)}</dd></div>
            </dl>
            <p className="kicker">{ui('ending.outcome')}</p>
            <p className="prose">{tr(ending.outcome)}</p>
            {ending.detail && <p className="blurb">{tr(ending.detail)}</p>}
            {g && !dead && (
              <dl className="grad-summary">
                <div><dt>{ui('grad.employment')}</dt><dd>{tr(g.employment)}</dd></div>
                <div><dt>{ui('grad.finances')}</dt><dd>{tr(g.finances)} · {money(ending.money)}</dd></div>
                <div><dt>{ui('grad.people')}</dt><dd>{g.people.length ? g.people.join(', ') : ui('grad.nobody')}</dd></div>
                {g.achievements.length > 0 && (
                  <div><dt>{ui('grad.achievements')}</dt><dd><ul>{g.achievements.map((a) => <li key={a}>{tr(a)}</li>)}</ul></dd></div>
                )}
              </dl>
            )}
            <p className="kicker">{ui('ending.events')}</p>
            {ending.chapters.map((chapter, index) => (
              <section key={`${chapter.year}-${index}`} className="chapter">
                <h3>{tr(chapter.year)}</h3>
                <ul>
                  {chapter.lines.map((line, i) => <li key={`${i}-${line}`}>{tr(line)}</li>)}
                </ul>
              </section>
            ))}
            <p className="kicker">{ui('ending.message')}</p>
            <p className="message">{tr(ending.message)}</p>
            {ending.postscript && <p className="blurb">{tr(ending.postscript)}</p>}
            <p className="help">{ui('ending.lifeNo', { seed: String(ending.seed) })}</p>
          </div>
          <div className="card-action ending-actions">
            {g?.graduated && <button className="ghost" type="button" onClick={() => setStep('diploma')}>{ui('grad.viewDiploma')}</button>}
            <button className="primary" type="button" onClick={onNewLife}>{ui('ending.newLife')}</button>
          </div>
        </article>
      </div>
    </div>
  );
}
