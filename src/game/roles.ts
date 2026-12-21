import type { HostSettings, PresetId, RoleCounts, RoleId } from './types';

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 20;
export const MAX_NAME_LENGTH = 20;
export const MAX_HISTORY_ENTRIES = 60;

export const ROLE_ORDER: RoleId[] = [
  'WOLF',
  'WOLF_CUB',
  'CURSED_WOLF',
  'SEER',
  'GUARD',
  'HUNTER',
  'WITCH',
  'TANNER',
  'VILLAGER',
];

export const HIDDEN_POOL_CANDIDATES: RoleId[] = [
  'VILLAGER',
  'GUARD',
  'HUNTER',
  'WITCH',
  'CURSED_WOLF',
  'TANNER',
];

export type RoleFaction = 'WOLF' | 'VILLAGER' | 'NEUTRAL';

export interface RoleMeta {
  id: RoleId;
  name: string;
  shortName: string;
  faction: RoleFaction;
  factionLabel: string;
  shortDescription: string;
  specialNote: string;
  nightActionLabel?: string;
  accentColor: string;
  badgeClass: string;
}

export const ROLE_META: Record<RoleId, RoleMeta> = {
  WOLF: {
    id: 'WOLF',
    name: 'Sói thường',
    shortName: 'Sói',
    faction: 'WOLF',
    factionLabel: 'Phe Sói',
    shortDescription: 'Mỗi đêm cùng đàn chọn 1 người để cắn.',
    specialNote: 'Thấy lựa chọn của các Sói đồng đội. Hòa phiếu = chọn ngẫu nhiên trong nhóm hòa.',
    nightActionLabel: 'Chọn con mồi đêm nay',
    accentColor: '#ef4444',
    badgeClass: 'bg-red-950/70 text-red-300 border-red-700/50',
  },
  WOLF_CUB: {
    id: 'WOLF_CUB',
    name: 'Sói Con',
    shortName: 'Sói Con',
    faction: 'WOLF',
    factionLabel: 'Phe Sói',
    shortDescription: 'Thuộc phe Sói. Khi chết sẽ kích hoạt Đêm Cuồng Nộ cho đàn Sói cắn tối đa 2 người đêm kế tiếp.',
    specialNote: 'Tiên Tri soi ra "Sói". Không lộ vai lúc chết. Chết do treo cổ, độc hoặc bắn trả đều kích hoạt cho đêm sau (không hồi tố cùng đêm, không cộng dồn).',
    nightActionLabel: 'Chọn con mồi đêm nay',
    accentColor: '#fb7185',
    badgeClass: 'bg-rose-950/75 text-rose-200 border-rose-600/60',
  },
  CURSED_WOLF: {
    id: 'CURSED_WOLF',
    name: 'Bán Sói (Bị Nguyền)',
    shortName: 'Bán Sói',
    faction: 'VILLAGER',
    factionLabel: 'Phe Dân → Sói',
    shortDescription: 'Khởi đầu là Dân. Bị Sói cắn không được cứu sẽ hóa Sói từ đêm sau.',
    specialNote: 'Tiên Tri soi ra "Dân" khi chưa bị cắn; bị cắn (không cứu) không chết, chỉ máy Bán Sói nhận tin mật buổi sáng.',
    accentColor: '#f97316',
    badgeClass: 'bg-orange-950/70 text-orange-300 border-orange-700/50',
  },
  SEER: {
    id: 'SEER',
    name: 'Tiên Tri',
    shortName: 'Tiên Tri',
    faction: 'VILLAGER',
    factionLabel: 'Phe Dân',
    shortDescription: 'Mỗi đêm soi 1 người để biết là "Sói" hay "Dân".',
    specialNote: 'Kết quả hiện ngay trên màn hình sau khi Chốt. Sói Con soi ra "Sói"; Bán Sói chưa hóa Sói soi ra "Dân".',
    nightActionLabel: 'Chọn người muốn soi',
    accentColor: '#93c5fd',
    badgeClass: 'bg-sky-950/70 text-sky-300 border-sky-700/50',
  },
  GUARD: {
    id: 'GUARD',
    name: 'Bảo Vệ',
    shortName: 'Bảo Vệ',
    faction: 'VILLAGER',
    factionLabel: 'Phe Dân',
    shortDescription: 'Mỗi đêm che chắn 1 người khỏi nanh Sói.',
    specialNote: 'Không bảo vệ cùng 1 người trong 2 đêm liên tiếp. Không chặn được bình độc của Phù Thủy.',
    nightActionLabel: 'Chọn người được bảo vệ',
    accentColor: '#10b981',
    badgeClass: 'bg-emerald-950/70 text-emerald-300 border-emerald-700/50',
  },
  HUNTER: {
    id: 'HUNTER',
    name: 'Thợ Săn',
    shortName: 'Thợ Săn',
    faction: 'VILLAGER',
    factionLabel: 'Phe Dân',
    shortDescription: 'Khi chết được bắn trả kéo theo 1 người còn sống.',
    specialNote: 'Kích hoạt pha 20s khi chết do Sói cắn, Phù Thủy độc hoặc bị treo cổ trước khi xét thắng/thua.',
    accentColor: '#eab308',
    badgeClass: 'bg-amber-950/70 text-amber-300 border-amber-700/50',
  },
  WITCH: {
    id: 'WITCH',
    name: 'Phù Thủy',
    shortName: 'Phù Thủy',
    faction: 'VILLAGER',
    factionLabel: 'Phe Dân',
    shortDescription: 'Có 1 bình cứu (thấy nạn nhân của Sói) và 1 bình độc.',
    specialNote: 'Dùng tối đa 1 bình/đêm (Đêm Cuồng Nộ chỉ cứu được 1 trong 2 mục tiêu). Bình độc vượt qua cả Bảo Vệ.',
    accentColor: '#2dd4bf',
    badgeClass: 'bg-teal-950/70 text-teal-300 border-teal-700/50',
  },
  TANNER: {
    id: 'TANNER',
    name: 'Thằng Ngố',
    shortName: 'Thằng Ngố',
    faction: 'NEUTRAL',
    factionLabel: 'Phe thứ 3',
    shortDescription: 'Thắng đơn độc ngay lập tức nếu bị làng treo cổ ban ngày.',
    specialNote: 'Chỉ thắng khi bị treo cổ ban ngày. Bị Sói cắn, trúng độc hoặc Thợ Săn bắn không thắng.',
    accentColor: '#f59e0b',
    badgeClass: 'bg-amber-950/80 text-amber-200 border-amber-500/60',
  },
  VILLAGER: {
    id: 'VILLAGER',
    name: 'Dân Làng',
    shortName: 'Dân',
    faction: 'VILLAGER',
    factionLabel: 'Phe Dân',
    shortDescription: 'Không có kỹ năng ban đêm; suy luận và bỏ phiếu ban ngày để tìm Sói.',
    specialNote: 'Đồng lòng phát hiện và treo cổ hết Sói (kể cả Sói Con và Bán Sói đã hóa Sói) để chiến thắng.',
    accentColor: '#cbd5e1',
    badgeClass: 'bg-slate-800/80 text-slate-200 border-slate-600/60',
  },
};

