import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  advanceRoomPhase,
  assignRolesAndStart,
  clearBotsFromRoom,
  createInitialRoom,
  extendRoomPhaseTime,
  fillRoomWithBots,
  generateRoomCode,
  getSeerInspectionResult,
  isValidRoomCode,
  normalizePlayerName,
  resetRoomForNewGame,
} from '../game/engine';
import {
  MAX_NAME_LENGTH,
  MAX_PLAYERS,
  MIN_PLAYERS,
  canEnableWolfCubForPreset,
  computePresetRoles,
  couldRoleAppearInMatch,
  suggestEnableWolfCub,
  suggestHiddenPoolExtraRoles,
  validateRoleConfig,
} from '../game/roles';
import type {
  HostSettings,
  PlayerState,
  PresetId,
  RoleCounts,
  RoomDoc,
  SeerResult,
  TransportMode,
  TrialVoteChoice,
  WitchAction,
} from '../game/types';
import { ensureAnonymousAuth, getFirebaseServices } from './firebase';

export interface LobbyConfigPatch {
  targetPlayerCount?: number;
  preset?: PresetId;
  roleCounts?: RoleCounts;
  hostSettings?: Partial<HostSettings>;
}

export interface RoomTransport {
  readonly mode: TransportMode;
  ensureUser(preferredName?: string, existingUid?: string): Promise<string>;
  createRoom(playerName: string): Promise<{ roomCode: string; uid: string }>;
  joinRoom(roomCode: string, playerName: string): Promise<{ roomCode: string; uid: string }>;
  subscribeRoom(
    roomCode: string,
    onData: (room: RoomDoc | null) => void,
    onError: (err: Error) => void,
  ): () => void;

  // System / Host actions (runTransaction in Firestore)
  updateLobbyConfig(roomCode: string, actorUid: string, patch: LobbyConfigPatch): Promise<void>;
  kickPlayer(roomCode: string, hostUid: string, targetUid: string): Promise<void>;
  fillBots(roomCode: string, hostUid: string): Promise<void>;
  clearBots(roomCode: string, hostUid: string): Promise<void>;
  startGame(roomCode: string, hostUid: string): Promise<void>;
  advancePhase(
    roomCode: string,
    actorUid: string,
    expectedStateVersion?: number,
    options?: { force?: boolean },
  ): Promise<boolean>;
  extendPhaseTime(roomCode: string, hostUid: string, extraMs: number): Promise<void>;
  resetForNewGame(roomCode: string, hostUid: string): Promise<void>;

  // Personal player actions (updateDoc dot-notation in Firestore)
  ackRoleReveal(roomCode: string, uid: string): Promise<void>;
  submitNight1Action(
    roomCode: string,
    uid: string,
    targets: string[],
    seerResult?: SeerResult,
  ): Promise<void>;
  submitWitchAction(roomCode: string, uid: string, action: WitchAction): Promise<void>;
  submitHunterShot(roomCode: string, uid: string, targetUid: string): Promise<void>;
  markReadyToVote(roomCode: string, uid: string): Promise<void>;
  submitDayVote(roomCode: string, uid: string, targetUid: string): Promise<void>;
  submitTrialVote(roomCode: string, uid: string, choice: TrialVoteChoice): Promise<void>;
}

function assertValidName(raw: string): string {
  const name = normalizePlayerName(raw);
  if (!name) throw new Error('Vui lòng nhập tên hiển thị.');
  if (name.length > MAX_NAME_LENGTH) {
    throw new Error(`Tên hiển thị tối đa ${MAX_NAME_LENGTH} ký tự.`);
  }
  return name;
}

