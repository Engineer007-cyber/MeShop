import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSuggestQuery } from '../app/api';
import { useDebounce, useStore } from '../hooks';
import { Img } from './ui';

/** Header search with auto-suggestions (SRS §3.3.1). */
export default function SearchBar({ onDone, autoFocus = false, dark = true }) {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const term = useDebounce(q.trim(), 250);
  const { data } = useSuggestQuery(term, { skip: term.length < 2 });
  const { money } = useStore();
  const navigate = useNavigate();
  const box = useRef(null);
  const suggestions = term.length >= 2 ? data?.suggestions || [] : [];

  useEffect(() => {
    const close = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const go = (path) => {
    setOpen(false);
    setActive(-1);
    navigate(path);
    onDone?.();
  };

  const submit = (e) => {
    e.preventDefault();
    if (active >= 0 && suggestions[active]) return go(`/product/${suggestions[active].slug}`);
    go(q.trim() ? `/shop?q=${encodeURIComponent(q.trim())}` : '/shop');
  };

  const onKeyDown = (e) => {
    if (!suggestions.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (a + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a <= 0 ? suggestions.length - 1 : a - 1));
    } else if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div ref={box} className="relative w-full">
      <form onSubmit={submit} role="search">
        <i className="fa-solid fa-magnifying-glass pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-muted" />
        <input
          type="search"
          value={q}
          autoFocus={autoFocus}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Rechercher une robe, un bijou…"
          aria-label="Rechercher des produits"
          className={`h-11 w-full rounded-full pl-11 pr-4 text-sm outline-none transition focus:ring-2 focus:ring-primary-light ${
            dark ? 'bg-white/10 text-white placeholder:text-white/50 focus:bg-white focus:text-obsidian' : 'bg-cloud text-obsidian placeholder:text-muted'
          }`}
        />
      </form>
      {open && suggestions.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-cloud bg-white py-1 text-obsidian shadow-2xl animate-fade-in" role="listbox">
          {suggestions.map((s, i) => (
            <li key={s._id} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(`/product/${s.slug}`)}
                className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-primary-50 ${i === active ? 'bg-primary-50' : ''}`}
              >
                <Img src={s.images?.[0]} alt="" className="h-10 w-10 rounded-md object-cover" />
                <span className="flex-1 truncate font-medium">{s.title}</span>
                <span className="text-xs font-semibold text-primary">{money(s.effectivePrice)}</span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" onClick={submit} className="w-full px-3 py-2 text-left text-sm font-semibold text-primary hover:bg-primary-50">
              Voir tous les résultats pour « {q} »
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
