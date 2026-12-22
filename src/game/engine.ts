import {
  CAFE_NIGHT_2_DURATION_MS,
  getCafeNight1DurationMs,
} from './cafeSchedule';
import {
  MAX_HISTORY_ENTRIES,
  computeHiddenPoolBreakdown,
  computePresetRoles,
  couldRoleAppearInMatch,
  createDefaultHostSettings,
  wolfTotal,
} from './roles';
import type {
  DeathCause,
  GamePhase,
  HistoryEntry,
  HostSettings,
  PlayerState,
  PresetId,
  RoleCounts,
  RoleId,
  RoomDoc,
  WinnerFaction,
} from './types';

export const PHASE_DURATION_MS = {
  ROLE_REVEAL: 30_000,
  NIGHT_1: 55_000,
  NIGHT_2: 35_000,
  HUNTER_SHOT: 20_000,
  DAY_VOTE: 60_000,
  DEFENSE: 30_000,
  TRIAL_VOTE: 30_000,
} as const;

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 5; i += 1) {
    const idx = Math.floor(rng() * ROOM_CODE_CHARS.length);
    code += ROOM_CODE_CHARS[idx];
  }
  return code;
}

export function isValidRoomCode(code: string): boolean {
  return /^[A-Z0-9]{5}$/.test(code);
}

export function normalizePlayerName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function isWolfTeam(player: Pick<PlayerState, 'role' | 'wasBitten'>): boolean {
  return (
    player.role === 'WOLF' ||
    player.role === 'WOLF_CUB' ||
    (player.role === 'CURSED_WOLF' && player.wasBitten)
  );
}

export function getSeerInspectionResult(
  target: Pick<PlayerState, 'role' | 'wasBitten'>,
): 'WOLF' | 'VILLAGER' {
  return isWolfTeam(target) ? 'WOLF' : 'VILLAGER';
}

export function checkWinCondition(
  players: Record<string, PlayerState>,
): { winner: WinnerFaction; reason: string | null } {
  const alive = Object.values(players).filter((p) => p.alive);
  let aliveWolves = 0;
  let aliveOthers = 0;

  for (const p of alive) {
    if (isWolfTeam(p)) {
      aliveWolves += 1;
    } else {
      // Unbitten Cursed Wolf and Tanner count as non-wolves for parity
      aliveOthers += 1;
    }
  }

  if (aliveWolves === 0) {
    return {
      winner: 'VILLAGERS',
      reason: 'Toàn bộ Ma Sói (kể cả Sói Con và Bán Sói đã hóa Sói) đã bị loại. Phe Dân chiến thắng!',
    };
  }

  if (aliveWolves >= aliveOthers) {
    return {
      winner: 'WOLVES',
      reason: `Số Sói còn sống (${aliveWolves}) đã bằng hoặc áp đảo số người phe khác (${aliveOthers}). Phe Sói chiến thắng!`,
    };
  }

  return { winner: null, reason: null };
}

export function createInitialRoom(params: {
  roomCode: string;
  hostUid: string;
  hostName: string;
  now?: number;
  targetPlayerCount?: number;
  preset?: PresetId;
  hostSettings?: Partial<HostSettings>;
}): RoomDoc {
  const now = params.now ?? Date.now();
  const targetPlayerCount = params.targetPlayerCount ?? 7;
  const preset: PresetId = params.preset ?? 'STANDARD';
  const hostSettings: HostSettings = {
    ...createDefaultHostSettings(targetPlayerCount),
    ...params.hostSettings,
  };
  const roleCounts: RoleCounts =
    preset === 'CUSTOM'
      ? computePresetRoles('STANDARD', targetPlayerCount, {
          enableWolfCub: hostSettings.enableWolfCub,
        })
      : computePresetRoles(preset, targetPlayerCount, {
          enableWolfCub: hostSettings.enableWolfCub,
        });

  const hostPlayer: PlayerState = {
    uid: params.hostUid,
    name: normalizePlayerName(params.hostName),
    isBot: false,
    joinedAt: now,
    alive: true,
    role: null,
    wasBitten: false,
    bittenOnRound: null,
    deathRound: null,
    deathCause: null,
  };

  const hasPotentialWitch = couldRoleAppearInMatch(roleCounts, hostSettings, 'WITCH');

  return {
    roomCode: params.roomCode.toUpperCase(),
    hostUid: params.hostUid,
    createdAt: now,
    stateVersion: 1,

    targetPlayerCount,
    preset,
    roleCounts,
    hostSettings,

    phase: 'LOBBY',
    round: 1,
    phaseStartedAt: now,
    phaseEndTime: 0,

    players: { [params.hostUid]: hostPlayer },
    roleAck: {},

    nightActions: {
      step1: {},
      step2: {},
      wolfResolvedTargets: [],
      seerResults: {},
    },
    witchState: {
      hasSave: hasPotentialWitch,
      hasPoison: hasPotentialWitch,
    },
    lastGuardTargetUid: null,
    hunterShot: {
      activeHunterUid: null,
      pendingHunters: [],
      targetUid: null,
      returnContext: null,
    },

    wolfDoubleKillNextNight: false,
    doubleKillActiveThisNight: false,

    lastMorningSummary: null,
    lastWordsUids: [],
    lastWordsNextContext: null,
    lastLynchedUid: null,

    dayVotes: {},
    readyToVote: {},

    accusedUid: null,
    trialVotes: {},

    hiddenUnusedRoles: [],

    winner: null,
    winReason: null,

    history: [],
  };
}

