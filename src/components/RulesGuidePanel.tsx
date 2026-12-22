import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Moon,
  ShieldAlert,
  Square,
  Trophy,
  Volume2,
} from 'lucide-react';
import {
  buildDynamicRulesGuide,
  buildRulesAudioSegments,
  formatRulesSummaryForChat,
} from '../game/rulesGuide';
import type { HostSettings, PresetId, RoleCounts } from '../game/types';
import {
  playVietnameseClipSequence,
  type CafeSpeechRate,
} from '../services/cafeAudio';

interface RulesGuidePanelProps {
  targetPlayerCount: number;
  roleCounts: RoleCounts;
  hostSettings: HostSettings;
  presetId: PresetId;
  /** In Lobby, starts collapsed into a compact summary bar */
  collapsible?: boolean;
  defaultExpanded?: boolean;
  /** Optional external signal (e.g. modal closed) to stop speaking */
  isOpen?: boolean;
}

const SPEED_OPTIONS: Array<{ value: CafeSpeechRate; label: string }> = [
  { value: 0.85, label: 'Chậm' },
  { value: 1, label: 'Chuẩn' },
  { value: 1.15, label: 'Nhanh' },
];

export function RulesGuidePanel({
  targetPlayerCount,
  roleCounts,
  hostSettings,
  presetId,
  collapsible = false,
  defaultExpanded = true,
  isOpen = true,
}: RulesGuidePanelProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [showZeroRoles, setShowZeroRoles] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechIndex, setSpeechIndex] = useState(0);
  const [speechText, setSpeechText] = useState('');
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [speechRate, setSpeechRate] = useState<CafeSpeechRate>(1);
  const stopSpeechRef = useRef<(() => void) | null>(null);
  const tableCaptionId = useId();
  const panelBodyId = useId();

  const guide = useMemo(
    () => buildDynamicRulesGuide(targetPlayerCount, roleCounts, hostSettings, presetId),
    [targetPlayerCount, roleCounts, hostSettings, presetId],
  );

  const speechSegments = useMemo(() => buildRulesAudioSegments(guide), [guide]);

  const stopSpeaking = () => {
    stopSpeechRef.current?.();
    stopSpeechRef.current = null;
    setIsSpeaking(false);
    setSpeechText('');
  };

  // Stop speech when unmounting, closing modal, or changing game config
  useEffect(() => {
    if (!isOpen) {
      stopSpeaking();
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      stopSpeechRef.current?.();
    };
  }, []);

  useEffect(() => {
    if (isSpeaking) {
      stopSpeaking();
    }
  }, [targetPlayerCount, presetId, roleCounts, hostSettings.enableDefensePhase, hostSettings.enableHiddenPool, hostSettings.enableWolfCub]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleToggleSpeech = (e: React.MouseEvent, overrideRate?: CafeSpeechRate) => {
    e.stopPropagation();
    if (isSpeaking && overrideRate === undefined) {
      stopSpeaking();
      return;
    }
    stopSpeaking();
    setSpeechError(null);
    const rate = overrideRate ?? speechRate;
    setIsSpeaking(true);
    setSpeechIndex(0);
    setSpeechText(speechSegments[0]?.text ?? '');

    stopSpeechRef.current = playVietnameseClipSequence(speechSegments, {
      rate,
      onSegmentChange: (idx, text) => {
        setSpeechIndex(idx);
        setSpeechText(text);
      },
      onEnd: () => {
        stopSpeechRef.current = null;
        setIsSpeaking(false);
        setSpeechText('');
      },
      onError: (reason) => {
        stopSpeechRef.current = null;
        setIsSpeaking(false);
        setSpeechText('');
        setSpeechError(reason);
      },
    });
  };

  const handleCopySummary = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const text = formatRulesSummaryForChat(guide);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const displayedRoles =
    presetId === 'CUSTOM' && showZeroRoles
      ? [...guide.activeRoles, ...guide.inactiveRoles]
      : guide.activeRoles;

  const isExpanded = !collapsible || expanded;

  return (
    <section
      className="surface-card rounded-2xl overflow-hidden"
      aria-label="Bảng hướng dẫn luật chơi động"
    >
      {/* Header / Compact Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[#141b29] border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <BookOpen className="w-4 h-4 text-[var(--moon)] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] leading-tight">
              Luật chơi động ({targetPlayerCount} người)
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              <span className="text-red-300 font-medium">{guide.balanceSummary.wolfCount} Sói</span>
              {' • '}
              <span className="text-sky-200 font-medium">{guide.balanceSummary.villageTeamCount} phe Dân</span>
              {guide.balanceSummary.cursedWolfCount > 0 && (
                <span className="text-orange-300"> ({guide.balanceSummary.cursedWolfCount} Bán Sói)</span>
              )}
              {guide.balanceSummary.tannerCount > 0 && (
                <span className="text-amber-300"> • {guide.balanceSummary.tannerCount} Thằng Ngố</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleSpeech}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              isSpeaking
                ? 'border-amber-500 bg-amber-950/60 text-amber-200 hover:bg-amber-900/60'
                : 'border-amber-700/60 bg-amber-950/30 text-amber-200 hover:border-amber-400'
            }`}
            title="Đọc tóm tắt luật chơi của đúng bàn hiện tại bằng giọng tiếng Việt"
          >
            {isSpeaking ? (
              <>
                <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                <span>Dừng đọc</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <span>Nghe tóm tắt luật</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--moon)] transition-colors"
            title="Sao chép tóm tắt luật để dán vào Discord hoặc Zalo"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span className="text-emerald-300">Đã sao chép!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[var(--moon)]" aria-hidden="true" />
                <span>Sao chép tóm tắt (Discord/Zalo)</span>
              </>
            )}
          </button>

          {collapsible && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={isExpanded}
              aria-controls={panelBodyId}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[#0f1420] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-white transition-colors"
            >
              <span>{isExpanded ? 'Thu gọn' : 'Xem luật'}</span>
              {isExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Live spoken summary caption bar */}
      {(isSpeaking || speechError) && (
        <div
          role="status"
          aria-live="polite"
          className={`px-4 py-2.5 border-b border-[var(--border-subtle)] text-xs space-y-2 ${
            speechError ? 'bg-red-950/35 text-red-200' : 'bg-amber-950/25 text-amber-100'
          }`}
        >
          {speechError ? (
            <p>{speechError}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    Đang đọc {speechIndex + 1}/{speechSegments.length}
                  </span>
                </span>
                <div className="flex items-center gap-1">
                  {SPEED_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={(e) => {
                        setSpeechRate(opt.value);
                        handleToggleSpeech(e, opt.value);
                      }}
                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                        speechRate === opt.value
                          ? 'border-amber-400 bg-amber-900/60 text-amber-100'
                          : 'border-[var(--border-subtle)] bg-[#0f1420] text-[var(--text-muted)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={stopSpeaking}
                    className="ml-1 rounded-md border border-red-700/60 bg-red-950/50 px-2 py-0.5 text-[10px] font-semibold text-red-200"
                  >
                    Dừng
                  </button>
                </div>
              </div>
              <p className="leading-relaxed text-amber-50/95">{speechText}</p>
            </>
          )}
        </div>
      )}

      {isExpanded && (
        <div id={panelBodyId} className="p-4 space-y-5 text-sm">
          {/* Block 1: Balance Summary & Settings */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--moon)]">
              1. Tóm tắt cân bằng & cài đặt phòng
            </h4>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {guide.balanceSummary.settingsLines.map((line) => (
                <div
                  key={line.label}
                  className="rounded-xl bg-[#0e131e] border border-[var(--border-subtle)] px-3 py-2"
                >
                  <div className="text-[11px] text-[var(--text-muted)]">{line.label}</div>
                  <div className="text-xs font-semibold text-[var(--text-primary)] mt-0.5">
                    {line.value}
                  </div>
                </div>
              ))}
            </div>

            {guide.balanceSummary.errors.map((err) => (
              <div
                key={err}
                className="flex items-start gap-2 rounded-xl border border-red-700/60 bg-red-950/40 px-3 py-2 text-xs text-red-200"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 text-red-400 mt-0.5" aria-hidden="true" />
                <span>{err}</span>
              </div>
            ))}

            {guide.balanceSummary.warnings.map((warn) => (
              <div
                key={warn}
                className="flex items-start gap-2 rounded-xl border border-amber-700/50 bg-amber-950/35 px-3 py-2 text-xs text-amber-200"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" aria-hidden="true" />
                <span>{warn}</span>
              </div>
            ))}
          </div>

          {/* Block 2: Active Roles Responsive Table (or Hidden Pool split) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--moon)]">
                {guide.hiddenPool
                  ? '2. Cơ cấu vai trò (Chế độ Bể Role ẩn)'
                  : '2. Vai trò đang có trong ván'}
              </h4>
              {!guide.hiddenPool && presetId === 'CUSTOM' && guide.inactiveRoles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowZeroRoles((v) => !v)}
                  className="text-xs font-medium text-[var(--moon)] hover:underline"
                >
                  {showZeroRoles
                    ? 'Ẩn vai đang = 0'
                    : `Xem cả vai đang = 0 (${guide.inactiveRoles.length})`}
                </button>
              )}
            </div>

            {guide.hiddenPool ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-emerald-300">
                    Vai chắc chắn có mặt
                  </div>
                  <div
                    tabIndex={0}
                    role="region"
                    aria-labelledby={tableCaptionId}
                    className="rules-table-wrapper"
                  >
                    <table className="rules-table">
                      <caption id={tableCaptionId} className="sr-only">
                        Các vai trò chắc chắn có mặt trong bàn {targetPlayerCount} người
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">Vai trò</th>
                          <th scope="col">SL</th>
                          <th scope="col">Phe</th>
                          <th scope="col">Chức năng & Lưu ý đặc biệt</th>
                        </tr>
                      </thead>
                      <tbody>
                        {guide.hiddenPool.lockedRoles.map((row) => (
                          <tr key={row.roleId}>
                            <th scope="row">{row.name}</th>
                            <td data-label="Số lượng" className="font-mono-num font-semibold">
                              {row.countLabel}
                            </td>
                            <td data-label="Phe">
                              <span
                                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${row.badgeClass}`}
                              >
                                {row.factionLabel}
                              </span>
                            </td>
                            <td data-label="Chức năng & Lưu ý" className="text-xs text-[var(--text-secondary)]">
                              {row.note}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-amber-300">
                    Bể vai có thể xuất hiện (+{guide.hiddenPool.extraCount} lá ẩn ngoài ván)
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Các vai dưới đây được trộn cùng {guide.hiddenPool.extraCount} lá dự phòng; đúng {guide.hiddenPool.extraCount} lá sẽ bị giấu ngoài ván cho tới khi kết thúc (chống mass claim).
                  </p>
                  <div className="rules-table-wrapper">
                    <table className="rules-table">
                      <thead>
                        <tr>
                          <th scope="col">Vai trò</th>
                          <th scope="col">SL</th>
                          <th scope="col">Phe</th>
                          <th scope="col">Chức năng & Lưu ý đặc biệt</th>
                        </tr>
                      </thead>
                      <tbody>
                        {guide.hiddenPool.flexPoolRoles.map((row) => (
                          <tr key={row.roleId}>
                            <th scope="row">{row.name}</th>
                            <td data-label="Số lượng" className="font-mono-num font-bold text-amber-300">
                              ?
                            </td>
                            <td data-label="Phe">
                              <span
                                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${row.badgeClass}`}
                              >
                                {row.factionLabel}
                              </span>
                            </td>
                            <td data-label="Chức năng & Lưu ý" className="text-xs text-[var(--text-secondary)]">
                              {row.note}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby={tableCaptionId}
                className="rules-table-wrapper"
              >
                <table className="rules-table">
                  <caption id={tableCaptionId} className="sr-only">
                    Danh sách vai trò và chức năng cho bàn {targetPlayerCount} người
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Vai trò</th>
                      <th scope="col">SL</th>
                      <th scope="col">Phe</th>
                      <th scope="col">Chức năng & Lưu ý đặc biệt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedRoles.map((row) => (
                      <tr key={row.roleId} className={row.count === 0 ? 'opacity-55' : ''}>
                        <th scope="row">{row.name}</th>
                        <td data-label="Số lượng" className="font-mono-num font-semibold">
                          {row.countLabel}
                        </td>
                        <td data-label="Phe">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${row.badgeClass}`}
                          >
                            {row.factionLabel}
                          </span>
                        </td>
                        <td data-label="Chức năng & Lưu ý" className="text-xs text-[var(--text-secondary)]">
                          {row.note}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Block 3: Dynamic Night & Morning Sequence */}
          <div className="space-y-2">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--moon)]">
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>3. Thứ tự pha Đêm & Xử lý sáng hôm sau</span>
            </h4>
            <ol className="space-y-1.5 list-decimal list-inside text-xs leading-relaxed text-[var(--text-secondary)]">
              {guide.nightSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <div className="rounded-xl bg-[#0e131e] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-muted)] space-y-1">
              {guide.dayAndSpecialNotes.map((note) => (
                <p key={note}>• {note}</p>
              ))}
            </div>
          </div>

          {/* Block 4: Dynamic Win Conditions */}
          <div className="space-y-2">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--moon)]">
              <Trophy className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              <span>4. Điều kiện thắng</span>
            </h4>
            <div className="space-y-2 text-xs leading-relaxed">
              <div className="rounded-xl border border-sky-800/40 bg-sky-950/25 px-3 py-2 text-sky-100">
                <strong className="text-sky-300">Phe Dân:</strong> {guide.winConditions.villagers}
              </div>
              <div className="rounded-xl border border-red-800/45 bg-red-950/25 px-3 py-2 text-red-100">
                <strong className="text-red-300">Phe Sói:</strong> {guide.winConditions.wolves}{' '}
                <span className="text-red-200/90">{guide.winConditions.wolvesExample}</span>
              </div>
              {guide.winConditions.tanner && (
                <div className="rounded-xl border border-amber-600/50 bg-amber-950/30 px-3 py-2 text-amber-100">
                  <strong className="text-amber-300">Phe thứ 3:</strong> {guide.winConditions.tanner}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
