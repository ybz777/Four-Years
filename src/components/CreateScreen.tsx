import { backgroundById, BACKGROUNDS } from '../game/backgrounds';
import {
  draftProblem,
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
import { UNI } from '../game/world';
import { CORE_TRAITS, coreTraitOf, isCoreTrait, traitById } from '../game/traits';
import type { LifeDraft, MajorId, PronounId } from '../game/types';
import { useI18n } from '../i18n/react';
import { AudioControls } from './AudioControls';
import { Painting } from './Painting';
import { Portrait } from './Portrait';

function TraitList({ draft }: { draft: LifeDraft }) {
  const { tr, ui } = useI18n();
  return (
    <ul className="trait-list">
      {draft.traitIds.map((id) => (
        <li key={id}>
          <strong>{tr(traitById(id).name)}</strong>
          {isCoreTrait(id) && <em className="tag">{ui('create.coreTag')}</em>}
          <div className="trait-desc">{tr(traitById(id).blurb)}</div>
        </li>
      ))}
    </ul>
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
  const problem = draftProblem(draft);
  const core = coreTraitOf(draft.traitIds);
  const { tr, ui } = useI18n();
  const pronounLabel = (id: PronounId) => ui(`pronoun.${id}`);
  return (
    <div className="stage">
      <Painting location="quad" season="fall" weather="clear" year={1} />
      <div className="grain" />
      <div className="vignette" />
      <div className="dossier create">
        <aside className="identity">
          <Portrait spec={draft.portrait} size={150} label={ui('create.portraitOf', { name: draft.name })} />
          <h2>{draft.name.trim() || ui('create.unnamed')}</h2>
          <p className="blurb">{tr(background.name)}. {tr(major.name)}.</p>
          {rare && <p className="rare-badge">{ui('create.rareBadge')}</p>}
          <p className="blurb">{draft.hasCar ? ui('create.car') : ui('create.noCar')}</p>
          {random && <p className="lock-note">{ui('create.lockNote')}</p>}
          <p className="help">{ui('create.lifeNo', { seed: String(draft.seed) })}</p>
          <div className="identity-actions">
            <button className="ghost" onClick={onBack}>{ui('create.back')}</button>
            <AudioControls />
          </div>
        </aside>

        <section className="form create-panel" aria-label={ui('create.aria')}>
          <div className="create-body">
            <div className="segmented mode-switch" role="tablist" aria-label={ui('create.modeAria')}>
              <button role="tab" aria-selected={random} className={random ? 'on' : ''} onClick={() => !random && onChange({ ...rollLife(), pace: draft.pace })}>
                {ui('create.randomize')}
              </button>
              <button role="tab" aria-selected={!random} className={!random ? 'on' : ''} onClick={() => random && onChange(toCustom(draft))}>
                {ui('create.custom')}
              </button>
            </div>

            {random ? (
              <>
                <h2>{ui('create.rollTitle')}</h2>
                <p className="blurb">{ui('create.rollBlurb')}</p>
                <div className="name-row">
                  <label className="field">
                    <span>{ui('create.name')}</span>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(event) => onChange(withName(draft, event.target.value))}
                      onKeyDown={(event) => event.key === 'Enter' && !problem && onBegin()}
                    />
                  </label>
                  <button className="primary randomize" onClick={() => onChange({ ...rollLife(), pace: draft.pace })}>{ui('create.randomizeAgain')}</button>
                </div>
                <div className="locked-grid">
                  <div><span className="section-label">{ui('create.background')}</span>{tr(background.name)}{rare && ui('create.rare')}</div>
                  <div><span className="section-label">{ui('create.major')}</span>{tr(major.name)}</div>
                  <div><span className="section-label">{ui('create.pronouns')}</span>{pronounLabel(draft.pronouns)}</div>
                </div>
                <p className="blurb">{tr(background.blurb)}</p>
                <div className="field">
                  <span>{ui('create.traitsLocked')}</span>
                  <TraitList draft={draft} />
                </div>
              </>
            ) : (
              <>
                <h2>{ui('create.customTitle')}</h2>
                <p className="blurb">{ui('create.customBlurb')}</p>
                <label className="field">
                  <span>{ui('create.name')}</span>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(event) => onChange(withName(draft, event.target.value))}
                    onKeyDown={(event) => event.key === 'Enter' && !problem && onBegin()}
                  />
                </label>
                <div className="field">
                  <span>{ui('create.pronouns')}</span>
                  <div className="segmented">
                    {(['they', 'she', 'he'] as PronounId[]).map((id) => (
                      <button key={id} className={draft.pronouns === id ? 'on' : ''} onClick={() => onChange(withPronouns(draft, id))}>
                        {pronounLabel(id)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <span>{ui('create.economic')}</span>
                  <div className="pills">
                    {BACKGROUNDS.filter((item) => ORDINARY_BACKGROUNDS.includes(item.id)).map((item) => (
                      <button key={item.id} className={draft.backgroundId === item.id ? 'on' : ''} onClick={() => onChange(withBackground(draft, item.id))}>
                        {tr(item.name)}
                      </button>
                    ))}
                  </div>
                  <p className="blurb">{tr(background.blurb)}</p>
                </div>
                <div className="field">
                  <span>{ui('create.major')}</span>
                  <div className="majors">
                    {MAJORS.filter((item) => UNI.degrees[item.id]).map((item) => (
                      <button key={item.id} className={draft.majorId === item.id ? 'on' : ''} onClick={() => onChange(withMajor(draft, item.id as MajorId))}>
                        {tr(item.name)}
                      </button>
                    ))}
                  </div>
                  <p className="blurb">{tr(major.blurb)}</p>
                </div>
                <div className="field">
                  <span>{ui('create.core')}</span>
                  <div className="pills">
                    {CORE_TRAITS.map((id) => (
                      <button key={id} className={draft.traitIds[0] === id ? 'on' : ''} onClick={() => onChange(withCoreTrait(draft, id))}>
                        {tr(traitById(id).name)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <span>{ui('create.traits')}</span>
                  <TraitList draft={draft} />
                  <button className="ghost" onClick={() => onChange(shuffleTraits(draft))}>{ui('create.shuffle')}</button>
                </div>
              </>
            )}
            <div className="field">
              <span>{ui('create.pace')}</span>
              <div className="segmented">
                <button className={draft.pace !== 'classic' ? 'on' : ''} onClick={() => onChange({ ...draft, pace: 'life' })}>
                  {ui('create.paceLife')}
                </button>
                <button className={draft.pace === 'classic' ? 'on' : ''} onClick={() => onChange({ ...draft, pace: 'classic' })}>
                  {ui('create.paceClassic')}
                </button>
              </div>
              <p className="blurb">
                {draft.pace === 'classic'
                  ? ui('create.paceClassicBlurb')
                  : ui('create.paceLifeBlurb')}
              </p>
            </div>
          </div>

          <footer className="create-footer">
            <p className={`create-status${problem ? ' problem' : ''}`} role="status">
              {problem ? tr(problem) : `${draft.name.trim()} · ${tr(background.name)} · ${tr(major.name)} · ${core ? tr(traitById(core).name) : ''}`}
            </p>
            <button className="primary start-life" disabled={Boolean(problem)} onClick={onBegin}>
              {ui('create.start')}
            </button>
          </footer>
        </section>
      </div>
    </div>
  );
}
