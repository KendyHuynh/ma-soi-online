import { describe, expect, it } from 'vitest';
import {
  advanceRoomPhase,
  areAllRequiredActionsSubmitted,
  assignRolesAndStart,
  createInitialRoom,
  extendRoomPhaseTime,
  fillRoomWithBots,
  getSeerInspectionResult,
  resolveDayVote,
  resolveNight1,
  resolveNight2,
  resolveTrialVote,
} from '../engine';
import {
  canEnableWolfCubForPreset,
  computeHiddenPoolBreakdown,
  computePresetRoles,
  createDefaultHostSettings,
  emptyRoleCounts,
  suggestEnableWolfCub,
  suggestHiddenPoolExtraRoles,
  validateRoleConfig,
} from '../roles';
import {
  buildDynamicRulesGuide,
  formatRulesSummaryForChat,
} from '../rulesGuide';
import type { PlayerState, RoleId, RoomDoc } from '../types';

function makeRoom(
  roles: Array<{ uid: string; name: string; role: RoleId }>,
  settingsPatch: Partial<RoomDoc['hostSettings']> = {},
): RoomDoc {
  const counts = emptyRoleCounts();
  const players: Record<string, PlayerState> = {};
  roles.forEach((r, idx) => {
    counts[r.role] += 1;
    players[r.uid] = {
      uid: r.uid,
      name: r.name,
      isBot: false,
      joinedAt: 1000 + idx,
      alive: true,
      role: r.role,
      wasBitten: false,
      bittenOnRound: null,
      deathRound: null,
      deathCause: null,
    };
  });

  const base = createInitialRoom({
    roomCode: 'ADV99',
    hostUid: roles[0].uid,
    hostName: roles[0].name,
    targetPlayerCount: roles.length,
    preset: 'CUSTOM',
    hostSettings: settingsPatch,
  });

  return {
    ...base,
    roleCounts: counts,
    players,
    witchState: {
      hasSave: counts.WITCH > 0,
      hasPoison: counts.WITCH > 0,
    },
    phase: 'NIGHT_1',
    round: 1,
  };
}

describe('9.1 Wolf Cub (WOLF_CUB) & Rage Night', () => {
  it('enforces suggestion, lock rules, and preset replacement', () => {
    expect(suggestEnableWolfCub(8)).toBe(false);
    expect(suggestEnableWolfCub(9)).toBe(true);

    // 5-6 players have only 1 base wolf -> locked
    expect(canEnableWolfCubForPreset('STANDARD', 5)).toBe(false);
    expect(canEnableWolfCubForPreset('STANDARD', 6)).toBe(false);
    // CURSED at 7p has only 1 regular wolf (+1 Cursed Wolf) -> locked
    expect(canEnableWolfCubForPreset('CURSED', 7)).toBe(false);
    // STANDARD at 7p has 2 regular wolves -> unlocked
    expect(canEnableWolfCubForPreset('STANDARD', 7)).toBe(true);

    const std7 = computePresetRoles('STANDARD', 7, { enableWolfCub: true });
    expect(std7.WOLF).toBe(1);
    expect(std7.WOLF_CUB).toBe(1);
    const val7 = validateRoleConfig(std7, 7, 'STANDARD', { enableWolfCub: true });
    expect(val7.valid).toBe(true);
    expect(val7.warnings.some((w) => w.includes('Sói Con'))).toBe(true);

    // Custom validation counts WOLF + WOLF_CUB < n/2
    const badCustom = emptyRoleCounts();
    badCustom.WOLF = 2;
    badCustom.WOLF_CUB = 1;
    badCustom.VILLAGER = 3; // 3/6 = 50% -> invalid
    expect(validateRoleConfig(badCustom, 6, 'CUSTOM').valid).toBe(false);
  });

  it('Seer sees WOLF_CUB as WOLF', () => {
    expect(getSeerInspectionResult({ role: 'WOLF_CUB', wasBitten: false })).toBe('WOLF');
  });

  it('triggers double-kill on NEXT night (not retroactively) when Witch poisons Wolf Cub', () => {
    let room = makeRoom([
      { uid: 'w', name: 'Sói thường', role: 'WOLF' },
      { uid: 'wc', name: 'Bình', role: 'WOLF_CUB' },
      { uid: 'wi', name: 'Phù Thủy', role: 'WITCH' },
      { uid: 'v1', name: 'Dân 1', role: 'VILLAGER' },
      { uid: 'v2', name: 'Dân 2', role: 'VILLAGER' },
      { uid: 'v3', name: 'Dân 3', role: 'VILLAGER' },
      { uid: 'v4', name: 'Dân 4', role: 'VILLAGER' },
    ]);

    room.nightActions.step1 = { w: { targets: ['v1'] }, wc: { targets: ['v1'] } };
    room = resolveNight1(room, 1000);
    room.nightActions.step2 = { wi: { type: 'POISON', targetUid: 'wc' } };
    room = resolveNight2(room, 2000);

    // Dead Wolf Cub flags next night, NOT this night
    expect(room.players.wc.alive).toBe(false);
    expect(room.wolfDoubleKillNextNight).toBe(true);
    expect(room.doubleKillActiveThisNight).toBe(false);
    expect(room.history.some((h) => h.text.includes('Sói Con'))).toBe(false);

    // Skip discussion & day vote -> advance into Night 2
    room.phase = 'DAY_VOTE';
    room.dayVotes = { v2: 'SKIP' };
    room = resolveDayVote(room, 3000);
    expect(room.phase).toBe('NIGHT_1');
    expect(room.round).toBe(2);
    expect(room.doubleKillActiveThisNight).toBe(true);
    expect(room.wolfDoubleKillNextNight).toBe(false);
  });

  it('resolves Rage Night 2 targets independently with Guard, Cursed Wolf, and Witch saving 1 of 2, then resets', () => {
    let room = makeRoom([
      { uid: 'w', name: 'Sói thường', role: 'WOLF' },
      { uid: 'c', name: 'Bán Sói', role: 'CURSED_WOLF' },
      { uid: 'g', name: 'Bảo Vệ', role: 'GUARD' },
      { uid: 'wi', name: 'Phù Thủy', role: 'WITCH' },
      { uid: 'v1', name: 'Dân 1', role: 'VILLAGER' },
      { uid: 'v2', name: 'Dân 2', role: 'VILLAGER' },
      { uid: 'v3', name: 'Dân 3', role: 'VILLAGER' },
    ]);
    room.doubleKillActiveThisNight = true;
    room.nightActions.step1 = {
      w: { targets: ['c', 'v1'] },
      g: { targets: ['v2'] },
    };

    room = resolveNight1(room, 1000);
    expect(room.phase).toBe('NIGHT_2');
    expect(room.nightActions.wolfResolvedTargets.sort()).toEqual(['c', 'v1']);

    // Witch saves ONLY v1 -> c is still bitten and transforms independently!
    room.nightActions.step2 = { wi: { type: 'SAVE', targetUid: 'v1' } };
    room = resolveNight2(room, 2000);

    expect(room.players.v1.alive).toBe(true);
    expect(room.players.c.alive).toBe(true);
    expect(room.players.c.wasBitten).toBe(true);
    expect(room.doubleKillActiveThisNight).toBe(false);
    expect(room.wolfDoubleKillNextNight).toBe(false);
  });
});

