import { getCafeNight1OrderLabels } from './cafeSchedule';
import {
  PRESET_META,
  ROLE_META,
  ROLE_ORDER,
  computeHiddenPoolBreakdown,
  couldRoleAppearInMatch,
  validateRoleConfig,
} from './roles';
import type { HostSettings, PresetId, RoleCounts, RoleId } from './types';
import type { RuleAudioSegment } from './voiceClips';

export interface GuideRoleRow {
  roleId: RoleId;
  name: string;
  count: number | null; // null represents "?" inside Hidden Pool flex group
  countLabel: string;
  factionLabel: string;
  faction: 'WOLF' | 'VILLAGER' | 'NEUTRAL';
  note: string;
  badgeClass: string;
}

export interface GuideSettingLine {
  label: string;
  value: string;
}

export interface HiddenPoolGuideInfo {
  extraCount: 1 | 2;
  lockedRoles: GuideRoleRow[];
  flexPoolRoles: GuideRoleRow[];
}

export interface DynamicRulesGuide {
  targetPlayerCount: number;
  presetId: PresetId;
  presetName: string;
  balanceSummary: {
    wolfCount: number;
    wolfCubCount: number;
    villageTeamCount: number;
    cursedWolfCount: number;
    tannerCount: number;
    maxPossibleWolves: number;
    settingsLines: GuideSettingLine[];
    warnings: string[];
    errors: string[];
  };
  activeRoles: GuideRoleRow[];
  inactiveRoles: GuideRoleRow[];
  hiddenPool: HiddenPoolGuideInfo | null;
  nightSteps: string[];
  dayAndSpecialNotes: string[];
  winConditions: {
    villagers: string;
    wolves: string;
    wolvesExample: string;
    tanner: string | null;
  };
}

function makeRoleRow(roleId: RoleId, count: number | null): GuideRoleRow {
  const meta = ROLE_META[roleId];
  return {
    roleId,
    name: meta.name,
    count,
    countLabel: count === null ? '?' : String(count),
    factionLabel: meta.factionLabel,
    faction: meta.faction,
    note: `${meta.shortDescription} ${meta.specialNote}`,
    badgeClass: meta.badgeClass,
  };
}

