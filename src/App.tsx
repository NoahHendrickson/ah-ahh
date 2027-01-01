import { useEffect, useRef, useState } from 'react';
import { PlayerBar } from './components/PlayerBar';
import { QueuePanel } from './components/QueuePanel';
import { paneWidths, Resizer } from './components/Resizer';
import { ErrorScreen, LoadingScreen, SetupScreen, SignInScreen } from './components/Screens';
import { Sidebar } from './components/Sidebar';
import { SongMenuProvider } from './components/SongMenu';
import { ToolbarSlot } from './components/Toolbar';
import { LibraryProvider } from './library';
import { initMusicKit, mk, OWN_KEY_SETUP, PLAY_STARTED, preloadMusicKit } from './musickit';
import { NavigationProvider, useNav } from './navigation';
import { PlayerProvider } from './player';
import { ArtistView } from './views/Artist';
import { CollectionView } from './views/Collection';
import { HomeView } from './views/Home';
import { AlbumsView, PlaylistsView, SongsView } from './views/Library';
import { ProfileView } from './views/Profile';
import { SearchView } from './views/Search';
import { SettingsView } from './views/Settings';

type Phase = { name: 'loading' } | { name: 'setup'; expired?: boolean; cancelable?: boolean } | { name: 'signin' } | { name: 'ready' } | { name: 'error'; error: unknown };

export function App() {
  const [phase, setPhase] = useState<Phase>({ name: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!window.ahahh) {
      setPhase({ name: 'error', error: 'Open ah ahh through the desktop app, not a regular browser.' });
      return;
    }
    let cancelled = false;
    const onAuthChange = () => setPhase(mk().isAuthorized ? { name: 'ready' } : { name: 'signin' });

    (async () => {
      // Download MusicKit while the token is fetched; initMusicKit reports any load error.
      preloadMusicKit().catch(() => {});
      // Settings → "Use your own MusicKit key" reloads into setup.
      if (sessionStorage.getItem(OWN_KEY_SETUP)) return setPhase({ name: 'setup', cancelable: true });
      const token = await window.ahahh!.getDeveloperToken();
      if (cancelled) return;
      if (!token) {
        const { builtIn } = await window.ahahh!.getKeyStatus();
        return !cancelled && setPhase({ name: 'setup', expired: builtIn === 'expired' });
      }
      const music = await initMusicKit(token);
      if (cancelled) return;
      music.addEventListener('authorizationStatusDidChange', onAuthChange);
      onAuthChange();
    })().catch((error) => !cancelled && setPhase({ name: 'error', error }));

    return () => {
      cancelled = true;
      try {
        mk().removeEventListener('authorizationStatusDidChange', onAuthChange);
      } catch {
        // MusicKit never configured.
      }
    };
  }, [attempt]);

  const retry = () => {
    sessionStorage.removeItem(OWN_KEY_SETUP);
    setPhase({ name: 'loading' });
    setAttempt((n) => n + 1);
  };

  const replaceKey = async () => {
    await window.ahahh?.resetCredentials();
    location.reload();
  };

  switch (phase.name) {
    case 'loading':
      return <LoadingScreen label="Connecting to Apple Music…" />;
    case 'setup':
      return <SetupScreen onSaved={retry} onCancel={phase.cancelable ? retry : undefined} expired={phase.expired} />;
    case 'error':
      return <ErrorScreen error={phase.error} onRetry={retry} onReplaceKey={window.ahahh ? replaceKey : undefined} />;
    case 'signin':
      return <SignInScreen />;
    case 'ready':
      return (
        <PlayerProvider>
          <LibraryProvider>
            <NavigationProvider>
              <SongMenuProvider>
                <Shell />
              </SongMenuProvider>
            </NavigationProvider>
          </LibraryProvider>
        </PlayerProvider>
      );
  }
}

function Shell() {
  const [queueOpen, setQueueOpen] = useState(false);

  // Starting something new opens the queue; auto-advancing songs doesn't, so closing it sticks.
  useEffect(() => {
    const open = () => setQueueOpen(true);
    window.addEventListener(PLAY_STARTED, open);
    return () => window.removeEventListener(PLAY_STARTED, open);
  }, []);
  const { pageKey } = useNav();
  const scroller = useRef<HTMLElement>(null);
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null);
  // Set once; the resizers change these on the element directly while dragging.
  const [widths] = useState(paneWidths);

  // New page → start at the top.
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [pageKey]);

  return (
    <div className={`app platform-${window.ahahh?.platform} ${queueOpen ? 'with-queue' : ''}`} style={widths}>
      <Sidebar />
      <Resizer pane="sidebar" />
      {/* The page's toolbar, and a window drag strip. Over the top of <main> (same grid cell) rather
          than inside it, so the scrolling content can fade out beneath it. */}
      <div className="topbar drag" ref={setToolbar} />
      <main className="main" ref={scroller}>
        {/* Re-keyed per page so each page plays its enter animation. */}
        <div key={pageKey} className="page-enter">
          <ToolbarSlot value={toolbar}>
            <View />
          </ToolbarSlot>
        </div>
      </main>
      <QueuePanel open={queueOpen} />
      {queueOpen && <Resizer pane="queue" />}
      <PlayerBar queueOpen={queueOpen} onToggleQueue={() => setQueueOpen((o) => !o)} />
    </div>
  );
}

function View() {
  const { route } = useNav();
  switch (route.view) {
    case 'home':
      return <HomeView />;
    case 'search':
      return <SearchView />;
    case 'songs':
      return <SongsView />;
    case 'albums':
      return <AlbumsView />;
    case 'playlists':
      return <PlaylistsView />;
    case 'collection':
      return <CollectionView key={route.item.id} item={route.item} />;
    case 'artist':
      return <ArtistView key={route.id} id={route.id} name={route.name} />;
    case 'profile':
      return <ProfileView />;
    case 'settings':
      return <SettingsView />;
  }
}
