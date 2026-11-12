import { useEffect, useState } from 'react';
import { moodFor, playChoice, setMood, unlockAudio } from '../audio/cues';
import { dateLine } from '../game/calendar';
import { autoChoice } from '../game/auto';
import { choose, continueGame, getEvent } from '../game/engine';
import { LOCATION_NAMES, seasonFor } from '../game/locations';
import { peoplePresent } from '../game/presence';
import { conditionLine } from '../game/presentation';
import { clearGame } from '../game/save';
import { dollars, gpaText } from '../game/text';
import { coreTraitOf, traitById } from '../game/traits';
import type { GameState } from '../game/types';
import { AudioControls } from './AudioControls';
import { EndingScreen } from './EndingScreen';
import { Figures } from './Figures';
import { Painting } from './Painting';
import { PhonePanel } from './PhonePanel';
import { Portrait, moodOf } from './Portrait';

function continueLabel(state: GameState): string {
  if (state.death) return 'Read the years';
  if (state.finale === 'dismissed') return 'See the story';
  if (state.currentEventId === 'crossroads') return 'See the story';
  if (state.currentEventId === 'ceremony') return 'Face what comes next';
  return 'Continue';
}

export function PlayScreen({
  state,
  onChange,
  onExit,
}: {
  state: GameState;
  onChange: (state: GameState) => void;
  onExit: () => void;
}) {
  const [journal, setJournal] = useState(false);
  const [phone, setPhone] = useState(false);
  const [abandon, setAbandon] = useState(false);
  const [auto, setAuto] = useState(false);
  const autoRule = coreTraitOf(state.character.traitIds);

  // The soundtrack plays continuously; each scene only nudges its mood.
  useEffect(() => {
    if (state.phase === 'ending' || state.phase === 'dead') {
      setMood(state.death ? 'quiet' : 'bright');
      return;
    }
    if (state.currentEventId === 'dismissal-letter') return;
    try {
      const scene = getEvent(state.currentEventId);
      setMood(moodFor(scene.id, scene.categories));
    } catch {
      setMood('calm');
    }
  }, [state.phase, state.currentEventId, state.death]);

  function pick(choiceId: string) {
    if (state.phase !== 'play') return;
    const eventDef = getEvent(state.currentEventId);
    const choice = eventDef.choices(state).find((item) => item.id === choiceId);
    if (!choice || choice.disabled?.(state)) return;
    unlockAudio();
    const next = choose(state, choice.id);
    playChoice({
      eventId: eventDef.id,
      choiceId: choice.id,
      wild: choice.wild,
      serious: choice.serious,
      fatal: Boolean(next.death),
    });
    onChange(next);
  }

  // Auto Simulation: one rule-based decision (or Continue) every 1.5 seconds until turned off.
  useEffect(() => {
    if (!auto) return undefined;
    if (state.phase === 'ending' || state.phase === 'dead') {
      setAuto(false);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      if (state.phase === 'play') {
        const id = autoChoice(state);
        if (id) pick(id);
        else setAuto(false);
      } else if (state.phase === 'outcome') {
        onChange(continueGame(state));
      }
    }, 1500);
    return () => window.clearTimeout(timer);
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === 'p' || event.key === 'P') {
        setPhone((open) => !open);
        return;
      }
      if (event.key === 'a' || event.key === 'A') {
        setAuto((on) => !on);
        return;
      }
      if (event.key === 'Escape') {
        setPhone(false);
        setJournal(false);
        return;
      }
      if (state.phase !== 'play' || journal) return;
      const index = Number(event.key) - 1;
      if (index < 0 || index > 8) return;
      const choice = getEvent(state.currentEventId).choices(state)[index];
      if (choice) pick(choice.id);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if ((state.phase === 'ending' || state.phase === 'dead') && state.ending) {
    return (
      <>
        <EndingScreen
          ending={state.ending}
          onRestart={() => {
            clearGame();
            onExit();
          }}
        />
        <AudioControls floating />
      </>
    );
  }

  const sceneEvent = (state.phase === 'play' || state.phase === 'outcome') && state.currentEventId !== 'dismissal-letter'
    ? getEvent(state.currentEventId)
    : null;
  const event = state.phase === 'play' ? sceneEvent : null;
  const figures = peoplePresent(state, sceneEvent);
  const speaker = event?.speaker?.(state) ?? null;
  const paragraphs = (event?.narration(state) ?? '').split('\n\n');
  const choices = event?.choices(state) ?? [];

  return (
    <div className="stage">
      <Painting
        location={state.sceneLocation}
        season={seasonFor(state.time.term, state.time.week)}
        weather={state.sceneWeather}
        year={state.time.year}
        slogan={state.housing.slogan}
        image={sceneEvent?.image}
      />
      <div className="grain" />
      <div className="vignette" />
      <Figures people={figures} />
      <header className="topbar">
        <div className="brand">
          <Portrait spec={state.character.portrait} mood={moodOf(state)} size={64} label={state.character.name} />
          <div>
            <h1>Four Years</h1>
            <p className="when">{dateLine(state.time)} · Age {state.time.age}</p>
          </div>
        </div>
        <div>
          <div className="stats">
            <span className="chip">{dollars(state.money)}</span>
            <span className="chip">GPA {gpaText(state.gpa)}</span>
            {state.debt > 0 && <span className="chip">Debt {dollars(state.debt)}</span>}
            <button className={`icon-btn${phone ? ' on' : ''}`} onClick={() => setPhone((open) => !open)} aria-pressed={phone}>
              Phone
            </button>
            <button className="icon-btn" onClick={() => setJournal(true)}>Journal</button>
            <button
              className={`icon-btn${auto ? ' on' : ''}`}
              aria-pressed={auto}
              onClick={() => { unlockAudio(); setAuto((on) => !on); }}
              title="Rule-based Auto Simulation (A)"
            >
              {auto ? 'Auto: on' : 'Auto'}
            </button>
            <AudioControls />
          </div>
          <p className="condition">{conditionLine(state)}</p>
        </div>
      </header>
      <div className="dock">
        <article className="card">
          <p className="kicker">{LOCATION_NAMES[state.sceneLocation]}</p>
          {auto && (
            <p className="auto-banner" role="status">
              Auto Simulation · {autoRule ? `${traitById(autoRule).name} rules` : 'default rules'}
              <button className="ghost" onClick={() => setAuto(false)}>Take over</button>
            </p>
          )}
          {state.phase === 'outcome' && state.outcome ? (
            <>
              <h2>{state.outcome.title}</h2>
              {state.outcome.text.split('\n\n').map((paragraph) => <p className="prose" key={paragraph}>{paragraph}</p>)}
              {state.outcome.deltas.length > 0 && (
                <div className="deltas">
                  {state.outcome.deltas.map((delta) => <span className="delta" key={delta}>{delta}</span>)}
                </div>
              )}
              <button className="primary" onClick={() => { unlockAudio(); onChange(continueGame(state)); }}>{continueLabel(state)}</button>
            </>
          ) : (
            <>
              <h2>{event?.title}</h2>
              {state.banner && <p className="banner">{state.banner}</p>}
              {state.upkeepNote && <p className="upkeep">{state.upkeepNote}</p>}
              <div className="prose">
                {paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              </div>
              {speaker && (
                <blockquote className="quote">
                  {speaker.portrait && <Portrait spec={speaker.portrait} size={56} label="" />}
                  <div>
                    <cite>{speaker.name}</cite>
                    <p>{speaker.line}</p>
                  </div>
                </blockquote>
              )}
              <div className="choices">
                {choices.map((choice, index) => {
                  const reason = choice.disabled?.(state) ?? null;
                  return (
                    <button
                      key={choice.id}
                      className={`choice${choice.wild ? ' wild' : ''}${choice.serious ? ' serious' : ''}`}
                      disabled={Boolean(reason)}
                      onClick={() => pick(choice.id)}
                    >
                      <strong>{index + 1}. {choice.label}</strong>
                      {(choice.detail || reason) && <small>{reason ?? choice.detail}</small>}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </article>
      </div>
      {phone && <PhonePanel state={state} onClose={() => setPhone(false)} />}
      {journal && (
        <div className="overlay" onClick={() => setJournal(false)}>
          <aside className="overlay-card" onClick={(event) => event.stopPropagation()}>
            <div className="tabs">
              <h2 className="journal-title">Journal</h2>
              <button className="ghost" onClick={() => setJournal(false)}>Close</button>
            </div>
            <p className="blurb">
              {state.character.name} · {state.character.traitIds.map((id) => traitById(id).name).join(', ')}
              {state.character.origin === 'random' ? ' · randomized (locked)' : ''}
            </p>
            <p className="help">Your contacts are on the phone (press P).</p>
            <div>
              {state.memories.length === 0 && <p className="blurb">Nothing has insisted on being remembered yet.</p>}
              {state.memories.map((memory, index) => (
                <p key={`${memory.year}-${index}-${memory.text}`}><strong>{memory.yearLabel}.</strong> {memory.text}</p>
              ))}
              <p className="help">Life no. {state.seed}</p>
            </div>
            {abandon ? (
              <div className="row">
                <button
                  className="danger"
                  onClick={() => {
                    clearGame();
                    onExit();
                  }}
                >
                  Abandon this life
                </button>
                <button className="ghost" onClick={() => setAbandon(false)}>Keep going</button>
              </div>
            ) : (
              <button className="ghost" onClick={() => setAbandon(true)}>Leave this life</button>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
