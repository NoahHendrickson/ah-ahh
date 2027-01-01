import { useState, type FormEvent } from 'react';
import { Check } from '../icons';
import { useLibrary } from '../library';
import { errorMessage, type Resource, type SongRef } from '../musickit';

interface Props {
  /** Song the playlist starts with. */
  song?: SongRef;
  onCreated(playlist: Resource): void;
  onCancel(): void;
}

/** Names and creates a playlist: Enter creates it; Escape, or leaving it blank, cancels. */
export function NewPlaylistField({ song, onCreated, onCancel }: Props) {
  const { createPlaylist } = useLibrary();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const trimmed = name.trim();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      onCreated(await createPlaylist(trimmed, song));
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <form className="new-playlist" onSubmit={submit}>
      <div className="new-playlist-field">
        <input
          autoFocus
          placeholder="Playlist name"
          aria-label="Playlist name"
          value={name}
          readOnly={busy}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => !trimmed && onCancel()}
          onKeyDown={(e) => {
            if (e.key !== 'Escape' || busy) return;
            // Only this field, not the menu it may be in.
            e.stopPropagation();
            onCancel();
          }}
        />
        <button className="icon-btn" title="Create playlist" disabled={!trimmed || busy}>
          <Check />
        </button>
      </div>
      {error ? <p className="muted small">{errorMessage(error)}</p> : null}
    </form>
  );
}
