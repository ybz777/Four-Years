import { useEffect, useMemo, useRef, useState } from 'react';
import { majorById } from '../game/majors';
import { GOAL_LABEL, INTEREST_LABEL } from '../game/npc/generate';
import {
  answerCall,
  callNpc,
  likePost,
  markThreadRead,
  playerLines,
  respondInvite,
  sendMessage,
  syncPhoneContacts,
  threadFor,
  unreadCount,
  type Thread,
} from '../game/npc/phone';
import type { Fact, Npc } from '../game/npc/types';
import { contacts, knownFacts, tiesOf } from '../game/npc/world';
import { restoreRng } from '../game/rng';
import { yearName } from '../game/text';
import { SLOTS } from '../game/week';
import type { GameState } from '../game/types';
import { useI18n } from '../i18n/react';
import { Portrait } from './Portrait';

type Tab = 'messages' | 'contacts' | 'calls' | 'social' | 'calendar' | 'notifications';
type PhoneView =
  | { screen: 'home' }
  | { screen: Tab }
  | { screen: 'thread'; threadId: string }
  | { screen: 'contact'; contactId: string };

function factText(fact: Fact, tr: (s: string) => string): string {
  if (fact.kind === 'major') return tr(majorById(fact.value as Npc['majorId']).name);
  if (fact.kind === 'interest') return tr(INTEREST_LABEL[fact.value as keyof typeof INTEREST_LABEL] ?? fact.value);
  if (fact.kind === 'goal') return tr(GOAL_LABEL[fact.value as keyof typeof GOAL_LABEL] ?? fact.value);
  if (fact.kind === 'year') return fact.value;
  return tr(fact.value);
}

function Meter({ value, label }: { value: number; label: string }) {
  const pct = Math.max(-100, Math.min(100, value)) / 2;
  return (
    <div className="meter" role="meter" aria-label={label} aria-valuemin={-100} aria-valuemax={100} aria-valuenow={Math.round(value)}>
      <div className={`meter-fill ${value < 0 ? 'neg' : 'pos'}`} style={value < 0 ? { right: '50%', width: `${-pct}%` } : { left: '50%', width: `${pct}%` }} />
      <div className="meter-mid" />
    </div>
  );
}

