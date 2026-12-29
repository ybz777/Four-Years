import { useState } from 'react';
import { assetUrl } from '../assetUrl';
import { majorById } from '../game/majors';
import { deleteSlot, listSlots, loadSlot, type SlotId } from '../game/slots';
import { gpaText } from '../game/text';
import { whenLine } from '../game/week';
import type { GameState } from '../game/types';
import { useI18n } from '../i18n/react';
import { Painting } from './Painting';

export function SavesScreen({
  mode,
  onLoad,
  onNew,
  onBack,
}: {
  mode: 'load' | 'new';
  onLoad: (slot: SlotId, state: GameState) => void;
  onNew: (slot: SlotId) => void;
  onBack: () => void;
}) {
  const { tr, ui, money, locale } = useI18n();
  const [slots, setSlots] = useState(listSlots);
  const [pendingDelete, setPendingDelete] = useState<SlotId | null>(null);
  const [pendingOverwrite, setPendingOverwrite] = useState<SlotId | null>(null);
  function remove(slot: SlotId) {
    if (pendingDelete !== slot) {
      setPendingDelete(slot);
      setPendingOverwrite(null);
      return;
    }
    deleteSlot(slot);
    setPendingDelete(null);
    setSlots(listSlots());
  }

  function startIn(slot: SlotId, occupied: boolean) {
    if (occupied && pendingOverwrite !== slot) {
      setPendingOverwrite(slot);
      setPendingDelete(null);
      return;
    }
    onNew(slot);
  }

  function load(slot: SlotId) {
    const result = loadSlot(slot);
    if (result.state) onLoad(slot, result.state);
  }

  return (
    <div className="stage">
      <Painting location="quad" season="fall" weather="golden" year={1} />
      <div className="grain" />
      <div className="vignette" />
      <div className="dossier saves">
        <h2>{ui(mode === 'new' ? 'saves.newTitle' : 'saves.loadTitle')}</h2>
        <ul className="save-list">
          {slots.map(({ slot, state, damaged, recovered, meta }) => (
            <li key={slot} className="save-slot">
              <div className="save-slot-body">
                {state && (
                  <img
                    className="save-thumb"
                    src={assetUrl(`art/places/${state.sceneLocation}.jpg`)}
                    alt=""
                  />
                )}
                <div>
                  <strong>{ui('saves.slot', { n: slot })}</strong>
                  {damaged && <p className="blurb">{ui('saves.damaged')}</p>}
                  {recovered && <p className="blurb">{ui('saves.recovered')}</p>}
                  {!state && !damaged && <p className="blurb">{ui('saves.empty')}</p>}
                  {state && (
                    <>
                      <p className="blurb">
                        {state.ending || state.death
                          ? ui('saves.ended', { name: state.character.name })
                          : ui('saves.summary', { name: state.character.name, when: tr(whenLine(state)) })}
                      </p>
                      <p className="help">
                        {ui('saves.details', {
                          year: state.time.year,
                          major: tr(majorById(state.character.majorId).name),
                          gpa: gpaText(state.gpa),
                          money: money(state.money),
                        })}
                      </p>
                      <p className="help">
                        {ui('saves.savedAt', {
                          when: meta ? new Date(meta.savedAt).toLocaleString(locale) : ui('saves.unknownTime'),
                          version: meta?.version ?? state.version,
                        })}
                      </p>
                    </>
                  )}
                </div>
              </div>
              <div className="row">
                {state && mode === 'load' && <button className="primary" onClick={() => load(slot)}>{ui('saves.load')}</button>}
                {mode === 'new' && (
                  <button className="primary" onClick={() => startIn(slot, Boolean(state || damaged))}>
                    {state || damaged ? ui('saves.replace', { n: slot }) : ui('saves.newIn', { n: slot })}
                  </button>
                )}
                {mode === 'load' && !state && <button className="ghost" onClick={() => startIn(slot, false)}>{ui('saves.newIn', { n: slot })}</button>}
                {(state || damaged) && (
                  <button className="danger" onClick={() => remove(slot)}>
                    {pendingDelete === slot ? ui('saves.confirmYes') : ui('saves.delete')}
                  </button>
                )}
                {pendingDelete === slot && <button className="ghost" onClick={() => setPendingDelete(null)}>{ui('saves.confirmNo')}</button>}
                {pendingOverwrite === slot && <button className="ghost" onClick={() => setPendingOverwrite(null)}>{ui('saves.confirmNo')}</button>}
              </div>
              {pendingDelete === slot && <p className="help">{ui('saves.deleteConfirm')}</p>}
              {pendingOverwrite === slot && <p className="help">{ui('saves.overwriteConfirm')}</p>}
            </li>
          ))}
        </ul>
        <button className="ghost" onClick={onBack}>{ui('saves.back')}</button>
      </div>
    </div>
  );
}