function applyLobbyConfigPatch(room: RoomDoc, actorUid: string, patch: LobbyConfigPatch): RoomDoc {
  if (room.hostUid !== actorUid) {
    throw new Error('Chỉ chủ phòng mới có thể thay đổi cài đặt.');
  }
  if (room.phase !== 'LOBBY') {
    throw new Error('Không thể đổi cài đặt khi ván đấu đang diễn ra.');
  }

  let nextCount = room.targetPlayerCount;
  if (typeof patch.targetPlayerCount === 'number') {
    if (patch.targetPlayerCount < MIN_PLAYERS || patch.targetPlayerCount > MAX_PLAYERS) {
      throw new Error(`Số người chơi mục tiêu phải từ ${MIN_PLAYERS} đến ${MAX_PLAYERS}.`);
    }
    const currentPlayers = Object.keys(room.players).length;
    if (patch.targetPlayerCount < currentPlayers) {
      throw new Error(
        `Đang có ${currentPlayers} người trong phòng. Hãy kích bớt trước khi giảm xuống ${patch.targetPlayerCount}.`,
      );
    }
    nextCount = Math.floor(patch.targetPlayerCount);
  }

  const nextPreset: PresetId = patch.preset ?? room.preset;
  const nextSettings: HostSettings = {
    ...room.hostSettings,
    ...patch.hostSettings,
  };
  if (nextSettings.discussionMinutes < 2) nextSettings.discussionMinutes = 2;
  if (nextSettings.discussionMinutes > 10) nextSettings.discussionMinutes = 10;

  // Auto-suggest Wolf Cub when player count changes and user didn't explicitly toggle enableWolfCub
  if (
    typeof patch.targetPlayerCount === 'number' &&
    patch.hostSettings?.enableWolfCub === undefined &&
    nextPreset !== 'CUSTOM'
  ) {
    nextSettings.enableWolfCub = suggestEnableWolfCub(nextCount);
  }

  // Clamp enableWolfCub off if non-custom preset has < 2 base regular wolves
  if (nextPreset !== 'CUSTOM') {
    if (!canEnableWolfCubForPreset(nextPreset, nextCount)) {
      nextSettings.enableWolfCub = false;
    }
  }

  // Keep hiddenPoolExtraRoles synchronized with preset & extraCount
  const nextExtraCount: 1 | 2 = nextSettings.hiddenPoolExtraCount === 2 ? 2 : 1;
  nextSettings.hiddenPoolExtraCount = nextExtraCount;

  if (patch.hostSettings?.hiddenPoolExtraRoles !== undefined) {
    nextSettings.hiddenPoolExtraRoles = patch.hostSettings.hiddenPoolExtraRoles.slice(
      0,
      nextExtraCount,
    );
  } else if (patch.preset !== undefined) {
    nextSettings.hiddenPoolExtraRoles = suggestHiddenPoolExtraRoles(nextPreset, nextExtraCount);
  } else if (patch.hostSettings?.hiddenPoolExtraCount !== undefined) {
    const current = nextSettings.hiddenPoolExtraRoles ?? [];
    if (current.length > nextExtraCount) {
      nextSettings.hiddenPoolExtraRoles = current.slice(0, nextExtraCount);
    } else if (current.length < nextExtraCount) {
      const defaults = suggestHiddenPoolExtraRoles(nextPreset, nextExtraCount);
      const merged = [...current];
      for (const candidate of defaults) {
        if (merged.length >= nextExtraCount) break;
        merged.push(candidate);
      }
      nextSettings.hiddenPoolExtraRoles = merged.slice(0, nextExtraCount);
    }
  }

  let nextRoleCounts: RoleCounts = patch.roleCounts
    ? { ...patch.roleCounts }
    : { ...room.roleCounts };

  if (nextPreset === 'CUSTOM') {
    nextSettings.enableWolfCub = (nextRoleCounts.WOLF_CUB ?? 0) > 0;
  } else if (
    patch.preset !== undefined ||
    patch.targetPlayerCount !== undefined ||
    patch.hostSettings?.enableWolfCub !== undefined
  ) {
    nextRoleCounts = computePresetRoles(nextPreset, nextCount, {
      enableWolfCub: nextSettings.enableWolfCub,
    });
  }

  const hasPotentialWitch = couldRoleAppearInMatch(nextRoleCounts, nextSettings, 'WITCH');

  return {
    ...room,
    targetPlayerCount: nextCount,
    preset: nextPreset,
    roleCounts: nextRoleCounts,
    hostSettings: nextSettings,
    witchState: {
      hasSave: hasPotentialWitch,
      hasPoison: hasPotentialWitch,
    },
    stateVersion: room.stateVersion + 1,
  };
}

