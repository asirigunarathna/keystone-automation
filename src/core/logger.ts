const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 } as const;
export type LogLevel = keyof typeof LEVELS;
type WritableLevel = Exclude<LogLevel, 'silent'>;

export interface Logger {
  debug(message: string, meta?: unknown): void;
  info(message: string, meta?: unknown): void;
  warn(message: string, meta?: unknown): void;
  error(message: string, meta?: unknown): void;
  child(scope: string): Logger;
}

function threshold(): number {
  const raw = (process.env.LOG_LEVEL ?? 'info').toLowerCase();
  return raw in LEVELS ? LEVELS[raw as LogLevel] : LEVELS.info;
}

export function createLogger(scope: string): Logger {
  const write = (level: WritableLevel, message: string, meta?: unknown) => {
    if (LEVELS[level] < threshold()) return;
    const line = `[${new Date().toISOString()}] ${level.toUpperCase().padEnd(5)} [${scope}] ${message}`;
    const out = level === 'warn' || level === 'error' ? console.error : console.log;
    if (meta === undefined) out(line);
    else out(line, meta);
  };
  return {
    debug: (m, meta) => write('debug', m, meta),
    info: (m, meta) => write('info', m, meta),
    warn: (m, meta) => write('warn', m, meta),
    error: (m, meta) => write('error', m, meta),
    child: (child) => createLogger(`${scope}:${child}`),
  };
}
