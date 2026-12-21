import type { TransportMode } from '../game/types';

export interface StoredSession {
  roomCode: string;
  playerName: string;
  uid: string;
  transportMode: TransportMode;
  updatedAt: number;
}

const SESSION_KEY = 'masoi_session_v1';

export function saveSession(session: Omit<StoredSession, 'updatedAt'>): void {
  try {
    const payload: StoredSession = {
      ...session,
      roomCode: session.roomCode.toUpperCase(),
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota/private mode errors
  }
}

export function loadSession(): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      typeof parsed.playerName === 'string' &&
      typeof parsed.uid === 'string' &&
      (parsed.transportMode === 'FIRESTORE' || parsed.transportMode === 'LOCAL')
    ) {
      return {
        roomCode: parsed.roomCode.toUpperCase(),
        playerName: parsed.playerName,
        uid: parsed.uid,
        transportMode: parsed.transportMode,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore
  }
}
