import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { Add, AddToPlaylist, Play, PlayNext } from '../icons';
import { useLibrary } from '../library';
import { addToLibrary, addToPlaylist, errorMessage, playNext, type Resource, type SongRef } from '../musickit';
import { NewPlaylistField } from './NewPlaylistField';

interface MenuSong {
  song: SongRef;
  /** Set for songs in a list, which can also be played next or added to the library. */
  track?: Resource;
  play?(): void;
}

interface OpenMenu extends MenuSong {
  view: 'actions' | 'playlists' | 'naming';
  x: number;
  y: number;
  /** The row or button it belongs to, which looks pressed while it's open. */
  owner: HTMLElement;
  /** The button that opened it, which also closes it. */
  button?: HTMLElement;
}

const SongMenuContext = createContext<(e: MouseEvent<HTMLElement>, target: MenuSong) => void>(() => {});

/** Opens the song menu: all of it at the pointer on right-click, or just the playlists under a clicked button. */
export const useSongMenu = () => useContext(SongMenuContext);

/** One menu, and the message about how it went, for every song in the app. */
export function SongMenuProvider({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const [notice, setNotice] = useState<{ text: string; pending?: boolean }>();

  const open = useCallback((e: MouseEvent<HTMLElement>, target: MenuSong) => {
    e.preventDefault();
    const el = e.currentTarget;
    if (e.type === 'contextmenu') return setMenu({ ...target, view: 'actions', x: e.clientX, y: e.clientY, owner: el });
    const { left, bottom } = el.getBoundingClientRect();
    const owner = el.closest<HTMLElement>('.track') ?? el;
    setMenu((current) => (current?.button === el ? null : { ...target, view: 'playlists', x: left, y: bottom + 4, owner, button: el }));
  }, []);

  useEffect(() => {
    if (!notice || notice.pending) return;
    const timer = setTimeout(() => setNotice(undefined), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  /** Says what's happening until it's done, then how it went. */
  const run = async (task: Promise<unknown>, doing: string, done: string, failed: string) => {
    setNotice({ text: doing, pending: true });
    await task.then(
      () => setNotice({ text: done }),
      (err) => setNotice({ text: `${failed}: ${errorMessage(err)}` }),
    );
  };

  return (
    <SongMenuContext value={open}>
      {children}
      {menu && <SongMenu menu={menu} setMenu={setMenu} run={run} onAdded={(name) => setNotice({ text: `Added to ${name}` })} />}
      {notice && (
        <div className="notice" role="status">
          {notice.text}
        </div>
      )}
    </SongMenuContext>
  );
}

const nameOf = (playlist: Resource) => playlist.attributes?.name?.trim() || 'playlist';

interface MenuProps {
  menu: OpenMenu;
  setMenu(menu: OpenMenu | null): void;
  run(task: Promise<unknown>, doing: string, done: string, failed: string): void;
  onAdded(playlist: string): void;
}

function SongMenu({ menu, setMenu, run, onAdded }: MenuProps) {
  const { playlists } = useLibrary();
  const ref = useRef<HTMLDivElement>(null);
  const { song, track, play, view, x, y, owner, button } = menu;

  // Where it was asked for, moved just enough to fit in the window.
  useLayoutEffect(() => {
    const el = ref.current!;
    el.style.left = `${Math.max(8, Math.min(x, innerWidth - el.offsetWidth - 8))}px`;
    el.style.top = `${Math.max(8, Math.min(y, innerHeight - el.offsetHeight - 8))}px`;
    if (view !== 'naming') el.querySelector('button')?.focus({ preventScroll: true });
  }, [x, y, view]);

  useEffect(() => {
    owner.dataset.menuOpen = '';
    return () => {
      delete owner.dataset.menuOpen;
    };
  }, [owner]);

  useEffect(() => {
    const outside = (e: Event) => {
      const target = e.target as Node;
      if (!ref.current?.contains(target) && !button?.contains(target)) setMenu(null);
    };
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && setMenu(null);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('wheel', outside, { passive: true });
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('wheel', outside);
      document.removeEventListener('keydown', onKey);
    };
  }, [button, setMenu]);

  const onArrows = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...ref.current!.querySelectorAll<HTMLElement>('.menu-item')];
    const from = items.indexOf(document.activeElement as HTMLElement);
    items.at((from + (e.key === 'ArrowDown' ? 1 : -1)) % items.length)?.focus();
  };

  const item = (icon: ReactNode, label: string, action: () => void) => (
    <button className="menu-item with-icon" role="menuitem" onClick={action}>
      {icon} {label}
    </button>
  );
  const close = (action: () => void) => () => {
    setMenu(null);
    action();
  };

  return (
    <div className="menu" role="menu" ref={ref} onKeyDown={onArrows} onContextMenu={(e) => e.preventDefault()}>
      {view === 'actions' ? (
        <>
          {play && item(<Play />, 'Play', close(play))}
          {track && item(<PlayNext />, 'Play Next', close(() => run(playNext(track), 'Adding to queue…', 'Playing next', 'Couldn’t add to queue')))}
          {item(<AddToPlaylist />, 'Add to Playlist…', () => setMenu({ ...menu, view: 'playlists' }))}
          {track?.type === 'songs' &&
            item(<Add />, 'Add to Library', close(() => run(addToLibrary(track), 'Adding to library…', 'Added to library', 'Couldn’t add to library')))}
        </>
      ) : (
        <>
          {view === 'naming' ? (
            <NewPlaylistField
              song={song}
              onCreated={(playlist) => {
                setMenu(null);
                onAdded(nameOf(playlist));
              }}
              onCancel={() => setMenu({ ...menu, view: 'playlists' })}
            />
          ) : (
            item(<Add />, 'New Playlist…', () => setMenu({ ...menu, view: 'naming' }))
          )}
          {playlists
            .filter((p) => p.attributes?.canEdit)
            .map((p) => (
              <button
                key={p.id}
                className="menu-item"
                role="menuitem"
                onClick={close(() => run(addToPlaylist(p, song), `Adding to ${nameOf(p)}…`, `Added to ${nameOf(p)}`, `Couldn’t add to ${nameOf(p)}`))}
              >
                {nameOf(p)}
              </button>
            ))}
        </>
      )}
    </div>
  );
}
