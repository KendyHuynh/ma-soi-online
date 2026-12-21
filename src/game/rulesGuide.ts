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
