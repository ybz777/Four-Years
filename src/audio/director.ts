import type { Choice } from '../game/events/types';
import type { GameState } from '../game/types';
import { getSettings } from '../settings';
import { SFX, type SfxId } from './catalog';
import { audio } from './manager';
import { ambienceFor, AUDIO_EVENTS, enterEventFor, musicFor, outcomeSound } from './registry';

export const GRADUATION_SOUNDS = ['ending-cue', 'applause'] as const satisfies readonly SfxId[];

/** Identifies one presentation of an event, so its entrance sound plays once. */
export function sceneKey(state: GameState): string {
  return `${state.seed}:${state.beatIndex}:${state.weeksLived}:${state.daily?.played ?? 0}:${state.currentEventId}`;
}

/** The phone sound, if any, for what changed between two states. */
export function phoneSound(before: GameState, after: GameState, mode = getSettings().notifications): SfxId | null {
  const a = before.phone;
  const b = after.phone;
  if (!a || !b || b.next <= a.next) return null;
  const fresh = (id: number) => id >= a.next;
  const messages = b.threads.flatMap((th) => th.messages.filter((m) => fresh(m.id)));
  if (messages.some((m) => m.from === 'player')) return 'message-out';
  const call = b.calls.find((c) => fresh(c.id));
  if (call?.outgoing) return 'call-out';
  if (mode === 'off') return null;
  if (b.ringing && b.ringing !== a.ringing) return 'call';
  const notices = b.notices.filter((n) => fresh(n.id) && (mode === 'all' || n.important));
  if (mode === 'important' && !notices.length) return null;
  if (messages.some((m) => m.from === 'npc')) return 'message-in';
  return notices.length ? 'notify' : null;
}

export class AudioDirector {
  private last: GameState | null = null;
  private heard = '';

  /** Called whenever the play screen shows a state. The first state is treated as already heard. */
  sync(state: GameState): void {
    const prev = this.last;
    this.last = state;
    if (prev === state) return;
    const key = sceneKey(state);
    const first = !prev || prev.seed !== state.seed;
    if (state.death) audio.stopMusic();
    else {
      audio.resumeMusic();
      audio.setMood(musicFor(state), first);
    }
    audio.setAmbience(ambienceFor(state));
    if (first) {
      this.heard = key;
      return;
    }
    let entered: SfxId | null = null;
    if (state.phase === 'play' && key !== this.heard) {
      this.heard = key;
      audio.cancelPending();
      const term = state.terms.length > prev.terms.length ? state.terms[state.terms.length - 1] : null;
      entered = AUDIO_EVENTS[enterEventFor(state)];
      if (term) {
        audio.sfx('paper');
        audio.later(150, () => audio.sfx('grade-reveal'));
        audio.later(850, () => audio.sfx(term.gpa >= 3 ? 'grade-good' : 'grade-bad'));
      } else if (entered) {
        const sound = entered;
        audio.later(120, () => audio.sfx(sound));
      }
    } else if (state.currentEventId === 'dismissal-letter' && prev.currentEventId !== 'dismissal-letter') {
      audio.sfx('dramatic');
    } else if (state.phase === 'ending' && prev.phase !== 'ending') {
      audio.cancelPending();
      if (state.ending?.kind === 'dismissed') audio.sfx('negative');
      else if (state.outlook?.graduated) {
        // The graduation sequence: the ending cue, then the crowd.
        audio.fadeLane('sting');
        audio.sfx(GRADUATION_SOUNDS[0]);
        audio.later(500, () => audio.sfx(GRADUATION_SOUNDS[1]));
      } else audio.sfx('milestone');
    }
    const phone = phoneSound(prev, state);
    if (phone) {
      const inOutcome = state.phase === 'outcome' && prev.phase === 'play';
      // The event's own entrance or the choice already covered the phone.
      const covered = entered === 'message-in' || entered === 'call' || entered === 'notify' || entered === 'invite' || entered === 'interview-invite' || (inOutcome && phone === 'message-out');
      if (!covered) audio.later(inOutcome ? 1400 : phone === 'message-out' || phone === 'call-out' ? 0 : 300, () => audio.sfx(phone));
      if (!inOutcome && phone === 'message-out' && getSettings().notifications !== 'off') {
        const since = prev.phone.next;
        const replied = state.phone.threads.some((th) => th.messages.some((m) => m.id >= since && m.from === 'npc'));
        if (replied) audio.later(700, () => audio.sfx('message-in'));
      }
    }
  }

  choice(before: GameState, after: GameState, choice: Choice): void {
    audio.cancelPending();
    audio.sfx('choice');
    const sound = outcomeSound(before, after, choice);
    if (sound.lead) {
      // The player's action takes over from the scene's entrance sound, on the click itself.
      audio.fadeLane(SFX[sound.lead].lane);
      audio.sfx(sound.lead);
    }
    let at = sound.lead ? 650 : 160;
    if (sound.reveal) {
      audio.later(at, () => audio.sfx(sound.reveal!));
      at += 650;
    }
    if (sound.sting) audio.later(at, () => audio.sfx(sound.sting!));
    if (sound.voice) audio.later(at + 450, () => audio.voice(sound.voice!, sound.tone));
  }

  leave(): void {
    this.last = null;
    this.heard = '';
    audio.leaveScene();
  }
}
