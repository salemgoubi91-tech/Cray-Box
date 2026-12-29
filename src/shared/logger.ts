export type LogLevel = 'info' | 'warn' | 'error';

export interface LogEntry {
  level: LogLevel;
  scope: string;
  message: string;
  data?: Record<string, string | number | boolean | null>;
  timestamp: string;
}

export function log(
  level: LogLevel,
  scope: string,
  message: string,
  data?: Record<string, string | number | boolean | null>,
): void {
  const entry: LogEntry = {
    level,
    scope,
    message,
    data,
    timestamp: new Date().toISOString(),
  };
  if (level === 'error') {
    console.error(JSON.stringify(entry));
  } else if (level === 'warn') {
    console.warn(JSON.stringify(entry));
  } else {
    console.info(JSON.stringify(entry));
  }
}
