import { useState } from 'react';
import {
  Bot,
  Crown,
  Minus,
  Play,
  Plus,
  Trash2,
  UserMinus,
  Volume2,
  AlertCircle,
} from 'lucide-react';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  PRESET_META,
  ROLE_META,
  ROLE_ORDER,
  suggestDiscussionMinutes,
  validateRoleConfig,
} from '../game/roles';
import type { HostSettings, PresetId, RoleCounts, RoleId, RoomDoc } from '../game/types';
import {
  CAFE_PREVIEW_CUES,
  playCueWithOptionalVoice,
  playSoundEffect,
  unlockCafeAudio,
  type CafeAudioPrefs,
  type CafeSpeechRate,
} from '../services/cafeAudio';
import type { LobbyConfigPatch } from '../services/roomTransport';
import { RulesGuidePanel } from './RulesGuidePanel';

interface LobbyViewProps {
  room: RoomDoc;
  currentUid: string;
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

export function LobbyView({
  room,
  currentUid,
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
  );
  const canStart = isHost && joinedCount === room.targetPlayerCount && validation.valid;
  const suggestedMins = suggestDiscussionMinutes(room.targetPlayerCount);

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

          {/* Witch self-save toggle (only visible if Witch is in the game) */}
          {room.roleCounts.WITCH > 0 && (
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