export interface PresetMeta {
  id: PresetId;
  name: string;
  shortName: string;
  tagline: string;
}

export const PRESET_META: Record<PresetId, PresetMeta> = {
  STANDARD: {
    id: 'STANDARD',
    name: 'Bộ 1 — Chuẩn Cân Não',
    shortName: 'Chuẩn Cân Não',
    tagline: 'Cân bằng kinh điển, tự mở rộng Phù Thủy từ bàn 12 người.',
  },
  CURSED: {
    id: 'CURSED',
    name: 'Bộ 2 — Bán Sói Biến Hình',
    shortName: 'Bán Sói',
    tagline: 'Hack não, bỏ Phù Thủy để giữ nguyên bài toán "đêm bình yên".',
  },
  CHAOS: {
    id: 'CHAOS',
    name: 'Bộ 3 — Hỗn Chiến & Lật Kèo',
    shortName: 'Hỗn Chiến',
    tagline: 'Có Phù Thủy + Thằng Ngố (Phe thứ 3) tạo drama & lật kèo.',
  },
  CUSTOM: {
    id: 'CUSTOM',
    name: 'Bộ 4 — Tùy chỉnh',
    shortName: 'Tùy chỉnh',
    tagline: 'Tự do chỉnh số lượng từng vai trò trong 9 vai chuẩn.',
  },
};

