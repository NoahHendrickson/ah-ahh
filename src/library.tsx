import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { all, createPlaylist as create, type Resource, type SongRef } from './musickit';

interface Library {
  playlists: Resource[];
  /** Made since launch and not in Apple's list yet (it can lag behind). */
  created: Resource[];
  loading: boolean;
  error?: unknown;
  refresh(): void;
  createPlaylist(name: string, song?: SongRef): Promise<Resource>;
}

const LibraryContext = createContext<Library | null>(null);

/** The user's library playlists, shared by the sidebar and the Playlists page. */
export function LibraryProvider({ children }: { children: ReactNode }) {
  const [listed, setListed] = useState<Resource[]>([]);
  const [created, setCreated] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>();

  const refresh = useCallback(() => {
    setLoading(true);
    all('/v1/me/library/playlists', { limit: 100 })
      .then((items) => {
        setListed(items);
        setCreated((current) => current.filter((p) => !items.some((i) => i.id === p.id)));
        setError(undefined);
      })
      .catch(setError)
      .finally(() => setLoading(false));
  }, []);

  useEffect(refresh, [refresh]);

  const createPlaylist = useCallback(async (name: string, song?: SongRef) => {
    const playlist = await create(name, song);
    setCreated((current) => [playlist, ...current]);
    return playlist;
  }, []);

  const value = { playlists: [...created, ...listed], created, loading, error, refresh, createPlaylist };
  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): Library {
  const library = useContext(LibraryContext);
  if (!library) throw new Error('useLibrary must be used inside <LibraryProvider>');
  return library;
}