export function buildDynamicRulesGuide(
  targetPlayerCount: number,
  roleCounts: RoleCounts,
  hostSettings: HostSettings,
  presetId: PresetId,
): DynamicRulesGuide {
  const validation = validateRoleConfig(
    roleCounts,
    targetPlayerCount,
    presetId,
    hostSettings,
  );
  const regularWolfCount = roleCounts.WOLF ?? 0;
  const wolfCubCount = roleCounts.WOLF_CUB ?? 0;
  const wolfCount = regularWolfCount + wolfCubCount;
  const cursedWolfCount = roleCounts.CURSED_WOLF ?? 0;
  const tannerCount = roleCounts.TANNER ?? 0;

  const hasPotentialWitch = couldRoleAppearInMatch(roleCounts, hostSettings, 'WITCH');
  const hasPotentialGuard = couldRoleAppearInMatch(roleCounts, hostSettings, 'GUARD');
  const hasPotentialSeer = couldRoleAppearInMatch(roleCounts, hostSettings, 'SEER');
  const hasPotentialHunter = couldRoleAppearInMatch(roleCounts, hostSettings, 'HUNTER');
  const hasPotentialCursed = couldRoleAppearInMatch(roleCounts, hostSettings, 'CURSED_WOLF');
  const hasPotentialTanner = couldRoleAppearInMatch(roleCounts, hostSettings, 'TANNER');

  const villageTeamCount =
    (roleCounts.SEER ?? 0) +
    (roleCounts.GUARD ?? 0) +
    (roleCounts.HUNTER ?? 0) +
    (roleCounts.WITCH ?? 0) +
    (roleCounts.VILLAGER ?? 0) +
    cursedWolfCount;
  const maxPossibleWolves = wolfCount + cursedWolfCount;

  const settingsLines: GuideSettingLine[] = [
    {
      label: 'Thời gian thảo luận',
      value: `${hostSettings.discussionMinutes} phút`,
    },
    {
      label: 'Lời trăn trối khi chết',
      value:
        hostSettings.lastWordsSeconds === 0
          ? 'Tắt'
          : `${hostSettings.lastWordsSeconds} giây`,
    },
    {
      label: 'Hiển thị phiếu ban ngày',
      value:
        hostSettings.voteVisibility === 'PUBLIC'
          ? 'Công khai ai vote ai'
          : 'Chỉ hiện số phiếu',
    },
    {
      label: 'Chế độ chơi',
      value:
        hostSettings.experienceMode === 'CAFE'
          ? hostSettings.cafeVoiceEnabled
            ? 'Cafe (có giọng đọc)'
            : 'Cafe (âm báo nhẹ)'
          : 'Discord / Online (yên lặng)',
    },
    {
      label: 'Sói Con (Đêm Cuồng Nộ)',
      value: wolfCubCount > 0 ? `Bật (${wolfCubCount} Sói Con)` : 'Tắt',
    },
    {
      label: 'Bỏ phiếu 2 vòng & Biện hộ',
      value: hostSettings.enableDefensePhase ? 'Bật (30s biện hộ)' : 'Tắt (1 vòng)',
    },
    {
      label: 'Bể Role ẩn',
      value: hostSettings.enableHiddenPool
        ? `Bật (+${hostSettings.hiddenPoolExtraCount} lá ẩn)`
        : 'Tắt',
    },
  ];

  if (hasPotentialWitch) {
    settingsLines.push({
      label: 'Phù Thủy tự cứu Đêm 1',
      value: hostSettings.witchCanSelfSaveNight1 ? 'Cho phép' : 'Cấm',
    });
  }

  const activeRoles: GuideRoleRow[] = [];
  const inactiveRoles: GuideRoleRow[] = [];
  for (const roleId of ROLE_ORDER) {
    const count = roleCounts[roleId] ?? 0;
    if (count > 0) {
      activeRoles.push(makeRoleRow(roleId, count));
    } else {
      inactiveRoles.push(makeRoleRow(roleId, 0));
    }
  }

  let hiddenPool: HiddenPoolGuideInfo | null = null;
  if (hostSettings.enableHiddenPool) {
    const breakdown = computeHiddenPoolBreakdown(roleCounts, hostSettings);
    const lockedRoles: GuideRoleRow[] = [];
    for (const roleId of ROLE_ORDER) {
      if (breakdown.lockedCounts[roleId] > 0) {
        lockedRoles.push(makeRoleRow(roleId, breakdown.lockedCounts[roleId]));
      }
    }
    const flexPoolRoles: GuideRoleRow[] = breakdown.flexRoleIds.map((roleId) =>
      makeRoleRow(roleId, null),
    );
    hiddenPool = {
      extraCount: breakdown.extraCount,
      lockedRoles,
      flexPoolRoles,
    };
  }

  // Dynamic night & morning order tailored to active/possible roles
  const night1Actors: string[] = [
    wolfCubCount > 0
      ? 'Sói chọn nạn nhân (bình thường 1, Đêm Cuồng Nộ tối đa 2)'
      : 'Sói chọn nạn nhân',
  ];
  if (hasPotentialGuard) night1Actors.push('Bảo Vệ che chắn (không trùng 2 đêm liền)');
  if (hasPotentialSeer) night1Actors.push('Tiên Tri soi 1 người');

  const nightSteps: string[] = [
    hostSettings.experienceMode === 'CAFE'
      ? `Nhịp Đêm 1 (Chế độ Cafe gọi loa lần lượt): Cả làng nhắm mắt → ${getCafeNight1OrderLabels(roleCounts, hostSettings).join(' → ')}.`
      : `Nhịp Đêm 1 (song song): ${night1Actors.join(' • ')}.`,
  ];

  if (hasPotentialWitch) {
    nightSteps.push(
      `Nhịp Đêm 2 (Phù Thủy): Xem nạn nhân Sói chọn để dùng 1 bình Cứu (tối đa 1 người kể cả Đêm Cuồng Nộ) hoặc 1 bình Độc (tối đa 1 bình/đêm${hostSettings.witchCanSelfSaveNight1 ? '' : ', cấm tự cứu Đêm 1'}).`,
    );
  }

  const morningChecks: string[] = [
    hasPotentialGuard && hasPotentialWitch
      ? 'So sánh nạn nhân Sói cắn với Bảo Vệ và Bình cứu Phù Thủy.'
      : hasPotentialGuard
        ? 'So sánh nạn nhân Sói cắn với mục tiêu được Bảo Vệ.'
        : hasPotentialWitch
          ? 'So sánh nạn nhân Sói cắn với Bình cứu Phù Thủy.'
          : 'Áp dụng nạn nhân Sói cắn.',
  ];
  if (hasPotentialCursed) {
    morningChecks.push(
      'Nếu Sói cắn trúng Bán Sói và không được cứu: Bán Sói không chết mà hóa Sói từ đêm sau (chỉ máy Bán Sói nhận tin mật).',
    );
  }
  if (hasPotentialWitch) {
    morningChecks.push('Áp dụng Bình độc Phù Thủy (vượt qua cả Bảo Vệ).');
  }
  if (wolfCubCount > 0) {
    morningChecks.push(
      'Nếu Sói Con chết (treo cổ, độc hoặc bắn trả): không lộ vai lúc chết, kích hoạt Đêm Cuồng Nộ cho đêm kế tiếp (đàn Sói được cắn tối đa 2 mục tiêu, không hồi tố cùng đêm, không cộng dồn).',
    );
  }
  if (hasPotentialHunter) {
    morningChecks.push(
      'Nếu Thợ Săn chết (Sói cắn, độc hoặc treo cổ): kích hoạt pha bắn trả 20 giây trước khi xét thắng/thua.',
    );
  }

  nightSteps.push(`Xử lý sáng hôm sau: ${morningChecks.join(' ')}`);

  const dayAndSpecialNotes: string[] = [
    'Thời gian chờ giả (Anti-leak): Dù vai chức năng đã chết, hệ thống vẫn chạy đúng khung giờ pha đêm để không lộ thông tin.',
  ];

  if (hostSettings.enableHiddenPool && hasPotentialWitch) {
    dayAndSpecialNotes.push(
      'Anti-leak Bể Role ẩn: Vì Phù Thủy nằm trong bể vai có thể xuất hiện, Nhịp Đêm 2 vẫn chạy đủ thời gian kể cả khi lá Phù Thủy bị giấu ngoài ván.',
    );
  }

  if (hostSettings.enableDefensePhase) {
    dayAndSpecialNotes.push(
      'Bỏ phiếu 2 vòng (Biện hộ 30s): Vòng 1 (Đề cử — hòa hoặc Bỏ qua = không ai lên bục) → Biện hộ 30s → Vòng 2 (Phán quyết Treo cổ / Tha, trừ người bị đề cử). Chỉ treo cổ khi phiếu Treo cổ > Tha.',
    );
  } else {
    dayAndSpecialNotes.push(
      'Bỏ phiếu ban ngày: Hòa phiếu hoặc đa số chọn Bỏ qua = không ai bị treo cổ.',
    );
  }

  if (hostSettings.voteVisibility === 'COUNT_ONLY') {
    dayAndSpecialNotes.push(
      hostSettings.enableDefensePhase
        ? 'Chống hùa theo đám đông: Cả phiếu Đề cử lẫn Phán quyết chỉ hiển thị tổng số phiếu, ẩn người bỏ phiếu.'
        : 'Chống hùa theo đám đông: Phiếu ban ngày chỉ hiển thị tổng số phiếu, ẩn người bỏ phiếu.',
    );
  }

  const safeStartWolves = Math.max(1, wolfCount);
  let wolvesExample = `Ví dụ bàn ${targetPlayerCount} người có ${safeStartWolves} Sói: phe Sói thắng ngay nếu cục diện xuống còn ${safeStartWolves} Sói – ${safeStartWolves} người phe khác.`;
  if (hasPotentialCursed && cursedWolfCount > 0) {
    wolvesExample += ` Nếu Bán Sói hóa Sói, phe Sói có thể đạt tối đa ${maxPossibleWolves} Sói (thắng khi còn ${maxPossibleWolves} Sói – ${maxPossibleWolves} người phe khác).`;
  }

  return {
    targetPlayerCount,
    presetId,
    presetName: PRESET_META[presetId].name,
    balanceSummary: {
      wolfCount,
      wolfCubCount,
      villageTeamCount,
      cursedWolfCount,
      tannerCount,
      maxPossibleWolves,
      settingsLines,
      warnings: validation.warnings,
      errors: validation.errors,
    },
    activeRoles,
    inactiveRoles,
    hiddenPool,
    nightSteps,
    dayAndSpecialNotes,
    winConditions: {
      villagers: 'Số Sói còn sống (kể cả Sói Con và Bán Sói đã hóa Sói) = 0.',
      wolves:
        'Số Sói còn sống ≥ số người phe khác còn sống (tính cả Bán Sói chưa hóa Sói và Thằng Ngố).',
      wolvesExample,
      tanner: hasPotentialTanner
        ? hostSettings.enableHiddenPool && tannerCount === 0
          ? 'Thằng Ngố (nếu xuất hiện từ Bể Role ẩn): Thắng đơn độc ngay lập tức nếu bị làng treo cổ ban ngày. Chết ban đêm hoặc bị Thợ Săn bắn KHÔNG thắng.'
          : 'Thằng Ngố (Phe thứ 3): Thắng đơn độc ngay lập tức nếu bị làng treo cổ ban ngày. Chết ban đêm hoặc bị Thợ Săn bắn KHÔNG thắng.'
        : null,
    },
  };
}

