import { useI18n } from '../i18n/react';
import { gpaText } from '../game/text';
import type { Ending } from '../game/types';
import { Painting } from './Painting';

export function EndingScreen({ ending, onNewLife }: { ending: Ending; onNewLife: () => void }) {
  const { tr, ui, money, num } = useI18n();
  const dead = ending.kind === 'death';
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
              <div><dt>{ui('ending.major')}</dt><dd>{tr(ending.major)}</dd></div>
              <div><dt>{ui('ending.gpa')}</dt><dd>{ending.gpa === null ? gpaText(null) : num(ending.gpa, 2)}</dd></div>
              <div><dt>{ui('ending.debt')}</dt><dd>{money(ending.debt)}</dd></div>
              <div><dt>{ui('ending.relationships')}</dt><dd>{num(ending.relationships)}</dd></div>
              <div><dt>{ui('ending.internships')}</dt><dd>{num(ending.internships)}</dd></div>
              <div><dt>{ui('ending.applications')}</dt><dd>{num(ending.applications)}</dd></div>
            </dl>
            <p className="kicker">{ui('ending.outcome')}</p>
            <p className="prose">{tr(ending.outcome)}</p>
            {ending.detail && <p className="blurb">{tr(ending.detail)}</p>}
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
            <button className="primary" type="button" onClick={onNewLife}>{ui('ending.newLife')}</button>
          </div>
        </article>
      </div>
    </div>
  );
}