export function emptyRoleCounts(): RoleCounts {
  return {
    WOLF: 0,
    WOLF_CUB: 0,
    CURSED_WOLF: 0,
    SEER: 0,
    GUARD: 0,
    HUNTER: 0,
    WITCH: 0,
    TANNER: 0,
    VILLAGER: 0,
  };
}

/**
 * Formula specified by the game rules:
 * 5–6: 1 | 7–9: 2 | 10–13: 3 | 14–17: 4 | 18–20: 5
 */
export function wolfTotal(n: number): number {
  const clamped = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, Math.floor(n)));
  if (clamped <= 6) return 1;
  if (clamped <= 9) return 2;
  if (clamped <= 13) return 3;
  if (clamped <= 17) return 4;
  return 5;
}

export function suggestEnableWolfCub(n: number): boolean {
  return n >= 9;
}

/**
 * Checks whether a non-custom preset has >= 2 regular wolves so 1 can be replaced by WOLF_CUB.
 */
export function canEnableWolfCubForPreset(
  preset: Exclude<PresetId, 'CUSTOM'>,
  rawCount: number,
): boolean {
  const baseCounts = computePresetRoles(preset, rawCount, { enableWolfCub: false });
  return baseCounts.WOLF >= 2;
}

export function suggestHiddenPoolExtraRoles(
  preset: PresetId,
  count: 1 | 2,
): RoleId[] {
  if (preset === 'CURSED') {
    // Keep Witch out by default so "peaceful night" deduction stays intact
    return (['VILLAGER', 'HUNTER'] as RoleId[]).slice(0, count);
  }
  if (preset === 'STANDARD') {
    return (['VILLAGER', 'WITCH'] as RoleId[]).slice(0, count);
  }
  return (['VILLAGER', 'GUARD'] as RoleId[]).slice(0, count);
}

export function sumRoleCounts(counts: RoleCounts): number {
  return ROLE_ORDER.reduce((sum, id) => sum + Math.max(0, counts[id] || 0), 0);
}

export function computePresetRoles(
  preset: Exclude<PresetId, 'CUSTOM'>,
  rawCount: number,
  options: { enableWolfCub?: boolean } = {},
): RoleCounts {
  const n = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, Math.floor(rawCount)));
  const counts = emptyRoleCounts();
  const w = wolfTotal(n);

  if (preset === 'STANDARD') {
    counts.WOLF = w;
    counts.SEER = 1;
    counts.GUARD = 1;
    counts.HUNTER = n >= 6 ? 1 : 0;
    counts.WITCH = n >= 12 ? 1 : 0;
  } else if (preset === 'CURSED') {
    // No Witch so "peaceful night" deduction stays intact
    if (n <= 6) {
      counts.WOLF = 1;
      counts.CURSED_WOLF = 1;
    } else {
      counts.WOLF = w - 1;
      counts.CURSED_WOLF = 1;
    }
    counts.SEER = 1;
    counts.GUARD = 1;
    counts.HUNTER = n >= 6 ? 1 : 0;
  } else {
    // CHAOS
    counts.WOLF = w;
    counts.SEER = 1;
    counts.WITCH = 1;
    counts.TANNER = 1;
    counts.GUARD = n >= 9 ? 1 : 0;
    counts.HUNTER = n >= 10 ? 1 : 0;
  }

  // Replace 1 regular wolf with 1 Wolf Cub ONLY when base preset has >= 2 regular wolves
  if (options.enableWolfCub && counts.WOLF >= 2) {
    counts.WOLF -= 1;
    counts.WOLF_CUB = 1;
  }

  const assigned = sumRoleCounts(counts);
  counts.VILLAGER = Math.max(0, n - assigned);
  return counts;
}

export interface HiddenPoolBreakdown {
  lockedCounts: RoleCounts;
  lockedRoles: RoleId[];
  flexCounts: RoleCounts;
  flexPoolRoles: RoleId[];
  /** Distinct roles that have count > 0 in the flex pool */
  flexRoleIds: RoleId[];
  extraCount: 1 | 2;
}

