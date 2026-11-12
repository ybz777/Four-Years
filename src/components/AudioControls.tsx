import { useEffect, useState } from 'react';
import { getAudioSettings, setAudioSettings, subscribeAudio, unlockAudio } from '../audio/cues';

/** Mute toggle and volume slider for music and effects. Settings persist in this browser. */
export function AudioControls({ floating = false }: { floating?: boolean }) {
  const [settings, setSettings] = useState(getAudioSettings);
  useEffect(() => subscribeAudio(setSettings), []);
  const silent = settings.muted || settings.volume === 0;
  return (
    <div className={`audio-controls${floating ? ' floating' : ''}`}>
      <button
        className="icon-btn"
        aria-pressed={settings.muted}
        aria-label={settings.muted ? 'Unmute music and sound' : 'Mute music and sound'}
        onClick={() => {
          unlockAudio();
          setAudioSettings({ muted: !settings.muted });
        }}
      >
        {silent ? 'Sound off' : 'Sound on'}
      </button>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(settings.volume * 100)}
        aria-label="Volume"
        onChange={(event) => {
          unlockAudio();
          setAudioSettings({ volume: Number(event.target.value) / 100, muted: false });
        }}
      />
    </div>
  );
}
