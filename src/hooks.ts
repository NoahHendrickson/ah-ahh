import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type DependencyList } from 'react';
import { api, page, type Page, type Resource } from './musickit';

export interface AsyncState<T> {
  data?: T;
  error?: unknown;
  loading: boolean;
}

export function useAsync<T>(load: () => Promise<T>, deps: DependencyList): AsyncState<T> {
  const [state, setState] = useState<AsyncState<T>>({ loading: true });
  useEffect(() => {
    let alive = true;
    setState((s) => ({ data: s.data, loading: true }));
    load().then(
      (data) => alive && setState({ data, loading: false }),
      (error) => alive && setState({ error, loading: false }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

/** Incrementally loads a paginated library endpoint (songs, albums) as the user scrolls. */
export function usePaged(path: string, pageSize = 100) {
  const [items, setItems] = useState<Resource[]>([]);
  const [next, setNext] = useState<string | null | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>();
  const [total, setTotal] = useState<number>();
  const busy = useRef(false);

  const loadMore = useCallback(async () => {
    if (busy.current || next === null) return;
    busy.current = true;
    setLoading(true);
    try {
      const result = next ? await page(next) : await page(path, { limit: pageSize });
      setItems((prev) => [...prev, ...result.data]);
      setNext(result.next ?? null);
      setTotal((t) => result.meta?.total ?? t);
    } catch (err) {
      setError(err);
      setNext(null);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [next, path, pageSize]);

  useEffect(() => {
    if (next === undefined) void loadMore();
  }, [next, loadMore]);

  /** Starts over from the first page (after an error). */
  const retry = useCallback(() => {
    setItems([]);
    setError(undefined);
    setNext(undefined);
  }, []);

  return { items, total, loading, error, done: next === null, loadMore, retry };
}

/** For comparing text: ignores case and accents ("beyonce" finds "Beyoncé"). */
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The items whose name, artist or album contain every word of `query`, in any order. */
export function useMatches(items: Resource[], query: string): Resource[] {
  const index = useMemo(
    () => items.map((item) => fold([item.attributes?.name, item.attributes?.artistName, item.attributes?.albumName].join(' '))),
    [items],
  );
  return useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    return words.length ? items.filter((_, i) => words.every((word) => index[i].includes(word))) : items;
  }, [items, index, query]);
}

/** How many matches are added to the page at a time. */
const SHOWN = 100;

/**
 * A library section (songs or albums) that loads as the user scrolls and can be searched. What has
 * loaded is searched right here, as they type. Loading a big library takes Apple a while, so until it
 * all has, Apple's own library search fills in matches from the rest of it.
 */
export function useLibrarySection(kind: 'songs' | 'albums') {
  const { items, total, loading, error, done, loadMore, retry } = usePaged(`/v1/me/library/${kind}`);
  const [input, setInput] = useState('');
  // Typing stays smooth: the list catches up when there's time.
  const query = useDeferredValue(input.trim());
  const [shown, setShown] = useState(SHOWN);

  // A search needs the whole library, so keep loading pages until it's all here.
  useEffect(() => {
    if (query && !done) void loadMore();
  }, [query, done, loadMore]);

  const [remote, setRemote] = useState<Resource[]>([]);
  useEffect(() => {
    setRemote([]);
    if (!query || done) return;
    let alive = true;
    const timer = setTimeout(() => {
      const type = `library-${kind}`;
      api<{ results: Record<string, Page | undefined> }>('/v1/me/library/search', { term: query, types: type, limit: 25 })
        .then((r) => alive && setRemote(r.results[type]?.data ?? []))
        // The pages loading in the background will still find everything.
        .catch(() => {});
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query, done, kind]);

  const everything = useMemo(() => {
    if (!remote.length) return items;
    const loaded = new Set(items.map((item) => item.id));
    return [...items, ...remote.filter((item) => !loaded.has(item.id))];
  }, [items, remote]);
  const matches = useMatches(everything, query);

  const sentinel = useOnVisible(() => {
    if (shown < matches.length) setShown(shown + SHOWN);
    else void loadMore();
  });

  const search = (value: string) => {
    setInput(value);
    setShown(SHOWN);
    sentinel.current?.closest('.main')?.scrollTo({ top: 0 });
  };

  return {
    input,
    search,
    query,
    /** Everything that matches the search (or all that has loaded), for playing. */
    matches,
    /** The part of `matches` to render; more is added as `sentinel` scrolls into view. */
    visible: useMemo(() => matches.slice(0, shown), [matches, shown]),
    sentinel,
    total,
    // Steady through a search, rather than blinking off between pages.
    loading: loading || (!!query && !done),
    error,
    done,
    retry,
  };
}

/** Loads every page of an endpoint in the background, publishing items as each page arrives. `complete`: every item arrived. */
export function useAllPages(path: string, pageSize = 100, max = 5000) {
  const [state, setState] = useState<{ items: Resource[]; loading: boolean; complete?: boolean; error?: unknown }>({ items: [], loading: true });
  useEffect(() => {
    let alive = true;
    setState({ items: [], loading: true });
    (async () => {
      let result = await page(path, { limit: pageSize });
      let count = 0;
      while (alive) {
        const { data, next } = result;
        count += data.length;
        const more = Boolean(next) && count < max;
        setState((s) => ({ items: [...s.items, ...data], loading: more, complete: !next }));
        if (!more) break;
        result = await page(next!);
      }
    })().catch((error) => alive && setState((s) => ({ ...s, loading: false, error })));
    return () => {
      alive = false;
    };
  }, [path, pageSize, max]);
  return state;
}

/** The app updater's status, live (no-op in a plain browser). */
export function useUpdateStatus() {
  const [status, setStatus] = useState<AhAhhUpdateStatus>('idle');
  useEffect(() => {
    if (!window.ahahh) return;
    void window.ahahh.getUpdateStatus().then(setStatus);
    return window.ahahh.onUpdateStatus(setStatus);
  }, []);
  return status;
}

/** Calls `onVisible` whenever the returned ref's element scrolls into view. */
export function useOnVisible(onVisible: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const callback = useRef(onVisible);
  callback.current = onVisible;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver((entries) => entries[0]?.isIntersecting && callback.current(), {
      rootMargin: '600px',
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return ref;
}