/**
 * Splits a role configuration into locked roles (all Wolves, Wolf Cub, 1 Seer)
 * and the flexible pool (+extraCount backup roles) for Hidden Pool mode.
 */
export function computeHiddenPoolBreakdown(
  roleCounts: RoleCounts,
  hostSettings: Pick<HostSettings, 'hiddenPoolExtraCount' | 'hiddenPoolExtraRoles'>,
): HiddenPoolBreakdown {
  const lockedCounts = emptyRoleCounts();
  const flexCounts = emptyRoleCounts();

  lockedCounts.WOLF = Math.max(0, roleCounts.WOLF ?? 0);
  lockedCounts.WOLF_CUB = Math.max(0, roleCounts.WOLF_CUB ?? 0);
  lockedCounts.SEER = Math.min(1, Math.max(0, roleCounts.SEER ?? 0));

  for (const roleId of ROLE_ORDER) {
    const remaining = Math.max(0, (roleCounts[roleId] ?? 0) - lockedCounts[roleId]);
    if (remaining > 0) {
      flexCounts[roleId] = remaining;
    }
  }

  const extraCount: 1 | 2 = hostSettings.hiddenPoolExtraCount === 2 ? 2 : 1;
  const extras = (hostSettings.hiddenPoolExtraRoles ?? [])
    .filter((r) => HIDDEN_POOL_CANDIDATES.includes(r))
    .slice(0, extraCount);

  for (const extraRole of extras) {
    flexCounts[extraRole] += 1;
  }

  const lockedRoles: RoleId[] = [];
  const flexPoolRoles: RoleId[] = [];
  const flexRoleIds: RoleId[] = [];

  for (const roleId of ROLE_ORDER) {
    for (let i = 0; i < lockedCounts[roleId]; i += 1) {
      lockedRoles.push(roleId);
    }
    if (flexCounts[roleId] > 0) {
      flexRoleIds.push(roleId);
      for (let i = 0; i < flexCounts[roleId]; i += 1) {
        flexPoolRoles.push(roleId);
      }
    }
  }

  return {
    lockedCounts,
    lockedRoles,
    flexCounts,
    flexPoolRoles,
    flexRoleIds,
    extraCount,
  };
}

/**
 * Returns true if a role is guaranteed in the match OR could appear via the Hidden Pool.
 * Used for Anti-leak timers (NIGHT_2 for Witch) and Cafe voice schedules.
 */
export function couldRoleAppearInMatch(
  roleCounts: RoleCounts,
  hostSettings: Pick<
    HostSettings,
    'enableHiddenPool' | 'hiddenPoolExtraCount' | 'hiddenPoolExtraRoles'
  >,
  roleId: RoleId,
): boolean {
  if ((roleCounts[roleId] ?? 0) > 0) return true;
  if (!hostSettings.enableHiddenPool) return false;
  const extraCount: 1 | 2 = hostSettings.hiddenPoolExtraCount === 2 ? 2 : 1;
  const extras = (hostSettings.hiddenPoolExtraRoles ?? []).slice(0, extraCount);
  return extras.includes(roleId);
}

export interface RoleValidationResult {
  valid: boolean;
  total: number;
  errors: string[];
  warnings: string[];
}

