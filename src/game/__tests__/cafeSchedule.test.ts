import { describe, expect, it } from 'vitest';
import {
  CAFE_NIGHT_2_DURATION_MS,
  getActiveCafeNightCue,
  getCafeNight1DurationMs,
  getCafeNight1Schedule,
} from '../cafeSchedule';
import {
  PHASE_DURATION_MS,
  advanceRoomPhase,
  createInitialRoom,
  resolveNight1,
} from '../engine';
import {
  computePresetRoles,
  createDefaultHostSettings,
  emptyRoleCounts,
} from '../roles';
import { buildDynamicRulesGuide } from '../rulesGuide';

describe('Cafe mode night wake-up schedule', () => {
  it('includes SLEEP, GUARD, WOLF, SEER in deterministic order when all present', () => {
    const roles = computePresetRoles('STANDARD', 7);
    const schedule = getCafeNight1Schedule(roles, 1);

    expect(schedule.map((s) => s.id)).toEqual(['SLEEP', 'GUARD', 'WOLF', 'SEER']);
    expect(schedule[0].startOffsetMs).toBe(0);
    expect(schedule[1].startOffsetMs).toBe(5_000);
    expect(schedule[2].startOffsetMs).toBe(25_000);
    expect(schedule[3].startOffsetMs).toBe(53_000);
    expect(getCafeNight1DurationMs(roles)).toBe(73_000);
  });

  it('skips GUARD and SEER slots when absent in custom role counts', () => {
    const custom = emptyRoleCounts();
    custom.WOLF = 1;
    custom.VILLAGER = 4;

    const schedule = getCafeNight1Schedule(custom, 2);
    expect(schedule.map((s) => s.id)).toEqual(['SLEEP', 'WOLF']);
    expect(schedule[0].wakeSpeech).toContain('Đêm thứ 2');
    expect(getCafeNight1DurationMs(custom)).toBe(33_000);
  });

  it('uses Cafe durations in engine NIGHT_1 and NIGHT_2 transitions', () => {
    const base = createInitialRoom({
      roomCode: 'CAFE1',
      hostUid: 'h',
      hostName: 'Host',
      targetPlayerCount: 12,
      preset: 'STANDARD',
      hostSettings: { experienceMode: 'CAFE', cafeVoiceEnabled: true },
    });

    const cafeNight1 = advanceRoomPhase({ ...base, phase: 'ROLE_REVEAL' }, 10_000);
    expect(cafeNight1.phaseEndTime - cafeNight1.phaseStartedAt).toBe(
      getCafeNight1DurationMs(base.roleCounts),
    );

    const cafeNight2 = resolveNight1(cafeNight1, 60_000);
    expect(cafeNight2.phase).toBe('NIGHT_2');
    expect(cafeNight2.phaseEndTime - cafeNight2.phaseStartedAt).toBe(CAFE_NIGHT_2_DURATION_MS);

    const discordBase = createInitialRoom({
      roomCode: 'DISC1',
      hostUid: 'h',
      hostName: 'Host',
      targetPlayerCount: 12,
      preset: 'STANDARD',
      hostSettings: { experienceMode: 'DISCORD', cafeVoiceEnabled: false },
    });
    const discordNight1 = advanceRoomPhase({ ...discordBase, phase: 'ROLE_REVEAL' }, 10_000);
    expect(discordNight1.phaseEndTime - discordNight1.phaseStartedAt).toBe(
      PHASE_DURATION_MS.NIGHT_1,
    );
  });

  it('returns the exact active cue and closing state across timestamps', () => {
    const room = {
      phase: 'NIGHT_1' as const,
      round: 1,
      roleCounts: computePresetRoles('STANDARD', 7),
      hostSettings: { ...createDefaultHostSettings(7), experienceMode: 'CAFE' as const },
      phaseStartedAt: 1_000,
    };

    const sleepCue = getActiveCafeNightCue(room, 2_000);
    expect(sleepCue?.slot.id).toBe('SLEEP');
    expect(sleepCue?.isClosing).toBe(false);

    const guardCue = getActiveCafeNightCue(room, 8_000);
    expect(guardCue?.slot.id).toBe('GUARD');
    expect(guardCue?.isClosing).toBe(false);

    const guardClosing = getActiveCafeNightCue(room, 24_000);
    expect(guardClosing?.slot.id).toBe('GUARD');
    expect(guardClosing?.isClosing).toBe(true);

    const wolfCue = getActiveCafeNightCue(room, 30_000);
    expect(wolfCue?.slot.id).toBe('WOLF');

    const seerCue = getActiveCafeNightCue(room, 58_000);
    expect(seerCue?.slot.id).toBe('SEER');

    const discordCue = getActiveCafeNightCue(
      { ...room, hostSettings: { ...room.hostSettings, experienceMode: 'DISCORD' } },
      30_000,
    );
    expect(discordCue).toBeNull();
  });

  it('updates dynamic rules guide night description for Cafe voice mode', () => {
    const roles = computePresetRoles('STANDARD', 7);
    const cafeSettings = { ...createDefaultHostSettings(7), experienceMode: 'CAFE' as const };
    const guide = buildDynamicRulesGuide(7, roles, cafeSettings, 'STANDARD');

    expect(guide.nightSteps[0]).toContain('gọi loa lần lượt');
    expect(guide.nightSteps[0]).toContain('Bảo Vệ → Ma Sói → Tiên Tri');
  });

  it('assigns pre-recorded Vietnamese clip IDs including double-kill cue', () => {
    const roles = computePresetRoles('STANDARD', 7);
    const normalSchedule = getCafeNight1Schedule(roles, 1);
    expect(normalSchedule.map((s) => s.wakeClipId)).toEqual([
      'night_fall',
      'guard_wake',
      'wolf_wake',
      'seer_wake',
    ]);
    expect(normalSchedule.find((s) => s.id === 'WOLF')?.sleepClipId).toBe('wolf_sleep');

    const rageCue = getActiveCafeNightCue(
      {
        phase: 'NIGHT_1',
        round: 2,
        roleCounts: roles,
        hostSettings: { ...createDefaultHostSettings(7), experienceMode: 'CAFE' },
        phaseStartedAt: 1_000,
        doubleKillActiveThisNight: true,
      },
      30_000,
    );
    expect(rageCue?.slot.id).toBe('WOLF');
    expect(rageCue?.slot.wakeClipId).toBe('wolf_wake_double');
  });
});
