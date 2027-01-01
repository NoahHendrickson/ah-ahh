import { useDeferredValue, useState } from 'react';
import { Play, Shuffle } from '../icons';
import { CardGrid } from '../components/CardGrid';
import { Empty, ErrorNote, Spinner } from '../components/Status';
import { TrackList } from '../components/TrackList';
import { Toolbar, SearchField } from '../components/Toolbar';
import { useLibrarySection, useMatches } from '../hooks';
import { useLibrary } from '../library';
import { playSongs, type Resource } from '../musickit';

// Keep queues a sensible size even for 10k-song libraries.
const MAX_QUEUE = 300;

function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const playable = (items: Resource[]) => items.filter((s) => s.attributes?.playParams);

/** "1,596 songs", or how many of them a search found. */
function count(n: number | undefined, noun: string, query: string) {
  if (n === undefined) return undefined;
  return query ? `${n.toLocaleString()} found` : `${n.toLocaleString()} ${n === 1 ? noun : `${noun}s`}`;
}

/** What goes under a library list: loading, an error, or why it's empty. */
function ListStatus({ section, noun }: { section: ReturnType<typeof useLibrarySection>; noun: string }) {
  const { loading, error, done, query, matches, retry } = section;
  return (
    <>
      {error ? <ErrorNote error={error} onRetry={retry} /> : null}
      {loading && <Spinner label={query ? 'Searching the rest of your library…' : undefined} />}
      {done && !matches.length && !error && <Empty>{query ? `No ${noun}s match “${query}”.` : `No ${noun}s in your library yet.`}</Empty>}
    </>
  );
}

export function SongsView() {
  const section = useLibrarySection('songs');
  const { input, search, query, matches, visible, sentinel, total } = section;

  return (
    <div className="page">
      <Toolbar title="Songs" subtitle={count(query ? matches.length : total, 'song', query)}>
        <button className="btn primary" title="Play" disabled={!matches.length} onClick={() => void playSongs(playable(matches).slice(0, MAX_QUEUE), 0, false)}>
          <Play /> <span>Play</span>
        </button>
        <button className="btn" title="Shuffle" disabled={!matches.length} onClick={() => void playSongs(shuffled(playable(matches)).slice(0, MAX_QUEUE), 0, true)}>
          <Shuffle /> <span>Shuffle</span>
        </button>
        <SearchField value={input} onChange={search} placeholder="Search songs" />
      </Toolbar>
      <TrackList tracks={visible} showArtwork onPlay={(i) => void playSongs(matches.slice(i, i + MAX_QUEUE), 0)} />
      <ListStatus section={section} noun="song" />
      <div ref={sentinel} className="sentinel" />
    </div>
  );
}

export function AlbumsView() {
  const section = useLibrarySection('albums');
  const { input, search, query, matches, visible, sentinel, total } = section;
  return (
    <div className="page">
      <Toolbar title="Albums" subtitle={count(query ? matches.length : total, 'album', query)}>
        <SearchField value={input} onChange={search} placeholder="Search albums" />
      </Toolbar>
      <CardGrid items={visible} />
      <ListStatus section={section} noun="album" />
      <div ref={sentinel} className="sentinel" />
    </div>
  );
}

export function PlaylistsView() {
  const { playlists, loading, error, refresh } = useLibrary();
  const [input, setInput] = useState('');
  const query = useDeferredValue(input.trim());
  const matches = useMatches(playlists, query);
  return (
    <div className="page">
      <Toolbar title="Playlists" subtitle={count(loading && !playlists.length ? undefined : matches.length, 'playlist', query)}>
        <SearchField value={input} onChange={setInput} placeholder="Search playlists" />
      </Toolbar>
      {loading && !playlists.length && <Spinner />}
      {error ? <ErrorNote error={error} onRetry={refresh} /> : null}
      {!loading && !error && !matches.length && <Empty>{query ? `No playlists match “${query}”.` : 'No playlists yet.'}</Empty>}
      <CardGrid items={matches} />
    </div>
  );
}