function validateJoin(room: RoomDoc, uid: string, cleanName: string): RoomDoc {
  const existing = room.players[uid];
  if (existing) {
    // Reconnecting player keeps their slot & role state
    return room;
  }
  if (room.phase !== 'LOBBY') {
    throw new Error('Phòng đã bắt đầu ván đấu, không thể vào thêm.');
  }
  const currentCount = Object.keys(room.players).length;
  if (currentCount >= room.targetPlayerCount || currentCount >= MAX_PLAYERS) {
    throw new Error('Phòng đã đủ số lượng người chơi tối đa.');
  }
  const duplicate = Object.values(room.players).some(
    (p) => p.name.toLowerCase() === cleanName.toLowerCase(),
  );
  if (duplicate) {
    throw new Error(
      `Tên "${cleanName}" đã có người dùng trong phòng. Vui lòng thêm ký tự phân biệt.`,
    );
  }

  const newPlayer: PlayerState = {
    uid,
    name: cleanName,
    isBot: false,
    joinedAt: Date.now(),
    alive: true,
    role: null,
    wasBitten: false,
    bittenOnRound: null,
    deathRound: null,
    deathCause: null,
  };

  return {
    ...room,
    players: {
      ...room.players,
      [uid]: newPlayer,
    },
    stateVersion: room.stateVersion + 1,
  };
}

function assertCanStartGame(room: RoomDoc, hostUid: string): void {
  if (room.hostUid !== hostUid) {
    throw new Error('Chỉ chủ phòng mới có thể bắt đầu ván đấu.');
  }
  if (room.phase !== 'LOBBY') {
    throw new Error('Ván đấu đã bắt đầu.');
  }
  const playerCount = Object.keys(room.players).length;
  if (playerCount < MIN_PLAYERS) {
    throw new Error(`Cần ít nhất ${MIN_PLAYERS} người chơi để bắt đầu.`);
  }
  if (playerCount !== room.targetPlayerCount) {
    throw new Error(
      `Phòng đang có ${playerCount}/${room.targetPlayerCount} người. Hãy đợi thêm, điền Bot hoặc bấm "Khớp theo số người hiện có".`,
    );
  }
  const validation = validateRoleConfig(
    room.roleCounts,
    room.targetPlayerCount,
    room.preset,
    room.hostSettings,
  );
  if (!validation.valid) {
    throw new Error(validation.errors[0] ?? 'Cấu hình vai trò chưa hợp lệ.');
  }
}

export class FirestoreRoomTransport implements RoomTransport {
  readonly mode: TransportMode = 'FIRESTORE';

  async ensureUser(): Promise<string> {
    return ensureAnonymousAuth();
  }

