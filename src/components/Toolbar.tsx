import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Close, Search } from '../icons';

/** The title bar strip over the page (.topbar in App.tsx). Pages fill it through <Toolbar>. */
export const ToolbarSlot = createContext<HTMLElement | null>(null);

/** A page's title and actions, shown in the title bar so they stay put while the page scrolls. */
export function Toolbar({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  const slot = useContext(ToolbarSlot);
  if (!slot) return null;
  return createPortal(
    <>
      <div className="toolbar-heading">
        <h1>{title}</h1>
        {subtitle && <div className="toolbar-subtitle">{subtitle}</div>}
      </div>
      {children}
    </>,
    slot,
  );
}

interface SearchFieldProps {
  value: string;
  onChange(value: string): void;
  placeholder: string;
  autoFocus?: boolean;
}

/** Ctrl/Cmd+F jumps to it; Escape clears it, then leaves it. */
export function SearchField({ value, onChange, placeholder, autoFocus }: SearchFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const change = (text: string) => {
    onChange(text);
    // New results start at the top.
    document.querySelector('.main')?.scrollTo({ top: 0 });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'f' || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      e.preventDefault();
      input.current?.select();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="search-field">
      <Search />
      <input
        ref={input}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={placeholder}
        spellCheck={false}
        value={value}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          if (value) change('');
          else e.currentTarget.blur();
        }}
      />
      {value && (
        <button
          className="icon-btn"
          title="Clear"
          onClick={() => {
            change('');
            input.current?.focus();
          }}
        >
          <Close />
        </button>
      )}
    </div>
  );
}
