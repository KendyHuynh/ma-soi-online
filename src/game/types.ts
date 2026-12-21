export type RoleId =
  | 'WOLF'
  | 'CURSED_WOLF'
  | 'SEER'
  | 'GUARD'
  | 'HUNTER'
  | 'WITCH'
  | 'TANNER'
  | 'VILLAGER';

export type RoleCounts = Record<RoleId, number>;

export type PresetId = 'STANDARD' | 'CURSED' | 'CHAOS' | 'CUSTOM';

export type GamePhase =
  | 'LOBBY'
  | 'ROLE_REVEAL'
  | 'NIGHT_1'
  | 'NIGHT_2'
  | 'HUNTER_SHOT'
  | 'LAST_WORDS'
  | 'DISCUSSION'
  | 'DAY_VOTE'
  | 'GAME_OVER';

export type WinnerFaction = 'VILLAGERS' | 'WOLVES' | 'TANNER' | null;

export type DeathCause = 'WOLF_BITE' | 'WITCH_POISON' | 'LYNCH' | 'HUNTER_SHOT';

export type VoteVisibility = 'PUBLIC' | 'COUNT_ONLY';

export type ExperienceMode = 'DISCORD' | 'CAFE';

export type TransportMode = 'FIRESTORE' | 'LOCAL';

export interface HostSettings {
  discussionMinutes: number; // 2..10
  lastWordsSeconds: 0 | 10 | 15 | 20;
  witchCanSelfSaveNight1: boolean;
  voteVisibility: VoteVisibility;
  experienceMode: ExperienceMode;
  cafeVoiceEnabled: boolean;
}

export interface PlayerState {
  uid: string;
  name: string;
  isBot: boolean;
  joinedAt: number;
  alive: boolean;
  role: RoleId | null;
  wasBitten: boolean;
  bittenOnRound: number | null;
  deathRound: number | null;
  deathCause: DeathCause | null;
}

export interface WitchAction {
  type: 'SAVE' | 'POISON' | 'NONE';
  targetUid: string | null;
}

export interface SeerResult {
  targetUid: string;
  result: 'WOLF' | 'VILLAGER';
  round: number;
}

export interface NightActions {
  /** uid -> targetUid (for WOLF, CURSED_WOLF bitten, GUARD, SEER) */
  step1: Record<string, string>;
  /** uid -> witch action */
  step2: Record<string, WitchAction>;
  /** Resolved target chosen by wolves at end of NIGHT_1 */
  wolfResolvedTarget: string | null;
  /** Latest inspection result per Seer uid so F5 preserves result */
  seerResults: Record<string, SeerResult>;
}

export interface WitchState {
  hasSave: boolean;
  hasPoison: boolean;
}

export interface HunterShotState {
  activeHunterUid: string | null;
  pendingHunters: string[];
  targetUid: string | null;
  returnContext: 'MORNING' | 'DAY_LYNCH' | null;
}

export interface MorningSummary {
  round: number;
  deadUids: string[];
  /** Hidden on all clients except the bitten Cursed Wolf */
  cursedBittenUid: string | null;
  /** Optional hunter kill announced during morning transition */
  hunterKilledUids?: string[];
}

export interface HistoryEntry {
  id: string;
  round: number;
  phase: 'NIGHT' | 'DAY' | 'HUNTER' | 'SYSTEM';
  text: string;
  timestamp: number;
}

export interface RoomDoc {
  roomCode: string;
  hostUid: string;
  createdAt: number;
  stateVersion: number;

  targetPlayerCount: number; // 5..20
  preset: PresetId;
  roleCounts: RoleCounts;
  hostSettings: HostSettings;

  phase: GamePhase;
  round: number;
  phaseStartedAt: number;
  phaseEndTime: number;

  players: Record<string, PlayerState>;
  roleAck: Record<string, boolean>;

  nightActions: NightActions;
  witchState: WitchState;
  lastGuardTargetUid: string | null;
  hunterShot: HunterShotState;

  lastMorningSummary: MorningSummary | null;
  lastWordsUids: string[];
  lastWordsNextContext: 'DISCUSSION' | 'NEXT_NIGHT' | null;
  lastLynchedUid: string | null;

  dayVotes: Record<string, string>; // voterUid -> targetUid | 'SKIP'
  readyToVote: Record<string, boolean>;

  winner: WinnerFaction;
  winReason: string | null;

  history: HistoryEntry[];
}

export interface MatchHistoryRecord {
  roomCode: string;
  finishedAt: string;
  playerCount: number;
  preset: PresetId;
  roleCounts: RoleCounts;
  hostSettings: HostSettings;
  winner: WinnerFaction;
  winReason: string | null;
  rounds: number;
  players: Array<{
    name: string;
    isBot: boolean;
    initialRole: RoleId | null;
    becameWolf: boolean;
    alive: boolean;
    deathRound: number | null;
    deathCause: DeathCause | null;
  }>;
  history: HistoryEntry[];
}
