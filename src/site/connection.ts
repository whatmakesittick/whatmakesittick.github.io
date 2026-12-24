export interface ConnectionHints {
  saveData?: boolean;
  effectiveType?: string;
}

const SLOW_CONNECTIONS = ['slow-2g', '2g'];

export function readerConnection(): ConnectionHints | undefined {
  return (navigator as Navigator & { connection?: ConnectionHints }).connection;
}

export function savesData(connection: ConnectionHints | undefined): boolean {
  return (
    connection?.saveData === true || SLOW_CONNECTIONS.includes(connection?.effectiveType ?? '')
  );
}
