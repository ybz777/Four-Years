import { useEffect, useState } from 'react';
import { getAudioSettings, setAudioSettings, subscribeAudio, unlockAudio } from '../audio/cues';
import { useI18n } from '../i18n/react';

/** Mute toggle and volume slider for music and effects. Settings persist in this browser. */
export function AudioControls({ floating = false }: { floating?: boolean }) {
  const { ui } = useI18n();
  const [settings, setSettings] = useState(getAudioSettings);
  useEffect(() => subscribeAudio(setSettings), []);
  const silent = settings.muted || settings.volume === 0;
  return (
    <div className={`audio-controls${floating ? ' floating' : ''}`}>
      <button
        className="icon-btn"
        aria-pressed={settings.muted}
        aria-label={settings.muted ? ui('audio.unmute') : ui('audio.mute')}
        onClick={() => {
          unlockAudio();
          setAudioSettings({ muted: !settings.muted });
        }}
      >
        {silent ? ui('audio.off') : ui('audio.on')}
      </button>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(settings.volume * 100)}
        aria-label={ui('audio.volume')}
        onChange={(event) => {
          unlockAudio();
          setAudioSettings({ volume: Number(event.target.value) / 100, muted: false });
        }}
      />
    </div>
  );
}
