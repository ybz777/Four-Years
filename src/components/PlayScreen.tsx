import { useEffect, useMemo, useRef, useState } from 'react';
import { playChoice, unlockAudio, useGameAudio, useOverlayAudio } from '../audio/cues';
import { autoDecide, personalityOf } from '../game/auto';
import { scoreToGpa } from '../game/academics';
import { isChainEvent } from '../game/daily/chains';
import { isDailyEvent } from '../game/daily/events';
import { choose, continueGame, getEvent } from '../game/engine';
import { LOCATION_NAMES, seasonFor } from '../game/locations';
import { peoplePresent } from '../game/presence';
import { conditionLine } from '../game/presentation';
import { clearGame, saveGame } from '../game/save';
import { backdropContext } from '../game/scenes';
import { gpaText } from '../game/text';
import { institutionOf } from '../game/world';
import { setPlayerPronoun, type UiKey } from '../i18n';
import { useI18n } from '../i18n/react';
import { traitById } from '../game/traits';
import type { GameState } from '../game/types';
import { whenLine } from '../game/week';
import { warningTopics } from '../game/warnings';
import { AudioControls } from './AudioControls';
import { EndingScreen } from './EndingScreen';
import { Figures } from './Figures';
import { Painting } from './Painting';
import { PhonePanel } from './PhonePanel';
import { Portrait, moodOf } from './Portrait';

function continueKey(state: GameState): UiKey {
  if (state.death) return 'play.readYears';
  if (state.finale === 'dismissed') return 'play.seeStory';
  if (state.currentEventId === 'crossroads') return 'play.seeStory';
  if (state.currentEventId === 'ceremony') return 'play.faceNext';
  return 'play.continue';
}