describe('9.2 Two-round Voting & 30s Defense Phase', () => {
  it('goes straight to night on tie or SKIP in round 1 nomination', () => {
    let room = makeRoom(
      [
        { uid: 'w', name: 'Sói', role: 'WOLF' },
        { uid: 'v1', name: 'Dân 1', role: 'VILLAGER' },
        { uid: 'v2', name: 'Dân 2', role: 'VILLAGER' },
        { uid: 'v3', name: 'Dân 3', role: 'VILLAGER' },
        { uid: 'v4', name: 'Dân 4', role: 'VILLAGER' },
      ],
      { enableDefensePhase: true },
    );
    room.phase = 'DAY_VOTE';
    room.dayVotes = { v1: 'w', v2: 'v1' };
    room = resolveDayVote(room, 1000);
    expect(room.phase).toBe('NIGHT_1');
    expect(room.accusedUid).toBeNull();
  });

  it('nominates -> DEFENSE (30s) -> TRIAL_VOTE -> spares on tie, lynches when GUILTY > INNOCENT', () => {
    let room = makeRoom(
      [
        { uid: 'w', name: 'Sói', role: 'WOLF' },
        { uid: 'wc', name: 'Sói Con', role: 'WOLF_CUB' },
        { uid: 'v1', name: 'Dân 1', role: 'VILLAGER' },
        { uid: 'v2', name: 'Dân 2', role: 'VILLAGER' },
        { uid: 'v3', name: 'Dân 3', role: 'VILLAGER' },
        { uid: 'v4', name: 'Dân 4', role: 'VILLAGER' },
      ],
      { enableDefensePhase: true, lastWordsSeconds: 0 },
    );
    room.phase = 'DAY_VOTE';
    room.dayVotes = { v1: 'wc', v2: 'wc', v3: 'w' };
    room = resolveDayVote(room, 1000);
    expect(room.phase).toBe('DEFENSE');
    expect(room.accusedUid).toBe('wc');
    expect(room.phaseEndTime - room.phaseStartedAt).toBe(30_000);

    // Advance from DEFENSE to TRIAL_VOTE
    room = advanceRoomPhase(room, 5000);
    expect(room.phase).toBe('TRIAL_VOTE');

    // Tie -> spared! (Accused wc cannot vote)
    const tied = resolveTrialVote(
      {
        ...room,
        trialVotes: { v1: 'GUILTY', v2: 'INNOCENT', wc: 'INNOCENT' },
      },
      6000,
    );
    expect(tied.phase).toBe('NIGHT_1');
    expect(tied.players.wc.alive).toBe(true);

    // GUILTY > INNOCENT -> lynched -> immediately enters Night 1 with Rage Night active
    const lynched = resolveTrialVote(
      {
        ...room,
        trialVotes: { v1: 'GUILTY', v2: 'GUILTY', v3: 'INNOCENT' },
      },
      6000,
    );
    expect(lynched.players.wc.alive).toBe(false);
    expect(lynched.phase).toBe('NIGHT_1');
    expect(lynched.doubleKillActiveThisNight).toBe(true);
    expect(lynched.wolfDoubleKillNextNight).toBe(false);
  });
});

