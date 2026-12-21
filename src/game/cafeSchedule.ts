import { couldRoleAppearInMatch } from './roles';
import type { HostSettings, RoleCounts, RoomDoc } from './types';

export type CafeSoundEffect =
  | 'NIGHT_FALL'
  | 'GUARD_WAKE'
  | 'WOLF_WAKE'
  | 'SEER_WAKE'
  | 'WITCH_WAKE'
  | 'ROLE_SLEEP'
  | 'DAWN'
  | 'HUNTER_ALERT'
  | 'VOTE_BELL'
  | 'VICTORY';

export type CafeNightRoleSlotId = 'SLEEP' | 'GUARD' | 'WOLF' | 'SEER' | 'WITCH';

export interface CafeNightSlot {
  id: CafeNightRoleSlotId;
  label: string;
  startOffsetMs: number;
  durationMs: number;
  /** Offset from startOffsetMs when the sleep notice plays */
  closeNoticeOffsetMs?: number;
  wakeSpeech: string;
  sleepSpeech?: string;
  sound: CafeSoundEffect;
}

export interface ActiveCafeNightCue {
  slot: CafeNightSlot;
  remainingSeconds: number;
  isClosing: boolean;
  elapsedInSlotMs: number;
}

export const CAFE_NIGHT_2_DURATION_MS = 22_000;

type HiddenPoolSettings = Pick<
  HostSettings,
  'enableHiddenPool' | 'hiddenPoolExtraCount' | 'hiddenPoolExtraRoles'
>;

function hasRoleForCafeSchedule(
  roleCounts: RoleCounts,
  roleId: 'GUARD' | 'SEER',
  hostSettings?: HiddenPoolSettings,
): boolean {
  if (hostSettings) {
    return couldRoleAppearInMatch(roleCounts, hostSettings, roleId);
  }
  return (roleCounts[roleId] ?? 0) > 0;
}

/**
 * Deterministic night wake-up sequence derived purely from roleCounts & hidden pool config
 * (preserves Anti-leak even when special roles have died or were hidden out of the match).
 */
export function getCafeNight1Schedule(
  roleCounts: RoleCounts,
  round: number,
  hostSettings?: HiddenPoolSettings,
): CafeNightSlot[] {
  const slots: CafeNightSlot[] = [];
  let cursor = 0;

  // 1. Everyone goes to sleep
  slots.push({
    id: 'SLEEP',
    label: 'Cả làng đi ngủ',
    startOffsetMs: cursor,
    durationMs: 4_000,
    wakeSpeech: `Đêm thứ ${round} buông xuống. Trời tối rồi, cả làng nhắm mắt đi ngủ.`,
    sound: 'NIGHT_FALL',
  });
  cursor += 4_000;

  // 2. Guard (if guaranteed or possible in Hidden Pool)
  if (hasRoleForCafeSchedule(roleCounts, 'GUARD', hostSettings)) {
    const durationMs = 12_000;
    slots.push({
      id: 'GUARD',
      label: 'Bảo Vệ thức dậy',
      startOffsetMs: cursor,
      durationMs,
      closeNoticeOffsetMs: durationMs - 2_200,
      wakeSpeech: 'Bảo Vệ ơi, thức dậy đi. Hãy chọn người cần che chắn đêm nay.',
      sleepSpeech: 'Bảo Vệ đi ngủ lại, nhắm mắt lại.',
      sound: 'GUARD_WAKE',
    });
    cursor += durationMs;
  }

  // 3. Werewolves (always present)
  {
    const durationMs = 16_000;
    slots.push({
      id: 'WOLF',
      label: 'Ma Sói thức dậy',
      startOffsetMs: cursor,
      durationMs,
      closeNoticeOffsetMs: durationMs - 2_200,
      wakeSpeech: 'Ma Sói ơi, thức dậy đi. Bầy Sói hãy nhìn nhau và chọn con mồi đêm nay.',
      sleepSpeech: 'Ma Sói đi ngủ lại, nhắm mắt lại.',
      sound: 'WOLF_WAKE',
    });
    cursor += durationMs;
  }

  // 4. Seer (if guaranteed or possible in Hidden Pool)
  if (hasRoleForCafeSchedule(roleCounts, 'SEER', hostSettings)) {
    const durationMs = 12_000;
    slots.push({
      id: 'SEER',
      label: 'Tiên Tri thức dậy',
      startOffsetMs: cursor,
      durationMs,
      closeNoticeOffsetMs: durationMs - 2_200,
      wakeSpeech: 'Tiên Tri ơi, thức dậy đi. Hãy chọn một người để soi.',
      sleepSpeech: 'Tiên Tri đi ngủ lại, nhắm mắt lại.',
      sound: 'SEER_WAKE',
    });
  }

  return slots;
}

