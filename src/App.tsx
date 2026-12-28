import { useState } from 'react';
import { unlockAudio, useAppAudio, useOverlayAudio } from './audio/cues';
import { AudioControls } from './components/AudioControls';
import { CreateScreen } from './components/CreateScreen';
import { PlayScreen } from './components/PlayScreen';
import { SavesScreen } from './components/SavesScreen';
import { SettingsPanel } from './components/SettingsPanel';
import { TitleScreen } from './components/TitleScreen';
import { Tutorial } from './components/Tutorial';
import { draftProblem, rollLife } from './game/create';
import { adoptLifePace, startGame } from './game/engine';
import { clearGame, loadGameResult, saveGame, type LoadResult } from './game/save';
import { setActiveSlot, writeSlot, type SlotId } from './game/slots';
import { getSettings } from './settings';
import type { GameState, LifeDraft } from './game/types';
import { useI18n, type I18n } from './i18n/react';

type Screen = 'title' | 'create' | 'play' | 'saves';

/** New lives from the menus default to the daily-life pace. */
function newDraft(): LifeDraft {
  return { ...rollLife(), pace: 'life' };
}

function noticeFor(result: LoadResult, ui: I18n['ui']): string | null {
  if (result.status === 'unreadable') return ui('notice.unreadable', { reason: result.reason });
  if (result.status === 'loaded' && result.migratedFrom !== null) return ui('notice.upgraded');
  return null;
}

export function App() {
  const { ui } = useI18n();
  const [initial] = useState(() => loadGameResult());
  const [save, setSave] = useState<GameState | null>(() => (initial.state ? adoptLifePace(initial.state) : null));
  const [screen, setScreen] = useState<Screen>('title');
  const [draft, setDraft] = useState<LifeDraft | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tutorial, setTutorial] = useState(false);
  const [pendingSlot, setPendingSlot] = useState<SlotId>(1);
  useAppAudio(screen === 'play' && Boolean(save));
  useOverlayAudio(settingsOpen);

  function begin() {
    // Start Life: only a complete character starts a real game through the engine.
    if (!draft || draftProblem(draft)) return;
    unlockAudio();
    setActiveSlot(pendingSlot);
    clearGame();
    const next = startGame(draft);
    writeSlot(pendingSlot, next);
    setSave(next);
    setScreen('play');
    if (!getSettings().tutorialSeen) setTutorial(true);
  }

  function startNewLife() {
    // The finished run stays saved so Continue still opens it. Start Life replaces that save.
    unlockAudio();
    setDraft(newDraft());
    setScreen('create');
  }

  return (
    <>
      {screen === 'title' && (
        <TitleScreen
          save={save}
          notice={noticeFor(initial, ui)}
          onNew={() => {
            unlockAudio();
            setDraft(newDraft());
            setScreen('create');
          }}
          onContinue={() => save && setScreen('play')}
          onSaves={() => setScreen('saves')}
          onSettings={() => setSettingsOpen(true)}
        />
      )}
      {screen === 'create' && draft && (
        <CreateScreen
          draft={draft}
          onChange={setDraft}
          onBegin={begin}
          onBack={() => setScreen('title')}
        />
      )}
      {screen === 'saves' && (
        <SavesScreen
          onBack={() => setScreen('title')}
          onLoad={(slot, state) => {
            setActiveSlot(slot);
            setSave(adoptLifePace(state));
            setScreen('play');
          }}
          onNew={(slot) => {
            setPendingSlot(slot);
            setDraft(newDraft());
            setScreen('create');
          }}
        />
      )}
      {screen === 'title' && <AudioControls floating />}
      {screen === 'play' && save && (
        <PlayScreen
          state={save}
          onChange={(next) => {
            setSave(next);
            saveGame(next);
          }}
          onExit={() => {
            setSave(null);
            setScreen('title');
          }}
          onNewLife={startNewLife}
          onSettings={() => setSettingsOpen(true)}
        />
      )}
      {settingsOpen && <SettingsPanel onClose={() => setSettingsOpen(false)} onTutorial={() => { setSettingsOpen(false); setTutorial(true); }} />}
      {tutorial && screen === 'play' && <Tutorial onClose={() => setTutorial(false)} />}
    </>
  );
}
