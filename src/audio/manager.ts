import {
  ambienceUrl, MUSIC, musicUrl, SFX, sfxUrl, VOICES, voiceUrl,
  type AmbienceId, type Lane, type MusicMood, type SfxDef, type SfxId, type Track, type VoiceId, type VoiceTone,
} from './catalog';
import { BUSES, getAudioSettings, subscribeAudio, type AudioSettings, type Bus } from './settings';

/** Mix balance between buses. Files are loudness-normalized within each category. */
const TRIM: Record<Bus, number> = { music: 0.55, sfx: 0.85, ambience: 0.6, voice: 0.8 };
const CROSSFADE = 2.5;
const AMBIENCE_FADE = 1.6;
/** A mood must hold this long before an ordinary change of music. */
const MIN_DWELL = 25_000;
const URGENT: ReadonlySet<MusicMood> = new Set(['party', 'milestone', 'emotional']);
const VOICE_COOLDOWN = 25_000;
const AMBIENCE_CACHE = 4;

interface MusicDeck {
  track: Track;
  mood: MusicMood;
  el: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  gain: GainNode;
  started: number;
  timer: number;
  loops: number;
}

interface AmbienceLayer {
  id: AmbienceId;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

interface Voice {
  id: string;
  priority: number;
  source: AudioBufferSourceNode;
  gain: GainNode;
  ends: number;
}

export interface AmbienceMix {
  id: AmbienceId;
  level: number;
}

export interface AudioLogEntry {
  at: number;
  kind: 'music' | 'ambience' | 'sfx' | 'voice' | 'error';
  id: string;
}

/** Perceptual slider curve. */
const curve = (v: number) => v * v;
const masterLevel = (s: AudioSettings) => (s.muted ? 0 : curve(s.volume));
const busLevel = (s: AudioSettings, bus: Bus) => (s.mute[bus] ? 0 : curve(s[bus]) * TRIM[bus]);

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private buses = {} as Record<Bus, GainNode>;
  private duck: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private ambienceOrder: AmbienceId[] = [];
  private deck: MusicDeck | null = null;
  private fading = new Set<MusicDeck>();
  private wanted: MusicMood = 'title';
  private pendingMood = 0;
  private starting = 0;
  private history = new Map<MusicMood, string[]>();
  private failed = new Set<string>();
  private layers = new Map<AmbienceId, AmbienceLayer>();
  private mix: AmbienceMix[] = [];
  private lanes = new Map<Lane | 'voice', Voice>();
  private laneToken = new Map<Lane | 'voice', number>();
  private lastPlayed = new Map<string, number>();
  private lastVoice = -Infinity;
  private timers = new Set<number>();
  private variant = 0;
  private unsubscribe: (() => void) | null = null;
  private musicOn = true;
  readonly log: AudioLogEntry[] = [];

  private record(kind: AudioLogEntry['kind'], id: string): void {
    this.log.push({ at: Math.round(performance.now()), kind, id });
    if (this.log.length > 200) this.log.shift();
  }

