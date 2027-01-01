import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { all, createPlaylist as create, type Resource, type SongRef } from './musickit';

interface Library {
  playlists: Resource[];
  loading: boolean;
  error?: unknown;
  refresh(): void;
  createPlaylist(name: string, song?: SongRef): Promise<Resource>;
}

const LibraryContext = createContext<Library | null>(null);

/** The user's library playlists, shared by the sidebar and the Playlists page. */
export function LibraryProvider({ children }: { children: ReactNode }) {
  const [playlists, setPlaylists] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>();

  const refresh = useCallback(() => {
    setLoading(true);
    all('/v1/me/library/playlists', { limit: 100 })
      .then((items) => {
        setPlaylists(items);
        setError(undefined);
      })
      .catch(setError)
      .finally(() => setLoading(false));
  }, []);

  useEffect(refresh, [refresh]);

  // Listed from Apple's reply rather than a refresh: a new playlist can take a while to show up in the library.
  const createPlaylist = useCallback(async (name: string, song?: SongRef) => {
    const playlist = await create(name, song);
    setPlaylists((current) => [playlist, ...current]);
    return playlist;
  }, []);

  return <LibraryContext.Provider value={{ playlists, loading, error, refresh, createPlaylist }}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): Library {
  const library = useContext(LibraryContext);
  if (!library) throw new Error('useLibrary must be used inside <LibraryProvider>');
  return library;
}