function appendHistory(
  room: RoomDoc,
  phase: HistoryEntry['phase'],
  text: string,
  now: number,
): RoomDoc {
  const entry: HistoryEntry = {
    id: `${room.stateVersion}-${room.round}-${room.history.length}-${now}`,
    round: room.round,
    phase,
    text,
    timestamp: now,
  };
  const nextHistory = [...room.history, entry].slice(-MAX_HISTORY_ENTRIES);
  return { ...room, history: nextHistory };
}

function cloneRoom(room: RoomDoc): RoomDoc {
  return structuredClone(room);
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickRandom<T>(items: T[], rng: () => number): T | null {
  if (items.length === 0) return null;
  const idx = Math.floor(rng() * items.length);
  return items[idx];
}

function countByTarget(votes: Record<string, string>, validTargets?: Set<string>): Record<string, number> {
  const tally: Record<string, number> = {};
  for (const target of Object.values(votes)) {
    if (!target) continue;
    if (validTargets && !validTargets.has(target)) continue;
    tally[target] = (tally[target] ?? 0) + 1;
  }
  return tally;
}

function getTopTargets(tally: Record<string, number>): { targets: string[]; maxVotes: number } {
  let maxVotes = 0;
  for (const count of Object.values(tally)) {
    if (count > maxVotes) maxVotes = count;
  }
  if (maxVotes === 0) return { targets: [], maxVotes: 0 };
  const targets = Object.entries(tally)
    .filter(([, count]) => count === maxVotes)
    .map(([target]) => target);
  return { targets, maxVotes };
}

function setPhase(room: RoomDoc, phase: GamePhase, now: number, durationMs: number): void {
  room.phase = phase;
  room.phaseStartedAt = now;
  room.phaseEndTime = durationMs > 0 ? now + durationMs : 0;
  room.stateVersion += 1;
}

/**
 * Kills a player. Never reveals WOLF_CUB publicly, but flags next night as Rage Night
 * regardless of cause (lynch, witch poison, hunter shot).
 */
function killPlayer(room: RoomDoc, uid: string, cause: DeathCause): boolean {
  const player = room.players[uid];
  if (!player || !player.alive) return false;
  player.alive = false;
  player.deathRound = room.round;
  player.deathCause = cause;
  if (player.role === 'WOLF_CUB') {
    room.wolfDoubleKillNextNight = true;
  }
  return true;
}

function getPlayerName(room: RoomDoc, uid: string): string {
  return room.players[uid]?.name ?? 'Người chơi';
}

export function getSortedPlayers(players: Record<string, PlayerState>): PlayerState[] {
  return Object.values(players).sort((a, b) => {
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (a.joinedAt !== b.joinedAt) return a.joinedAt - b.joinedAt;
    return a.name.localeCompare(b.name, 'vi');
  });
}

export function getAlivePlayers(room: RoomDoc): PlayerState[] {
  return Object.values(room.players).filter((p) => p.alive);
}

export function getWolves(room: RoomDoc, aliveOnly = true): PlayerState[] {
  return Object.values(room.players).filter(
    (p) => isWolfTeam(p) && (!aliveOnly || p.alive),
  );
}

export function getRoleDistribution(room: RoomDoc): { wolfTotalHint: number; count: number } {
  const count = Object.keys(room.players).length;
  return { wolfTotalHint: wolfTotal(room.targetPlayerCount), count };
}

export function assignRolesAndStart(
  inputRoom: RoomDoc,
  now: number = Date.now(),
  rng: () => number = Math.random,
): RoomDoc {
  const room = cloneRoom(inputRoom);
  const playerIds = Object.keys(room.players);

  let deck: RoleId[] = [];
  let hiddenUnusedRoles: RoleId[] = [];

  if (room.hostSettings.enableHiddenPool) {
    const breakdown = computeHiddenPoolBreakdown(room.roleCounts, room.hostSettings);
    const shuffledFlex = shuffle(breakdown.flexPoolRoles, rng);
    const flexNeeded = Math.max(0, playerIds.length - breakdown.lockedRoles.length);
    const dealtFlex = shuffledFlex.slice(0, flexNeeded);
    hiddenUnusedRoles = shuffledFlex.slice(flexNeeded);
    deck = [...breakdown.lockedRoles, ...dealtFlex];
  } else {
    for (const [roleId, count] of Object.entries(room.roleCounts)) {
      for (let i = 0; i < count; i += 1) {
        deck.push(roleId as RoleId);
      }
    }
  }

  const shuffledRoles = shuffle(deck, rng);
  const shuffledPlayers = shuffle(playerIds, rng);

  for (let i = 0; i < shuffledPlayers.length; i += 1) {
    const uid = shuffledPlayers[i];
    const p = room.players[uid];
    p.alive = true;
    p.role = shuffledRoles[i] ?? 'VILLAGER';
    p.wasBitten = false;
    p.bittenOnRound = null;
    p.deathRound = null;
    p.deathCause = null;
  }

  const hasPotentialWitch = couldRoleAppearInMatch(room.roleCounts, room.hostSettings, 'WITCH');

  room.round = 1;
  room.roleAck = {};
  room.nightActions = {
    step1: {},
    step2: {},
    wolfResolvedTargets: [],
    seerResults: {},
  };
  room.witchState = {
    hasSave: hasPotentialWitch,
    hasPoison: hasPotentialWitch,
  };
  room.lastGuardTargetUid = null;
  room.hunterShot = {
    activeHunterUid: null,
    pendingHunters: [],
    targetUid: null,
    returnContext: null,
  };
  room.wolfDoubleKillNextNight = false;
  room.doubleKillActiveThisNight = false;
  room.lastMorningSummary = null;
  room.lastWordsUids = [];
  room.lastWordsNextContext = null;
  room.lastLynchedUid = null;
  room.dayVotes = {};
  room.readyToVote = {};
  room.accusedUid = null;
  room.trialVotes = {};
  room.hiddenUnusedRoles = hiddenUnusedRoles;
  room.winner = null;
  room.winReason = null;
  room.history = [];

  setPhase(room, 'ROLE_REVEAL', now, PHASE_DURATION_MS.ROLE_REVEAL);
  return appendHistory(
    room,
    'SYSTEM',
    `Ván đấu bắt đầu với ${playerIds.length} người chơi${
      hiddenUnusedRoles.length > 0 ? ` (Bể Role ẩn: ${hiddenUnusedRoles.length} lá giấu ngoài)` : ''
    }.`,
    now,
  );
}

/**
 * Generates valid bot decisions in-memory during coordinator transitions
 * so bots cost zero extra Firestore writes.
 */
export function fillBotActionsForPhase(
  room: RoomDoc,
  rng: () => number = Math.random,
): void {
  const alive = getAlivePlayers(room);
  const aliveIds = alive.map((p) => p.uid);

  if (room.phase === 'ROLE_REVEAL') {
    for (const p of alive) {
      if (p.isBot) room.roleAck[p.uid] = true;
    }
    return;
  }

  if (room.phase === 'NIGHT_1') {
    const wolfMaxTargets = room.doubleKillActiveThisNight ? 2 : 1;
    for (const p of alive) {
      if (!p.isBot || (room.nightActions.step1[p.uid]?.targets?.length ?? 0) > 0) continue;
      if (isWolfTeam(p)) {
        const nonWolves = alive.filter((cand) => !isWolfTeam(cand)).map((c) => c.uid);
        const pool = shuffle(nonWolves.length > 0 ? nonWolves : aliveIds, rng);
        const picks = pool.slice(0, Math.min(wolfMaxTargets, pool.length));
        if (picks.length > 0) {
          room.nightActions.step1[p.uid] = { targets: picks };
        }
      } else if (p.role === 'GUARD') {
        const valid = aliveIds.filter((uid) => uid !== room.lastGuardTargetUid);
        const pick = pickRandom(valid.length > 0 ? valid : aliveIds, rng);
        if (pick) room.nightActions.step1[p.uid] = { targets: [pick] };
      } else if (p.role === 'SEER') {
        const valid = aliveIds.filter((uid) => uid !== p.uid);
        const pick = pickRandom(valid, rng);
        if (pick) {
          room.nightActions.step1[p.uid] = { targets: [pick] };
          const target = room.players[pick];
          if (target) {
            room.nightActions.seerResults[p.uid] = {
              targetUid: pick,
              result: getSeerInspectionResult(target),
              round: room.round,
            };
          }
        }
      }
    }
    return;
  }

  if (room.phase === 'NIGHT_2') {
    for (const p of alive) {
      if (!p.isBot || p.role !== 'WITCH' || room.nightActions.step2[p.uid]) continue;
      const wolfTargets = room.nightActions.wolfResolvedTargets.filter((uid) => {
        if (room.round === 1 && !room.hostSettings.witchCanSelfSaveNight1 && uid === p.uid) {
          return false;
        }
        return Boolean(room.players[uid]?.alive);
      });
      if (room.witchState.hasSave && wolfTargets.length > 0 && rng() < 0.45) {
        const pick = pickRandom(wolfTargets, rng);
        room.nightActions.step2[p.uid] = pick
          ? { type: 'SAVE', targetUid: pick }
          : { type: 'NONE', targetUid: null };
      } else if (room.witchState.hasPoison && room.round >= 2 && rng() < 0.35) {
        const others = aliveIds.filter((uid) => uid !== p.uid);
        const pick = pickRandom(others, rng);
        room.nightActions.step2[p.uid] = pick
          ? { type: 'POISON', targetUid: pick }
          : { type: 'NONE', targetUid: null };
      } else {
        room.nightActions.step2[p.uid] = { type: 'NONE', targetUid: null };
      }
    }
    return;
  }

  if (room.phase === 'HUNTER_SHOT') {
    const activeUid = room.hunterShot.activeHunterUid;
    if (activeUid && room.players[activeUid]?.isBot && !room.hunterShot.targetUid) {
      const valid = aliveIds.filter((uid) => uid !== activeUid);
      room.hunterShot.targetUid = pickRandom(valid, rng);
    }
    return;
  }

  if (room.phase === 'DAY_VOTE') {
    for (const p of alive) {
      if (!p.isBot || room.dayVotes[p.uid]) continue;
      if (rng() < 0.12) {
        room.dayVotes[p.uid] = 'SKIP';
        continue;
      }
      const candidates = isWolfTeam(p)
        ? alive.filter((c) => !isWolfTeam(c)).map((c) => c.uid)
        : aliveIds.filter((uid) => uid !== p.uid);
      const pick = pickRandom(candidates.length > 0 ? candidates : aliveIds, rng);
      if (pick) room.dayVotes[p.uid] = pick;
    }
    return;
  }

  if (room.phase === 'TRIAL_VOTE') {
    for (const p of alive) {
      if (!p.isBot || p.uid === room.accusedUid || room.trialVotes[p.uid]) continue;
      room.trialVotes[p.uid] = rng() < 0.6 ? 'GUILTY' : 'INNOCENT';
    }
  }
}

/**
 * Aggregates all living wolves' night votes and selects up to maxTargets (1 normally, 2 on Rage Night).
 * Ties are broken randomly within the tied tier.
 */
export function resolveWolfTargets(
  room: RoomDoc,
  rng: () => number = Math.random,
): string[] {
  const maxTargets = room.doubleKillActiveThisNight ? 2 : 1;
  const aliveWolves = getWolves(room, true);
  const aliveIds = new Set(getAlivePlayers(room).map((p) => p.uid));
  const wolfTeamIds = new Set(aliveWolves.map((w) => w.uid));
  const tally: Record<string, number> = {};

  for (const w of aliveWolves) {
    const rawTargets = room.nightActions.step1[w.uid]?.targets ?? [];
    const uniqueValid = Array.from(new Set(rawTargets))
      .filter((uid) => aliveIds.has(uid) && !wolfTeamIds.has(uid))
      .slice(0, maxTargets);
    for (const targetUid of uniqueValid) {
      tally[targetUid] = (tally[targetUid] ?? 0) + 1;
    }
  }

  const chosen: string[] = [];
  const remainingTally: Record<string, number> = { ...tally };

  while (chosen.length < maxTargets) {
    const { targets } = getTopTargets(remainingTally);
    if (targets.length === 0) break;
    const picked = targets.length === 1 ? targets[0] : pickRandom(targets, rng);
    if (!picked) break;
    chosen.push(picked);
    delete remainingTally[picked];
  }

  return chosen;
}

function transitionToNight1(room: RoomDoc, nextRound: number, now: number): RoomDoc {
  room.round = nextRound;
  // Consume the Wolf Cub rage flag into tonight and immediately reset next-night flag (no stacking)
  room.doubleKillActiveThisNight = room.wolfDoubleKillNextNight;
  room.wolfDoubleKillNextNight = false;

  room.nightActions = {
    step1: {},
    step2: {},
    wolfResolvedTargets: [],
    seerResults: room.nightActions.seerResults,
  };
  room.dayVotes = {};
  room.readyToVote = {};
  room.accusedUid = null;
  room.trialVotes = {};
  room.lastWordsUids = [];
  room.lastWordsNextContext = null;
  room.lastLynchedUid = null;
  room.hunterShot = {
    activeHunterUid: null,
    pendingHunters: [],
    targetUid: null,
    returnContext: null,
  };
  const durationMs =
    room.hostSettings.experienceMode === 'CAFE'
      ? getCafeNight1DurationMs(room.roleCounts, room.hostSettings)
      : PHASE_DURATION_MS.NIGHT_1;
  setPhase(room, 'NIGHT_1', now, durationMs);
  return appendHistory(room, 'NIGHT', `Đêm ${nextRound} buông xuống.`, now);
}

function transitionToMorning(room: RoomDoc, now: number): RoomDoc {
  const check = checkWinCondition(room.players);
  if (check.winner) {
    room.winner = check.winner;
    room.winReason = check.reason;
    setPhase(room, 'GAME_OVER', now, 0);
    return appendHistory(room, 'SYSTEM', check.reason ?? 'Ván đấu kết thúc.', now);
  }

  const deadUids = room.lastMorningSummary?.deadUids ?? [];
  const lastWordsMs = room.hostSettings.lastWordsSeconds * 1000;
  if (deadUids.length > 0 && lastWordsMs > 0) {
    room.lastWordsUids = deadUids;
    room.lastWordsNextContext = 'DISCUSSION';
    setPhase(room, 'LAST_WORDS', now, lastWordsMs);
    return room;
  }

  room.lastWordsUids = [];
  room.lastWordsNextContext = null;
  room.readyToVote = {};
  setPhase(room, 'DISCUSSION', now, room.hostSettings.discussionMinutes * 60_000);
  return room;
}

function transitionAfterLynch(room: RoomDoc, lynchedUid: string | null, now: number): RoomDoc {
  const check = checkWinCondition(room.players);
  if (check.winner) {
    room.winner = check.winner;
    room.winReason = check.reason;
    setPhase(room, 'GAME_OVER', now, 0);
    return appendHistory(room, 'SYSTEM', check.reason ?? 'Ván đấu kết thúc.', now);
  }

  const lastWordsMs = room.hostSettings.lastWordsSeconds * 1000;
  const deadForWords = lynchedUid ? [lynchedUid] : [];
  if (deadForWords.length > 0 && lastWordsMs > 0) {
    room.lastWordsUids = deadForWords;
    room.lastWordsNextContext = 'NEXT_NIGHT';
    setPhase(room, 'LAST_WORDS', now, lastWordsMs);
    return room;
  }

  return transitionToNight1(room, room.round + 1, now);
}

/**
 * Shared daytime lynch execution order:
 * Tanner wins immediately -> Hunter shoots -> Wolf Cub rage flagged inside killPlayer -> win condition / last words.
 */
function executeLynch(room: RoomDoc, lynchedUid: string, now: number): RoomDoc {
  killPlayer(room, lynchedUid, 'LYNCH');
  room.lastLynchedUid = lynchedUid;
  room.accusedUid = null;
  room.trialVotes = {};
  const lynchedPlayer = room.players[lynchedUid];
  let next = appendHistory(
    room,
    'DAY',
    `Ngày ${room.round}: ${lynchedPlayer.name} bị treo cổ.`,
    now,
  );

  // Tanner wins IMMEDIATELY upon daytime lynch
  if (lynchedPlayer.role === 'TANNER') {
    next.winner = 'TANNER';
    next.winReason = `Thằng Ngố (${lynchedPlayer.name}) đã đánh lừa cả làng và bị treo cổ ban ngày — thắng đơn độc!`;
    setPhase(next, 'GAME_OVER', now, 0);
    return appendHistory(next, 'SYSTEM', next.winReason, now);
  }

  // Hunter gets revenge shot BEFORE win condition check
  if (lynchedPlayer.role === 'HUNTER') {
    next.hunterShot = {
      activeHunterUid: lynchedUid,
      pendingHunters: [],
      targetUid: null,
      returnContext: 'DAY_LYNCH',
    };
    setPhase(next, 'HUNTER_SHOT', now, PHASE_DURATION_MS.HUNTER_SHOT);
    return appendHistory(
      next,
      'HUNTER',
      `Thợ Săn ${lynchedPlayer.name} bị treo cổ và đang bắn trả!`,
      now,
    );
  }

  return transitionAfterLynch(next, lynchedUid, now);
}

export function resolveNight1(
  inputRoom: RoomDoc,
  now: number = Date.now(),
  rng: () => number = Math.random,
): RoomDoc {
  const room = cloneRoom(inputRoom);
  fillBotActionsForPhase(room, rng);

  room.nightActions.wolfResolvedTargets = resolveWolfTargets(room, rng);

  // Anti-leak: keep NIGHT_2 active whenever Witch is guaranteed OR possible in Hidden Pool
  // and potions haven't been exhausted yet (even if Witch is dead or unused in hidden pool).
  const hasPotentialWitchWithPotions =
    couldRoleAppearInMatch(room.roleCounts, room.hostSettings, 'WITCH') &&
    (room.witchState.hasSave || room.witchState.hasPoison);

  if (hasPotentialWitchWithPotions) {
    const durationMs =
      room.hostSettings.experienceMode === 'CAFE'
        ? CAFE_NIGHT_2_DURATION_MS
        : PHASE_DURATION_MS.NIGHT_2;
    setPhase(room, 'NIGHT_2', now, durationMs);
    return room;
  }

  return resolveNightCompleteInternal(room, now);
}

function resolveNightCompleteInternal(room: RoomDoc, now: number): RoomDoc {
  // Always clear tonight's rage flag before resolving deaths so a Wolf Cub dying tonight
  // (e.g. Witch poison) sets wolfDoubleKillNextNight for NEXT night only, never retroactively.
  room.doubleKillActiveThisNight = false;

  const alivePlayers = getAlivePlayers(room);
  const guardPlayer = alivePlayers.find((p) => p.role === 'GUARD');
  let guardedUid: string | null = null;

  if (guardPlayer) {
    const chosenGuard = room.nightActions.step1[guardPlayer.uid]?.targets?.[0];
    if (
      chosenGuard &&
      room.players[chosenGuard]?.alive &&
      chosenGuard !== room.lastGuardTargetUid
    ) {
      guardedUid = chosenGuard;
    }
  }
  room.lastGuardTargetUid = guardedUid;

  const wolfTargetUids = room.nightActions.wolfResolvedTargets;
  const witchPlayer = alivePlayers.find((p) => p.role === 'WITCH');
  let savedByWitchUid: string | null = null;
  let poisonedUid: string | null = null;

  if (witchPlayer) {
    const action = room.nightActions.step2[witchPlayer.uid];
    if (
      action?.type === 'SAVE' &&
      room.witchState.hasSave &&
      action.targetUid &&
      wolfTargetUids.includes(action.targetUid)
    ) {
      const blockedSelfSave =
        room.round === 1 &&
        !room.hostSettings.witchCanSelfSaveNight1 &&
        action.targetUid === witchPlayer.uid;
      if (!blockedSelfSave) {
        savedByWitchUid = action.targetUid;
        room.witchState.hasSave = false;
      }
    } else if (
      action?.type === 'POISON' &&
      room.witchState.hasPoison &&
      action.targetUid &&
      room.players[action.targetUid]?.alive
    ) {
      poisonedUid = action.targetUid;
      room.witchState.hasPoison = false;
    }
  }

  const deadUids: string[] = [];
  let cursedBittenUid: string | null = null;

  // Step 1: Resolve each wolf bite target independently against Guard and Witch Save
  for (const wolfTargetUid of wolfTargetUids) {
    if (!wolfTargetUid || !room.players[wolfTargetUid]?.alive) continue;
    const savedByGuard = guardedUid === wolfTargetUid;
    const savedByWitch = savedByWitchUid === wolfTargetUid;
    if (savedByGuard || savedByWitch) continue;

    const target = room.players[wolfTargetUid];
    if (target.role === 'CURSED_WOLF' && !target.wasBitten) {
      target.wasBitten = true;
      target.bittenOnRound = room.round;
      cursedBittenUid = target.uid;
    } else if (killPlayer(room, wolfTargetUid, 'WOLF_BITE')) {
      deadUids.push(wolfTargetUid);
    }
  }

  // Step 2: Apply Witch poison (bypasses Guard; if killing WOLF_CUB sets wolfDoubleKillNextNight)
  if (poisonedUid && room.players[poisonedUid]?.alive) {
    if (killPlayer(room, poisonedUid, 'WITCH_POISON')) {
      deadUids.push(poisonedUid);
    }
  }

  const uniqueDead = Array.from(new Set(deadUids));

  room.lastMorningSummary = {
    round: room.round,
    deadUids: uniqueDead,
    cursedBittenUid,
    hunterKilledUids: [],
  };

  let next = room;
  if (uniqueDead.length === 0) {
    next = appendHistory(
      next,
      'NIGHT',
      `Sáng ngày ${room.round}: Một đêm bình yên, không ai tử vong.`,
      now,
    );
  } else {
    const names = uniqueDead.map((uid) => getPlayerName(next, uid)).join(', ');
    next = appendHistory(
      next,
      'NIGHT',
      `Sáng ngày ${room.round}: ${names} đã bị loại trong đêm.`,
      now,
    );
  }

  // Check if any dead player is a Hunter (trigger HUNTER_SHOT BEFORE win condition)
  const deadHunters = uniqueDead.filter((uid) => next.players[uid]?.role === 'HUNTER');
  if (deadHunters.length > 0) {
    const [firstHunter, ...restHunters] = deadHunters;
    next.hunterShot = {
      activeHunterUid: firstHunter,
      pendingHunters: restHunters,
      targetUid: null,
      returnContext: 'MORNING',
    };
    setPhase(next, 'HUNTER_SHOT', now, PHASE_DURATION_MS.HUNTER_SHOT);
    return appendHistory(
      next,
      'HUNTER',
      `Thợ Săn ${getPlayerName(next, firstHunter)} đang ngắm bắn phát đạn cuối cùng!`,
      now,
    );
  }

  return transitionToMorning(next, now);
}

export function resolveNight2(
  inputRoom: RoomDoc,
  now: number = Date.now(),
  rng: () => number = Math.random,
): RoomDoc {
  const room = cloneRoom(inputRoom);
  fillBotActionsForPhase(room, rng);
  return resolveNightCompleteInternal(room, now);
}

export function resolveHunterShot(
  inputRoom: RoomDoc,
  now: number = Date.now(),
  rng: () => number = Math.random,
): RoomDoc {
  let room = cloneRoom(inputRoom);
  fillBotActionsForPhase(room, rng);

  const activeHunterUid = room.hunterShot.activeHunterUid;
  const targetUid = room.hunterShot.targetUid;
  const pending = [...room.hunterShot.pendingHunters];
  const returnContext = room.hunterShot.returnContext ?? 'MORNING';

  if (
    activeHunterUid &&
    targetUid &&
    targetUid !== activeHunterUid &&
    room.players[targetUid]?.alive
  ) {
    if (killPlayer(room, targetUid, 'HUNTER_SHOT')) {
      room = appendHistory(
        room,
        'HUNTER',
        `Thợ Săn ${getPlayerName(room, activeHunterUid)} kéo theo ${getPlayerName(room, targetUid)}!`,
        now,
      );
      if (returnContext === 'MORNING' && room.lastMorningSummary) {
        room.lastMorningSummary.hunterKilledUids = [
          ...(room.lastMorningSummary.hunterKilledUids ?? []),
          targetUid,
        ];
        room.lastMorningSummary.deadUids = Array.from(
          new Set([...room.lastMorningSummary.deadUids, targetUid]),
        );
      }
      if (room.players[targetUid]?.role === 'HUNTER') {
        pending.push(targetUid);
      }
    }
  } else if (activeHunterUid) {
    room = appendHistory(
      room,
      'HUNTER',
      `Thợ Săn ${getPlayerName(room, activeHunterUid)} không bắn ai.`,
      now,
    );
  }

  // Chain next dead Hunter if any
  if (pending.length > 0) {
    const [nextHunter, ...rest] = pending;
    room.hunterShot = {
      activeHunterUid: nextHunter,
      pendingHunters: rest,
      targetUid: null,
      returnContext,
    };
    setPhase(room, 'HUNTER_SHOT', now, PHASE_DURATION_MS.HUNTER_SHOT);
    return appendHistory(
      room,
      'HUNTER',
      `Thợ Săn ${getPlayerName(room, nextHunter)} đang ngắm bắn phát đạn cuối cùng!`,
      now,
    );
  }

  room.hunterShot = {
    activeHunterUid: null,
    pendingHunters: [],
    targetUid: null,
    returnContext: null,
  };

  if (returnContext === 'DAY_LYNCH') {
    return transitionAfterLynch(room, room.lastLynchedUid, now);
  }
  return transitionToMorning(room, now);
}

export function resolveDayVote(
  inputRoom: RoomDoc,
  now: number = Date.now(),
  rng: () => number = Math.random,
): RoomDoc {
  let room = cloneRoom(inputRoom);
  fillBotActionsForPhase(room, rng);

  const aliveIds = new Set(getAlivePlayers(room).map((p) => p.uid));
  const validVotes: Record<string, string> = {};
  for (const [voterUid, target] of Object.entries(room.dayVotes)) {
    if (!aliveIds.has(voterUid)) continue;
    if (target === 'SKIP' || aliveIds.has(target)) {
      validVotes[voterUid] = target;
    }
  }

  const tally = countByTarget(validVotes);
  const { targets, maxVotes } = getTopTargets(tally);

  // No votes, tie, or SKIP wins -> nobody lynched / nobody nominated
  if (targets.length !== 1 || targets[0] === 'SKIP') {
    const reason =
      targets.length === 0
        ? `Ngày ${room.round}: Không có phiếu hợp lệ, không ai bị treo cổ.`
        : targets.length > 1
          ? `Ngày ${room.round}: Hòa phiếu (${maxVotes} phiếu), không ai bị treo cổ.`
          : `Ngày ${room.round}: Đa số chọn Bỏ qua (${maxVotes} phiếu), không ai bị treo cổ.`;
    room = appendHistory(room, 'DAY', reason, now);
    room.lastLynchedUid = null;
    room.accusedUid = null;
    room.trialVotes = {};
    return transitionToNight1(room, room.round + 1, now);
  }

  const topUid = targets[0];

  // Two-round voting: nominate accusedUid -> DEFENSE (30s) -> TRIAL_VOTE
  if (room.hostSettings.enableDefensePhase) {
    room.accusedUid = topUid;
    room.trialVotes = {};
    setPhase(room, 'DEFENSE', now, PHASE_DURATION_MS.DEFENSE);
    return appendHistory(
      room,
      'DAY',
      `Ngày ${room.round}: ${getPlayerName(room, topUid)} bị đề cử (${maxVotes} phiếu) và bước vào biện hộ 30 giây.`,
      now,
    );
  }

  return executeLynch(room, topUid, now);
}

export function resolveTrialVote(
  inputRoom: RoomDoc,
  now: number = Date.now(),
  rng: () => number = Math.random,
): RoomDoc {
  let room = cloneRoom(inputRoom);
  fillBotActionsForPhase(room, rng);

  const accusedUid = room.accusedUid;
  if (!accusedUid || !room.players[accusedUid]?.alive) {
    room.accusedUid = null;
    room.trialVotes = {};
    return transitionToNight1(room, room.round + 1, now);
  }

  const aliveIds = new Set(getAlivePlayers(room).map((p) => p.uid));
  let guilty = 0;
  let innocent = 0;

  for (const [voterUid, choice] of Object.entries(room.trialVotes)) {
    if (!aliveIds.has(voterUid) || voterUid === accusedUid) continue;
    if (choice === 'GUILTY') guilty += 1;
    else if (choice === 'INNOCENT') innocent += 1;
  }

  if (guilty > innocent) {
    room = appendHistory(
      room,
      'DAY',
      `Phán quyết ${getPlayerName(room, accusedUid)}: ${guilty} Treo cổ – ${innocent} Tha.`,
      now,
    );
    return executeLynch(room, accusedUid, now);
  }

  room = appendHistory(
    room,
    'DAY',
    `Phán quyết ${getPlayerName(room, accusedUid)}: ${guilty} Treo cổ – ${innocent} Tha → Được tha!`,
    now,
  );
  room.accusedUid = null;
  room.trialVotes = {};
  room.lastLynchedUid = null;
  return transitionToNight1(room, room.round + 1, now);
}

export function advanceRoomPhase(
  inputRoom: RoomDoc,
  now: number = Date.now(),
  options: { rng?: () => number } = {},
): RoomDoc {
  const rng = options.rng ?? Math.random;

  switch (inputRoom.phase) {
    case 'ROLE_REVEAL': {
      const room = cloneRoom(inputRoom);
      fillBotActionsForPhase(room, rng);
      return transitionToNight1(room, 1, now);
    }
    case 'NIGHT_1':
      return resolveNight1(inputRoom, now, rng);
    case 'NIGHT_2':
      return resolveNight2(inputRoom, now, rng);
    case 'HUNTER_SHOT':
      return resolveHunterShot(inputRoom, now, rng);
    case 'LAST_WORDS': {
      const room = cloneRoom(inputRoom);
      if (room.lastWordsNextContext === 'NEXT_NIGHT') {
        return transitionToNight1(room, room.round + 1, now);
      }
      room.lastWordsUids = [];
      room.lastWordsNextContext = null;
      room.readyToVote = {};
      setPhase(room, 'DISCUSSION', now, room.hostSettings.discussionMinutes * 60_000);
      return room;
    }
    case 'DISCUSSION': {
      const room = cloneRoom(inputRoom);
      room.dayVotes = {};
      room.readyToVote = {};
      room.accusedUid = null;
      room.trialVotes = {};
      setPhase(room, 'DAY_VOTE', now, PHASE_DURATION_MS.DAY_VOTE);
      return appendHistory(
        room,
        'DAY',
        room.hostSettings.enableDefensePhase
          ? `Ngày ${room.round}: Bắt đầu Vòng 1 — Đề cử nghi phạm.`
          : `Ngày ${room.round}: Bắt đầu bỏ phiếu treo cổ.`,
        now,
      );
    }
    case 'DAY_VOTE':
      return resolveDayVote(inputRoom, now, rng);
    case 'DEFENSE': {
      const room = cloneRoom(inputRoom);
      room.trialVotes = {};
      setPhase(room, 'TRIAL_VOTE', now, PHASE_DURATION_MS.TRIAL_VOTE);
      return appendHistory(
        room,
        'DAY',
        `Ngày ${room.round}: Bắt đầu Vòng 2 — Phán quyết Treo cổ / Tha.`,
        now,
      );
    }
    case 'TRIAL_VOTE':
      return resolveTrialVote(inputRoom, now, rng);
    default:
      return inputRoom;
  }
}

export function extendRoomPhaseTime(
  inputRoom: RoomDoc,
  extraMs: number,
  now: number = Date.now(),
): RoomDoc {
  if (
    inputRoom.phase === 'LOBBY' ||
    inputRoom.phase === 'GAME_OVER' ||
    inputRoom.phaseEndTime <= 0 ||
    extraMs <= 0
  ) {
    return inputRoom;
  }
  const room = cloneRoom(inputRoom);
  room.phaseEndTime = Math.max(now, room.phaseEndTime) + extraMs;
  room.stateVersion += 1;
  return room;
}

export function areAllRequiredActionsSubmitted(room: RoomDoc): boolean {
  const aliveHumans = getAlivePlayers(room).filter((p) => !p.isBot);
  const hasBots = Object.values(room.players).some((p) => p.isBot);

  if (room.phase === 'ROLE_REVEAL') {
    return aliveHumans.length > 0 && aliveHumans.every((p) => Boolean(room.roleAck[p.uid]));
  }

  if (room.phase === 'NIGHT_1' || room.phase === 'NIGHT_2') {
    // Keep anti-leak timer running even if roles already acted or died.
    return false;
  }

  if (room.phase === 'HUNTER_SHOT') {
    const activeUid = room.hunterShot.activeHunterUid;
    if (!activeUid) return true;
    const hunter = room.players[activeUid];
    if (hunter?.isBot) return true;
    return Boolean(room.hunterShot.targetUid);
  }

  if (room.phase === 'DISCUSSION') {
    if (aliveHumans.length === 0) return false;
    const readyCount = aliveHumans.filter((p) => Boolean(room.readyToVote[p.uid])).length;
    return readyCount > aliveHumans.length / 2;
  }

  if (room.phase === 'DAY_VOTE') {
    // In solo bot test mode, don't auto-skip vote phase the instant the 1 human locks in.
    if (hasBots && aliveHumans.length === 1) return false;
    return aliveHumans.length > 0 && aliveHumans.every((p) => Boolean(room.dayVotes[p.uid]));
  }

  if (room.phase === 'TRIAL_VOTE') {
    if (hasBots && aliveHumans.length === 1) return false;
    const eligible = aliveHumans.filter((p) => p.uid !== room.accusedUid);
    return eligible.length > 0 && eligible.every((p) => Boolean(room.trialVotes[p.uid]));
  }

  return false;
}

export function resetRoomForNewGame(inputRoom: RoomDoc, now: number = Date.now()): RoomDoc {
  const room = cloneRoom(inputRoom);
  for (const player of Object.values(room.players)) {
    player.alive = true;
    player.role = null;
    player.wasBitten = false;
    player.bittenOnRound = null;
    player.deathRound = null;
    player.deathCause = null;
  }

  const hasPotentialWitch = couldRoleAppearInMatch(room.roleCounts, room.hostSettings, 'WITCH');

  room.round = 1;
  room.roleAck = {};
  room.nightActions = {
    step1: {},
    step2: {},
    wolfResolvedTargets: [],
    seerResults: {},
  };
  room.witchState = {
    hasSave: hasPotentialWitch,
    hasPoison: hasPotentialWitch,
  };
  room.lastGuardTargetUid = null;
  room.hunterShot = {
    activeHunterUid: null,
    pendingHunters: [],
    targetUid: null,
    returnContext: null,
  };
  room.wolfDoubleKillNextNight = false;
  room.doubleKillActiveThisNight = false;
  room.lastMorningSummary = null;
  room.lastWordsUids = [];
  room.lastWordsNextContext = null;
  room.lastLynchedUid = null;
  room.dayVotes = {};
  room.readyToVote = {};
  room.accusedUid = null;
  room.trialVotes = {};
  room.hiddenUnusedRoles = [];
  room.winner = null;
  room.winReason = null;
  room.history = [];
  setPhase(room, 'LOBBY', now, 0);
  return room;
}

const BOT_NAMES = [
  'Minh Bot',
  'Lan Bot',
  'Huy Bot',
  'Vy Bot',
  'Tùng Bot',
  'Anh Bot',
  'Khánh Bot',
  'Thảo Bot',
  'Đức Bot',
  'Ngọc Bot',
  'Phúc Bot',
  'Linh Bot',
  'Nam Bot',
  'Trang Bot',
  'Quân Bot',
  'Hà Bot',
  'Sơn Bot',
  'Châu Bot',
  'Dũng Bot',
];

export function fillRoomWithBots(inputRoom: RoomDoc, now: number = Date.now()): RoomDoc {
  const room = cloneRoom(inputRoom);
  if (room.phase !== 'LOBBY') return room;

  const existingNames = new Set(
    Object.values(room.players).map((p) => p.name.toLowerCase()),
  );
  let needed = room.targetPlayerCount - Object.keys(room.players).length;
  let botIdx = 1;

  while (needed > 0) {
    let candidateName = BOT_NAMES[(botIdx - 1) % BOT_NAMES.length];
    if (botIdx > BOT_NAMES.length) {
      candidateName = `Bot #${botIdx}`;
    }
    while (existingNames.has(candidateName.toLowerCase())) {
      botIdx += 1;
      candidateName = `Bot #${botIdx}`;
    }
    const uid = `bot_${now}_${botIdx}`;
    room.players[uid] = {
      uid,
      name: candidateName.slice(0, 20),
      isBot: true,
      joinedAt: now + botIdx,
      alive: true,
      role: null,
      wasBitten: false,
      bittenOnRound: null,
      deathRound: null,
      deathCause: null,
    };
    existingNames.add(candidateName.toLowerCase());
    botIdx += 1;
    needed -= 1;
  }

  room.stateVersion += 1;
  return room;
}

export function clearBotsFromRoom(inputRoom: RoomDoc): RoomDoc {
  const room = cloneRoom(inputRoom);
  if (room.phase !== 'LOBBY') return room;
  for (const [uid, p] of Object.entries(room.players)) {
    if (p.isBot) delete room.players[uid];
  }
  room.stateVersion += 1;
  return room;
}
