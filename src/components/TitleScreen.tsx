import { unlockAudio } from '../audio/cues';
import { useI18n } from '../i18n/react';
import { whenLine } from '../game/week';
import { UNI } from '../game/world';
import type { GameState } from '../game/types';
import { LanguagePicker } from './LanguagePicker';
import { Painting } from './Painting';

export function TitleScreen({
  save,
  notice,
  onContinue,
  onNew,
  onSaves,
  onSettings,
}: {
  save: GameState | null;
  notice?: string | null;
  onContinue: () => void;
  onNew: () => void;
  onSaves?: () => void;
  onSettings: () => void;
}) {
  const { tr, ui } = useI18n();
  return (
    <div className="stage">
      <Painting location="quad" season="fall" weather="golden" year={1} />
      <div className="grain" />
      <div className="vignette" />
      <div className="poster">
        <p className="kicker" style={{ color: '#f6efe2' }}>{ui('title.place', { university: tr(UNI.name), city: tr(UNI.town) })}</p>
        <h1 className="poster-title">{ui('app.title')}</h1>
        <p className="tagline">{ui('title.tagline')}</p>
        <p className="deck">{ui('title.deck')}</p>
        <div className="actions">
          <button className="primary" onClick={onNew}>{ui('title.begin')}</button>
          {save && (
            <button className="ghost continue-save" onClick={() => { unlockAudio(); onContinue(); }}>
              {ui('title.continue', { when: tr(whenLine(save)) })}
            </button>
          )}
          {onSaves && <button className="ghost" onClick={onSaves}>{ui('title.saves')}</button>}
          <button className="ghost" onClick={onSettings}>{ui('title.settings')}</button>
        </div>
        <LanguagePicker />
        {notice && <p className="save-notice" role="status">{notice}</p>}
        <p className="note">{ui('title.note')}</p>
      </div>
    </div>
  );
}