export function getCafeNight1DurationMs(
  roleCounts: RoleCounts,
  hostSettings?: HiddenPoolSettings,
): number {
  const slots = getCafeNight1Schedule(roleCounts, 1, hostSettings);
  return slots.reduce((sum, s) => sum + s.durationMs, 0);
}

export function getCafeNight2Slot(): CafeNightSlot {
  return {
    id: 'WITCH',
    label: 'Phù Thủy thức dậy',
    startOffsetMs: 0,
    durationMs: CAFE_NIGHT_2_DURATION_MS,
    closeNoticeOffsetMs: CAFE_NIGHT_2_DURATION_MS - 2_500,
    wakeSpeech:
      'Phù Thủy ơi, thức dậy đi. Xem nạn nhân của Sói và quyết định dùng bình cứu hoặc bình độc.',
    sleepSpeech: 'Phù Thủy đi ngủ lại, nhắm mắt lại.',
    sound: 'WITCH_WAKE',
  };
}

export function getActiveCafeNightCue(
  room: Pick<RoomDoc, 'phase' | 'round' | 'roleCounts' | 'hostSettings' | 'phaseStartedAt'>,
  now: number,
): ActiveCafeNightCue | null {
  if (room.hostSettings.experienceMode !== 'CAFE') return null;

  if (room.phase === 'NIGHT_1') {
    const slots = getCafeNight1Schedule(room.roleCounts, room.round, room.hostSettings);
    const elapsed = Math.max(0, now - room.phaseStartedAt);
    const slot =
      slots.find((s) => elapsed >= s.startOffsetMs && elapsed < s.startOffsetMs + s.durationMs) ??
      slots[slots.length - 1];
    const elapsedInSlotMs = Math.max(0, elapsed - slot.startOffsetMs);
    const remainingMs = Math.max(0, slot.durationMs - elapsedInSlotMs);
    const isClosing =
      slot.closeNoticeOffsetMs !== undefined && elapsedInSlotMs >= slot.closeNoticeOffsetMs;

    return {
      slot,
      remainingSeconds: Math.ceil(remainingMs / 1000),
      isClosing,
      elapsedInSlotMs,
    };
  }

  if (room.phase === 'NIGHT_2') {
    const slot = getCafeNight2Slot();
    const elapsed = Math.max(0, now - room.phaseStartedAt);
    const remainingMs = Math.max(0, slot.durationMs - elapsed);
    const isClosing = slot.closeNoticeOffsetMs !== undefined && elapsed >= slot.closeNoticeOffsetMs;

    return {
      slot,
      remainingSeconds: Math.ceil(remainingMs / 1000),
      isClosing,
      elapsedInSlotMs: elapsed,
    };
  }

  return null;
}

export function getCafeNight1OrderLabels(
  roleCounts: RoleCounts,
  hostSettings?: HiddenPoolSettings,
): string[] {
  const labels: string[] = [];
  if (hasRoleForCafeSchedule(roleCounts, 'GUARD', hostSettings)) labels.push('Bảo Vệ');
  labels.push('Ma Sói');
  if (hasRoleForCafeSchedule(roleCounts, 'SEER', hostSettings)) labels.push('Tiên Tri');
  return labels;
}