export function PlayScreen({
  state,
  onChange,
  onExit,
  onNewLife,
  onSettings,
}: {
  state: GameState;
  onChange: (state: GameState) => void;
  onExit: () => void;
  onNewLife: () => void;
  onSettings: () => void;
}) {
  const { tr, ui, money, num, settings } = useI18n();
  setPlayerPronoun(state.character.pronouns);
  const [journal, setJournal] = useState(false);
  const [phone, setPhone] = useState(false);
  const [abandon, setAbandon] = useState(false);
  const [savedNote, setSavedNote] = useState(false);
  const [auto, setAuto] = useState(false);
  const [fast, setFast] = useState(false);
  const [autoNotice, setAutoNotice] = useState<string | null>(null);
  const [lastAuto, setLastAuto] = useState<{ title: string; label: string; reason: string } | null>(null);
  const [noted, setNoted] = useState<string | null>(null);
  /** The last game state Auto Simulation acted on: it never acts twice on the same state. */
  const handled = useRef<GameState | null>(null);
  const personality = useMemo(() => personalityOf(state.character.traitIds).summary, [state.character.traitIds]);
  // The decision Auto Simulation is about to execute (highlighted while it waits).
  const pending = useMemo(() => (auto && state.phase === 'play' ? autoDecide(state) : null), [auto, state]);

  useGameAudio(state);
  useOverlayAudio(phone);
  useOverlayAudio(journal);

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
    playChoice(state, next, choice);
    onChange(next);
    return true;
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
      setAutoNotice(ui('play.autoFinished'));
      return undefined;
    }
    if (handled.current === state) return undefined;
    const delay = state.phase === 'play' ? (fast ? 700 : 1800) : (fast ? 600 : 1500);
    const timer = window.setTimeout(() => {
      if (handled.current === state) return;
      handled.current = state;
      if (state.phase === 'play') {
        const decision = pending ?? autoDecide(state);
        if (!decision || !pick(decision.choiceId, true)) {
          setAuto(false);
          setAutoNotice(ui('play.autoPaused'));
          return;
        }
        setLastAuto({ title: getEvent(state.currentEventId).title, label: decision.label, reason: decision.reason });
      } else if (state.phase === 'outcome') {
        onChange(continueGame(state));
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [auto, fast, state, pending]);

  const warningEvent = state.phase === 'play' && state.currentEventId !== 'dismissal-letter' ? getEvent(state.currentEventId) : null;
  const topics = warningEvent && settings.contentWarnings && !auto && noted !== `${state.beatIndex}:${warningEvent.id}`
    ? warningTopics(warningEvent.id, warningEvent.categories)
    : [];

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
        if (phone) return;
        setJournal(false);
        return;
      }
      if (state.phase !== 'play' || journal || topics.length > 0) return;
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
        <EndingScreen ending={state.ending} state={state} onNewLife={onNewLife} />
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
  const paragraphs = tr(event?.narration(state) ?? '').split('\n\n');
  const choices = event?.choices(state) ?? [];

  return (
    <div className={`stage${phone ? ' phone-open' : ''}`}>
      <Painting
        location={state.sceneLocation}
        season={seasonFor(state.time.term, state.time.week)}
        weather={state.sceneWeather}
        year={state.time.year}
        slogan={state.housing.slogan}
        image={sceneEvent?.image}
        context={backdropContext(state, sceneEvent?.categories[0])}
      />
      <div className="grain" />
      <div className="vignette" />
      <Figures people={figures} />
      <header className="topbar">
        <div className="brand">
          <Portrait spec={state.character.portrait} mood={moodOf(state)} size={64} label={state.character.name} />
          <div>
            <h1>{ui('app.title')}</h1>
            <p className="when">{ui('play.when', { when: tr(whenLine(state)), age: state.time.age })}</p>
            <AudioControls />
          </div>
        </div>
        <div>
          <div className="stats">
            <span className="chip">{money(state.money)}</span>
            <span className="chip">{ui('play.gpa', { gpa: state.gpa === null ? gpaText(null) : num(state.gpa, 2) })}</span>
            {state.debt > 0 && <span className="chip">{ui('play.debt', { amount: money(state.debt) })}</span>}
            <button className={`icon-btn${phone ? ' on' : ''}`} onClick={() => setPhone((open) => !open)} aria-pressed={phone}>
              {ui('play.phone')}{state.phone.threads.some((th) => th.unread) || state.phone.ringing ? ' •' : ''}
            </button>
            <button className="icon-btn" onClick={() => setJournal(true)}>{ui('play.journal')}</button>
            <button className="icon-btn" onClick={onSettings}>{ui('play.settings')}</button>
            <button
              className={`icon-btn${auto ? ' on' : ''}`}
              aria-pressed={auto}
              onClick={toggleAuto}
              title={ui('play.autoTitle')}
            >
              {auto ? ui('play.autoOn') : ui('play.auto')}
            </button>
          </div>
          {state.pace === 'life' && (
            <div className="vitals">
              {state.time.term !== 'summer' && <span className="vital">{ui('play.termGpa', { gpa: num(scoreToGpa(state.termScore), 2) })}</span>}
              {([['energy', 'play.energy'], ['stress', 'play.stress'], ['health', 'play.health'], ['happiness', 'play.mood']] as const).map(([key, label]) => (
                <span key={key} className={`vital${(key === 'stress' ? state.stats[key] > 75 : state.stats[key] < 30) ? ' low' : ''}`}>
                  {ui(label, { value: Math.round(state.stats[key]) })}
                </span>
              ))}
            </div>
          )}
          <p className="condition">{tr(conditionLine(state))}</p>
        </div>
      </header>
      <div className="dock">
        <article className="card">
          {auto && (
            <div className="auto-banner" role="status">
              <span>{ui('play.autoBanner', { personality: tr(personality) })}</span>
              <span className="auto-actions">
                <button className="ghost" onClick={() => setFast((on) => !on)}>{fast ? ui('play.speedFast') : ui('play.speedNormal')}</button>
                <button className="ghost" onClick={() => setAuto(false)}>{ui('play.takeOver')}</button>
              </span>
            </div>
          )}
          {!auto && autoNotice && <p className="auto-banner notice" role="status">{autoNotice}</p>}
          <div className="card-scroll">
            <p className="kicker">
              {tr(state.currentEventId === 'daily-career-interview' ? institutionOf(state).town : LOCATION_NAMES[state.sceneLocation])}
              {(state.pace === 'life' || isChainEvent(state.currentEventId)) && ` · ${ui(isChainEvent(state.currentEventId) ? 'play.followUp' : isDailyEvent(state.currentEventId) ? 'play.daily' : 'play.story')}`}
            </p>
            {state.phase === 'outcome' && state.outcome ? (
              <>
                <h2>{tr(state.outcome.title)}</h2>
                {lastAuto && lastAuto.title === state.outcome.title && (
                  <p className="auto-chose">{ui('play.autoChose', { label: tr(lastAuto.label), reason: tr(lastAuto.reason) })}</p>
                )}
                {tr(state.outcome.text).split('\n\n').map((paragraph, i) => <p className="prose" key={`${i}-${paragraph}`}>{paragraph}</p>)}
                {state.outcome.deltas.length > 0 && (
                  <div className="deltas">
                    {state.outcome.deltas.map((delta, i) => <span className="delta" key={`${i}-${delta}`}>{tr(delta)}</span>)}
                  </div>
                )}
                {state.outcome.notes?.map((note, i) => <p className="upkeep" key={`note-${i}`}>{tr(note)}</p>)}
              </>
            ) : (
              <>
                <h2>{tr(event?.title)}</h2>
                {state.banner && <p className="banner">{tr(state.banner)}</p>}
                {state.upkeepNote && <p className="upkeep">{tr(state.upkeepNote)}</p>}
                <div className="prose">
                  {paragraphs.map((paragraph, i) => <p key={`${i}-${paragraph}`}>{paragraph}</p>)}
                </div>
                {speaker && (
                  <blockquote className="quote">
                    {speaker.portrait && <Portrait spec={speaker.portrait} size={56} label="" />}
                    <div>
                      <cite>{tr(speaker.name)}</cite>
                      <p>{tr(speaker.line)}</p>
                    </div>
                  </blockquote>
                )}
              </>
            )}
          </div>
          {state.phase === 'outcome' && state.outcome ? (
            <button className="primary card-action" onClick={() => { unlockAudio(); handled.current = state; onChange(continueGame(state)); }}>{ui(continueKey(state))}</button>
          ) : topics.length > 0 ? (
            <div className="content-note" role="status">
              <p className="kicker">{ui('warning.title')}</p>
              <p>{ui('warning.body', { topics: topics.map((key) => ui(key)).join(', ') })}</p>
              <button className="primary" onClick={() => setNoted(`${state.beatIndex}:${event?.id ?? ''}`)}>{ui('warning.continue')}</button>
            </div>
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
                    <strong>{index + 1}. {tr(choice.label)}</strong>
                    {(choice.detail || reason) && <small>{tr(reason ?? choice.detail)}</small>}
                  </button>
                );
              })}
            </div>
          )}
        </article>
      </div>
      {phone && <PhonePanel state={state} onChange={onChange} onClose={() => setPhone(false)} />}
      {journal && (
        <div className="overlay" onClick={() => setJournal(false)}>
          <aside className="overlay-card" onClick={(event) => event.stopPropagation()}>
            <div className="tabs">
              <h2 className="journal-title">{ui('play.journal')}</h2>
              <button className="ghost" onClick={() => setJournal(false)}>{ui('play.close')}</button>
            </div>
            <p className="blurb">
              {state.character.name} · {state.character.traitIds.map((id) => tr(traitById(id).name)).join(', ')}
              {state.character.origin === 'random' ? ui('play.randomLocked') : ''}
            </p>
            <p className="help">{ui('play.journalHelp')}</p>
            <div className="row">
              <button
                className="primary"
                onClick={() => {
                  saveGame(state, 'manual');
                  setSavedNote(true);
                }}
              >
                {ui('play.save')}
              </button>
              <button className="ghost" onClick={onExit}>{ui('play.saveExit')}</button>
            </div>
            {savedNote && <p className="help" role="status">{ui('play.saved')}</p>}
            <div>
              {state.memories.length === 0 && <p className="blurb">{ui('play.noMemories')}</p>}
              {state.memories.map((memory, index) => (
                <p key={`${memory.year}-${index}-${memory.text}`}><strong>{tr(memory.yearLabel)}.</strong> {tr(memory.text)}</p>
              ))}
              <p className="help">{ui('play.lifeNo', { seed: String(state.seed) })}</p>
            </div>
            {abandon || !settings.confirmDestructive ? (
              <div className="row">
                {settings.confirmDestructive && <p className="help">{ui('play.leaveConfirm')}</p>}
                <button
                  className="danger"
                  onClick={() => {
                    clearGame();
                    onExit();
                  }}
                >
                  {ui('play.abandon')}
                </button>
                {settings.confirmDestructive && <button className="ghost" onClick={() => setAbandon(false)}>{ui('play.keepGoing')}</button>}
              </div>
            ) : (
              <button className="ghost" onClick={() => setAbandon(true)}>{ui('play.leave')}</button>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