  /** Creates or resumes the audio context. Browsers only allow this from a user gesture. */
  unlock(deferMusic = false): void {
    if (!this.ctx) {
      const Ctor = typeof window === 'undefined' ? undefined : window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        const ctx = new Ctor({ latencyHint: 'interactive' });
        this.ctx = ctx;
        this.master = ctx.createGain();
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -6;
        limiter.knee.value = 4;
        limiter.ratio.value = 12;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.25;
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 2048;
        this.master.connect(limiter).connect(this.analyser).connect(ctx.destination);
        this.duck = ctx.createGain();
        this.duck.connect(this.master);
        for (const bus of BUSES) {
          const node = ctx.createGain();
          node.connect(bus === 'music' ? this.duck : this.master);
          this.buses[bus] = node;
        }
        this.apply(getAudioSettings(), true);
        this.unsubscribe = subscribeAudio((s) => this.apply(s));
        document.addEventListener('visibilitychange', this.onVisibility);
        this.preload();
      } catch {
        this.ctx = null;
        return;
      }
    }
    const ctx = this.ctx;
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
    if (this.musicOn && !this.deck) {
      if (deferMusic) {
        // Wait for the click this gesture belongs to, which may change the mood.
        if (!this.starting) this.starting = window.setTimeout(() => this.startPending(), 400);
      } else this.startPending();
    } else if (this.deck?.el.paused) this.playDeck(this.deck, 1.2);
    if (this.mix.some((m) => !this.layers.has(m.id))) this.syncAmbience();
  }

  /** Starts music that was held back during the first gesture. */
  startPending(): void {
    window.clearTimeout(this.starting);
    this.starting = 0;
    if (this.ctx && this.musicOn && !this.deck) this.startMood(this.wanted);
  }

  private onVisibility = (): void => {
    if (!this.ctx) return;
    if (document.hidden) {
      this.deck?.el.pause();
      void this.ctx.suspend().catch(() => undefined);
    } else {
      void this.ctx.resume().catch(() => undefined);
      if (this.deck) this.playDeck(this.deck, 0.8);
    }
  };

  private apply(s: AudioSettings, immediate = false): void {
    if (!this.ctx || !this.master) return;
    const set = (node: GainNode, value: number) => {
      node.gain.cancelScheduledValues(this.ctx!.currentTime);
      if (immediate) node.gain.value = value;
      else node.gain.setTargetAtTime(value, this.ctx!.currentTime, 0.05);
    };
    set(this.master, masterLevel(s));
    for (const bus of BUSES) set(this.buses[bus], busLevel(s, bus));
  }

  private audible(bus: Bus): boolean {
    const s = getAudioSettings();
    return Boolean(this.ctx) && !s.muted && s.volume > 0 && !s.mute[bus] && s[bus] > 0;
  }

  private load(url: string): Promise<AudioBuffer | null> {
    let pending = this.buffers.get(url);
    if (!pending) {
      const ctx = this.ctx!;
      pending = fetch(url)
        .then((res) => {
          if (!res.ok) throw new Error(String(res.status));
          return res.arrayBuffer();
        })
        .then((data) => ctx.decodeAudioData(data))
        .catch(() => {
          this.record('error', url);
          return null;
        });
      this.buffers.set(url, pending);
    }
    return pending;
  }

  private preload(): void {
    const first: SfxId[] = ['click', 'choice', 'menu-open', 'menu-close', 'positive', 'negative', 'message-in', 'notify'];
    const rest = (Object.keys(SFX) as SfxId[]).filter((id) => !first.includes(id));
    const queue = [
      ...[...first, ...rest].flatMap((id) => Array.from({ length: (SFX[id] as SfxDef).variants ?? 1 }, (_, i) => sfxUrl(id, i))),
      ...VOICES.flatMap((id) => [voiceUrl(id, 'high'), voiceUrl(id, 'low')]),
    ];
    const next = (): void => {
      const url = queue.shift();
      if (!url || !this.ctx) return;
      void this.load(url).then(next);
    };
    for (let i = 0; i < 3; i += 1) next();
  }

  // ---- Music ----

  /** Asks for a mood. Ordinary changes wait until the current track has had time to settle. */
  setMood(mood: MusicMood, immediate = false): void {
    this.wanted = mood;
    window.clearTimeout(this.pendingMood);
    if (!this.ctx || !this.musicOn) return;
    if (!this.deck) {
      this.startMood(mood);
      return;
    }
    if (this.deck.mood === mood) return;
    const lived = performance.now() - this.deck.started;
    const urgent = immediate || URGENT.has(mood) || this.deck.mood === 'title' || URGENT.has(this.deck.mood);
    if (urgent || lived >= MIN_DWELL) this.startMood(mood);
    else this.pendingMood = window.setTimeout(() => this.startMood(this.wanted), MIN_DWELL - lived);
  }

  private pickTrack(mood: MusicMood): Track | null {
    const pool = MUSIC[mood].filter((t) => !this.failed.has(t.id));
    if (!pool.length) return null;
    const recent = this.history.get(mood) ?? [];
    const fresh = pool.filter((t) => !recent.includes(t.id) && t.id !== this.deck?.track.id);
    const options = fresh.length ? fresh : pool.filter((t) => t.id !== this.deck?.track.id);
    const list = options.length ? options : pool;
    const track = list[Math.floor(Math.random() * list.length)]!;
    this.history.set(mood, [...recent, track.id].slice(-Math.max(1, pool.length - 1)));
    return track;
  }

  private startMood(mood: MusicMood): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const track = this.pickTrack(mood);
    if (!track) return;
    const el = new Audio();
    el.preload = 'auto';
    el.src = musicUrl(track.id);
    el.loop = Boolean(track.loop);
    const source = ctx.createMediaElementSource(el);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(this.buses.music);
    const deck: MusicDeck = { track, mood, el, source, gain, started: performance.now(), timer: 0, loops: 0 };
    const previous = this.deck;
    this.deck = deck;
    if (previous) this.retire(previous, CROSSFADE);
    this.record('music', `${mood}:${track.id}`);

    el.addEventListener('error', () => {
      if (!el.getAttribute('src')) return;
      this.failed.add(track.id);
      this.record('error', musicUrl(track.id));
      if (this.deck === deck) {
        this.deck = null;
        this.dispose(deck);
        this.startMood(mood);
      }
    }, { once: true });

    let last = 0;
    deck.timer = window.setInterval(() => {
      if (this.deck !== deck || !Number.isFinite(el.duration) || el.duration <= 0) return;
      if (track.loop) {
        if (el.currentTime < last) deck.loops += 1;
        last = el.currentTime;
        // Short loops rotate to another track after a couple of passes.
        if (deck.loops >= 2 && el.duration - el.currentTime <= CROSSFADE) this.startMood(this.wanted);
      } else if (el.duration - el.currentTime <= CROSSFADE + 0.5) {
        this.startMood(this.wanted);
      }
    }, 400);
    el.addEventListener('ended', () => {
      if (this.deck === deck) this.startMood(this.wanted);
    });

    this.playDeck(deck, previous ? CROSSFADE : 1.8);
  }

  private playDeck(deck: MusicDeck, fade: number): void {
    const ctx = this.ctx!;
    void deck.el.play().then(() => {
      if (this.deck !== deck) return;
      const now = ctx.currentTime;
      deck.gain.gain.cancelScheduledValues(now);
      deck.gain.gain.setValueAtTime(deck.gain.gain.value, now);
      deck.gain.gain.linearRampToValueAtTime(1, now + fade);
    }).catch(() => undefined);
  }

  private retire(deck: MusicDeck, seconds: number): void {
    const ctx = this.ctx!;
    window.clearInterval(deck.timer);
    const now = ctx.currentTime;
    deck.gain.gain.cancelScheduledValues(now);
    deck.gain.gain.setValueAtTime(deck.gain.gain.value, now);
    deck.gain.gain.linearRampToValueAtTime(0, now + seconds);
    // Only one outgoing track may linger.
    for (const old of this.fading) this.dispose(old);
    this.fading.add(deck);
    deck.timer = window.setTimeout(() => this.dispose(deck), seconds * 1000 + 100);
  }

  private dispose(deck: MusicDeck): void {
    window.clearTimeout(deck.timer);
    window.clearInterval(deck.timer);
    this.fading.delete(deck);
    deck.el.pause();
    deck.el.removeAttribute('src');
    deck.el.load();
    deck.source.disconnect();
    deck.gain.disconnect();
  }

  stopMusic(seconds = 2): void {
    this.musicOn = false;
    window.clearTimeout(this.pendingMood);
    if (this.deck) this.retire(this.deck, seconds);
    this.deck = null;
  }

  resumeMusic(): void {
    if (this.musicOn) return;
    this.musicOn = true;
    if (this.ctx && !this.deck) this.startMood(this.wanted);
  }

  private duckMusic(seconds: number): void {
    if (!this.ctx || !this.duck) return;
    const now = this.ctx.currentTime;
    const g = this.duck.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0.55, now + 0.15);
    g.setValueAtTime(0.55, now + seconds);
    g.linearRampToValueAtTime(1, now + seconds + 0.8);
  }

  // ---- Ambience ----

  setAmbience(mix: AmbienceMix[]): void {
    this.mix = mix;
    this.syncAmbience();
  }

  private syncAmbience(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const wanted = new Map(this.mix.map((m) => [m.id, m.level]));
    for (const [id, layer] of this.layers) {
      const level = wanted.get(id);
      const now = ctx.currentTime;
      layer.gain.gain.cancelScheduledValues(now);
      layer.gain.gain.setValueAtTime(layer.gain.gain.value, now);
      if (level === undefined) {
        layer.gain.gain.linearRampToValueAtTime(0, now + AMBIENCE_FADE);
        layer.source.stop(now + AMBIENCE_FADE + 0.05);
        this.layers.delete(id);
      } else {
        layer.gain.gain.linearRampToValueAtTime(level, now + AMBIENCE_FADE);
      }
    }
    for (const [id, level] of wanted) {
      if (this.layers.has(id)) continue;
      void this.load(ambienceUrl(id)).then((buffer) => {
        if (!buffer || this.ctx !== ctx || this.layers.has(id) || !this.mix.some((m) => m.id === id)) return;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const gain = ctx.createGain();
        const now = ctx.currentTime;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(this.mix.find((m) => m.id === id)?.level ?? level, now + AMBIENCE_FADE);
        source.connect(gain).connect(this.buses.ambience);
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
        };
        source.start(now, Math.random() * buffer.duration);
        this.layers.set(id, { id, source, gain });
        this.record('ambience', id);
        this.ambienceOrder = [...this.ambienceOrder.filter((a) => a !== id), id];
        while (this.ambienceOrder.length > AMBIENCE_CACHE) {
          const drop = this.ambienceOrder.find((a) => !this.layers.has(a));
          if (!drop) break;
          this.ambienceOrder = this.ambienceOrder.filter((a) => a !== drop);
          this.buffers.delete(ambienceUrl(drop));
        }
      });
    }
  }

  // ---- Effects and voice ----

  private play(lane: Lane | 'voice', bus: Bus, id: string, url: string, priority: number, level: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.audible(bus)) return;
    const current = this.lanes.get(lane);
    if (current && current.ends > ctx.currentTime && current.priority > priority) return;
    const token = (this.laneToken.get(lane) ?? 0) + 1;
    this.laneToken.set(lane, token);
    const asked = performance.now();
    void this.load(url).then((buffer) => {
      // A sound that arrives late would be out of step with the screen.
      if (!buffer || this.ctx !== ctx || this.laneToken.get(lane) !== token || performance.now() - asked > 600) return;
      const old = this.lanes.get(lane);
      const now = ctx.currentTime;
      if (old && old.ends > now) {
        old.gain.gain.cancelScheduledValues(now);
        old.gain.gain.setValueAtTime(old.gain.gain.value, now);
        old.gain.gain.linearRampToValueAtTime(0, now + 0.08);
        old.source.stop(now + 0.1);
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = level;
      source.connect(gain).connect(this.buses[bus]);
      const voice: Voice = { id, priority, source, gain, ends: now + buffer.duration };
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (this.lanes.get(lane) === voice) this.lanes.delete(lane);
      };
      this.lanes.set(lane, voice);
      source.start(now);
      if ((lane === 'sting' && priority >= 4) || lane === 'voice') this.duckMusic(Math.min(buffer.duration, 2.5));
      this.record(bus === 'voice' ? 'voice' : 'sfx', id);
    });
  }

  sfx(id: SfxId): void {
    const now = performance.now();
    if (now - (this.lastPlayed.get(id) ?? -Infinity) < 120) return;
    this.lastPlayed.set(id, now);
    const def: SfxDef = SFX[id];
    this.variant += 1;
    this.play(def.lane, 'sfx', id, sfxUrl(id, this.variant), def.priority, def.gain ?? 1);
  }

  voice(id: VoiceId, tone: VoiceTone, force = false): void {
    const now = performance.now();
    if (!force && now - this.lastVoice < VOICE_COOLDOWN) return;
    if (!this.audible('voice')) return;
    this.lastVoice = now;
    this.play('voice', 'voice', `${id}-${tone}`, voiceUrl(id, tone), 1, 1);
  }

  later(ms: number, fn: () => void): void {
    const timer = window.setTimeout(() => {
      this.timers.delete(timer);
      fn();
    }, ms);
    this.timers.add(timer);
  }

  /** Cancels sounds still waiting to play, for example when the player moves on. */
  cancelPending(): void {
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers.clear();
  }

  /** Fades out whatever is playing in a lane. */
  fadeLane(lane: Lane | 'voice'): void {
    this.laneToken.set(lane, (this.laneToken.get(lane) ?? 0) + 1);
    const v = this.lanes.get(lane);
    if (v && this.ctx) {
      const now = this.ctx.currentTime;
      v.gain.gain.setTargetAtTime(0, now, 0.06);
      v.source.stop(now + 0.3);
      this.lanes.delete(lane);
    }
  }

  /** Leaves a scene: stops ambience and anything still scheduled. */
  leaveScene(): void {
    this.cancelPending();
    this.setAmbience([]);
    for (const lane of ['foley', 'sting', 'phone', 'voice'] as const) this.fadeLane(lane);
  }

  status() {
    let peak = 0;
    let rms = 0;
    if (this.analyser) {
      const data = new Float32Array(this.analyser.fftSize);
      this.analyser.getFloatTimeDomainData(data);
      let sum = 0;
      for (const v of data) {
        peak = Math.max(peak, Math.abs(v));
        sum += v * v;
      }
      rms = Math.sqrt(sum / data.length);
    }
    return {
      context: this.ctx?.state ?? 'none',
      music: this.deck ? { mood: this.deck.mood, track: this.deck.track.id, time: this.deck.el.currentTime, paused: this.deck.el.paused } : null,
      wanted: this.wanted,
      fading: this.fading.size,
      ambience: [...this.layers.keys()],
      lanes: [...this.lanes.entries()].map(([lane, v]) => `${lane}:${v.id}`),
      // Idle buses are not rendered, so report the levels they are set to.
      buses: this.ctx ? Object.fromEntries(BUSES.map((b) => [b, Number(busLevel(getAudioSettings(), b).toFixed(3))])) : {},
      master: this.ctx ? masterLevel(getAudioSettings()) : 0,
      cached: this.buffers.size,
      peak,
      rms,
    };
  }

  destroy(): void {
    this.cancelPending();
    window.clearTimeout(this.pendingMood);
    window.clearTimeout(this.starting);
    this.starting = 0;
    if (this.deck) this.dispose(this.deck);
    this.deck = null;
    for (const deck of this.fading) this.dispose(deck);
    for (const layer of this.layers.values()) layer.source.stop();
    this.layers.clear();
    this.lanes.clear();
    this.buffers.clear();
    this.unsubscribe?.();
    document.removeEventListener('visibilitychange', this.onVisibility);
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }
}

export const audio = new AudioManager();

import.meta.hot?.dispose(() => audio.destroy());
