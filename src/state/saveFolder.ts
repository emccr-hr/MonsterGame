// Copies of the saved games in a real folder (Round 108). A web page can't write files, so the dev
// server does it (tools/saveFolder.ts), only on a computer where SAVE_FOLDER is set in .env.local.
// Anywhere else, and with ?test in the address, all of this quietly does nothing.
import type { SavedGame } from './slots';

const URL_PATH = '/__saves';
const HEADERS = { 'x-magic-save': '1' };

export interface FolderGame {
  id: string;
  name: string;
  played: number;
  text: string;
}

let available = false;
const waiting = new Map<string, Omit<FolderGame, 'played'>>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** The newest copy of every game in the folder, or null when there is no folder. */
export async function folderGames(): Promise<FolderGame[] | null> {
  if (!import.meta.env.DEV || new URLSearchParams(window.location.search).has('test')) return null;
  try {
    const answer = await fetch(URL_PATH, { headers: HEADERS });
    if (!answer.ok || !answer.headers.get('content-type')?.includes('application/json')) return null;
    const games = (await answer.json()) as FolderGame[];
    if (!available) window.addEventListener('pagehide', send); // closing the page right after a save
    available = true;
    return games;
  } catch {
    return null;
  }
}

/** Copies a save to the folder, a moment later: walking around saves often. */
export function copyToFolder({ id, name, text }: Pick<SavedGame, 'id' | 'name' | 'text'>): void {
  if (!available) return;
  waiting.set(id, { id, name, text });
  timer ??= setTimeout(send, 2000);
}

function send(): void {
  clearTimeout(timer);
  timer = undefined;
  for (const game of waiting.values()) {
    fetch(URL_PATH, { method: 'PUT', headers: { ...HEADERS, 'content-type': 'application/json' }, body: JSON.stringify(game), keepalive: true }).then(
      (r) => !r.ok && console.warn(`The saves folder did not take the copy (${r.status}).`),
      () => console.warn('The saves folder could not be reached.'),
    );
  }
  waiting.clear();
}
