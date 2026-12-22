import { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Link2,
  Minus,
  Play,
  Plus,
  Share2,
  Trash2,
  UserMinus,
  Volume2,
  AlertCircle,
} from 'lucide-react';
import {
  HIDDEN_POOL_CANDIDATES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PRESET_META,
  ROLE_META,
  ROLE_ORDER,
  canEnableWolfCubForPreset,
  couldRoleAppearInMatch,
  suggestDiscussionMinutes,
  suggestEnableWolfCub,
  validateRoleConfig,
} from '../game/roles';
import type {
  HostSettings,
  PresetId,
  RoleCounts,
  RoleId,
  RoomDoc,
  TransportMode,
} from '../game/types';
import {
  CAFE_PREVIEW_CUES,
  playCueWithOptionalVoice,
  playSoundEffect,
  unlockCafeAudio,
  type CafeAudioPrefs,
  type CafeSpeechRate,
} from '../services/cafeAudio';
import type { LobbyConfigPatch } from '../services/roomTransport';
import { buildRoomInviteMessage, buildRoomInviteUrl } from '../utils/inviteLink';
import { RulesGuidePanel } from './RulesGuidePanel';

interface LobbyViewProps {
  room: RoomDoc;
  currentUid: string;
  transportMode: TransportMode;
  audioPrefs: CafeAudioPrefs;
  onUpdateAudioPrefs: (patch: Partial<CafeAudioPrefs>) => void;
  onUpdateConfig: (patch: LobbyConfigPatch) => Promise<void>;
  onKickPlayer: (targetUid: string) => Promise<void>;
  onFillBots: () => Promise<void>;
  onClearBots: () => Promise<void>;
  onStartGame: () => Promise<void>;
}