export function formatRulesSummaryForChat(guide: DynamicRulesGuide): string {
  const roleSectionLines = guide.hiddenPool
    ? [
        `Vai chắc chắn có mặt: ${guide.hiddenPool.lockedRoles
          .map((r) => `${r.countLabel} ${ROLE_META[r.roleId].shortName}`)
          .join(' • ')}`,
        `Bể vai có thể xuất hiện (+${guide.hiddenPool.extraCount} lá ẩn): ${guide.hiddenPool.flexPoolRoles
          .map((r) => `? ${ROLE_META[r.roleId].shortName}`)
          .join(' • ')}`,
      ]
    : [
        `Vai trò: ${guide.activeRoles
          .map((r) => `${r.countLabel} ${ROLE_META[r.roleId].shortName}`)
          .join(' • ')}`,
      ];

  const settingsPart = guide.balanceSummary.settingsLines
    .map((s) => `- ${s.label}: ${s.value}`)
    .join('\n');

  const lines = [
    `🐺 TÓM TẮT LUẬT MA SÓI (${guide.targetPlayerCount} NGƯỜI — ${guide.presetName})`,
    ...roleSectionLines,
    '',
    '⚙️ Cài đặt phòng:',
    settingsPart,
    '',
    '🌙 Thứ tự đêm & xử lý sáng:',
    ...guide.nightSteps.map((step, i) => `${i + 1}. ${step}`),
    '',
    '📌 Lưu ý đặc biệt:',
    ...guide.dayAndSpecialNotes.map((note) => `- ${note}`),
    '',
    '🏆 Điều kiện thắng:',
    `- Phe Dân: ${guide.winConditions.villagers}`,
    `- Phe Sói: ${guide.winConditions.wolves} ${guide.winConditions.wolvesExample}`,
  ];

  if (guide.winConditions.tanner) {
    lines.push(`- ${guide.winConditions.tanner}`);
  }

  lines.push('', 'Chúc cả làng chơi vui!');
  return lines.join('\n');
}

