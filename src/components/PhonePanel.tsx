import { CALENDAR } from '../game/calendar';
import { archetypeLabel, bondWord } from '../game/presentation';
import { yearName } from '../game/text';
import type { CastRole, GameState, Person } from '../game/types';
import type { UiKey } from '../i18n';
import { useI18n } from '../i18n/react';
import { Portrait } from './Portrait';

function roleKey(person: Person, state: GameState): UiKey | null {
  switch (person.role) {
    case 'roommate':
      return 'role.roommate';
    case 'friend':
      return 'role.friend';
    case 'network':
      return 'role.network';
    case 'mentor':
      return 'role.mentor';
    case 'interest':
      if (state.stage === 'dating') return 'role.dating';
      if (state.stage === 'serious') return 'role.partner';
      if (state.stage === 'ex') return 'role.ex';
      return 'role.interest';
    default:
      return null;
  }
}

/** Affection from −100 to 100 as a centered bar. */
function Meter({ value, label }: { value: number; label: string }) {
  const pct = Math.max(-100, Math.min(100, value)) / 2;
  return (
    <div className="meter" role="meter" aria-label={label} aria-valuemin={-100} aria-valuemax={100} aria-valuenow={Math.round(value)}>
      <div className={`meter-fill ${value < 0 ? 'neg' : 'pos'}`} style={value < 0 ? { right: '50%', width: `${-pct}%` } : { left: '50%', width: `${pct}%` }} />
      <div className="meter-mid" />
    </div>
  );
}

const ORDER: CastRole[] = ['friend', 'roommate', 'interest', 'mentor', 'network'];

export function PhonePanel({ state, onClose }: { state: GameState; onClose: () => void }) {
  const { tr, ui } = useI18n();
  const contacts = ORDER.map((role) => state.cast[role]).filter((person) => person.known);
  const beat = typeof state.flags.friendEndedBeat === 'number' ? CALENDAR[state.flags.friendEndedBeat] : undefined;
  const ended = beat ? ui('phone.yearLabel', { year: tr(yearName(beat.year)), label: tr(beat.label) }) : null;
  return (
    <aside className="phone" aria-label={ui('phone.aria')}>
      <div className="phone-notch" />
      <header className="phone-head">
        <div>
          <p className="phone-time">{ui('phone.yearLabel', { year: tr(yearName(state.time.year)), label: tr(state.time.label) })}</p>
          <h2>{ui('phone.contacts')}</h2>
        </div>
        <button className="phone-close" onClick={onClose} aria-label={ui('phone.close')}>×</button>
      </header>
      {contacts.length === 0 && <p className="blurb">{ui('phone.noContacts')}</p>}
      <ul className="contacts">
        {contacts.map((person) => {
          const isEnded = person.status === 'ended';
          const last = person.memories[person.memories.length - 1];
          const key = roleKey(person, state);
          return (
            <li key={person.role} className={`contact${isEnded ? ' ended' : ''}`}>
              <Portrait spec={person.portrait} size={46} label="" />
              <div className="contact-body">
                <div className="contact-top">
                  <strong>{person.name}</strong>
                  <span className={`status-pill ${isEnded ? 'ended' : 'active'}`}>{isEnded ? ui('phone.ended') : ui('phone.active')}</span>
                </div>
                <p className="contact-role">{key ? ui(key) : tr(archetypeLabel(person.archetype))} · {isEnded ? ui('phone.notSpeaking') : tr(bondWord(person.affection))}</p>
                <Meter value={person.affection} label={ui('phone.affectionAria', { name: person.name })} />
                <p className="contact-stats">{ui('phone.affection', { value: Math.round(person.affection) })} · {ui('phone.trust', { value: Math.round(person.trust) })}</p>
                {isEnded && person.role === 'friend' && ended && <p className="contact-note">{ui('phone.endedWhen', { when: ended })}</p>}
                {last && <p className="contact-note">“{tr(last)}”</p>}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="phone-foot">{ui('phone.foot')}</p>
    </aside>
  );
}