  async createRoom(playerName: string): Promise<{ roomCode: string; uid: string }> {
    const cleanName = assertValidName(playerName);
    const uid = await this.ensureUser();
    const { db } = getFirebaseServices();

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = generateRoomCode();
      const ref = doc(db, 'rooms', code);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        const room = createInitialRoom({
          roomCode: code,
          hostUid: uid,
          hostName: cleanName,
          now: Date.now(),
        });
        await setDoc(ref, room);
        return { roomCode: code, uid };
      }
    }
    throw new Error('Không tạo được mã phòng duy nhất. Vui lòng thử lại.');
  }

  async joinRoom(roomCode: string, playerName: string): Promise<{ roomCode: string; uid: string }> {
    const code = roomCode.trim().toUpperCase();
    if (!isValidRoomCode(code)) {
      throw new Error('Mã phòng phải gồm đúng 5 ký tự chữ hoa hoặc số.');
    }
    const cleanName = assertValidName(playerName);
    const uid = await this.ensureUser();
    const { db } = getFirebaseServices();
    const ref = doc(db, 'rooms', code);

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error(`Không tìm thấy phòng "${code}". Vui lòng kiểm tra lại mã.`);
      }
      const room = snap.data() as RoomDoc;
      const updated = validateJoin(room, uid, cleanName);
      if (updated !== room) {
        tx.set(ref, updated);
      }
    });

    return { roomCode: code, uid };
  }

  subscribeRoom(
    roomCode: string,
    onData: (room: RoomDoc | null) => void,
    onError: (err: Error) => void,
  ): () => void {
    const { db } = getFirebaseServices();
    const ref = doc(db, 'rooms', roomCode.toUpperCase());
    return onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          onData(null);
          return;
        }
        onData(snap.data() as RoomDoc);
      },
      (err) => onError(err),
    );
  }

  async updateLobbyConfig(roomCode: string, actorUid: string, patch: LobbyConfigPatch): Promise<void> {
    const { db } = getFirebaseServices();
    const ref = doc(db, 'rooms', roomCode);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Phòng không tồn tại.');
      const next = applyLobbyConfigPatch(snap.data() as RoomDoc, actorUid, patch);
      tx.set(ref, next);
    });
  }

  async kickPlayer(roomCode: string, hostUid: string, targetUid: string): Promise<void> {
    const { db } = getFirebaseServices();
    const ref = doc(db, 'rooms', roomCode);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Phòng không tồn tại.');
      const room = snap.data() as RoomDoc;
      if (room.hostUid !== hostUid) throw new Error('Chỉ chủ phòng mới có quyền kích người chơi.');
      if (room.phase !== 'LOBBY') throw new Error('Chỉ có thể kích người chơi khi đang ở sảnh chờ.');
      if (targetUid === hostUid) return;
      const nextPlayers = { ...room.players };
      delete nextPlayers[targetUid];
      tx.set(ref, {
        ...room,
        players: nextPlayers,
        stateVersion: room.stateVersion + 1,
      });
    });
  }

  async fillBots(roomCode: string, hostUid: string): Promise<void> {
    const { db } = getFirebaseServices();
    const ref = doc(db, 'rooms', roomCode);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Phòng không tồn tại.');
      const room = snap.data() as RoomDoc;
      if (room.hostUid !== hostUid) throw new Error('Chỉ chủ phòng mới có thể điền Bot.');
      tx.set(ref, fillRoomWithBots(room, Date.now()));
    });
  }

  async clearBots(roomCode: string, hostUid: string): Promise<void> {
    const { db } = getFirebaseServices();
    const ref = doc(db, 'rooms', roomCode);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Phòng không tồn tại.');
      const room = snap.data() as RoomDoc;
      if (room.hostUid !== hostUid) throw new Error('Chỉ chủ phòng mới có thể xóa Bot.');
      tx.set(ref, clearBotsFromRoom(room));
    });
  }

  async startGame(roomCode: string, hostUid: string): Promise<void> {
    const { db } = getFirebaseServices();
    const ref = doc(db, 'rooms', roomCode);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Phòng không tồn tại.');
      const room = snap.data() as RoomDoc;
      assertCanStartGame(room, hostUid);
      tx.set(ref, assignRolesAndStart(room, Date.now()));
    });
  }

  async advancePhase(
    roomCode: string,
    actorUid: string,
    expectedStateVersion?: number,
    options: { force?: boolean } = {},
  ): Promise<boolean> {
    const { db } = getFirebaseServices();
    const ref = doc(db, 'rooms', roomCode);
    return runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return false;
      const room = snap.data() as RoomDoc;
      if (!room.players[actorUid]) return false;
      if (room.phase === 'LOBBY' || room.phase === 'GAME_OVER') return false;
      if (expectedStateVersion !== undefined && room.stateVersion !== expectedStateVersion) {
        return false;
      }
      if (options.force && room.hostUid !== actorUid) {
        return false;
      }
      const next = advanceRoomPhase(room, Date.now());
      tx.set(ref, next);
      return true;
    });
  }

  async extendPhaseTime(roomCode: string, hostUid: string, extraMs: number): Promise<void> {
    const { db } = getFirebaseServices();
    const ref = doc(db, 'rooms', roomCode);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const room = snap.data() as RoomDoc;
      if (room.hostUid !== hostUid) throw new Error('Chỉ chủ phòng mới có thể thêm giờ.');
      const next = extendRoomPhaseTime(room, extraMs, Date.now());
      if (next !== room) {
        tx.set(ref, next);
      }
    });
  }

  async resetForNewGame(roomCode: string, hostUid: string): Promise<void> {
    const { db } = getFirebaseServices();
    const ref = doc(db, 'rooms', roomCode);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Phòng không tồn tại.');
      const room = snap.data() as RoomDoc;
      if (room.hostUid !== hostUid) throw new Error('Chỉ chủ phòng mới có thể tạo ván mới.');
      tx.set(ref, resetRoomForNewGame(room, Date.now()));
    });
  }

  async ackRoleReveal(roomCode: string, uid: string): Promise<void> {
    const { db } = getFirebaseServices();
    await updateDoc(doc(db, 'rooms', roomCode), {
      [`roleAck.${uid}`]: true,
    });
  }

  async submitNight1Action(
    roomCode: string,
    uid: string,
    targets: string[],
    seerResult?: SeerResult,
  ): Promise<void> {
    const { db } = getFirebaseServices();
    const uniqueTargets = Array.from(new Set(targets)).slice(0, 2);
    const updates: Record<string, unknown> = {
      [`nightActions.step1.${uid}`]: { targets: uniqueTargets },
    };
    if (seerResult) {
      updates[`nightActions.seerResults.${uid}`] = seerResult;
    }
    await updateDoc(doc(db, 'rooms', roomCode), updates);
  }

  async submitWitchAction(roomCode: string, uid: string, action: WitchAction): Promise<void> {
    const { db } = getFirebaseServices();
    await updateDoc(doc(db, 'rooms', roomCode), {
      [`nightActions.step2.${uid}`]: action,
    });
  }

  async submitHunterShot(roomCode: string, _uid: string, targetUid: string): Promise<void> {
    const { db } = getFirebaseServices();
    await updateDoc(doc(db, 'rooms', roomCode), {
      'hunterShot.targetUid': targetUid,
    });
  }

  async markReadyToVote(roomCode: string, uid: string): Promise<void> {
    const { db } = getFirebaseServices();
    await updateDoc(doc(db, 'rooms', roomCode), {
      [`readyToVote.${uid}`]: true,
    });
  }

  async submitDayVote(roomCode: string, uid: string, targetUid: string): Promise<void> {
    const { db } = getFirebaseServices();
    await updateDoc(doc(db, 'rooms', roomCode), {
      [`dayVotes.${uid}`]: targetUid,
    });
  }

  async submitTrialVote(roomCode: string, uid: string, choice: TrialVoteChoice): Promise<void> {
    const { db } = getFirebaseServices();
    await updateDoc(doc(db, 'rooms', roomCode), {
      [`trialVotes.${uid}`]: choice,
    });
  }
}

