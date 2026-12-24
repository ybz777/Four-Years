import { useState } from 'react';
import { unlockAudio } from './audio/cues';
import { AudioControls } from './components/AudioControls';
import { CreateScreen } from './components/CreateScreen';
import { PlayScreen } from './components/PlayScreen';
import { SettingsPanel } from './components/SettingsPanel';
import { TitleScreen } from './components/TitleScreen';
import { draftProblem, rollLife } from './game/create';
import { startGame } from './game/engine';
import { clearGame, loadGameResult, saveGame, type LoadResult } from './game/save';
import type { GameState, LifeDraft } from './game/types';
import { useI18n, type I18n } from './i18n/react';

type Screen = 'title' | 'create' | 'play';

/** New lives from the menus default to the weekly pace. */
function newDraft(): LifeDraft {
  return { ...rollLife(), pace: 'weekly' };
}

function noticeFor(result: LoadResult, ui: I18n['ui']): string | null {
  if (result.status === 'unreadable') return ui('notice.unreadable', { reason: result.reason });
  if (result.status === 'loaded' && result.migratedFrom !== null) return ui('notice.upgraded');
  return null;
}

export function App() {
  const { ui } = useI18n();
  const [initial] = useState(() => loadGameResult());
  const [save, setSave] = useState<GameState | null>(initial.state);
  const [screen, setScreen] = useState<Screen>('title');
  const [draft, setDraft] = useState<LifeDraft | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  function begin() {
    // Start Life: only a complete character starts a real game through the engine.
    if (!draft || draftProblem(draft)) return;
    unlockAudio();
    clearGame();
    const next = startGame(draft);
    saveGame(next);
    setSave(next);
    setScreen('play');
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
      {settingsOpen && <SettingsPanel onClose={() => setSettingsOpen(false)} />}
    </>
  );
}
