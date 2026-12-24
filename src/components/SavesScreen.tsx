import { useState } from 'react';
import { deleteSlot, listSlots, type SlotId } from '../game/slots';
import { whenLine } from '../game/week';
import type { GameState } from '../game/types';
import { useI18n } from '../i18n/react';
import { getSettings } from '../settings';

export function SavesScreen({
  onLoad,
  onNew,
  onBack,
}: {
  onLoad: (slot: SlotId, state: GameState) => void;
  onNew: (slot: SlotId) => void;
  onBack: () => void;
}) {
  const { tr, ui } = useI18n();
  const [slots, setSlots] = useState(listSlots);
  const [pending, setPending] = useState<SlotId | null>(null);
  const confirm = getSettings().confirmDestructive;

  function remove(slot: SlotId) {
    if (confirm && pending !== slot) {
      setPending(slot);
      return;
    }
    deleteSlot(slot);
    setPending(null);
    setSlots(listSlots());
  }

  return (
    <div className="stage">
      <div className="grain" />
      <div className="vignette" />
      <div className="dossier saves">
        <h2>{ui('saves.title')}</h2>
        <ul className="save-list">
          {slots.map(({ slot, state, damaged }) => (
            <li key={slot} className="save-slot">
              <strong>{ui('saves.slot', { n: slot })}</strong>
              {damaged && <p className="blurb">{ui('saves.damaged')}</p>}
              {!state && !damaged && <p className="blurb">{ui('saves.empty')}</p>}
              {state && (
                <p className="blurb">
                  {state.ending || state.death
                    ? ui('saves.ended', { name: state.character.name })
                    : ui('saves.summary', { name: state.character.name, when: tr(whenLine(state)) })}
                </p>
              )}
              <div className="row">
                {state && <button className="primary" onClick={() => onLoad(slot, state)}>{ui('saves.load')}</button>}
                {!state && <button className="primary" onClick={() => onNew(slot)}>{ui('saves.newIn', { n: slot })}</button>}
                {state && <button className="ghost" onClick={() => onNew(slot)}>{ui('saves.newIn', { n: slot })}</button>}
                {(state || damaged) && (
                  <button className="danger" onClick={() => remove(slot)}>
                    {pending === slot ? ui('saves.confirmYes') : ui('saves.delete')}
                  </button>
                )}
                {pending === slot && <button className="ghost" onClick={() => setPending(null)}>{ui('saves.confirmNo')}</button>}
              </div>
              {pending === slot && <p className="help">{ui('saves.deleteConfirm')}</p>}
              {state && <p className="help">{ui('saves.overwrite')}</p>}
            </li>
          ))}
        </ul>
        <button className="ghost" onClick={onBack}>{ui('saves.back')}</button>
      </div>
    </div>
  );
}