/**
 * Generates short, natural Vietnamese spoken sentences so Web Speech API reads
 * the current game's rules summary smoothly without browser truncation.
 */
export function buildRulesSpeechSegments(guide: DynamicRulesGuide): string[] {
  const segments: string[] = [];

  // 1. Overview
  if (guide.hiddenPool) {
    const lockedText = guide.hiddenPool.lockedRoles
      .map((r) => `${r.countLabel} ${ROLE_META[r.roleId].shortName}`)
      .join(', ');
    const flexText = guide.hiddenPool.flexPoolRoles
      .map((r) => ROLE_META[r.roleId].shortName)
      .join(', ');
    segments.push(
      `Tóm tắt luật Ma Sói bàn ${guide.targetPlayerCount} người, ${guide.presetName}. Ván này bật Bể Role ẩn với ${guide.hiddenPool.extraCount} lá giấu ngoài ván.`,
    );
    segments.push(`Vai chắc chắn có mặt gồm: ${lockedText}.`);
    segments.push(
      `Bể vai có thể xuất hiện gồm: ${flexText}, trong đó ${guide.hiddenPool.extraCount} lá sẽ nằm ngoài ván đến khi kết thúc.`,
    );
  } else {
    const roleText = guide.activeRoles
      .map((r) => `${r.countLabel} ${ROLE_META[r.roleId].shortName}`)
      .join(', ');
    segments.push(
      `Tóm tắt luật Ma Sói bàn ${guide.targetPlayerCount} người, ${guide.presetName}. Các vai trong ván gồm: ${roleText}.`,
    );
  }

  // 2. Concise explanation per relevant role
  const rowsToExplain = guide.hiddenPool
    ? [...guide.hiddenPool.lockedRoles, ...guide.hiddenPool.flexPoolRoles]
    : guide.activeRoles;

  const explained = new Set<string>();
  for (const row of rowsToExplain) {
    if (explained.has(row.roleId)) continue;
    explained.add(row.roleId);
    const meta = ROLE_META[row.roleId];
    switch (row.roleId) {
      case 'WOLF':
        segments.push('Sói thường: mỗi đêm cùng đàn chọn một người để cắn.');
        break;
      case 'WOLF_CUB':
        segments.push(
          'Sói Con: thuộc phe Sói. Nếu Sói Con chết, đêm kế tiếp đàn Sói được cắn tối đa hai mục tiêu.',
        );
        break;
      case 'CURSED_WOLF':
        segments.push(
          'Bán Sói: khởi đầu là Dân, Tiên Tri soi ra Dân. Bị Sói cắn mà không được cứu sẽ hóa Sói từ đêm sau.',
        );
        break;
      case 'SEER':
        segments.push('Tiên Tri: mỗi đêm soi một người để biết là Sói hay Dân.');
        break;
      case 'GUARD':
        segments.push(
          'Bảo Vệ: mỗi đêm che chắn một người khỏi nanh Sói, không lặp lại hai đêm liên tiếp.',
        );
        break;
      case 'HUNTER':
        segments.push('Thợ Săn: khi chết được bắn trả kéo theo một người còn sống.');
        break;
      case 'WITCH':
        segments.push(
          'Phù Thủy: có một bình cứu và một bình độc, mỗi đêm dùng tối đa một bình.',
        );
        break;
      case 'TANNER':
        segments.push(
          'Thằng Ngố: phe thứ ba, thắng đơn độc ngay nếu bị làng treo cổ ban ngày.',
        );
        break;
      default:
        segments.push(`${meta.name}: ${meta.shortDescription}`);
        break;
    }
  }

  // 3. Night & Day flow
  for (const step of guide.nightSteps) {
    segments.push(step.replace(/•/g, ', ').replace(/→/g, ' rồi đến '));
  }

  const discussionSetting = guide.balanceSummary.settingsLines.find((s) =>
    s.label.includes('Thời gian thảo luận'),
  );
  const voteRule = guide.dayAndSpecialNotes.find(
    (n) => n.startsWith('Bỏ phiếu 2 vòng') || n.startsWith('Bỏ phiếu ban ngày'),
  );
  if (discussionSetting && voteRule) {
    segments.push(
      `Ban ngày thảo luận ${discussionSetting.value}. ${voteRule.replace(/→/g, ' rồi đến ')}`,
    );
  }

  // 4. Win conditions
  segments.push(
    `Điều kiện thắng: Phe Dân thắng khi không còn Sói sống. Phe Sói thắng khi số Sói sống bằng hoặc nhiều hơn số người phe khác.`,
  );
  if (guide.winConditions.tanner) {
    segments.push('Riêng Thằng Ngố thắng đơn độc nếu bị treo cổ ban ngày.');
  }

  segments.push('Hết phần tóm tắt luật chơi. Chúc cả làng chơi vui!');
  return segments;
}

