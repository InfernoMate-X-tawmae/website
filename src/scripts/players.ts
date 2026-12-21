import type { PlayerIndexEntry, PlayerStats } from '../data/types';

export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

let index: Promise<PlayerIndexEntry[]> | null = null;

export function loadIndex() {
  index ??= fetch(`${BASE}/data/players/index.json`)
    .then((r) => (r.ok ? r.json() : { players: [] }))
    .then((j) => j.players as PlayerIndexEntry[])
    .catch(() => []);
  return index;
}

const shardOf = (login: string) => (/^[a-z0-9]/.test(login[0] ?? '') ? login[0] : '_');

export async function loadPlayer(login: string): Promise<PlayerStats | null> {
  const key = login.toLowerCase();
  try {
    const r = await fetch(`${BASE}/data/players/${shardOf(key)}.json`);
    if (!r.ok) return null;
    const shard = (await r.json()) as Record<string, PlayerStats>;
    return shard[key] ?? null;
  } catch {
    return null;
  }
}

export function search(players: PlayerIndexEntry[], query: string, limit = 8) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const starts: PlayerIndexEntry[] = [];
  const contains: PlayerIndexEntry[] = [];
  for (const p of players) {
    const name = p.name.toLowerCase();
    if (p.login.startsWith(q) || name.startsWith(q)) starts.push(p);
    else if (p.login.includes(q) || name.includes(q)) contains.push(p);
  }
  return [...starts, ...contains].slice(0, limit);
}

export function playerUrl(login: string) {
  return `${BASE}/spieler/?name=${encodeURIComponent(login)}`;
}

const whole = new Intl.NumberFormat('de-DE');
export const fmt = (n: number) => whole.format(n);

export function esc(text: string) {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function avatar(p: { name: string; avatar: string | null }, cls: string) {
  if (p.avatar && /^https:\/\//.test(p.avatar)) return `<img src="${esc(p.avatar)}" alt="" class="${cls} rounded-full object-cover" loading="lazy" />`;
  return `<span class="${cls} flex items-center justify-center rounded-full bg-white/10 font-bold text-white/70" aria-hidden="true">${esc(p.name.slice(0, 1).toUpperCase())}</span>`;
}

// Symbole von Simple Icons, wie in Platform.astro
const TWITCH = 'M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z';
const YOUTUBE = 'M23.498 6.186a3.02 3.02 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.02 3.02 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.02 3.02 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.02 3.02 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814M9.545 15.568V8.432L15.818 12z';

export function platformIcon(platform: 'twitch' | 'youtube', cls = 'size-3.5') {
  const youTube = platform === 'youtube';
  const label = youTube ? 'YouTube' : 'Twitch';
  return `<span class="inline-flex shrink-0 ${youTube ? 'text-youtube' : 'text-twitch'}" title="${label}"><svg viewBox="0 0 24 24" fill="currentColor" class="${cls}" aria-hidden="true"><path d="${youTube ? YOUTUBE : TWITCH}"/></svg><span class="sr-only">(${label})</span></span>`;
}

export function attachSearch(root: HTMLElement, onPick: (p: PlayerIndexEntry) => void) {
  const input = root.querySelector<HTMLInputElement>('input')!;
  const list = root.querySelector<HTMLUListElement>('[role="listbox"]')!;
  let results: PlayerIndexEntry[] = [];
  let active = -1;

  const close = () => {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  };

  const render = () => {
    if (!results.length) {
      list.innerHTML = input.value.trim() ? '<li class="px-4 py-3 text-sm text-white/55">Niemand gefunden.</li>' : '';
      list.hidden = !input.value.trim();
      input.setAttribute('aria-expanded', String(!list.hidden));
      return;
    }
    list.innerHTML = results
      .map(
        (p, i) => `<li id="${list.id}-${i}" role="option" aria-selected="${i === active}" data-i="${i}"
          class="flex cursor-pointer items-center gap-3 px-4 py-2.5 aria-selected:bg-white/[0.07] hover:bg-white/[0.05]">
          ${avatar(p, 'size-8 shrink-0')}
          <span class="flex min-w-0 flex-1 items-center gap-1.5"><span class="truncate font-semibold">${esc(p.name)}</span>${platformIcon(p.platform)}</span>
          ${p.rank ? `<span class="num shrink-0 text-sm text-white/55">Platz ${fmt(p.rank)}</span>` : ''}
        </li>`,
      )
      .join('');
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    if (active >= 0) input.setAttribute('aria-activedescendant', `${list.id}-${active}`);
    else input.removeAttribute('aria-activedescendant');
  };

  const pick = (p: PlayerIndexEntry | undefined) => {
    if (!p) return;
    input.value = p.name;
    close();
    onPick(p);
  };

  input.addEventListener('focus', () => void loadIndex());
  input.addEventListener('input', async () => {
    results = search(await loadIndex(), input.value);
    active = results.length ? 0 : -1;
    render();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!results.length) return;
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
      render();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(results[active] ?? results[0]);
    } else if (e.key === 'Escape') {
      close();
    }
  });
  list.addEventListener('mousedown', (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>('[data-i]');
    if (!li) return;
    e.preventDefault();
    pick(results[Number(li.dataset.i)]);
  });
  input.addEventListener('blur', () => setTimeout(close, 100));
}