describe('9.3 Hidden Role Pool & Dynamic Rules Guide', () => {
  it('locks wolves and 1 Seer, deals targetPlayerCount cards, and keeps extra roles hidden', () => {
    let room = createInitialRoom({
      roomCode: 'POOL1',
      hostUid: 'h',
      hostName: 'Host',
      targetPlayerCount: 7,
      preset: 'STANDARD',
      hostSettings: {
        enableHiddenPool: true,
        hiddenPoolExtraCount: 2,
        hiddenPoolExtraRoles: suggestHiddenPoolExtraRoles('STANDARD', 2), // ['VILLAGER', 'WITCH']
      },
    });
    room = fillRoomWithBots(room, 1000);
    const breakdown = computeHiddenPoolBreakdown(room.roleCounts, room.hostSettings);
    expect(breakdown.lockedCounts.WOLF).toBe(2);
    expect(breakdown.lockedCounts.SEER).toBe(1);
    expect(breakdown.flexPoolRoles.length).toBe(6); // 4 remaining + 2 extras

    const started = assignRolesAndStart(room, 2000);
    expect(started.hiddenUnusedRoles).toHaveLength(2);
    const dealtRoles = Object.values(started.players).map((p) => p.role);
    expect(dealtRoles.filter((r) => r === 'WOLF')).toHaveLength(2);
    expect(dealtRoles.filter((r) => r === 'SEER')).toHaveLength(1);

    // Anti-leak: even if Witch is hidden outside the match, NIGHT_2 still triggers
    const forcedHiddenWitch = {
      ...started,
      phase: 'NIGHT_1' as const,
      hiddenUnusedRoles: ['WITCH', 'VILLAGER'] as RoleId[],
    };
    const afterNight1 = resolveNight1(forcedHiddenWitch, 3000);
    expect(afterNight1.phase).toBe('NIGHT_2');
  });

  it('syncs rulesGuide with locked roles, (?) hidden pool, Wolf Cub, and 2-round Defense', () => {
    const roles = computePresetRoles('STANDARD', 10, { enableWolfCub: true });
    const settings = {
      ...createDefaultHostSettings(10),
      enableWolfCub: true,
      enableDefensePhase: true,
      enableHiddenPool: true,
      hiddenPoolExtraCount: 1 as const,
      hiddenPoolExtraRoles: ['WITCH'] as RoleId[],
    };

    const guide = buildDynamicRulesGuide(10, roles, settings, 'STANDARD');
    expect(guide.hiddenPool).not.toBeNull();
    expect(guide.hiddenPool?.flexPoolRoles.every((r) => r.count === null && r.countLabel === '?')).toBe(true);
    expect(guide.nightSteps.some((s) => s.includes('Sói Con'))).toBe(true);
    expect(guide.dayAndSpecialNotes.some((n) => n.includes('Biện hộ 30s'))).toBe(true);
    expect(guide.dayAndSpecialNotes.some((n) => n.includes('Bể Role ẩn'))).toBe(true);

    const chatText = formatRulesSummaryForChat(guide);
    expect(chatText).toContain('Vai chắc chắn có mặt:');
    expect(chatText).toContain('Bể vai có thể xuất hiện (+1 lá ẩn):');
    expect(chatText).toContain('? Phù Thủy');
    expect(chatText).toContain('Sói Con');
  });

  it('extends phase time without changing phaseStartedAt and guards solo bot DAY_VOTE auto-skip', () => {
    let room = createInitialRoom({
      roomCode: 'TIME1',
      hostUid: 'h',
      hostName: 'Host',
      targetPlayerCount: 7,
      preset: 'STANDARD',
    });
    room = fillRoomWithBots(room, 1000);
    room = assignRolesAndStart(room, 2000);
    room = advanceRoomPhase(room, 3000); // NIGHT_1

    const extended = extendRoomPhaseTime(room, 30_000, 4000);
    expect(extended.phaseStartedAt).toBe(room.phaseStartedAt);
    expect(extended.phaseEndTime).toBe(room.phaseEndTime + 30_000);
    expect(extended.stateVersion).toBe(room.stateVersion + 1);

    // Solo human with bots: locking in DAY_VOTE must not auto-skip instantly
    const voteRoom: RoomDoc = {
      ...extended,
      phase: 'DAY_VOTE',
      dayVotes: { h: 'SKIP' },
    };
    expect(areAllRequiredActionsSubmitted(voteRoom)).toBe(false);
  });
});
