import { useEffect, useState } from 'react';
import { unlockAudio, useAppAudio, useOverlayAudio } from './audio/cues';
import { AudioControls } from './components/AudioControls';
import { CreateScreen } from './components/CreateScreen';
import { CreditsScreen } from './components/CreditsScreen';
import { PlayScreen } from './components/PlayScreen';
import { SavesScreen } from './components/SavesScreen';
import { SettingsPanel } from './components/SettingsPanel';
import { TitleScreen } from './components/TitleScreen';
import { Tutorial } from './components/Tutorial';
import { quitApp } from './desktop';
import { draftProblem, rollLife } from './game/create';
import { adoptLifePace, startGame } from './game/engine';
import { clearGame, loadGameResult, saveGame, type LoadResult } from './game/save';
import { latestValidSave, setActiveSlot, writeSlot, type SlotId } from './game/slots';
import { getSettings } from './settings';
import type { GameState, LifeDraft } from './game/types';
import { useI18n, type I18n } from './i18n/react';

type Screen = 'title' | 'create' | 'play' | 'saves' | 'credits';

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
  const [boot] = useState(() => {
    const latest = latestValidSave();
    if (latest) {
      setActiveSlot(latest.slot);
      return { state: latest.state, load: null as LoadResult | null };
    }
    const initial = loadGameResult();
    return { state: initial.state, load: initial };
  });
  const [save, setSave] = useState<GameState | null>(() => (boot.state ? adoptLifePace(boot.state) : null));
  const [screen, setScreen] = useState<Screen>('title');
  const [saveMode, setSaveMode] = useState<'load' | 'new'>('load');
  const [draft, setDraft] = useState<LifeDraft | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tutorial, setTutorial] = useState(false);
  const [pendingSlot, setPendingSlot] = useState<SlotId>(1);
  const [notice, setNotice] = useState<string | null>(null);
  const titleNotice = notice ?? (boot.load ? noticeFor(boot.load, ui) : null);
  useAppAudio(screen === 'play' && Boolean(save));
  useOverlayAudio(settingsOpen);

  useEffect(() => {
    function flush() {
      if (save && screen === 'play') saveGame(save);
    }
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
    };
  }, [save, screen]);

  function begin() {
    if (!draft || draftProblem(draft)) return;
    unlockAudio();
    setActiveSlot(pendingSlot);
    clearGame();
    const next = startGame(draft);
    writeSlot(pendingSlot, next, 'manual');
    setSave(next);
    setScreen('play');
    if (!getSettings().tutorialSeen) setTutorial(true);
  }

  function openNewGame() {
    unlockAudio();
    setSaveMode('new');
    setScreen('saves');
  }

  function showTitle() {
    const latest = latestValidSave();
    setSave(latest ? adoptLifePace(latest.state) : null);
    setScreen('title');
  }

  function returnToMenu() {
    if (save) saveGame(save, 'manual');
    showTitle();
  }

  return (
    <>
      {screen === 'title' && (
        <TitleScreen
          save={save}
          notice={titleNotice}
          onNew={openNewGame}
          onContinue={() => {
            const latest = latestValidSave();
            if (!latest) return;
            setActiveSlot(latest.slot);
            setSave(adoptLifePace(latest.state));
            setScreen('play');
          }}
          onLoad={() => {
            setSaveMode('load');
            setScreen('saves');
          }}
          onSettings={() => setSettingsOpen(true)}
          onCredits={() => setScreen('credits')}
          onQuit={() => {
            if (save) saveGame(save);
            if (quitApp() === 'browser') setNotice(ui('title.quitBrowser'));
          }}
        />
      )}
      {screen === 'create' && draft && (
        <CreateScreen
          draft={draft}
          onChange={setDraft}
          onBegin={begin}
          onBack={() => setScreen('saves')}
        />
      )}
      {screen === 'credits' && <CreditsScreen onBack={showTitle} />}
      {screen === 'saves' && (
        <SavesScreen
          mode={saveMode}
          onBack={showTitle}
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
      {(screen === 'title' || screen === 'credits') && <AudioControls floating />}
      {screen === 'play' && save && (
        <PlayScreen
          state={save}
          onChange={(next) => {
            setSave(next);
            saveGame(next);
          }}
          onExit={returnToMenu}
          onNewLife={openNewGame}
          onSettings={() => setSettingsOpen(true)}
        />
      )}
      {settingsOpen && <SettingsPanel onClose={() => setSettingsOpen(false)} onTutorial={() => { setSettingsOpen(false); setTutorial(true); }} />}
      {tutorial && screen === 'play' && <Tutorial onClose={() => setTutorial(false)} />}
    </>
  );
}
