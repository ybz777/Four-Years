import { useEffect, useState } from 'react';
import { getAudioSettings, setAudioSettings, subscribeAudio, unlockAudio } from '../audio/cues';
import type { Bus } from '../audio/settings';
import { useI18n } from '../i18n/react';
import { updateSettings, type Settings } from '../settings';
import { LanguagePicker } from './LanguagePicker';

function Toggle({ label, help, value, onChange }: { label: string; help?: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="setting-row check">
      <input type="checkbox" checked={value} onChange={(event) => onChange(event.target.checked)} />
      <span>
        <strong>{label}</strong>
        {help && <small>{help}</small>}
      </span>
    </label>
  );
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className="setting-row slider">
      <span>{label}</span>
      <input type="range" min={0} max={100} step={5} value={Math.round(value * 100)} aria-label={label} onChange={(event) => { unlockAudio(); onChange(Number(event.target.value) / 100); }} />
    </label>
  );
}

const BUS_LABEL = { music: 'settings.music', sfx: 'settings.sfx', ambience: 'settings.ambience', voice: 'settings.voice' } as const;

function BusSlider({ bus, audio }: { bus: Bus; audio: ReturnType<typeof getAudioSettings> }) {
  const { ui } = useI18n();
  const label = ui(BUS_LABEL[bus]);
  const muted = audio.mute[bus];
  return (
    <div className="setting-row slider bus">
      <span>{label}</span>
      <input type="range" min={0} max={100} step={5} value={Math.round(audio[bus] * 100)} aria-label={label}
        onChange={(event) => { unlockAudio(); setAudioSettings({ [bus]: Number(event.target.value) / 100, mute: { ...audio.mute, [bus]: false } }); }} />
      <button className={`ghost bus-mute${muted ? ' on' : ''}`} aria-pressed={muted} aria-label={ui('settings.muteBus', { name: label })}
        onClick={() => { unlockAudio(); setAudioSettings({ mute: { ...audio.mute, [bus]: !muted } }); }}>
        {ui(muted ? 'settings.off' : 'settings.on')}
      </button>
    </div>
  );
}

/** Settings overlay, reachable from the title screen and from inside a life. */
export function SettingsPanel({ onClose, onTutorial }: { onClose: () => void; onTutorial?: () => void }) {
  const { ui, settings } = useI18n();
  const [audio, setAudio] = useState(getAudioSettings);
  useEffect(() => subscribeAudio(setAudio), []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const sizes: Settings['textSize'][] = ['small', 'normal', 'large', 'huge'];
  const sizeKey = { small: 'settings.textSmall', normal: 'settings.textNormal', large: 'settings.textLarge', huge: 'settings.textHuge' } as const;
  const notifyKey = { all: 'settings.notifyAll', important: 'settings.notifyImportant', off: 'settings.notifyOff' } as const;
  return (
    <div className="overlay settings-overlay" onClick={onClose}>
      <aside className="overlay-card settings" role="dialog" aria-label={ui('settings.title')} onClick={(event) => event.stopPropagation()}>
        <div className="tabs">
          <h2>{ui('settings.title')}</h2>
          <button className="ghost" onClick={onClose}>{ui('settings.done')}</button>
        </div>
        <LanguagePicker />
        <div className="setting-row">
          <span>{ui('settings.textSize')}</span>
          <div className="segmented">
            {sizes.map((size) => (
              <button key={size} className={settings.textSize === size ? 'on' : ''} onClick={() => updateSettings({ textSize: size })}>{ui(sizeKey[size])}</button>
            ))}
          </div>
        </div>
        <h3>{ui('settings.sound')}</h3>
        <Toggle label={ui('settings.mute')} value={audio.muted} onChange={(muted) => setAudioSettings({ muted })} />
        <Slider label={ui('settings.master')} value={audio.volume} onChange={(volume) => setAudioSettings({ volume, muted: false })} />
        {(['music', 'sfx', 'ambience', 'voice'] as const).map((bus) => <BusSlider key={bus} bus={bus} audio={audio} />)}
        <Toggle label={ui('settings.reduceMotion')} help={ui('settings.reduceMotionHelp')} value={settings.reduceMotion} onChange={(reduceMotion) => updateSettings({ reduceMotion })} />
        <Toggle label={ui('settings.contentWarnings')} help={ui('settings.contentWarningsHelp')} value={settings.contentWarnings} onChange={(contentWarnings) => updateSettings({ contentWarnings })} />
        <Toggle label={ui('settings.confirm')} help={ui('settings.confirmHelp')} value={settings.confirmDestructive} onChange={(confirmDestructive) => updateSettings({ confirmDestructive })} />
        <div className="setting-row">
          <span>{ui('settings.notifications')}</span>
          <div className="segmented">
            {(['all', 'important', 'off'] as const).map((mode) => (
              <button key={mode} className={settings.notifications === mode ? 'on' : ''} onClick={() => updateSettings({ notifications: mode })}>{ui(notifyKey[mode])}</button>
            ))}
          </div>
        </div>
        {onTutorial && <button className="ghost" onClick={() => { updateSettings({ tutorialSeen: false }); onTutorial(); }}>{ui('settings.tutorial')}</button>}
      </aside>
    </div>
  );
}