const ROLE_RULE_AUDIO_MAP: Record<RoleId, RuleAudioSegment> = {
  WOLF: {
    clipId: 'rule_role_wolf',
    text: 'Sói thường: mỗi đêm cùng đàn thức dậy chọn một người để cắn.',
  },
  WOLF_CUB: {
    clipId: 'rule_role_wolf_cub',
    text: 'Sói Con: thuộc phe Sói. Nếu Sói Con chết, đêm kế tiếp là Đêm Cuồng Nộ, đàn Sói được cắn tối đa hai mục tiêu.',
  },
  CURSED_WOLF: {
    clipId: 'rule_role_cursed',
    text: 'Bán Sói: khởi đầu là phe Dân, Tiên Tri soi ra Dân. Nếu bị Sói cắn mà không được cứu thì không chết mà hóa Sói từ đêm sau.',
  },
  SEER: {
    clipId: 'rule_role_seer',
    text: 'Tiên Tri: mỗi đêm soi một người để biết ngay người đó thuộc phe Sói hay phe Dân.',
  },
  GUARD: {
    clipId: 'rule_role_guard',
    text: 'Bảo Vệ: mỗi đêm che chắn một người khỏi nanh Sói, nhưng không được bảo vệ cùng một người hai đêm liên tiếp.',
  },
  HUNTER: {
    clipId: 'rule_role_hunter',
    text: 'Thợ Săn: khi bị loại vì bất kỳ lý do nào, được kích hoạt hai mươi giây bắn trả kéo theo một người còn sống.',
  },
  WITCH: {
    clipId: 'rule_role_witch',
    text: 'Phù Thủy: có một bình cứu và một bình độc vượt qua Bảo Vệ, mỗi đêm chỉ dùng tối đa một bình.',
  },
  TANNER: {
    clipId: 'rule_role_tanner',
    text: 'Thằng Ngố: phe thứ ba, thắng đơn độc ngay lập tức nếu bị cả làng treo cổ ban ngày.',
  },
  VILLAGER: {
    clipId: 'rule_role_villager',
    text: 'Dân Làng: không có kỹ năng ban đêm, tập trung suy luận và bỏ phiếu ban ngày để tìm Ma Sói.',
  },
};

