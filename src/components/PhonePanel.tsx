import { CALENDAR } from '../game/calendar';
import { archetypeLabel, bondWord } from '../game/presentation';
import { yearName } from '../game/text';
import type { CastRole, GameState, Person } from '../game/types';
import { Portrait } from './Portrait';

function roleLabel(person: Person, state: GameState): string {
  switch (person.role) {
    case 'roommate':
      return 'Roommate';
    case 'friend':
      return 'Close friend';
    case 'network':
      return 'Classmate';
    case 'mentor':
      return 'Professor';
    case 'interest':
      if (state.stage === 'dating') return 'Dating';
      if (state.stage === 'serious') return 'Partner';
      if (state.stage === 'ex') return 'Ex';
      return 'Someone you like';
    default:
      return archetypeLabel(person.archetype);
  }
}

function endedWhen(state: GameState): string | null {
  const beat = typeof state.flags.friendEndedBeat === 'number' ? CALENDAR[state.flags.friendEndedBeat] : undefined;
  return beat ? `${yearName(beat.year)} · ${beat.label}` : null;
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
  const contacts = ORDER.map((role) => state.cast[role]).filter((person) => person.known);
  const ended = endedWhen(state);
  return (
    <aside className="phone" aria-label="Phone contacts">
      <div className="phone-notch" />
      <header className="phone-head">
        <div>
          <p className="phone-time">{yearName(state.time.year)} · {state.time.label}</p>
          <h2>Contacts</h2>
        </div>
        <button className="phone-close" onClick={onClose} aria-label="Close phone">×</button>
      </header>
      {contacts.length === 0 && <p className="blurb">No contacts yet.</p>}
      <ul className="contacts">
        {contacts.map((person) => {
          const isEnded = person.status === 'ended';
          const last = person.memories[person.memories.length - 1];
          return (
            <li key={person.role} className={`contact${isEnded ? ' ended' : ''}`}>
              <Portrait spec={person.portrait} size={46} label="" />
              <div className="contact-body">
                <div className="contact-top">
                  <strong>{person.name}</strong>
                  <span className={`status-pill ${isEnded ? 'ended' : 'active'}`}>{isEnded ? 'Ended' : 'Active'}</span>
                </div>
                <p className="contact-role">{roleLabel(person, state)} · {isEnded ? 'Not speaking' : bondWord(person.affection)}</p>
                <Meter value={person.affection} label={`Affection with ${person.name}`} />
                <p className="contact-stats">Affection {Math.round(person.affection)} · Trust {Math.round(person.trust)}</p>
                {isEnded && person.role === 'friend' && ended && <p className="contact-note">Friendship ended {ended}.</p>}
                {last && <p className="contact-note">“{last}”</p>}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="phone-foot">An ended friendship only comes back through reconciliation.</p>
    </aside>
  );
}
