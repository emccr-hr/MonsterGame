// The dev server's side of the saves folder (Round 108): keeps the newest copy of each saved game as a
// file that "Load save file" can open, plus some older copies. Turned on with SAVE_FOLDER in .env.local.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const MAX_BYTES = 1_000_000;
/** An older copy is kept at most this often, and only so many for each game. */
const OLDER_EVERY_MS = 60 * 60 * 1000;
const OLDER_KEPT = 10;

export interface Copy {
  id: string;
  name: string;
  text: string;
}

// "Game 1 (k3f9a2xy).json", and in older/ "Game 1 (k3f9a2xy) 2026-12-23 10.15.json"
const FILE = /^(.*) \(([a-z0-9]{6,12})\)(?: (\d{4})-(\d\d)-(\d\d) (\d\d)\.(\d\d))?\.json$/;
const filesOf = (dir: string, id: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => FILE.exec(f)?.[2] === id) : []);
const takenAt = (file: string) => {
  const [y, mo, d, h, mi] = FILE.exec(file)!.slice(3).map(Number) as [number, number, number, number, number];
  return new Date(y, mo - 1, d, h, mi).getTime();
};
const stamp = (t: Date) => {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())} ${two(t.getHours())}.${two(t.getMinutes())}`;
};

/** Checks a copy sent by the game. Nothing but plain names may reach the disk. */
export function checkCopy(body: unknown): Copy | null {
  const { id, name, text } = (body ?? {}) as Partial<Record<keyof Copy, unknown>>;
  if (typeof id !== 'string' || !/^[a-z0-9]{6,12}$/.test(id)) return null;
  if (typeof name !== 'string' || !/^[\p{L}\p{N} '_-]{1,20}$/u.test(name) || typeof text !== 'string') return null;
  try {
    const save = JSON.parse(text) as { version?: unknown; state?: unknown } | null;
    return typeof save?.version === 'number' && typeof save.state === 'object' && save.state ? { id, name, text } : null;
  } catch {
    return null;
  }
}

export function writeCopy(dir: string, { id, name, text }: Copy, now = new Date()): void {
  const olderDir = join(dir, 'older');
  mkdirSync(olderDir, { recursive: true });
  const before = filesOf(dir, id);
  const last = before[0];
  if (last && readFileSync(join(dir, last), 'utf8') !== text) {
    const older = filesOf(olderDir, id).sort((a, b) => takenAt(a) - takenAt(b));
    const newest = older.at(-1);
    if (!newest || now.getTime() - takenAt(newest) >= OLDER_EVERY_MS) {
      copyFileSync(join(dir, last), join(olderDir, `${name} (${id}) ${stamp(now)}.json`));
      for (const f of older.slice(0, Math.max(0, older.length + 1 - OLDER_KEPT))) rmSync(join(olderDir, f));
    }
  }
  const file = `${name} (${id}).json`;
  // Renamed in the game: the old file takes the new name first. That also works when only capitals change,
  // which Windows sees as the same file and Linux as two.
  if (last && !before.includes(file)) renameSync(join(dir, before.shift()!), join(dir, file));
  for (const f of before) if (f !== file) rmSync(join(dir, f));
  // Write beside it, then swap in, so a crash can't leave half a file.
  writeFileSync(join(dir, `${id}.tmp`), text);
  renameSync(join(dir, `${id}.tmp`), join(dir, file));
}

export function readCopies(dir: string): (Copy & { played: number })[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => {
    const m = FILE.exec(f);
    if (!m || m[3]) return [];
    const path = join(dir, f);
    const { size, mtimeMs } = statSync(path);
    return size > MAX_BYTES ? [] : [{ id: m[2]!, name: m[1]!, played: mtimeMs, text: readFileSync(path, 'utf8') }];
  });
}

/** Only the game itself, on this computer. Other sites can't send the extra header. */
const trusted = (req: IncomingMessage) => /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress ?? '') && req.headers['x-magic-save'] === '1';

export function saveFolder(dir: string): Plugin {
  return {
    name: 'save-folder',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__saves', (req: IncomingMessage, res: ServerResponse) => {
        const reply = (status: number, body: unknown) => {
          res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
        };
        const safely = (work: () => void) => {
          try {
            work();
          } catch (e) {
            server.config.logger.error(`Saves folder: ${String(e)}`);
            reply(500, { error: 'The saves folder failed.' });
          }
        };
        if (!trusted(req)) return reply(403, { error: 'Not allowed.' });
        if (req.method === 'GET') return safely(() => reply(200, readCopies(dir)));
        if (req.method !== 'PUT') return reply(405, { error: 'GET or PUT only.' });
        const parts: Buffer[] = [];
        let size = 0;
        req.on('data', (part: Buffer) => {
          size += part.length;
          if (size <= MAX_BYTES) parts.push(part);
        });
        req.on('end', () =>
          safely(() => {
            if (size > MAX_BYTES) return reply(413, { error: 'Too big.' });
            let body: unknown = null;
            try {
              body = JSON.parse(Buffer.concat(parts).toString('utf8'));
            } catch {
              // checkCopy turns null away
            }
            const copy = checkCopy(body);
            if (!copy) return reply(400, { error: 'Not a saved game.' });
            writeCopy(dir, copy);
            reply(200, { ok: true });
          }),
        );
      });
    },
  };
}
