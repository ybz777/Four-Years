import { useEffect, useMemo, useRef, useState } from 'react';
import { moodFor, playChoice, setMood, unlockAudio } from '../audio/cues';
import { autoDecide, personalityOf } from '../game/auto';
import { choose, continueGame, getEvent, liveWeek } from '../game/engine';
import { LOCATION_NAMES, seasonFor } from '../game/locations';
import { peoplePresent } from '../game/presence';
import { conditionLine } from '../game/presentation';
import { clearGame } from '../game/save';
import { dollars, gpaText } from '../game/text';
import { traitById } from '../game/traits';
import type { GameState, WeekPlan } from '../game/types';
import { whenLine } from '../game/week';
import { autoPlanWeek } from '../game/weekAuto';
import { AudioControls } from './AudioControls';
import { EndingScreen } from './EndingScreen';
import { Figures } from './Figures';
import { Painting } from './Painting';
import { PhonePanel } from './PhonePanel';
import { Portrait, moodOf } from './Portrait';
import { WeekPlanner } from './WeekPlanner';

function currentLabel(state: GameState): string {
  return state.week?.turns[state.week.index]?.label ?? 'the week';
}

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
  onNewLife,
}: {
  state: GameState;
  onChange: (state: GameState) => void;
  onExit: () => void;
  onNewLife: () => void;
}) {
  const [journal, setJournal] = useState(false);
  const [phone, setPhone] = useState(false);
  const [abandon, setAbandon] = useState(false);
  const [auto, setAuto] = useState(false);
  const [fast, setFast] = useState(false);
  const [autoNotice, setAutoNotice] = useState<string | null>(null);
  const [lastAuto, setLastAuto] = useState<{ title: string; label: string; reason: string } | null>(null);
  const [autoWeek, setAutoWeek] = useState<string | null>(null);
  /** The last game state Auto Simulation acted on: it never acts twice on the same state. */
  const handled = useRef<GameState | null>(null);
  const personality = useMemo(() => personalityOf(state.character.traitIds).summary, [state.character.traitIds]);
  // The decision Auto Simulation is about to execute (highlighted while it waits).
  const pending = useMemo(() => (auto && state.phase === 'play' ? autoDecide(state) : null), [auto, state]);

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

  /** Executes a choice through the engine. Returns false if the engine rejected it. */
  function pick(choiceId: string, byAuto = false): boolean {
    if (state.phase !== 'play') return false;
    const eventDef = getEvent(state.currentEventId);
    const choice = eventDef.choices(state).find((item) => item.id === choiceId);
    if (!choice || choice.disabled?.(state)) return false;
    unlockAudio();
    const next = choose(state, choice.id);
    if (next === state) return false;
    if (!byAuto) setLastAuto(null);
    playChoice({
      eventId: eventDef.id,
      choiceId: choice.id,
      wild: choice.wild,
      serious: choice.serious,
      fatal: Boolean(next.death),
    });
    onChange(next);
    return true;
  }

  function live(plan: WeekPlan, note: string | null = null) {
    unlockAudio();
    setAutoWeek(note);
    onChange(liveWeek(state, plan));
  }

  /** Lives every remaining week before the next story event with Auto's plans. */
  function autoAll() {
    unlockAudio();
    let next = state;
    let weeks = 0;
    while (next.phase === 'week') {
      next = liveWeek(next, autoPlanWeek(next).plan);
      weeks += 1;
    }
    setAutoWeek(null);
    setLastAuto(null);
    if (weeks) onChange(next);
  }

  function toggleAuto() {
    unlockAudio();
    setAutoNotice(null);
    setAuto((on) => !on);
  }

  // Auto Simulation: on each new game state, wait so the player can read, then execute the
  // personality-based decision (or Continue) through the engine. Turning Auto off cancels it.
  useEffect(() => {
    if (!auto) return undefined;
    if (state.phase === 'ending' || state.phase === 'dead') {
      setAuto(false);
      setAutoNotice('Auto Simulation finished: the four years are over.');
      return undefined;
    }
    if (handled.current === state) return undefined;
    const delay = state.phase === 'play' || state.phase === 'week' ? (fast ? 700 : 1800) : (fast ? 600 : 1500);
    const timer = window.setTimeout(() => {
      if (handled.current === state) return;
      handled.current = state;
      if (state.phase === 'week') {
        const decision = autoPlanWeek(state);
        live(decision.plan, `Auto planned ${currentLabel(state)}: ${decision.summary}.`);
      } else if (state.phase === 'play') {
        const decision = pending ?? autoDecide(state);
        if (!decision || !pick(decision.choiceId, true)) {
          setAuto(false);
          setAutoNotice('Auto Simulation paused: this event needs your choice.');
          return;
        }
        setLastAuto({ title: getEvent(state.currentEventId).title, label: decision.label, reason: decision.reason });
      } else if (state.phase === 'outcome') {
        onChange(continueGame(state));
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [auto, fast, state, pending]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === 'p' || event.key === 'P') {
        setPhone((open) => !open);
        return;
      }
      if (event.key === 'a' || event.key === 'A') {
        toggleAuto();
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
        <EndingScreen ending={state.ending} onNewLife={onNewLife} />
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
    <div className={`stage${phone ? ' phone-open' : ''}${state.phase === 'week' ? ' week-phase' : ''}`}>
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
            <p className="when">{whenLine(state)} · Age {state.time.age}</p>
            <AudioControls />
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
              onClick={toggleAuto}
              title="Personality-driven Auto Simulation (A)"
            >
              {auto ? 'Auto: on' : 'Auto'}
            </button>
          </div>
          <p className="condition">{conditionLine(state)}</p>
        </div>
      </header>
      <div className="dock">
        <article className="card">
          {auto && (
            <div className="auto-banner" role="status">
              <span>Auto Simulation · {personality}</span>
              <span className="auto-actions">
                <button className="ghost" onClick={() => setFast((on) => !on)}>{fast ? 'Speed: fast' : 'Speed: normal'}</button>
                <button className="ghost" onClick={() => setAuto(false)}>Take over</button>
              </span>
            </div>
          )}
          {!auto && autoNotice && <p className="auto-banner notice" role="status">{autoNotice}</p>}
          {state.phase === 'week' ? (
            <WeekPlanner
              key={`${state.beatIndex}-${state.week?.index ?? 0}`}
              state={state}
              auto={auto}
              autoNote={autoWeek}
              onLive={(plan) => live(plan)}
              onAutoAll={autoAll}
            />
          ) : (
          <>
          <div className="card-scroll">
            <p className="kicker">{LOCATION_NAMES[state.sceneLocation]}</p>
            {state.phase === 'outcome' && state.outcome ? (
              <>
                <h2>{state.outcome.title}</h2>
                {lastAuto && lastAuto.title === state.outcome.title && (
                  <p className="auto-chose">Auto chose “{lastAuto.label}” — {lastAuto.reason}.</p>
                )}
                {state.outcome.text.split('\n\n').map((paragraph) => <p className="prose" key={paragraph}>{paragraph}</p>)}
                {state.outcome.deltas.length > 0 && (
                  <div className="deltas">
                    {state.outcome.deltas.map((delta) => <span className="delta" key={delta}>{delta}</span>)}
                  </div>
                )}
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
              </>
            )}
          </div>
          {state.phase === 'outcome' && state.outcome ? (
            <button className="primary card-action" onClick={() => { unlockAudio(); handled.current = state; onChange(continueGame(state)); }}>{continueLabel(state)}</button>
          ) : (
            <div className="choices">
              {choices.map((choice, index) => {
                const reason = choice.disabled?.(state) ?? null;
                return (
                  <button
                    key={choice.id}
                    className={`choice${choice.wild ? ' wild' : ''}${choice.serious ? ' serious' : ''}${pending?.choiceId === choice.id ? ' auto-pick' : ''}`}
                    disabled={Boolean(reason)}
                    onClick={() => pick(choice.id)}
                  >
                    <strong>{index + 1}. {choice.label}</strong>
                    {(choice.detail || reason) && <small>{reason ?? choice.detail}</small>}
                  </button>
                );
              })}
            </div>
          )}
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
