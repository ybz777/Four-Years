import { useI18n } from '../i18n/react';
import { Painting } from './Painting';

export function CreditsScreen({ onBack }: { onBack: () => void }) {
  const { ui } = useI18n();
  return (
    <div className="stage">
      <Painting location="quad" season="fall" weather="golden" year={1} />
      <div className="grain" />
      <div className="vignette" />
      <div className="dossier credits-screen">
        <h2>{ui('credits.title')}</h2>
        <p className="blurb">{ui('credits.game')}</p>
        <p className="section-label">{ui('credits.art')}</p>
        <p className="blurb">{ui('credits.artBody')}</p>
        <p className="section-label">{ui('credits.audio')}</p>
        <p className="blurb">{ui('credits.audioBody')}</p>
        <p className="section-label">{ui('credits.fonts')}</p>
        <p className="blurb">{ui('credits.fontsBody')}</p>
        <button className="ghost" onClick={onBack}>{ui('credits.back')}</button>
      </div>
    </div>
  );
}
