import { isValidRoomCode } from '../game/engine';

export function parseInviteRoomCode(search: string): string | null {
  const params = new URLSearchParams(search);
  const raw = params.get('room');
  if (!raw) return null;
  const normalized = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return isValidRoomCode(normalized) ? normalized : null;
}

export function readInviteRoomCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  return parseInviteRoomCode(window.location.search);
}

export function buildRoomInviteUrl(roomCode: string): string {
  const normalized = roomCode.trim().toUpperCase();
  if (typeof window === 'undefined') {
    return `?room=${encodeURIComponent(normalized)}`;
  }
  return `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(normalized)}`;
}

export function buildRoomInviteMessage(roomCode: string): string {
  const code = roomCode.trim().toUpperCase();
  return `Mời bạn vào chơi Ma Sói Online!\nMã phòng: ${code}\nBấm link vào thẳng phòng: ${buildRoomInviteUrl(code)}`;
}

export function clearInviteRoomCodeFromUrl(): void {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  if (!params.has('room')) return;
  params.delete('room');
  const query = params.toString();
  const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
  window.history.replaceState(null, '', nextUrl);
}
