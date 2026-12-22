import { describe, expect, it } from 'vitest';
import {
  buildRoomInviteMessage,
  buildRoomInviteUrl,
  parseInviteRoomCode,
} from '../inviteLink';

describe('inviteLink helpers', () => {
  it('parses valid room code case-insensitively and trims whitespace', () => {
    expect(parseInviteRoomCode('?room=ab12c')).toBe('AB12C');
    expect(parseInviteRoomCode('?foo=1&room=%20x9k2m%20')).toBe('X9K2M');
    expect(parseInviteRoomCode('?room=A1-B2C')).toBe('A1B2C');
  });

  it('returns null for missing or invalid room codes', () => {
    expect(parseInviteRoomCode('')).toBeNull();
    expect(parseInviteRoomCode('?other=AB12C')).toBeNull();
    expect(parseInviteRoomCode('?room=ABCD')).toBeNull();
    expect(parseInviteRoomCode('?room=ABCDEF')).toBeNull();
    expect(parseInviteRoomCode('?room=!!!')).toBeNull();
  });

  it('builds invite URL and Vietnamese invite message', () => {
    const url = buildRoomInviteUrl('ab7k9');
    expect(url).toContain('?room=AB7K9');

    const msg = buildRoomInviteMessage('ab7k9');
    expect(msg).toContain('Ma Sói Online');
    expect(msg).toContain('Mã phòng: AB7K9');
    expect(msg).toContain(url);
  });
});
