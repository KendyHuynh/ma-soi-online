import { useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Copy,
  LogOut,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GamePhase, RoomDoc, TransportMode } from '../game/types';
import { useCountdown } from '../hooks/useCountdown';
import { unlockCafeAudio } from '../services/cafeAudio';

interface TopBarProps {
  room: RoomDoc;
  transportMode: TransportMode;
  speakerEnabled: boolean;
  canReplayAudio: boolean;
  onToggleSpeaker: () => void;
  onReplayAudio: () => void;
  onOpenRules: () => void;
  onLeaveRoom: () => void;
}

const PHASE_LABELS: Record<GamePhase, string> = {
  LOBBY: 'Sảnh chờ',
  ROLE_REVEAL: 'Xem bài kín',
  NIGHT_1: 'Đêm — Nhịp 1',
  NIGHT_2: 'Đêm — Phù Thủy',
  HUNTER_SHOT: 'Thợ Săn bắn trả',
  LAST_WORDS: 'Lời trăn trối',
  DISCUSSION: 'Thảo luận',
  DAY_VOTE: 'Bỏ phiếu',
  DEFENSE: 'Biện hộ',
  TRIAL_VOTE: 'Phán quyết',
  GAME_OVER: 'Kết thúc ván',
};

export function TopBar({
  room,
  transportMode,
  speakerEnabled,
  canReplayAudio,
  onToggleSpeaker,
  onReplayAudio,
  onOpenRules,
  onLeaveRoom,
}: TopBarProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const { formatted, secondsLeft } = useCountdown(room.phaseEndTime);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.roomCode);
    } catch {
      // ignore
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1600);
  };

  const isNight = room.phase === 'NIGHT_1' || room.phase === 'NIGHT_2';
  const showTimer = room.phaseEndTime > 0 && room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER';
  const isUrgent = showTimer && secondsLeft <= 10;

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[#0b0f18]/92 backdrop-blur-md safe-top">
      <div className="mx-auto max-w-3xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        {/* Left: Room code + phase */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-mono-num font-bold tracking-wider text-[var(--text-primary)] hover:border-[var(--moon)]"
            title="Bấm để sao chép mã phòng"
          >
            <span>{room.roomCode}</span>
            {copiedCode ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="w-3 h-3 text-[var(--text-muted)]" aria-hidden="true" />
            )}
          </button>

          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5">
              <span
                className={`text-xs font-semibold truncate ${
                  isNight
                    ? 'text-[var(--moon)]'
                    : room.phase === 'HUNTER_SHOT'
                      ? 'text-amber-300'
                      : 'text-[var(--text-primary)]'
                }`}
              >
                {PHASE_LABELS[room.phase]}
                {room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER' ? ` • Vòng ${room.round}` : ''}
              </span>
              {transportMode === 'LOCAL' && (
                <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-950/70 text-emerald-300 border border-emerald-700/50">
                  TEST
                </span>
              )}
            </div>
            {showTimer && (
              <div
                className={`inline-flex items-center gap-1 text-xs font-mono-num font-semibold ${
                  isUrgent ? 'text-red-400' : 'text-[var(--text-secondary)]'
                }`}
              >
                <Clock className="w-3 h-3" aria-hidden="true" />
                <span>{formatted}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1.5">
          {room.hostSettings.experienceMode === 'CAFE' && (
            <>
              {canReplayAudio && speakerEnabled && room.phase !== 'LOBBY' && (
                <button
                  type="button"
                  onClick={() => {
                    unlockCafeAudio();
                    onReplayAudio();
                  }}
                  aria-label="Nghe lại thông báo vừa rồi"
                  title="Nghe lại thông báo vừa rồi"
                  className="inline-flex items-center justify-center rounded-lg border border-amber-700/50 bg-amber-950/35 p-2 text-amber-200 hover:bg-amber-900/45"
                >
                  <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  unlockCafeAudio();
                  onToggleSpeaker();
                }}
                aria-label={speakerEnabled ? 'Đang phát loa trên máy này — bấm để tắt' : 'Đang tắt loa — bấm để phát trên máy này'}
                title={speakerEnabled ? 'Đang bật loa Quản Trò' : 'Bật loa Quản Trò trên máy này'}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
                  speakerEnabled
                    ? 'border-amber-500/60 bg-amber-950/40 text-amber-200'
                    : 'border-[var(--border-subtle)] bg-[#131926] text-[var(--text-muted)] hover:text-white'
                }`}
              >
                {speakerEnabled ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                    <span className="hidden sm:inline">Loa bật</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Loa tắt</span>
                  </>
                )}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-700/60 bg-sky-950/40 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-900/50 transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Luật chơi</span>
          </button>

          <button
            type="button"
            onClick={onLeaveRoom}
            aria-label="Rời phòng"
            title="Rời phòng"
            className="inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[#131926] p-2 text-[var(--text-muted)] hover:text-red-300 hover:border-red-800/60 transition-colors"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