const QUICK_COUNTS = [5, 7, 10, 12, 16, 20];
const PRESET_LIST: PresetId[] = ['STANDARD', 'CURSED', 'CHAOS', 'CUSTOM'];
const LAST_WORDS_OPTIONS: Array<0 | 10 | 15 | 20> = [0, 10, 15, 20];
const SPEECH_RATE_OPTIONS: Array<{ value: CafeSpeechRate; label: string }> = [
  { value: 0.85, label: 'Chậm' },
  { value: 1, label: 'Chuẩn' },
  { value: 1.15, label: 'Nhanh' },
];

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function LobbyView({
  room,
  currentUid,
  transportMode,
  audioPrefs,
  onUpdateAudioPrefs,
  onUpdateConfig,
  onKickPlayer,
  onFillBots,
  onClearBots,
  onStartGame,
}: LobbyViewProps) {
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState<'none' | 'link' | 'code'>('none');

  const isHost = room.hostUid === currentUid;
  const playerList = Object.values(room.players).sort((a, b) => a.joinedAt - b.joinedAt);
  const joinedCount = playerList.length;
  const botCount = playerList.filter((p) => p.isBot).length;
  const canMatchJoined =
    joinedCount >= MIN_PLAYERS &&
    joinedCount <= MAX_PLAYERS &&
    joinedCount !== room.targetPlayerCount;

  const validation = validateRoleConfig(
    room.roleCounts,
    room.targetPlayerCount,
    room.preset,
    room.hostSettings,
  );
  const canStart = isHost && joinedCount === room.targetPlayerCount && validation.valid;
  const suggestedMins = suggestDiscussionMinutes(room.targetPlayerCount);
  const canToggleWolfCub =
    room.preset === 'CUSTOM'
      ? false
      : canEnableWolfCubForPreset(room.preset, room.targetPlayerCount);
  const wolfCubSuggested = suggestEnableWolfCub(room.targetPlayerCount);
  const hasPotentialWitch = couldRoleAppearInMatch(
    room.roleCounts,
    room.hostSettings,
    'WITCH',
  );

  const runSafe = async (fn: () => Promise<void>) => {
    setActionError(null);
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Thao tác thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const flashCopied = (kind: 'link' | 'code') => {
    setCopiedInvite(kind);
    window.setTimeout(() => {
      setCopiedInvite((prev) => (prev === kind ? 'none' : prev));
    }, 2000);
  };

  const handleCopyCode = async () => {
    const ok = await copyTextSafe(room.roomCode);
    if (ok) flashCopied('code');
  };

  const handleCopyInviteLink = async () => {
    const url = buildRoomInviteUrl(room.roomCode);
    const ok = await copyTextSafe(url);
    if (ok) flashCopied('link');
  };

  const handleShareInvite = async () => {
    const url = buildRoomInviteUrl(room.roomCode);
    const message = buildRoomInviteMessage(room.roomCode);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Ma Sói Online',
          text: `Mời bạn vào chơi Ma Sói Online! Mã phòng: ${room.roomCode}`,
          url,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        // Fallback to copying message if share fails for non-cancel reason
      }
    }
    const ok = await copyTextSafe(message);
    if (ok) flashCopied('link');
  };

  const handleTargetCountChange = (nextCount: number) => {
    if (!isHost) return;
    const clamped = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, nextCount));
    if (clamped < joinedCount) {
      setActionError(
        `Hiện có ${joinedCount} người trong phòng. Hãy kích bớt trước khi giảm mục tiêu xuống ${clamped}.`,
      );
      return;
    }
    void runSafe(() =>
      onUpdateConfig({
        targetPlayerCount: clamped,
        hostSettings: { discussionMinutes: suggestDiscussionMinutes(clamped) },
      }),
    );
  };

  const handleCustomRoleDelta = (roleId: RoleId, delta: number) => {
    if (!isHost) return;
    const current = room.roleCounts[roleId] ?? 0;
    const nextVal = Math.max(0, Math.min(MAX_PLAYERS, current + delta));
    if (nextVal === current) return;
    const nextCounts: RoleCounts = {
      ...room.roleCounts,
      [roleId]: nextVal,
    };
    void runSafe(() =>
      onUpdateConfig({
        preset: 'CUSTOM',
        roleCounts: nextCounts,
      }),
    );
  };

  const handleSettingChange = (partial: Partial<HostSettings>) => {
    if (!isHost) return;
    void runSafe(() => onUpdateConfig({ hostSettings: partial }));
  };

  return (
    <div className="mx-auto max-w-3xl px-3 sm:px-4 py-4 pb-28 space-y-4">
      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-700/60 bg-red-950/45 px-3 py-2.5 text-xs text-red-200"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Invite Friends Card */}
      <section className="surface-elevated rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <Link2 className="w-4 h-4 text-[var(--moon)]" aria-hidden="true" />
              <span>Mời bạn bè vào phòng</span>
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Mã phòng 5 ký tự hoặc gửi link mời trực tiếp
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[#0c111c] px-3 py-1.5 hover:border-[var(--moon)] transition-colors"
            title="Bấm để sao chép mã phòng"
          >
            <span className="font-mono-num text-xl font-bold tracking-[0.2em] text-[var(--moon)]">
              {room.roomCode}
            </span>
            {copiedInvite === 'code' ? (
              <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="w-4 h-4 text-[var(--text-muted)]" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCopyInviteLink()}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-semibold transition-colors ${
              copiedInvite === 'link'
                ? 'border-emerald-500/70 bg-emerald-950/45 text-emerald-200'
                : 'border-[var(--border-strong)] bg-[#0f1624] text-[var(--text-primary)] hover:border-[var(--moon)]'
            }`}
          >
            {copiedInvite === 'link' ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                <span>Đã chép link!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-[var(--moon)]" aria-hidden="true" />
                <span>Sao chép link mời</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleShareInvite()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-700 hover:bg-sky-600 active:bg-sky-800 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors"
          >
            <Share2 className="w-4 h-4" aria-hidden="true" />
            <span>Chia sẻ ngay</span>
          </button>
        </div>

        {transportMode === 'FIRESTORE' ? (
          <p className="text-xs text-emerald-300 bg-emerald-950/30 border border-emerald-700/40 rounded-lg px-3 py-2">
            Gửi link qua Zalo, Messenger hoặc Discord — bạn bè bấm vào sẽ tự điền mã phòng.
          </p>
        ) : (
          <p className="text-xs text-amber-300 bg-amber-950/30 border border-amber-700/40 rounded-lg px-3 py-2">
            Đang ở chế độ <strong>Test Cục Bộ</strong> (chỉ chạy trên trình duyệt này). Để bạn bè trên điện thoại khác vào chung phòng, hãy kết nối Firebase Online miễn phí.
          </p>
        )}
      </section>

      {/* Player count selector (5 - 20) */}
      <section className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Số người chơi mục tiêu
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Hiện tại trong sảnh:{' '}
              <span className="font-mono-num font-semibold text-[var(--moon)]">
                {joinedCount}/{room.targetPlayerCount}
              </span>{' '}
              người
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!isHost || busy || room.targetPlayerCount <= MIN_PLAYERS}
              onClick={() => handleTargetCountChange(room.targetPlayerCount - 1)}
              aria-label="Giảm số người chơi"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] disabled:opacity-40"
            >
              <Minus className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="w-10 text-center font-mono-num text-lg font-bold text-[var(--text-primary)]">
              {room.targetPlayerCount}
            </span>
            <button
              type="button"
              disabled={!isHost || busy || room.targetPlayerCount >= MAX_PLAYERS}
              onClick={() => handleTargetCountChange(room.targetPlayerCount + 1)}
              aria-label="Tăng số người chơi"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] disabled:opacity-40"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_COUNTS.map((cnt) => (
            <button
              key={cnt}
              type="button"
              disabled={!isHost || busy || cnt < joinedCount}
              onClick={() => handleTargetCountChange(cnt)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-mono-num font-semibold transition-colors ${
                room.targetPlayerCount === cnt
                  ? 'border-sky-500 bg-sky-950/50 text-sky-200'
                  : 'border-[var(--border-subtle)] bg-[#0f1420] text-[var(--text-secondary)] hover:border-[var(--border-strong)] disabled:opacity-35'
              }`}
            >
              {cnt}
            </button>
          ))}

          {isHost && (
            <button
              type="button"
              disabled={busy || !canMatchJoined}
              onClick={() => handleTargetCountChange(joinedCount)}
              className="ml-auto rounded-lg border border-emerald-700/60 bg-emerald-950/35 px-2.5 py-1 text-xs font-medium text-emerald-200 hover:bg-emerald-900/45 disabled:opacity-40 transition-colors"
            >
              Khớp theo số người hiện có
            </button>
          )}
        </div>
      </section>

      {/* Preset & Custom Role Builder */}
      <section className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Chế độ chia bài
          </h2>
          {!isHost && (
            <span className="text-[11px] text-[var(--text-muted)]">Chủ phòng điều chỉnh</span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {PRESET_LIST.map((presetId) => {
            const meta = PRESET_META[presetId];
            const active = room.preset === presetId;
            return (
              <button
                key={presetId}
                type="button"
                disabled={!isHost || busy}
                onClick={() => void runSafe(() => onUpdateConfig({ preset: presetId }))}
                className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'border-red-500/80 bg-red-950/30 text-white'
                    : 'border-[var(--border-subtle)] bg-[#0e131e] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                } disabled:cursor-default`}
              >
                <div className="text-xs font-semibold">{meta.name}</div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
                  {meta.tagline}
                </div>
              </button>
            );
          })}
        </div>

        {/* Role counts preview or Custom builder */}
        {room.preset === 'CUSTOM' ? (
          <div className="pt-2 space-y-2 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Chỉnh số lượng từng vai trò</span>
              <span
                className={`font-mono-num font-semibold ${
                  validation.total === room.targetPlayerCount ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                Tổng: {validation.total}/{room.targetPlayerCount}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ROLE_ORDER.map((roleId) => {
                const meta = ROLE_META[roleId];
                const count = room.roleCounts[roleId] ?? 0;
                return (
                  <div
                    key={roleId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[#0d121d] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {meta.name}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">{meta.factionLabel}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={!isHost || busy || count <= 0}
                        onClick={() => handleCustomRoleDelta(roleId, -1)}
                        aria-label={`Giảm ${meta.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] disabled:opacity-35"
                      >
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-6 text-center font-mono-num text-sm font-bold">
                        {count}
                      </span>
                      <button
                        type="button"
                        disabled={!isHost || busy}
                        onClick={() => handleCustomRoleDelta(roleId, 1)}
                        aria-label={`Tăng ${meta.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] disabled:opacity-35"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {ROLE_ORDER.filter((id) => room.roleCounts[id] > 0).map((id) => {
              const meta = ROLE_META[id];
              return (
                <span
                  key={id}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium ${meta.badgeClass}`}
                >
                  <span className="font-mono-num font-bold">{room.roleCounts[id]}</span>
                  <span>{meta.shortName}</span>
                </span>
              );
            })}
          </div>
        )}
      </section>

      {/* Dynamic Rules Guide Panel (Collapsed by default in Lobby) */}
      <RulesGuidePanel
        targetPlayerCount={room.targetPlayerCount}
        roleCounts={room.roleCounts}
        hostSettings={room.hostSettings}
        presetId={room.preset}
        collapsible
        defaultExpanded={false}
      />

      {/* Host Settings */}
      <section className="surface-card rounded-2xl p-4 space-y-4">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          Cài đặt phòng chơi
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          {/* Discussion minutes */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Thảo luận ban ngày</span>
              <span className="font-mono-num font-semibold text-[var(--moon)]">
                {room.hostSettings.discussionMinutes} phút (gợi ý {suggestedMins}p)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!isHost || busy || room.hostSettings.discussionMinutes <= 2}
                onClick={() =>
                  handleSettingChange({
                    discussionMinutes: room.hostSettings.discussionMinutes - 1,
                  })
                }
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1.5 disabled:opacity-40"
              >
                -1p
              </button>
              <input
                type="range"
                min={2}
                max={10}
                step={1}
                disabled={!isHost || busy}
                value={room.hostSettings.discussionMinutes}
                onChange={(e) =>
                  handleSettingChange({ discussionMinutes: Number(e.target.value) })
                }
                aria-label="Thời gian thảo luận ban ngày"
                className="flex-1 accent-sky-400"
              />
              <button
                type="button"
                disabled={!isHost || busy || room.hostSettings.discussionMinutes >= 10}
                onClick={() =>
                  handleSettingChange({
                    discussionMinutes: room.hostSettings.discussionMinutes + 1,
                  })
                }
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1.5 disabled:opacity-40"
              >
                +1p
              </button>
            </div>
          </div>

          {/* Last words */}
          <div className="space-y-1.5">
            <span className="text-[var(--text-secondary)] block">Lời trăn trối khi chết</span>
            <div className="grid grid-cols-4 gap-1.5">
              {LAST_WORDS_OPTIONS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  disabled={!isHost || busy}
                  onClick={() => handleSettingChange({ lastWordsSeconds: sec })}
                  className={`rounded-lg border py-1.5 font-mono-num font-semibold transition-colors ${
                    room.hostSettings.lastWordsSeconds === sec
                      ? 'border-sky-500 bg-sky-950/50 text-sky-200'
                      : 'border-[var(--border-subtle)] bg-[#0f1420] text-[var(--text-muted)]'
                  }`}
                >
                  {sec === 0 ? 'Tắt' : `${sec}s`}
                </button>
              ))}
            </div>
          </div>

          {/* Vote visibility */}
          <div className="space-y-1.5">
            <span className="text-[var(--text-secondary)] block">Hiển thị phiếu ban ngày</span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!isHost || busy}
                onClick={() => handleSettingChange({ voteVisibility: 'PUBLIC' })}
                className={`rounded-lg border py-1.5 font-medium ${
                  room.hostSettings.voteVisibility === 'PUBLIC'
                    ? 'border-sky-500 bg-sky-950/50 text-sky-200'
                    : 'border-[var(--border-subtle)] bg-[#0f1420] text-[var(--text-muted)]'
                }`}
              >
                Công khai
              </button>
              <button
                type="button"
                disabled={!isHost || busy}
                onClick={() => handleSettingChange({ voteVisibility: 'COUNT_ONLY' })}
                className={`rounded-lg border py-1.5 font-medium ${
                  room.hostSettings.voteVisibility === 'COUNT_ONLY'
                    ? 'border-sky-500 bg-sky-950/50 text-sky-200'
                    : 'border-[var(--border-subtle)] bg-[#0f1420] text-[var(--text-muted)]'
                }`}
              >
                Chỉ hiện số phiếu
              </button>
            </div>
          </div>

          {/* Experience mode */}
          <div className="space-y-1.5">
            <span className="text-[var(--text-secondary)] block">Chế độ trải nghiệm</span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!isHost || busy}
                onClick={() =>
                  handleSettingChange({
                    experienceMode: 'DISCORD',
                    cafeVoiceEnabled: false,
                  })
                }
                className={`rounded-lg border py-1.5 font-medium ${
                  room.hostSettings.experienceMode === 'DISCORD'
                    ? 'border-sky-500 bg-sky-950/50 text-sky-200'
                    : 'border-[var(--border-subtle)] bg-[#0f1420] text-[var(--text-muted)]'
                }`}
              >
                Discord / Online
              </button>
              <button
                type="button"
                disabled={!isHost || busy}
                onClick={() => {
                  unlockCafeAudio();
                  playSoundEffect('VOTE_BELL');
                  handleSettingChange({
                    experienceMode: 'CAFE',
                    cafeVoiceEnabled: true,
                  });
                }}
                className={`rounded-lg border py-1.5 font-medium ${
                  room.hostSettings.experienceMode === 'CAFE'
                    ? 'border-amber-500 bg-amber-950/45 text-amber-200'
                    : 'border-[var(--border-subtle)] bg-[#0f1420] text-[var(--text-muted)]'
                }`}
              >
                Chế độ Cafe
              </button>
            </div>
          </div>

          {/* Witch self-save toggle (visible if Witch is guaranteed or possible in Hidden Pool) */}
          {hasPotentialWitch && (
            <div className="space-y-1.5 sm:col-span-2">
              <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[#0e131e] px-3 py-2.5 cursor-pointer">
                <div>
                  <div className="font-medium text-[var(--text-primary)]">
                    Cho phép Phù Thủy tự cứu Đêm 1
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Mặc định: Tắt (Cấm tự cứu Đêm 1 để tăng kịch tính)
                  </div>
                </div>
                <input
                  type="checkbox"
                  disabled={!isHost || busy}
                  checked={room.hostSettings.witchCanSelfSaveNight1}
                  onChange={(e) =>
                    handleSettingChange({ witchCanSelfSaveNight1: e.target.checked })
                  }
                  className="h-5 w-5 accent-teal-400"
                />
              </label>
            </div>
          )}

          {/* Section 9: Advanced Balance Options */}
          <div className="sm:col-span-2 pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--moon)]">
              Tùy chọn cân bằng nâng cao
            </h3>

            {/* 9.1 Wolf Cub */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[#0e131e] px-3 py-2.5 space-y-1.5">
              <label
                className={`flex items-start justify-between gap-3 ${
                  isHost && canToggleWolfCub ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-[var(--text-primary)]">
                      Sói Con (Đêm Cuồng Nộ)
                    </span>
                    <span className="rounded-md border border-[var(--border-strong)] bg-[#141d2e] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                      Gợi ý: {wolfCubSuggested ? 'Bật (9+ người)' : 'Tắt (5–8 người)'}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] leading-snug mt-0.5">
                    {room.preset === 'CUSTOM'
                      ? 'Ở chế độ Tùy chỉnh, hãy tăng/giảm vai Sói Con trực tiếp ở danh sách vai trò phía trên.'
                      : !canToggleWolfCub
                        ? 'Tạm khóa: cần tối thiểu 2 Sói thường trong bộ bài gốc để thay 1 con bằng Sói Con.'
                        : 'Thay 1 Sói thường bằng 1 Sói Con. Khi Sói Con chết, đêm kế tiếp đàn Sói được cắn tối đa 2 người.'}
                  </div>
                </div>
                <input
                  type="checkbox"
                  disabled={!isHost || busy || !canToggleWolfCub}
                  checked={room.hostSettings.enableWolfCub}
                  onChange={(e) => handleSettingChange({ enableWolfCub: e.target.checked })}
                  className="h-5 w-5 shrink-0 accent-rose-400 mt-0.5 disabled:opacity-40"
                />
              </label>

              {room.roleCounts.WOLF_CUB > 0 && room.targetPlayerCount <= 8 && (
                <p className="text-[11px] text-amber-300 bg-amber-950/35 border border-amber-700/45 rounded-lg px-2.5 py-1.5">
                  Lưu ý: Bàn 5–8 người bật Sói Con có thể kết thúc nhanh nếu kích hoạt Đêm Cuồng Nộ.
                </p>
              )}
            </div>

            {/* 9.2 Two-round Voting & Defense Phase */}
            <label className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[#0e131e] px-3 py-2.5 cursor-pointer">
              <div className="min-w-0">
                <div className="font-medium text-[var(--text-primary)]">
                  Bỏ phiếu 2 vòng & Pha Biện hộ (30 giây)
                </div>
                <div className="text-[11px] text-[var(--text-muted)] leading-snug mt-0.5">
                  Đề cử nghi phạm → Biện hộ 30s → Phán quyết Treo cổ / Tha (trừ người bị đề cử). Chỉ treo cổ khi phiếu Treo cổ &gt; Tha.
                </div>
              </div>
              <input
                type="checkbox"
                disabled={!isHost || busy}
                checked={room.hostSettings.enableDefensePhase}
                onChange={(e) =>
                  handleSettingChange({ enableDefensePhase: e.target.checked })
                }
                className="h-5 w-5 shrink-0 accent-amber-400 mt-0.5"
              />
            </label>

            {/* 9.3 Hidden Role Pool */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[#0e131e] px-3 py-2.5 space-y-2.5">
              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div className="min-w-0">
                  <div className="font-medium text-[var(--text-primary)]">
                    Bể Role ẩn (Giấu 1–2 vai chống mass claim)
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] leading-snug mt-0.5">
                    Khóa cứng toàn bộ Sói (+ Sói Con) &amp; 1 Tiên Tri. Trộn các vai còn lại với 1–2 vai dự phòng rồi giấu phần dư tới cuối ván.
                  </div>
                </div>
                <input
                  type="checkbox"
                  disabled={!isHost || busy}
                  checked={room.hostSettings.enableHiddenPool}
                  onChange={(e) =>
                    handleSettingChange({ enableHiddenPool: e.target.checked })
                  }
                  className="h-5 w-5 shrink-0 accent-sky-400 mt-0.5"
                />
              </label>

              {room.hostSettings.enableHiddenPool && (
                <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      Số lá giấu ngoài ván:
                    </span>
                    <div className="flex gap-1.5">
                      {([1, 2] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          disabled={!isHost || busy}
                          onClick={() => handleSettingChange({ hiddenPoolExtraCount: cnt })}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                            room.hostSettings.hiddenPoolExtraCount === cnt
                              ? 'border-sky-500 bg-sky-950/50 text-sky-200'
                              : 'border-[var(--border-subtle)] bg-[#0f1420] text-[var(--text-muted)]'
                          }`}
                        >
                          {cnt} lá ẩn
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] text-[var(--text-secondary)] block">
                      Vai dự phòng thêm vào bể ({room.hostSettings.hiddenPoolExtraRoles.length}/{room.hostSettings.hiddenPoolExtraCount} lá):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {HIDDEN_POOL_CANDIDATES.map((roleId) => {
                        const selectedCount = room.hostSettings.hiddenPoolExtraRoles.filter(
                          (r) => r === roleId,
                        ).length;
                        const meta = ROLE_META[roleId];
                        return (
                          <button
                            key={roleId}
                            type="button"
                            disabled={!isHost || busy}
                            onClick={() => {
                              const targetLen = room.hostSettings.hiddenPoolExtraCount;
                              const current = [...room.hostSettings.hiddenPoolExtraRoles];
                              if (targetLen === 1) {
                                handleSettingChange({ hiddenPoolExtraRoles: [roleId] });
                                return;
                              }
                              const existingIdx = current.indexOf(roleId);
                              if (existingIdx >= 0 && current.length >= targetLen) {
                                current.splice(existingIdx, 1);
                              } else {
                                if (current.length >= targetLen) current.shift();
                                current.push(roleId);
                              }
                              handleSettingChange({ hiddenPoolExtraRoles: current });
                            }}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                              selectedCount > 0
                                ? 'border-sky-500 bg-sky-950/45 text-sky-100'
                                : 'border-[var(--border-subtle)] bg-[#0f1420] text-[var(--text-muted)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            {meta.shortName}
                            {selectedCount > 1 ? ` ×${selectedCount}` : ''}
                          </button>
                        );
                      })}
                    </div>
                    {room.roleCounts.SEER < 1 && (
                      <p className="text-[11px] text-red-300">
                        Cần tối thiểu 1 Tiên Tri trong bộ vai để bật Bể Role ẩn.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Cafe Narrator & Soundboard Panel */}
          {room.hostSettings.experienceMode === 'CAFE' && (
            <div className="sm:col-span-2 rounded-xl border border-amber-700/45 bg-amber-950/20 p-3.5 space-y-3">
              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <strong className="text-amber-200 block text-xs">
                    Loa Quản Trò gọi vai bằng giọng tiếng Việt
                  </strong>
                  <span className="text-[11px] text-[var(--text-muted)] leading-snug block mt-0.5">
                    Cả làng nhắm mắt ngủ, nghe hiệu ứng âm thanh + giọng đọc gọi lần lượt từng vai thức dậy hoạt động rồi đi ngủ lại. Có thể bật loa trên bất kỳ máy nào ở thanh trên cùng.
                  </span>
                </div>
                <input
                  type="checkbox"
                  disabled={!isHost || busy}
                  checked={room.hostSettings.cafeVoiceEnabled}
                  onChange={(e) => {
                    unlockCafeAudio();
                    handleSettingChange({ cafeVoiceEnabled: e.target.checked });
                  }}
                  className="h-5 w-5 shrink-0 accent-amber-400 mt-0.5"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-amber-800/35">
                {/* Speech speed */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-medium text-amber-100/85 block">
                    Tốc độ giọng đọc (trên máy này)
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {SPEECH_RATE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onUpdateAudioPrefs({ rate: opt.value })}
                        className={`rounded-lg border py-1 text-[11px] font-semibold transition-colors ${
                          audioPrefs.rate === opt.value
                            ? 'border-amber-500 bg-amber-900/50 text-amber-100'
                            : 'border-[var(--border-subtle)] bg-[#0f1420] text-[var(--text-muted)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Ambient night sound */}
                <label className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[#0f1420]/80 px-2.5 py-2 cursor-pointer">
                  <div>
                    <span className="text-[11px] font-medium text-[var(--text-primary)] block">
                      Âm nền đêm nhẹ
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)] block">
                      Che tiếng chạm màn hình khi nhắm mắt
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={audioPrefs.ambientNightEnabled}
                    onChange={(e) => {
                      unlockCafeAudio();
                      onUpdateAudioPrefs({ ambientNightEnabled: e.target.checked });
                    }}
                    className="h-4 w-4 shrink-0 accent-amber-400"
                  />
                </label>
              </div>

              {/* Soundboard preview buttons */}
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-medium text-amber-100/85 block">
                  Thử phát tiếng Quản Trò (bấm để mở khóa loa điện thoại):
                </span>
                <p className="text-[10px] text-amber-200/70">
                  Phát giọng tiếng Việt thu sẵn — hoạt động chuẩn trên mọi máy kể cả khi trình duyệt chưa cài giọng Việt.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {CAFE_PREVIEW_CUES.map((cue) => (
                    <button
                      key={cue.id}
                      type="button"
                      onClick={() => {
                        unlockCafeAudio();
                        playCueWithOptionalVoice(
                          cue.sound,
                          cue.speech,
                          room.hostSettings.cafeVoiceEnabled,
                          audioPrefs.rate,
                          cue.clipId,
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-600/45 bg-amber-900/30 hover:bg-amber-800/45 px-2.5 py-1.5 text-[11px] font-medium text-amber-100 transition-colors"
                    >
                      <Volume2 className="w-3 h-3 text-amber-300" aria-hidden="true" />
                      <span>{cue.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Player List + Host Kick & Bot Test Controls */}
      <section className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Người chơi trong sảnh ({joinedCount}/{room.targetPlayerCount})
          </h2>

          {isHost && (
            <div className="flex items-center gap-1.5">
              {botCount > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runSafe(onClearBots)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[#0f1420] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-red-300"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Xóa Bot ({botCount})</span>
                </button>
              )}
              {joinedCount < room.targetPlayerCount && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runSafe(onFillBots)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/60 bg-emerald-950/35 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/45"
                >
                  <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Chế độ Test (Điền Bot)</span>
                </button>
              )}
            </div>
          )}
        </div>

        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {playerList.map((p) => {
            const isRoomHost = p.uid === room.hostUid;
            const isMe = p.uid === currentUid;
            return (
              <li
                key={p.uid}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[#0e1420] px-3 py-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {isRoomHost ? (
                    <Crown className="w-4 h-4 shrink-0 text-amber-400" aria-hidden="true" />
                  ) : p.isBot ? (
                    <Bot className="w-4 h-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-sky-400 shrink-0" aria-hidden="true" />
                  )}
                  <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                    {p.name}
                  </span>
                  {isMe && (
                    <span className="text-[10px] font-semibold text-[var(--moon)] shrink-0">
                      (Bạn)
                    </span>
                  )}
                </div>

                {isHost && !isMe && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runSafe(() => onKickPlayer(p.uid))}
                    aria-label={`Kích ${p.name}`}
                    title={`Kích ${p.name}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-transparent px-2 py-1 text-xs text-[var(--text-muted)] hover:border-red-800/60 hover:bg-red-950/40 hover:text-red-300"
                  >
                    <UserMinus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Kích</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Fixed Bottom Action Bar */}
      <div className="fixed left-0 right-0 bottom-0 z-20 border-t border-[var(--border-subtle)] bg-[#0b0f18]/95 backdrop-blur-md px-4 pt-3 safe-bottom">
        <div className="mx-auto max-w-3xl flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-[var(--text-secondary)]">
            {joinedCount < room.targetPlayerCount ? (
              <span>
                Đang chờ thêm{' '}
                <strong className="font-mono-num text-amber-300">
                  {room.targetPlayerCount - joinedCount}
                </strong>{' '}
                người (hoặc bấm Điền Bot để thử nhanh).
              </span>
            ) : !validation.valid ? (
              <span className="text-red-300">{validation.errors[0]}</span>
            ) : (
              <span className="text-emerald-300">
                Đã đủ {joinedCount} người và bộ vai hợp lệ!
              </span>
            )}
          </div>

          {isHost ? (
            <button
              type="button"
              disabled={!canStart || busy}
              onClick={() => {
                if (room.hostSettings.experienceMode === 'CAFE') {
                  unlockCafeAudio();
                }
                void runSafe(onStartGame);
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-red-700 hover:bg-red-600 disabled:bg-slate-800 disabled:text-slate-500 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              <span>Bắt đầu ván đấu</span>
            </button>
          ) : (
            <div className="text-xs text-[var(--moon)] font-medium">
              Chờ chủ phòng bắt đầu ván...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