export function validateRoleConfig(
  roleCounts: RoleCounts,
  targetPlayerCount: number,
  preset: PresetId,
  hostSettings?: Partial<
    Pick<
      HostSettings,
      'enableWolfCub' | 'enableHiddenPool' | 'hiddenPoolExtraCount' | 'hiddenPoolExtraRoles'
    >
  >,
): RoleValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const total = sumRoleCounts(roleCounts);
  const totalWolves = (roleCounts.WOLF ?? 0) + (roleCounts.WOLF_CUB ?? 0);

  if (targetPlayerCount < MIN_PLAYERS || targetPlayerCount > MAX_PLAYERS) {
    errors.push(`Số người chơi mục tiêu phải từ ${MIN_PLAYERS} đến ${MAX_PLAYERS}.`);
  }

  if (total !== targetPlayerCount) {
    errors.push(
      `Tổng số vai hiện là ${total}, cần khớp đúng ${targetPlayerCount} người chơi.`,
    );
  }

  if ((roleCounts.WOLF ?? 0) < 1) {
    errors.push('Cần tối thiểu 1 Sói thường để bắt đầu ván đấu.');
  }

  if (totalWolves * 2 >= targetPlayerCount) {
    errors.push(
      `Tổng số Sói (${totalWolves} gồm Sói thường & Sói Con) phải nhỏ hơn một nửa tổng số người (${targetPlayerCount / 2}) để tránh Sói thắng ngay khi chia bài.`,
    );
  }

  if (hostSettings?.enableHiddenPool) {
    if ((roleCounts.SEER ?? 0) < 1) {
      errors.push('Bể Role ẩn cần ít nhất 1 Tiên Tri để khóa cố định vào ván.');
    }
    const extraCount = hostSettings.hiddenPoolExtraCount === 2 ? 2 : 1;
    const extras = hostSettings.hiddenPoolExtraRoles ?? [];
    if (extras.length !== extraCount) {
      errors.push(`Bể Role ẩn cần chọn đủ ${extraCount} vai dự phòng.`);
    } else if (extras.some((r) => !HIDDEN_POOL_CANDIDATES.includes(r))) {
      errors.push('Vai dự phòng trong Bể Role ẩn không hợp lệ.');
    }
  }

  // Smart balance warnings
  if (preset === 'CURSED' && targetPlayerCount <= 6) {
    warnings.push(
      'Bàn 5–6 người có Bán Sói có thể kết thúc rất nhanh nếu Sói cắn trúng Bán Sói và không được Bảo Vệ cứu.',
    );
  }

  if ((roleCounts.WOLF_CUB ?? 0) > 0 && targetPlayerCount <= 8) {
    warnings.push(
      'Bàn 5–8 người bật Sói Con có thể kết thúc rất nhanh khi kích hoạt Đêm Cuồng Nộ (cắn 2 mục tiêu).',
    );
  }

  const maxPossibleWolves = totalWolves + (roleCounts.CURSED_WOLF ?? 0);
  if (preset === 'CUSTOM' && roleCounts.CURSED_WOLF > 0 && maxPossibleWolves * 2 >= targetPlayerCount) {
    warnings.push(
      `Nếu toàn bộ ${roleCounts.CURSED_WOLF} Bán Sói hóa Sói, phe Sói sẽ đạt ${maxPossibleWolves}/${targetPlayerCount} người và áp đảo rất nhanh.`,
    );
  }

  if (preset === 'CUSTOM') {
    if (roleCounts.SEER === 0) {
      warnings.push('Không có Tiên Tri: phe Dân sẽ thiếu thông tin soi bài ban đêm.');
    }
    if (totalWolves === 1 && targetPlayerCount >= 10) {
      warnings.push('Chỉ có 1 Sói cho bàn đông ≥ 10 người sẽ rất bất lợi cho phe Sói.');
    }
    const powerRoles = roleCounts.SEER + roleCounts.GUARD + roleCounts.HUNTER + roleCounts.WITCH;
    if (powerRoles >= Math.ceil(targetPlayerCount * 0.65)) {
      warnings.push('Tỷ lệ vai chức năng phe Dân khá cao, có thể làm Sói khó ngụy trang.');
    }
  }

  return {
    valid: errors.length === 0,
    total,
    errors,
    warnings,
  };
}

export function suggestDiscussionMinutes(n: number): number {
  const clamped = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, Math.floor(n)));
  if (clamped <= 7) return 3;
  if (clamped <= 10) return 4;
  if (clamped <= 12) return 5;
  if (clamped <= 16) return 6;
  return 8;
}

export function createDefaultHostSettings(targetPlayerCount = 7): HostSettings {
  return {
    discussionMinutes: suggestDiscussionMinutes(targetPlayerCount),
    lastWordsSeconds: 15,
    witchCanSelfSaveNight1: false,
    voteVisibility: 'PUBLIC',
    experienceMode: 'DISCORD',
    cafeVoiceEnabled: false,
    enableWolfCub: suggestEnableWolfCub(targetPlayerCount),
    enableDefensePhase: false,
    enableHiddenPool: false,
    hiddenPoolExtraCount: 1,
    hiddenPoolExtraRoles: suggestHiddenPoolExtraRoles('STANDARD', 1),
  };
}
