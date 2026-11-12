import { backgroundById, BACKGROUNDS } from '../game/backgrounds';
import {
  ORDINARY_BACKGROUNDS,
  rollLife,
  shuffleTraits,
  toCustom,
  withBackground,
  withCoreTrait,
  withMajor,
  withName,
  withPronouns,
} from '../game/create';
import { MAJORS } from '../game/majors';
import { CORE_TRAITS, isCoreTrait, traitById } from '../game/traits';
import type { LifeDraft, MajorId, PronounId } from '../game/types';
import { Painting } from './Painting';
import { Portrait } from './Portrait';

function pronounLabel(id: PronounId): string {
  return id === 'they' ? 'they/them' : id === 'she' ? 'she/her' : 'he/him';
}

function TraitList({ draft }: { draft: LifeDraft }) {
  return (
    <>
      {draft.traitIds.map((id) => (
        <p key={id} className="blurb trait-line">
          <strong>{traitById(id).name}</strong>
          {isCoreTrait(id) && <em className="tag">core</em>} {traitById(id).blurb}
        </p>
      ))}
    </>
  );
}

export function CreateScreen({
  draft,
  onChange,
  onBegin,
  onBack,
}: {
  draft: LifeDraft;
  onChange: (draft: LifeDraft) => void;
  onBegin: () => void;
  onBack: () => void;
}) {
  const major = MAJORS.find((item) => item.id === draft.majorId) ?? MAJORS[0]!;
  const background = backgroundById(draft.backgroundId);
  const random = draft.origin === 'random';
  const rare = draft.backgroundId === 'wealthy';
  return (
    <div className="stage">
      <Painting location="quad" season="fall" weather="clear" year={1} />
      <div className="grain" />
      <div className="vignette" />
      <div className="dossier">
        <aside className="identity">
          <Portrait spec={draft.portrait} size={180} label={`${draft.name}'s portrait`} />
          <h2>{draft.name || 'Unnamed'}</h2>
          <p className="blurb">{background.name}. {major.name}.</p>
          {rare && <p className="rare-badge">Rare background · about 1 in 25 rolls</p>}
          <p className="blurb">{draft.hasCar ? 'There is a car with your name near it.' : 'You will be walking, or begging rides.'}</p>
          {random && <p className="lock-note">Randomized · traits and background locked for this run</p>}
          <p className="help">Life no. {draft.seed}</p>
          <div className="row center">
            <button className="ghost" onClick={onBack}>Back</button>
          </div>
        </aside>
        <section className="form scroll">
          <div className="segmented mode-switch" role="tablist" aria-label="Character creation mode">
            <button role="tab" aria-selected={random} className={random ? 'on' : ''} onClick={() => !random && onChange(rollLife())}>
              Randomize
            </button>
            <button role="tab" aria-selected={!random} className={!random ? 'on' : ''} onClick={() => random && onChange(toCustom(draft))}>
              Custom character
            </button>
          </div>

          {random ? (
            <>
              <h2>Roll a life</h2>
              <p className="blurb">
                A randomized character gets one core personality trait, two other traits, a major, and a family background.
                Once you start, these stay fixed for the whole run. The wealthy-family background appears only here, in about
                4% of rolls.
              </p>
              <button className="primary randomize" onClick={() => onChange(rollLife())}>Randomize</button>
              <label className="field">
                <span>Name</span>
                <input type="text" value={draft.name} onChange={(event) => onChange(withName(draft, event.target.value))} />
              </label>
              <div className="locked-grid">
                <div><span className="section-label">Background</span>{background.name}{rare && ' (rare)'}</div>
                <div><span className="section-label">Major</span>{major.name}</div>
                <div><span className="section-label">Pronouns</span>{pronounLabel(draft.pronouns)}</div>
              </div>
              <p className="blurb">{background.blurb}</p>
              <div className="field">
                <span>Traits (locked)</span>
                <TraitList draft={draft} />
              </div>
            </>
          ) : (
            <>
              <h2>Who is walking in?</h2>
              <p className="blurb">Build your own character. The wealthy-family background is only available through Randomize.</p>
              <label className="field">
                <span>Name</span>
                <input type="text" value={draft.name} onChange={(event) => onChange(withName(draft, event.target.value))} />
              </label>
              <div className="field">
                <span>Pronouns</span>
                <div className="segmented">
                  {(['they', 'she', 'he'] as PronounId[]).map((id) => (
                    <button key={id} className={draft.pronouns === id ? 'on' : ''} onClick={() => onChange(withPronouns(draft, id))}>
                      {pronounLabel(id)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <span>Economic background</span>
                <div className="pills">
                  {BACKGROUNDS.filter((item) => ORDINARY_BACKGROUNDS.includes(item.id)).map((item) => (
                    <button key={item.id} className={draft.backgroundId === item.id ? 'on' : ''} onClick={() => onChange(withBackground(draft, item.id))}>
                      {item.name}
                    </button>
                  ))}
                </div>
                <p className="blurb">{background.blurb}</p>
              </div>
              <div className="field">
                <span>Major</span>
                <div className="majors">
                  {MAJORS.map((item) => (
                    <button key={item.id} className={draft.majorId === item.id ? 'on' : ''} onClick={() => onChange(withMajor(draft, item.id as MajorId))}>
                      {item.name}
                    </button>
                  ))}
                </div>
                <p className="blurb">{major.blurb}</p>
              </div>
              <div className="field">
                <span>Core personality</span>
                <div className="pills">
                  {CORE_TRAITS.map((id) => (
                    <button key={id} className={draft.traitIds[0] === id ? 'on' : ''} onClick={() => onChange(withCoreTrait(draft, id))}>
                      {traitById(id).name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <span>Traits</span>
                <TraitList draft={draft} />
                <button className="ghost" onClick={() => onChange(shuffleTraits(draft))}>Shuffle a secondary trait</button>
              </div>
            </>
          )}
          <button className="primary" disabled={!draft.name.trim()} onClick={onBegin}>Start freshman year</button>
        </section>
      </div>
    </div>
  );
}