const LOCAL_ROOM_PREFIX = 'masoi_local_room_';

type LocalListener = (room: RoomDoc | null) => void;

export class LocalRoomTransport implements RoomTransport {
  readonly mode: TransportMode = 'LOCAL';
  private listeners = new Map<string, Set<LocalListener>>();

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (ev) => {
        if (ev.key && ev.key.startsWith(LOCAL_ROOM_PREFIX)) {
          const code = ev.key.slice(LOCAL_ROOM_PREFIX.length);
          this.notify(code, ev.newValue ? (JSON.parse(ev.newValue) as RoomDoc) : null);
        }
      });
    }
  }

  private readRoom(code: string): RoomDoc | null {
    try {
      const raw = window.localStorage.getItem(`${LOCAL_ROOM_PREFIX}${code}`);
      return raw ? (JSON.parse(raw) as RoomDoc) : null;
    } catch {
      return null;
    }
  }

  private writeRoom(room: RoomDoc): void {
    window.localStorage.setItem(`${LOCAL_ROOM_PREFIX}${room.roomCode}`, JSON.stringify(room));
    this.notify(room.roomCode, room);
  }

  private notify(code: string, room: RoomDoc | null): void {
    const set = this.listeners.get(code);
    if (!set) return;
    for (const cb of set) cb(room ? structuredClone(room) : null);
  }

  async ensureUser(_preferredName?: string, existingUid?: string): Promise<string> {
    if (existingUid) return existingUid;
    const key = 'masoi_local_uid_v1';
    const existing = window.localStorage.getItem(key);
    if (existing) return existing;
    const created = `local_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(key, created);
    return created;
  }

  async createRoom(playerName: string): Promise<{ roomCode: string; uid: string }> {
    const cleanName = assertValidName(playerName);
    const uid = await this.ensureUser();
    const code = generateRoomCode();
    const room = createInitialRoom({
      roomCode: code,
      hostUid: uid,
      hostName: cleanName,
      now: Date.now(),
    });
    this.writeRoom(room);
    return { roomCode: code, uid };
  }

  async joinRoom(roomCode: string, playerName: string): Promise<{ roomCode: string; uid: string }> {
    const code = roomCode.trim().toUpperCase();
    if (!isValidRoomCode(code)) {
      throw new Error('Mã phòng phải gồm đúng 5 ký tự chữ hoa hoặc số.');
    }
    const cleanName = assertValidName(playerName);
    const uid = await this.ensureUser();
    const room = this.readRoom(code);
    if (!room) {
      throw new Error(
        `Không tìm thấy phòng cục bộ "${code}". Chế độ Test Cục Bộ chỉ chia sẻ phòng trong cùng trình duyệt.`,
      );
    }
    const updated = validateJoin(room, uid, cleanName);
    if (updated !== room) {
      this.writeRoom(updated);
    }
    return { roomCode: code, uid };
  }

  subscribeRoom(
    roomCode: string,
    onData: (room: RoomDoc | null) => void,
    _onError: (err: Error) => void,
  ): () => void {
    const code = roomCode.toUpperCase();
    let set = this.listeners.get(code);
    if (!set) {
      set = new Set();
      this.listeners.set(code, set);
    }
    set.add(onData);
    const initial = this.readRoom(code);
    queueMicrotask(() => onData(initial ? structuredClone(initial) : null));
    return () => {
      const current = this.listeners.get(code);
      if (current) {
        current.delete(onData);
        if (current.size === 0) this.listeners.delete(code);
      }
    };
  }

  async updateLobbyConfig(roomCode: string, actorUid: string, patch: LobbyConfigPatch): Promise<void> {
    const room = this.readRoom(roomCode);
    if (!room) throw new Error('Phòng không tồn tại.');
    this.writeRoom(applyLobbyConfigPatch(room, actorUid, patch));
  }

  async kickPlayer(roomCode: string, hostUid: string, targetUid: string): Promise<void> {
    const room = this.readRoom(roomCode);
    if (!room) throw new Error('Phòng không tồn tại.');
    if (room.hostUid !== hostUid) throw new Error('Chỉ chủ phòng mới có quyền kích người chơi.');
    if (targetUid === hostUid) return;
    const nextPlayers = { ...room.players };
    delete nextPlayers[targetUid];
    this.writeRoom({
      ...room,
      players: nextPlayers,
      stateVersion: room.stateVersion + 1,
    });
  }

  async fillBots(roomCode: string, hostUid: string): Promise<void> {
    const room = this.readRoom(roomCode);
    if (!room) throw new Error('Phòng không tồn tại.');
    if (room.hostUid !== hostUid) throw new Error('Chỉ chủ phòng mới có thể điền Bot.');
    this.writeRoom(fillRoomWithBots(room, Date.now()));
  }

  async clearBots(roomCode: string, hostUid: string): Promise<void> {
    const room = this.readRoom(roomCode);
    if (!room) throw new Error('Phòng không tồn tại.');
    if (room.hostUid !== hostUid) throw new Error('Chỉ chủ phòng mới có thể xóa Bot.');
    this.writeRoom(clearBotsFromRoom(room));
  }

  async startGame(roomCode: string, hostUid: string): Promise<void> {
    const room = this.readRoom(roomCode);
    if (!room) throw new Error('Phòng không tồn tại.');
    assertCanStartGame(room, hostUid);
    this.writeRoom(assignRolesAndStart(room, Date.now()));
  }

  async advancePhase(
    roomCode: string,
    actorUid: string,
    expectedStateVersion?: number,
    options: { force?: boolean } = {},
  ): Promise<boolean> {
    const room = this.readRoom(roomCode);
    if (!room) return false;
    if (!room.players[actorUid]) return false;
    if (room.phase === 'LOBBY' || room.phase === 'GAME_OVER') return false;
    if (expectedStateVersion !== undefined && room.stateVersion !== expectedStateVersion) {
      return false;
    }
    if (
      options.force &&
      room.hostUid !== actorUid &&
      !(room.phase === 'DEFENSE' && room.accusedUid === actorUid)
    ) {
      return false;
    }
    this.writeRoom(advanceRoomPhase(room, Date.now()));
    return true;
  }

  async extendPhaseTime(roomCode: string, hostUid: string, extraMs: number): Promise<void> {
    const room = this.readRoom(roomCode);
    if (!room) return;
    if (room.hostUid !== hostUid) throw new Error('Chỉ chủ phòng mới có thể thêm giờ.');
    const next = extendRoomPhaseTime(room, extraMs, Date.now());
    if (next !== room) {
      this.writeRoom(next);
    }
  }

  async resetForNewGame(roomCode: string, hostUid: string): Promise<void> {
    const room = this.readRoom(roomCode);
    if (!room) throw new Error('Phòng không tồn tại.');
    if (room.hostUid !== hostUid) throw new Error('Chỉ chủ phòng mới có thể tạo ván mới.');
    this.writeRoom(resetRoomForNewGame(room, Date.now()));
  }

  async ackRoleReveal(roomCode: string, uid: string): Promise<void> {
    const room = this.readRoom(roomCode);
    if (!room) return;
    this.writeRoom({ ...room, roleAck: { ...room.roleAck, [uid]: true } });
  }

  async submitNight1Action(
    roomCode: string,
    uid: string,
    targets: string[],
    seerResult?: SeerResult,
  ): Promise<void> {
    const room = this.readRoom(roomCode);
    if (!room) return;
    const uniqueTargets = Array.from(new Set(targets)).slice(0, 2);
    const primaryTarget = uniqueTargets[0];
    const computedSeerResult =
      seerResult ??
      (room.players[uid]?.role === 'SEER' && primaryTarget && room.players[primaryTarget]
        ? {
            targetUid: primaryTarget,
            result: getSeerInspectionResult(room.players[primaryTarget]),
            round: room.round,
          }
        : undefined);
    this.writeRoom({
      ...room,
      nightActions: {
        ...room.nightActions,
        step1: { ...room.nightActions.step1, [uid]: { targets: uniqueTargets } },
        seerResults: computedSeerResult
          ? { ...room.nightActions.seerResults, [uid]: computedSeerResult }
          : room.nightActions.seerResults,
      },
    });
  }

  async submitWitchAction(roomCode: string, uid: string, action: WitchAction): Promise<void> {
    const room = this.readRoom(roomCode);
    if (!room) return;
    this.writeRoom({
      ...room,
      nightActions: {
        ...room.nightActions,
        step2: { ...room.nightActions.step2, [uid]: action },
      },
    });
  }

  async submitHunterShot(roomCode: string, _uid: string, targetUid: string): Promise<void> {
    const room = this.readRoom(roomCode);
    if (!room) return;
    this.writeRoom({
      ...room,
      hunterShot: { ...room.hunterShot, targetUid },
    });
  }

  async markReadyToVote(roomCode: string, uid: string): Promise<void> {
    const room = this.readRoom(roomCode);
    if (!room) return;
    this.writeRoom({ ...room, readyToVote: { ...room.readyToVote, [uid]: true } });
  }

  async submitDayVote(roomCode: string, uid: string, targetUid: string): Promise<void> {
    const room = this.readRoom(roomCode);
    if (!room) return;
    this.writeRoom({ ...room, dayVotes: { ...room.dayVotes, [uid]: targetUid } });
  }

  async submitTrialVote(roomCode: string, uid: string, choice: TrialVoteChoice): Promise<void> {
    const room = this.readRoom(roomCode);
    if (!room) return;
    this.writeRoom({ ...room, trialVotes: { ...room.trialVotes, [uid]: choice } });
  }
}

export function createRoomTransport(mode: TransportMode): RoomTransport {
  return mode === 'FIRESTORE' ? new FirestoreRoomTransport() : new LocalRoomTransport();
}
