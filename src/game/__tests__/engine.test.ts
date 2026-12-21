import { describe, expect, it } from 'vitest';
import {
  advanceRoomPhase,
  checkWinCondition,
  createInitialRoom,
  fillRoomWithBots,
  getSeerInspectionResult,
  resetRoomForNewGame,
  resolveDayVote,
  resolveHunterShot,
  resolveNight1,
  resolveNight2,
} from '../engine';
import {
  computePresetRoles,
  emptyRoleCounts,
  sumRoleCounts,
  validateRoleConfig,
  wolfTotal,
} from '../roles';
import type { PlayerState, RoleId, RoomDoc } from '../types';

function makeCustomRoom(roles: Array<{ uid: string; name: string; role: RoleId }>): RoomDoc {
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
    roomCode: 'ABCDE',
    hostUid: roles[0].uid,
    hostName: roles[0].name,
    targetPlayerCount: roles.length,
    preset: 'CUSTOM',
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

describe('Role formulas and validation', () => {
  it('computes wolfTotal accurately for 5..20 players', () => {
    expect(wolfTotal(5)).toBe(1);
    expect(wolfTotal(6)).toBe(1);
    expect(wolfTotal(7)).toBe(2);
    expect(wolfTotal(9)).toBe(2);
    expect(wolfTotal(10)).toBe(3);
    expect(wolfTotal(13)).toBe(3);
    expect(wolfTotal(14)).toBe(4);
    expect(wolfTotal(17)).toBe(4);
    expect(wolfTotal(18)).toBe(5);
    expect(wolfTotal(20)).toBe(5);
  });

  it('builds STANDARD preset accurately at key player counts', () => {
    const r7 = computePresetRoles('STANDARD', 7);
    expect(r7).toMatchObject({ WOLF: 2, SEER: 1, GUARD: 1, HUNTER: 1, WITCH: 0, VILLAGER: 2 });
    expect(sumRoleCounts(r7)).toBe(7);

    const r5 = computePresetRoles('STANDARD', 5);
    expect(r5).toMatchObject({ WOLF: 1, SEER: 1, GUARD: 1, HUNTER: 0, WITCH: 0, VILLAGER: 2 });

    const r12 = computePresetRoles('STANDARD', 12);
    expect(r12).toMatchObject({ WOLF: 3, SEER: 1, GUARD: 1, HUNTER: 1, WITCH: 1, VILLAGER: 5 });
    expect(sumRoleCounts(r12)).toBe(12);
  });

  it('builds CURSED preset without Witch and warns at 5-6 players', () => {
    const r5 = computePresetRoles('CURSED', 5);
    expect(r5.WOLF).toBe(1);
    expect(r5.CURSED_WOLF).toBe(1);
    expect(r5.WITCH).toBe(0);
    const v5 = validateRoleConfig(r5, 5, 'CURSED');
    expect(v5.valid).toBe(true);
    expect(v5.warnings.length).toBeGreaterThan(0);

    const r7 = computePresetRoles('CURSED', 7);
    expect(r7).toMatchObject({
      WOLF: 1,
      CURSED_WOLF: 1,
      SEER: 1,
      GUARD: 1,
      HUNTER: 1,
      WITCH: 0,
      VILLAGER: 2,
    });
  });

  it('builds CHAOS preset accurately at 7, 9, and 10 players', () => {
    const r7 = computePresetRoles('CHAOS', 7);
    expect(r7).toMatchObject({
      WOLF: 2,
      SEER: 1,
      WITCH: 1,
      TANNER: 1,
      GUARD: 0,
      HUNTER: 0,
      VILLAGER: 2,
    });
    expect(computePresetRoles('CHAOS', 9).GUARD).toBe(1);
    expect(computePresetRoles('CHAOS', 9).HUNTER).toBe(0);
    expect(computePresetRoles('CHAOS', 10).HUNTER).toBe(1);
  });

  it('rejects invalid Custom builder configurations', () => {
    const bad = emptyRoleCounts();
    bad.VILLAGER = 7;
    expect(validateRoleConfig(bad, 7, 'CUSTOM').valid).toBe(false);

    const tooManyWolves = emptyRoleCounts();
    tooManyWolves.WOLF = 3;
    tooManyWolves.VILLAGER = 3;
    expect(validateRoleConfig(tooManyWolves, 6, 'CUSTOM').valid).toBe(false);

    const wrongSum = emptyRoleCounts();
    wrongSum.WOLF = 1;
    wrongSum.VILLAGER = 4;
    expect(validateRoleConfig(wrongSum, 7, 'CUSTOM').valid).toBe(false);
  });
});

describe('Night resolution & special role mechanics', () => {
  it('transforms Cursed Wolf when bitten without Guard save and updates Seer result', () => {
    let room = makeCustomRoom([
      { uid: 'w', name: 'Sói', role: 'WOLF' },
      { uid: 'c', name: 'Bán', role: 'CURSED_WOLF' },
      { uid: 's', name: 'Tiên Tri', role: 'SEER' },
      { uid: 'g', name: 'Bảo Vệ', role: 'GUARD' },
      { uid: 'v1', name: 'Dân 1', role: 'VILLAGER' },
      { uid: 'v2', name: 'Dân 2', role: 'VILLAGER' },
    ]);

    // Before bite, Seer sees Cursed Wolf as VILLAGER
    expect(getSeerInspectionResult(room.players.c)).toBe('VILLAGER');

    room.nightActions.step1 = { w: 'c', g: 'v1' };
    room = resolveNight1(room, 5000);

    // No Witch => straight to morning, Cursed Wolf survives and transforms
    expect(room.players.c.alive).toBe(true);
    expect(room.players.c.wasBitten).toBe(true);
    expect(room.lastMorningSummary?.deadUids).toEqual([]);
    expect(room.lastMorningSummary?.cursedBittenUid).toBe('c');

    // After bite, Seer sees Cursed Wolf as WOLF
    expect(getSeerInspectionResult(room.players.c)).toBe('WOLF');
  });

  it('prevents Cursed Wolf transformation when saved by Guard', () => {
    let room = makeCustomRoom([
      { uid: 'w', name: 'Sói', role: 'WOLF' },
      { uid: 'c', name: 'Bán', role: 'CURSED_WOLF' },
      { uid: 'g', name: 'Bảo Vệ', role: 'GUARD' },
      { uid: 'v1', name: 'Dân 1', role: 'VILLAGER' },
      { uid: 'v2', name: 'Dân 2', role: 'VILLAGER' },
    ]);

    room.nightActions.step1 = { w: 'c', g: 'c' };
    room = resolveNight1(room, 5000);

    expect(room.players.c.alive).toBe(true);
    expect(room.players.c.wasBitten).toBe(false);
    expect(room.lastMorningSummary?.cursedBittenUid).toBeNull();
  });

  it('blocks Guard from protecting the same target two consecutive nights', () => {
    let room = makeCustomRoom([
      { uid: 'w', name: 'Sói', role: 'WOLF' },
      { uid: 'g', name: 'Bảo Vệ', role: 'GUARD' },
      { uid: 'v1', name: 'Dân 1', role: 'VILLAGER' },
      { uid: 'v2', name: 'Dân 2', role: 'VILLAGER' },
      { uid: 'v3', name: 'Dân 3', role: 'VILLAGER' },
    ]);

    room.lastGuardTargetUid = 'v1';
    room.nightActions.step1 = { w: 'v1', g: 'v1' };
    room = resolveNight1(room, 5000);

    expect(room.players.v1.alive).toBe(false);
    expect(room.players.v1.deathCause).toBe('WOLF_BITE');
  });

  it('Witch poison bypasses Guard and Witch cannot self-save on Night 1 by default', () => {
    let room = makeCustomRoom([
      { uid: 'w', name: 'Sói', role: 'WOLF' },
      { uid: 'wi', name: 'Phù Thủy', role: 'WITCH' },
      { uid: 'g', name: 'Bảo Vệ', role: 'GUARD' },
      { uid: 'v1', name: 'Dân 1', role: 'VILLAGER' },
      { uid: 'v2', name: 'Dân 2', role: 'VILLAGER' },
    ]);

    room.hostSettings.witchCanSelfSaveNight1 = false;
    room.nightActions.step1 = { w: 'wi', g: 'v1' };
    room = resolveNight1(room, 5000);
    expect(room.phase).toBe('NIGHT_2');

    // Attempt forbidden self-save on Night 1 -> ignored, Witch dies
    room.nightActions.step2 = { wi: { type: 'SAVE', targetUid: 'wi' } };
    const afterSelfSave = resolveNight2(room, 6000);
    expect(afterSelfSave.players.wi.alive).toBe(false);

    // Poison bypasses Guard protection
    room.nightActions.step2 = { wi: { type: 'POISON', targetUid: 'v1' } };
    const afterPoison = resolveNight2(room, 6000);
    expect(afterPoison.players.v1.alive).toBe(false);
    expect(afterPoison.players.v1.deathCause).toBe('WITCH_POISON');
  });

  it('keeps NIGHT_2 anti-leak timer even when Witch is already dead but has potions left', () => {
    let room = makeCustomRoom([
      { uid: 'w', name: 'Sói', role: 'WOLF' },
      { uid: 'wi', name: 'Phù Thủy', role: 'WITCH' },
      { uid: 'v1', name: 'Dân 1', role: 'VILLAGER' },
      { uid: 'v2', name: 'Dân 2', role: 'VILLAGER' },
      { uid: 'v3', name: 'Dân 3', role: 'VILLAGER' },
    ]);

    room.players.wi.alive = false;
    room.witchState = { hasSave: true, hasPoison: true };
    room.nightActions.step1 = { w: 'v1' };
    room = resolveNight1(room, 5000);

    expect(room.phase).toBe('NIGHT_2');
  });

  it('triggers Hunter shot before checking win condition when Hunter dies at night alongside another villager', () => {
    let room = makeCustomRoom([
      { uid: 'w', name: 'Sói', role: 'WOLF' },
      { uid: 'h', name: 'Thợ Săn', role: 'HUNTER' },
      { uid: 'wi', name: 'Phù Thủy', role: 'WITCH' },
      { uid: 'v1', name: 'Dân 1', role: 'VILLAGER' },
      { uid: 'v2', name: 'Dân 2', role: 'VILLAGER' },
    ]);

    room.nightActions.step1 = { w: 'h' };
    room = resolveNight1(room, 5000);
    room.nightActions.step2 = { wi: { type: 'POISON', targetUid: 'v1' } };
    room = resolveNight2(room, 6000);

    expect(room.phase).toBe('HUNTER_SHOT');
    expect(room.hunterShot.activeHunterUid).toBe('h');

    // Hunter shoots the last Wolf -> Villagers win!
    room.hunterShot.targetUid = 'w';
    room = resolveHunterShot(room, 7000);
    expect(room.players.w.alive).toBe(false);
    expect(room.phase).toBe('GAME_OVER');
    expect(room.winner).toBe('VILLAGERS');
  });
});

describe('Day vote, Tanner, Tie, and Win conditions', () => {
  it('Tanner wins immediately when lynched during the day, NOT when killed at night', () => {
    let nightRoom = makeCustomRoom([
      { uid: 'w', name: 'Sói', role: 'WOLF' },
      { uid: 't', name: 'Thằng Ngố', role: 'TANNER' },
      { uid: 'v1', name: 'Dân 1', role: 'VILLAGER' },
      { uid: 'v2', name: 'Dân 2', role: 'VILLAGER' },
      { uid: 'v3', name: 'Dân 3', role: 'VILLAGER' },
    ]);
    nightRoom.nightActions.step1 = { w: 't' };
    nightRoom = resolveNight1(nightRoom, 5000);
    expect(nightRoom.players.t.alive).toBe(false);
    expect(nightRoom.winner).toBeNull();

    let dayRoom = makeCustomRoom([
      { uid: 'w', name: 'Sói', role: 'WOLF' },
      { uid: 't', name: 'Thằng Ngố', role: 'TANNER' },
      { uid: 'v1', name: 'Dân 1', role: 'VILLAGER' },
      { uid: 'v2', name: 'Dân 2', role: 'VILLAGER' },
      { uid: 'v3', name: 'Dân 3', role: 'VILLAGER' },
    ]);
    dayRoom.phase = 'DAY_VOTE';
    dayRoom.dayVotes = { v1: 't', v2: 't', v3: 'w' };
    dayRoom = resolveDayVote(dayRoom, 8000);
    expect(dayRoom.phase).toBe('GAME_OVER');
    expect(dayRoom.winner).toBe('TANNER');
  });

  it('tie vote results in no lynch and advances to next night', () => {
    let room = makeCustomRoom([
      { uid: 'w', name: 'Sói', role: 'WOLF' },
      { uid: 'v1', name: 'Dân 1', role: 'VILLAGER' },
      { uid: 'v2', name: 'Dân 2', role: 'VILLAGER' },
      { uid: 'v3', name: 'Dân 3', role: 'VILLAGER' },
      { uid: 'v4', name: 'Dân 4', role: 'VILLAGER' },
    ]);
    room.phase = 'DAY_VOTE';
    room.dayVotes = { v1: 'w', v2: 'w', v3: 'v1', v4: 'v1' };
    room = resolveDayVote(room, 8000);
    expect(room.phase).toBe('NIGHT_1');
    expect(room.round).toBe(2);
    expect(room.players.w.alive).toBe(true);
    expect(room.players.v1.alive).toBe(true);
  });

  it('checks wolf parity counting unbitten Cursed Wolf and Tanner as non-wolves', () => {
    const room = makeCustomRoom([
      { uid: 'w', name: 'Sói', role: 'WOLF' },
      { uid: 'c', name: 'Bán', role: 'CURSED_WOLF' },
      { uid: 't', name: 'Ngố', role: 'TANNER' },
    ]);
    // 1 Wolf vs 2 others => game continues
    expect(checkWinCondition(room.players).winner).toBeNull();

    // If Cursed Wolf gets bitten => 2 Wolves vs 1 Tanner => Wolves win
    room.players.c.wasBitten = true;
    expect(checkWinCondition(room.players).winner).toBe('WOLVES');
  });

  it('fills 20 bots and resets cleanly for a new game reusing the same room', () => {
    let room = createInitialRoom({
      roomCode: 'XYZ12',
      hostUid: 'host',
      hostName: 'Chủ Phòng',
      targetPlayerCount: 20,
      preset: 'STANDARD',
    });
    room = fillRoomWithBots(room, 1000);
    expect(Object.keys(room.players)).toHaveLength(20);

    room = advanceRoomPhase({ ...room, phase: 'ROLE_REVEAL' }, 2000);
    expect(room.phase).toBe('NIGHT_1');

    room = resetRoomForNewGame(room, 3000);
    expect(room.roomCode).toBe('XYZ12');
    expect(room.phase).toBe('LOBBY');
    expect(room.history).toEqual([]);
    expect(Object.keys(room.players)).toHaveLength(20);
  });
});
