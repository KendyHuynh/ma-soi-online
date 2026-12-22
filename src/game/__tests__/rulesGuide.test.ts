import { describe, expect, it } from 'vitest';
import {
  computePresetRoles,
  createDefaultHostSettings,
  emptyRoleCounts,
} from '../roles';
import {
  buildDynamicRulesGuide,
  buildRulesAudioSegments,
  buildRulesSpeechSegments,
  formatRulesSummaryForChat,
} from '../rulesGuide';

describe('Dynamic rules guide', () => {
  it('hides Witch step and Witch self-save setting when preset has no Witch', () => {
    const roles = computePresetRoles('STANDARD', 7);
    const settings = createDefaultHostSettings(7);
    const guide = buildDynamicRulesGuide(7, roles, settings, 'STANDARD');

    expect(guide.activeRoles.some((r) => r.roleId === 'WITCH')).toBe(false);
    expect(guide.nightSteps.some((s) => s.includes('Phù Thủy'))).toBe(false);
    expect(
      guide.balanceSummary.settingsLines.some((s) => s.label.includes('Phù Thủy')),
    ).toBe(false);
    expect(guide.winConditions.wolvesExample).toContain('2 Sói – 2 người phe khác');
    expect(guide.winConditions.tanner).toBeNull();
  });

  it('includes Witch step, self-save rule, and Tanner win line in CHAOS mode', () => {
    const roles = computePresetRoles('CHAOS', 12);
    const settings = { ...createDefaultHostSettings(12), witchCanSelfSaveNight1: true };
    const guide = buildDynamicRulesGuide(12, roles, settings, 'CHAOS');

    expect(guide.nightSteps.some((s) => s.includes('Nhịp Đêm 2 (Phù Thủy)'))).toBe(true);
    expect(
      guide.balanceSummary.settingsLines.find((s) => s.label.includes('Phù Thủy'))?.value,
    ).toBe('Cho phép');
    expect(guide.winConditions.tanner).toBeTruthy();

    const text = formatRulesSummaryForChat(guide);
    expect(text).toContain('12 NGƯỜI');
    expect(text).toContain('Thằng Ngố');
  });

  it('updates warnings and inactive roles for CURSED (5p) and CUSTOM modes', () => {
    const cursed5 = computePresetRoles('CURSED', 5);
    const guide5 = buildDynamicRulesGuide(5, cursed5, createDefaultHostSettings(5), 'CURSED');
    expect(guide5.balanceSummary.warnings.length).toBeGreaterThan(0);
    expect(guide5.nightSteps.some((s) => s.includes('Bán Sói'))).toBe(true);

    const custom = emptyRoleCounts();
    custom.WOLF = 5;
    custom.SEER = 1;
    custom.VILLAGER = 14;
    const guide20 = buildDynamicRulesGuide(20, custom, createDefaultHostSettings(20), 'CUSTOM');
    expect(guide20.activeRoles).toHaveLength(3);
    expect(guide20.inactiveRoles).toHaveLength(6);
    expect(guide20.winConditions.wolvesExample).toContain('5 Sói – 5 người phe khác');
  });

  it('builds natural spoken Vietnamese summary segments for standard and advanced configs', () => {
    const roles = computePresetRoles('CHAOS', 10, { enableWolfCub: true });
    const settings = {
      ...createDefaultHostSettings(10),
      enableWolfCub: true,
      enableDefensePhase: true,
      enableHiddenPool: true,
      hiddenPoolExtraCount: 1 as const,
      hiddenPoolExtraRoles: ['GUARD' as const],
    };
    const guide = buildDynamicRulesGuide(10, roles, settings, 'CHAOS');
    const segments = buildRulesSpeechSegments(guide);

    expect(segments.length).toBeGreaterThan(5);
    expect(segments[0]).toContain('Bể Role ẩn');
    expect(segments.some((s) => s.includes('Sói Con'))).toBe(true);
    expect(segments.some((s) => s.includes('Thằng Ngố'))).toBe(true);
    expect(segments.some((s) => s.includes('Biện hộ 30s'))).toBe(true);
    expect(segments.some((s) => s.includes('Điều kiện thắng'))).toBe(true);

    const audioSegments = buildRulesAudioSegments(guide);
    const clipIds = audioSegments.map((s) => s.clipId);
    expect(clipIds[0]).toBe('rule_intro');
    expect(clipIds).toContain('rule_hidden_pool');
    expect(clipIds).toContain('rule_role_wolf_cub');
    expect(clipIds).toContain('rule_role_tanner');
    expect(clipIds).toContain('rule_day_2round');
    expect(clipIds).toContain('rule_win_tanner');
    expect(clipIds[clipIds.length - 1]).toBe('rule_outro');
  });
});
