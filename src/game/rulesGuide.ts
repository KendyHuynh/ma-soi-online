import { getCafeNight1OrderLabels } from './cafeSchedule';
import {
  PRESET_META,
  ROLE_META,
  ROLE_ORDER,
  validateRoleConfig,
} from './roles';
import type { HostSettings, PresetId, RoleCounts, RoleId } from './types';

export interface GuideRoleRow {
  roleId: RoleId;
  name: string;
  count: number;
  factionLabel: string;
  faction: 'WOLF' | 'VILLAGER' | 'NEUTRAL';
  note: string;
  badgeClass: string;
}

export interface GuideSettingLine {
  label: string;
  value: string;
}

export interface DynamicRulesGuide {
  targetPlayerCount: number;
  presetId: PresetId;
  presetName: string;
  balanceSummary: {
    wolfCount: number;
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
  nightSteps: string[];
  dayAndSpecialNotes: string[];
  winConditions: {
    villagers: string;
    wolves: string;
    wolvesExample: string;
    tanner: string | null;
  };
}

export function buildDynamicRulesGuide(
  targetPlayerCount: number,
  roleCounts: RoleCounts,
  hostSettings: HostSettings,
  presetId: PresetId,
): DynamicRulesGuide {
  const validation = validateRoleConfig(roleCounts, targetPlayerCount, presetId);
  const wolfCount = roleCounts.WOLF;
  const cursedWolfCount = roleCounts.CURSED_WOLF;
  const tannerCount = roleCounts.TANNER;
  const hasWitch = roleCounts.WITCH > 0;
  const hasGuard = roleCounts.GUARD > 0;
  const hasSeer = roleCounts.SEER > 0;
  const hasHunter = roleCounts.HUNTER > 0;
  const hasCursed = cursedWolfCount > 0;
  const hasTanner = tannerCount > 0;
  const villageTeamCount =
    roleCounts.SEER +
    roleCounts.GUARD +
    roleCounts.HUNTER +
    roleCounts.WITCH +
    roleCounts.VILLAGER +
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
  ];

  if (hasWitch) {
    settingsLines.push({
      label: 'Phù Thủy tự cứu Đêm 1',
      value: hostSettings.witchCanSelfSaveNight1 ? 'Cho phép' : 'Cấm',
    });
  }

  const activeRoles: GuideRoleRow[] = [];
  const inactiveRoles: GuideRoleRow[] = [];

  for (const roleId of ROLE_ORDER) {
    const meta = ROLE_META[roleId];
    const count = roleCounts[roleId] ?? 0;
    const row: GuideRoleRow = {
      roleId,
      name: meta.name,
      count,
      factionLabel: meta.factionLabel,
      faction: meta.faction,
      note: `${meta.shortDescription} ${meta.specialNote}`,
      badgeClass: meta.badgeClass,
    };
    if (count > 0) {
      activeRoles.push(row);
    } else {
      inactiveRoles.push(row);
    }
  }

  // Dynamic night & morning order tailored to active roles
  const night1Actors: string[] = ['Sói chọn nạn nhân'];
  if (hasGuard) night1Actors.push('Bảo Vệ che chắn (không trùng 2 đêm liền)');
  if (hasSeer) night1Actors.push('Tiên Tri soi 1 người');

  const nightSteps: string[] = [
    hostSettings.experienceMode === 'CAFE'
      ? `Nhịp Đêm 1 (Chế độ Cafe gọi loa lần lượt): Cả làng nhắm mắt → ${getCafeNight1OrderLabels(roleCounts).join(' → ')}.`
      : `Nhịp Đêm 1 (song song): ${night1Actors.join(' • ')}.`,
  ];

  if (hasWitch) {
    nightSteps.push(
      `Nhịp Đêm 2 (Phù Thủy): Xem nạn nhân Sói chọn để dùng 1 bình Cứu hoặc 1 bình Độc (tối đa 1 bình/đêm${hostSettings.witchCanSelfSaveNight1 ? '' : ', cấm tự cứu Đêm 1'}).`,
    );
  }