/**
 * Builds an ordered list of pre-recorded Vietnamese neural MP3 clips + live captions
 * matching the current game's active roles and host settings.
 */
export function buildRulesAudioSegments(guide: DynamicRulesGuide): RuleAudioSegment[] {
  const segments: RuleAudioSegment[] = [
    {
      clipId: 'rule_intro',
      text: 'Chào mừng đến với Ma Sói Không Quản Trò. Sau đây là tóm tắt luật chơi cho ván đấu hiện tại.',
    },
  ];

  if (guide.hiddenPool) {
    segments.push({
      clipId: 'rule_hidden_pool',
      text: 'Lưu ý: ván này bật chế độ Bể Role ẩn. Toàn bộ Ma Sói và Tiên Tri chắc chắn có mặt; một đến hai vai linh hoạt sẽ bị giấu ngoài ván đến khi kết thúc.',
    });
  }

  const rows = guide.hiddenPool
    ? [...guide.hiddenPool.lockedRoles, ...guide.hiddenPool.flexPoolRoles]
    : guide.activeRoles;

  const seen = new Set<RoleId>();
  for (const row of rows) {
    if (seen.has(row.roleId)) continue;
    seen.add(row.roleId);
    segments.push(ROLE_RULE_AUDIO_MAP[row.roleId]);
  }

  segments.push({
    clipId: 'rule_night_flow',
    text: 'Ban đêm: Sói, Bảo Vệ và Tiên Tri hành động ở nhịp một. Nếu ván có Phù Thủy sẽ có thêm nhịp hai. Kể cả khi vai chức năng đã chết, đêm vẫn chạy đủ thời gian chờ giả để không lộ thông tin.',
  });

  const isTwoRoundVote = guide.dayAndSpecialNotes.some((n) =>
    n.startsWith('Bỏ phiếu 2 vòng'),
  );
  segments.push(
    isTwoRoundVote
      ? {
          clipId: 'rule_day_2round',
          text: 'Ban ngày bật bỏ phiếu hai vòng: vòng một đề cử một nghi phạm, tiếp theo có ba mươi giây biện hộ, rồi cả làng bỏ phiếu Treo cổ hoặc Tha.',
        }
      : {
          clipId: 'rule_day_1round',
          text: 'Ban ngày: cả làng thảo luận rồi bỏ phiếu treo cổ một người hoặc bỏ qua. Nếu hòa phiếu thì không ai bị treo cổ.',
        },
  );

  segments.push({
    clipId: 'rule_win_villagers',
    text: 'Điều kiện thắng của Phe Dân: loại toàn bộ Ma Sói, kể cả Sói Con và Bán Sói đã hóa Sói.',
  });
  segments.push({
    clipId: 'rule_win_wolves',
    text: 'Điều kiện thắng của Phe Sói: khi số Sói còn sống bằng hoặc lớn hơn số người phe khác còn sống.',
  });

  if (guide.winConditions.tanner) {
    segments.push({
      clipId: 'rule_win_tanner',
      text: 'Và nhớ cẩn thận Thằng Ngố: nếu cả làng treo cổ nhầm Thằng Ngố ban ngày, Thằng Ngố sẽ thắng ngay lập tức.',
    });
  }

  segments.push({
    clipId: 'rule_outro',
    text: 'Chúc cả làng chơi vui vẻ và suy luận thật sắc bén!',
  });

  return segments;
}
