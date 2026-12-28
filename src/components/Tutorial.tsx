import { useState } from 'react';
import { useI18n } from '../i18n/react';
import type { UiKey } from '../i18n';
import { updateSettings } from '../settings';

const STEPS: { title: UiKey; body: UiKey }[] = [
  { title: 'tutorial.life1.title', body: 'tutorial.life1.body' },
  { title: 'tutorial.step2.title', body: 'tutorial.life2.body' },
  { title: 'tutorial.step3.title', body: 'tutorial.step3.body' },
  { title: 'tutorial.step4.title', body: 'tutorial.life4.body' },
  { title: 'tutorial.step5.title', body: 'tutorial.step5.body' },
];

export function Tutorial({ onClose }: { onClose: () => void }) {
  const { ui } = useI18n();
  const [step, setStep] = useState(0);
  const current = STEPS[step]!;
  function finish() {
    updateSettings({ tutorialSeen: true });
    onClose();
  }
  return (
    <div className="overlay tutorial-overlay">
      <aside className="overlay-card tutorial" role="dialog" aria-label={ui(current.title)}>
        <p className="kicker">{step + 1} / {STEPS.length}</p>
        <h2>{ui(current.title)}</h2>
        <p className="prose">{ui(current.body)}</p>
        <div className="row">
          <button className="ghost" onClick={finish}>{ui('tutorial.skip')}</button>
          {step < STEPS.length - 1
            ? <button className="primary" onClick={() => setStep(step + 1)}>{ui('tutorial.next')}</button>
            : <button className="primary" onClick={finish}>{ui('tutorial.done')}</button>}
        </div>
      </aside>
    </div>
  );
}