  const morningChecks: string[] = [
    hasGuard && hasWitch
      ? 'So sánh nạn nhân Sói cắn với Bảo Vệ và Bình cứu Phù Thủy.'
      : hasGuard
        ? 'So sánh nạn nhân Sói cắn với mục tiêu được Bảo Vệ.'
        : hasWitch
          ? 'So sánh nạn nhân Sói cắn với Bình cứu Phù Thủy.'
          : 'Áp dụng nạn nhân Sói cắn.',
  ];
  if (hasCursed) {
    morningChecks.push(
      'Nếu Sói cắn trúng Bán Sói và không được cứu: Bán Sói không chết mà hóa Sói từ đêm sau (chỉ máy Bán Sói nhận tin mật).',
    );
  }
  if (hasWitch) {
    morningChecks.push('Áp dụng Bình độc Phù Thủy (vượt qua cả Bảo Vệ).');
  }
  if (hasHunter) {
    morningChecks.push(
      'Nếu Thợ Săn chết (Sói cắn, độc hoặc treo cổ): kích hoạt pha bắn trả 20 giây trước khi xét thắng/thua.',
    );
  }

  nightSteps.push(`Xử lý sáng hôm sau: ${morningChecks.join(' ')}`);

  const dayAndSpecialNotes: string[] = [
    'Thời gian chờ giả (Anti-leak): Dù vai chức năng đã chết, hệ thống vẫn chạy đúng khung giờ pha đêm để không lộ thông tin.',
    'Bỏ phiếu ban ngày: Hòa phiếu hoặc đa số chọn Bỏ qua = không ai bị treo cổ.',
  ];
  if (hostSettings.voteVisibility === 'COUNT_ONLY') {
    dayAndSpecialNotes.push(
      'Chống hùa theo đám đông: Phiếu ban ngày chỉ hiển thị tổng số phiếu, ẩn người bỏ phiếu.',
    );
  }

  const safeStartWolves = Math.max(1, wolfCount);
  let wolvesExample = `Ví dụ bàn ${targetPlayerCount} người có ${safeStartWolves} Sói: phe Sói thắng ngay nếu cục diện xuống còn ${safeStartWolves} Sói – ${safeStartWolves} người phe khác.`;
  if (hasCursed) {
    wolvesExample += ` Nếu Bán Sói hóa Sói, phe Sói có thể đạt tối đa ${maxPossibleWolves} Sói (thắng khi còn ${maxPossibleWolves} Sói – ${maxPossibleWolves} người phe khác).`;
  }

  return {
    targetPlayerCount,
    presetId,
    presetName: PRESET_META[presetId].name,
    balanceSummary: {
      wolfCount,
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
    nightSteps,
    dayAndSpecialNotes,
    winConditions: {
      villagers: 'Số Sói còn sống (kể cả Bán Sói đã hóa Sói) = 0.',
      wolves: 'Số Sói còn sống ≥ số người phe khác còn sống (tính cả Bán Sói chưa hóa Sói và Thằng Ngố).',
      wolvesExample,
      tanner: hasTanner
        ? 'Thằng Ngố (Phe thứ 3): Thắng đơn độc ngay lập tức nếu bị làng treo cổ ban ngày. Chết ban đêm hoặc bị Thợ Săn bắn KHÔNG thắng.'
        : null,
    },
  };
}

export function formatRulesSummaryForChat(guide: DynamicRulesGuide): string {
  const roleLine = guide.activeRoles
    .map((r) => `${r.count} ${ROLE_META[r.roleId].shortName}`)
    .join(' • ');

  const settingsPart = guide.balanceSummary.settingsLines
    .map((s) => `- ${s.label}: ${s.value}`)
    .join('\n');

  const lines = [
    `🐺 TÓM TẮT LUẬT MA SÓI (${guide.targetPlayerCount} NGƯỜI — ${guide.presetName})`,
    `Vai trò: ${roleLine}`,
    '',
    '⚙️ Cài đặt phòng:',
    settingsPart,
    '',
    '🌙 Thứ tự đêm & xử lý sáng:',
    ...guide.nightSteps.map((step, i) => `${i + 1}. ${step}`),
    '',
    '🏆 Điều kiện thắng:',
    `- Phe Dân: ${guide.winConditions.villagers}`,
    `- Phe Sói: ${guide.winConditions.wolves} ${guide.winConditions.wolvesExample}`,
  ];

  if (guide.winConditions.tanner) {
    lines.push(`- ${guide.winConditions.tanner}`);
  }

  lines.push('', 'ℹ️ Hòa phiếu ban ngày = không ai bị treo cổ. Chúc cả làng chơi vui!');
  return lines.join('\n');
}