export function PhonePanel({ state, onChange, onClose }: { state: GameState; onChange: (state: GameState) => void; onClose: () => void }) {
  const { tr, ui } = useI18n();
  const [stack, setStack] = useState<PhoneView[]>(() => (state.phone.ringing ? [{ screen: 'home' }, { screen: 'calls' }] : [{ screen: 'home' }]));
  const [sending, setSending] = useState<string | null>(null);
  const view = stack[stack.length - 1] ?? { screen: 'home' as const };
  const tab = view.screen === 'thread' ? 'messages' : view.screen === 'contact' ? 'contacts' : view.screen;
  const threadId = view.screen === 'thread' ? view.threadId : null;
  const contactId = view.screen === 'contact' ? view.contactId : null;

  function push(next: PhoneView) {
    setStack((current) => [...current, next]);
  }
  function back() {
    setStack((current) => (current.length > 1 ? current.slice(0, -1) : current));
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      event.preventDefault();
      if (stack.length > 1) back();
      else onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stack.length, onClose]);
  const people = useMemo(() => contacts(state), [state]);
  const unread = unreadCount(state);
  const notices = state.phone.notices.filter((n) => !n.read).length;
  const pendingInvites = state.phone.invites.filter((i) => i.status === 'pending').length;

  function act(fn: (next: GameState, rng: ReturnType<typeof restoreRng>) => void) {
    const next = structuredClone(state);
    syncPhoneContacts(next);
    const rng = restoreRng(next.world.rng ?? next.seed);
    fn(next, rng);
    next.world.rng = rng.state();
    onChange(next);
  }

  const synced = useRef(false);
  useEffect(() => {
    if (synced.current) return;
    synced.current = true;
    const missing = contacts(state).some((npc) => npc.bond.phone && !state.phone.threads.some((th) => th.members.length === 1 && th.members[0] === npc.id));
    if (!missing) return;
    const next = structuredClone(state);
    syncPhoneContacts(next);
    onChange(next);
  }, [state, onChange]);

  const thread = threadId ? state.phone.threads.find((th) => th.id === threadId) : null;
  const lastPlayer = thread ? [...thread.messages].reverse().find((msg) => msg.from === 'player') : null;
  const waiting = Boolean(lastPlayer && lastPlayer.status === 'waiting' && thread?.messages[thread.messages.length - 1]?.from === 'player');
  const silent = Boolean(lastPlayer && lastPlayer.status === 'silent' && thread?.messages[thread.messages.length - 1]?.from === 'player');
  const contact = contactId ? state.world.npcs[contactId] : null;

  const apps: { id: Tab; label: string; badge: number }[] = [
    { id: 'messages', label: ui('phone.messages'), badge: unread },
    { id: 'contacts', label: ui('phone.contacts'), badge: 0 },
    { id: 'calls', label: ui('phone.calls'), badge: state.phone.ringing ? 1 : 0 },
    { id: 'social', label: ui('phone.social'), badge: 0 },
    { id: 'calendar', label: ui('phone.calendar'), badge: pendingInvites },
    { id: 'notifications', label: ui('phone.notifications'), badge: notices },
  ];

  return (
    <aside className="phone" aria-label={ui('phone.aria')}>
      <div className="phone-notch" />
      <header className="phone-head">
        <div>
          <p className="phone-time">{ui('phone.yearLabel', { year: tr(yearName(state.time.year)), label: tr(state.time.label) })}</p>
          <h2>{view.screen === 'home' ? ui('phone.brand') : apps.find((a) => a.id === tab)?.label}</h2>
        </div>
        <button className="phone-close" onClick={onClose} aria-label={ui('phone.close')}>×</button>
      </header>

      {state.phone.ringing && state.world.npcs[state.phone.ringing] && (
        <div className="phone-ring" role="alert">
          <strong>{ui('phone.incoming')}</strong>
          <p>{state.world.npcs[state.phone.ringing]!.name}</p>
          <div className="row">
            <button className="primary" onClick={() => act((next, rng) => answerCall(next, rng, 'answer'))}>{ui('phone.answer')}</button>
            <button className="ghost" onClick={() => act((next, rng) => answerCall(next, rng, 'busy'))}>{ui('phone.busy')}</button>
            <button className="ghost" onClick={() => act((next, rng) => answerCall(next, rng, 'decline'))}>{ui('phone.decline')}</button>
          </div>
        </div>
      )}

      {stack.length > 1 && (
        <button className="phone-back" onClick={back}>{ui('phone.back')}</button>
      )}

      {view.screen === 'home' && (
        <div className="phone-apps">
          {apps.map((app) => (
            <button key={app.id} className="phone-app" onClick={() => push({ screen: app.id })}>
              <span>{app.label}</span>
              {app.badge > 0 && <em>{app.badge}</em>}
            </button>
          ))}
        </div>
      )}

      {tab === 'messages' && !thread && (
        <ul className="phone-list">
          {state.phone.threads.length === 0 && <li className="blurb">{ui('phone.noMessages')}</li>}
          {state.phone.threads.map((th) => (
            <li key={th.id}>
              <button className="phone-row" onClick={() => { push({ screen: 'thread', threadId: th.id }); act((next) => markThreadRead(next, th.id)); }}>
                <strong>{threadTitle(state, th, tr)}</strong>
                <span>{tr(th.messages[th.messages.length - 1]?.text ?? '')}</span>
                {th.unread > 0 && <em>{th.unread}</em>}
              </button>
            </li>
          ))}
        </ul>
      )}

      {thread && (
        <div className="phone-thread">
          <div className="phone-log">
            {thread.messages.map((msg) => (
              <p key={msg.id} className={`bubble ${msg.from}`}>{tr(msg.text)}</p>
            ))}
            {sending && <p className="bubble player pending">{ui('phone.sending')}</p>}
          </div>
          {waiting && <p className="help" role="status">{ui('phone.unanswered')}</p>}
          {silent && <p className="help" role="status">{ui('phone.noReply')}</p>}
          {thread.members.length === 1 && (
            <div className="phone-replies">
              <p className="help">{ui('phone.typeReply')}</p>
              {playerLines(state, thread.members[0]!).map((line) => (
                <button
                  key={line.id}
                  className="ghost"
                  disabled={Boolean(sending)}
                  onClick={() => {
                    const npcId = thread.members[0]!;
                    setSending(line.id);
                    window.setTimeout(() => {
                      act((next, rng) => {
                        sendMessage(next, npcId, line.id, rng);
                        const open = next.phone.threads.find((th) => th.id === thread.id);
                        if (open) markThreadRead(next, open.id);
                      });
                      setSending(null);
                    }, 450);
                  }}
                >
                  {tr(line.text)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'contacts' && !contact && (
        <ul className="contacts">
          {people.length === 0 && <li className="blurb">{ui('phone.noContacts')}</li>}
          {people.map((person) => (
            <li key={person.id}>
              <button className="phone-row" onClick={() => push({ screen: 'contact', contactId: person.id })}>
                <Portrait spec={person.portrait} size={40} label="" />
                <span>
                  <strong>{person.name}</strong>
                  <small>{person.year ? ui('phone.year', { year: person.year }) : ui('phone.contacts')}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {contact && (
        <div className="phone-contact">
          <Portrait spec={contact.portrait} size={72} label="" />
          <h3>{contact.name}</h3>
          <p className="blurb">{ui('phone.age', { age: contact.age })}{contact.year ? ` · ${ui('phone.year', { year: contact.year })}` : ''}</p>
          <Meter value={contact.bond.affection} label={ui('phone.affectionAria', { name: contact.name })} />
          <p className="contact-stats">{ui('phone.affection', { value: Math.round(contact.bond.affection) })} · {ui('phone.trust', { value: Math.round(contact.bond.trust) })}</p>
          <p className="section-label">{ui('phone.knownFacts')}</p>
          {knownFacts(contact).length === 0 && <p className="blurb">{ui('phone.unknown')}</p>}
          <ul className="fact-list">
            {knownFacts(contact).map((fact) => <li key={fact.kind}>{factText(fact, tr)}</li>)}
          </ul>
          <p className="section-label">{ui('phone.memories')}</p>
          {contact.memories.length === 0 && <p className="blurb">{ui('phone.unknown')}</p>}
          {contact.memories.slice(-4).map((memory, i) => <p key={i} className="contact-note">{tr(memory.text)}</p>)}
          <RelationLine state={state} npc={contact} />
          <div className="row">
            <button className="ghost" onClick={() => {
              const id = contact.id;
              act((next) => { threadFor(next, id); });
              setStack([{ screen: 'home' }, { screen: 'messages' }, { screen: 'thread', threadId: `t:${id}` }]);
            }}>{ui('phone.message')}</button>
            <button className="primary" onClick={() => act((next, rng) => { callNpc(next, contact.id, rng); })}>{ui('phone.call')}</button>
          </div>
          <p className="help">{ui(state.pace === 'life' ? 'phone.callEnergy' : 'phone.callCost')}</p>
        </div>
      )}

      {view.screen === 'calls' && (
        <ul className="phone-list">
          {state.phone.calls.length === 0 && <li className="blurb">{ui('phone.noCalls')}</li>}
          {state.phone.calls.map((call) => (
            <li key={call.id} className="phone-row static">
              <strong>{state.world.npcs[call.npc]?.name ?? call.npc}</strong>
              <span>{ui(call.outcome === 'answered' ? (call.outgoing ? 'phone.outgoing' : 'phone.received') : call.outcome === 'missed' ? 'phone.missed' : call.outcome === 'busy' ? 'phone.busy' : call.outcome === 'declined' ? 'phone.decline' : 'phone.noAnswer')}</span>
              {call.text && <small>{tr(call.text)}</small>}
              {!call.outgoing && call.outcome !== 'answered' && (
                <button className="ghost" onClick={() => act((next, rng) => { callNpc(next, call.npc, rng); })}>{ui('phone.callback')}</button>
              )}
            </li>
          ))}
        </ul>
      )}

      {view.screen === 'social' && (
        <ul className="phone-list">
          {state.phone.feed.length === 0 && <li className="blurb">{ui('phone.noPosts')}</li>}
          {state.phone.feed.map((post) => (
            <li key={post.id} className="phone-post">
              <strong>{state.world.npcs[post.author]?.name ?? ''}</strong>
              <p>{tr(post.text)}</p>
              <button className="ghost" disabled={post.liked} onClick={() => act((next) => likePost(next, post.id))}>
                {ui('phone.like')} · {ui('phone.likes', { count: post.likes })}
              </button>
            </li>
          ))}
        </ul>
      )}

      {view.screen === 'calendar' && (
        <ul className="phone-list">
          {state.phone.invites.length === 0 && <li className="blurb">{ui('phone.noEvents')}</li>}
          {state.phone.invites.map((invite) => (
            <li key={invite.id} className="phone-invite">
              <strong>{state.world.npcs[invite.npc]?.name}</strong>
              <p>{tr(invite.what)}</p>
              <small>{slotWhen(invite.slot, tr, ui)}</small>
              {invite.status === 'pending' ? (
                <div className="row">
                  <button className="primary" onClick={() => act((next) => respondInvite(next, invite.id, true))}>{ui('phone.accept')}</button>
                  <button className="ghost" onClick={() => act((next) => respondInvite(next, invite.id, false))}>{ui('phone.declineInvite')}</button>
                </div>
              ) : (
                <span>{ui(invite.status === 'accepted' ? 'phone.accepted' : invite.status === 'declined' ? 'phone.declined' : 'phone.expired')}</span>
              )}
            </li>
          ))}
        </ul>
      )}

      {view.screen === 'notifications' && (
        <ul className="phone-list">
          {state.phone.notices.length === 0 && <li className="blurb">{ui('phone.noNotifications')}</li>}
          {[...state.phone.notices].reverse().map((notice) => (
            <li key={notice.id} className={`phone-note${notice.read ? '' : ' unread'}`}>
              <span>{tr(notice.text)}</span>
            </li>
          ))}
          <li><button className="ghost" onClick={() => act((next) => { for (const n of next.phone.notices) n.read = true; })}>{ui('phone.markRead')}</button></li>
        </ul>
      )}
    </aside>
  );
}

function threadTitle(state: GameState, thread: Thread, tr: (text: string) => string): string {
  if (thread.title) return tr(thread.title);
  return thread.members.map((id) => state.world.npcs[id]?.name ?? id).join(', ');
}

function slotWhen(slotId: string, tr: (text: string) => string, ui: (key: 'planner.slot', vars: { day: string; part: string }) => string): string {
  const slot = SLOTS.find((item) => item.id === slotId);
  return slot ? ui('planner.slot', { day: tr(slot.day), part: tr(slot.part) }) : slotId;
}

function RelationLine({ state, npc }: { state: GameState; npc: Npc }) {
  const { ui } = useI18n();
  const ties = tiesOf(state, npc.id).filter((tie) => {
    const otherId = tie.a === npc.id ? tie.b : tie.a;
    return state.world.npcs[otherId]?.bond.contact;
  });
  if (!ties.length) return null;
  return <p className="help">{ui('phone.mutuals', { count: ties.length })}</p>;
}
