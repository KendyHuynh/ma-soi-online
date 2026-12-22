import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crosshair,
  FastForward,
  Gavel,
  MessageSquare,
  Scale,
  ShieldAlert,
  ShieldCheck,
  SkipForward,
  Sun,
  ThumbsUp,
  Vote,
  X,
} from 'lucide-react';
import { getAlivePlayers } from '../game/engine';
import type { RoomDoc, TrialVoteChoice } from '../game/types';
import { useActionCooldown } from '../hooks/useActionCooldown';
import { PlayerGrid } from './PlayerGrid';
import { RoleCardHold } from './RoleCardHold';

interface DayPhaseViewProps {
  room: RoomDoc;
  currentUid: string;
  isLocalMode: boolean;
  onSubmitHunterShot: (targetUid: string) => Promise<void>;
  onMarkReadyToVote: () => Promise<void>;
  onSubmitDayVote: (targetUid: string) => Promise<void>;
  onSubmitTrialVote: (choice: TrialVoteChoice) => Promise<void>;
  onForceAdvance: () => Promise<void>;
  onExtendTime?: (extraMs: number) => Promise<void>;
}

export function DayPhaseView({
  room,
  currentUid,
  isLocalMode,
  onSubmitHunterShot,
  onMarkReadyToVote,
  onSubmitDayVote,
  onSubmitTrialVote,
  onForceAdvance,
  onExtendTime,
}: DayPhaseViewProps) {
  const me = room.players[currentUid];
  const isHost = room.hostUid === currentUid;
  const cooldown = useActionCooldown(2000);

  const [selectedVote, setSelectedVote] = useState<string | null>(null);
  const [selectedTrialChoice, setSelectedTrialChoice] = useState<TrialVoteChoice | null>(null);
  const [selectedHunterTarget, setSelectedHunterTarget] = useState<string | null>(null);
  const [inspectTrial, setInspectTrial] = useState<'GUILTY' | 'INNOCENT' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trialDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    setSelectedVote(room.dayVotes[currentUid] ?? null);
    setSelectedTrialChoice(room.trialVotes[currentUid] ?? null);
    setSelectedHunterTarget(room.hunterShot.targetUid ?? null);
    setError(null);
  }, [room.phase, room.round, currentUid]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const dialog = trialDialogRef.current;
    if (!dialog) return;
    if (inspectTrial && !dialog.open) dialog.showModal();
    else if (!inspectTrial && dialog.open) dialog.close();
  }, [inspectTrial]);

  if (!me) return null;

  // Morning summary banner
  const morning = room.lastMorningSummary?.round === room.round ? room.lastMorningSummary : null;
  const showSecretCursedBite =
    morning && morning.cursedBittenUid === currentUid && me.role === 'CURSED_WOLF' && me.wasBitten;

  const morningBanner = morning && (
    <section
      className={`rounded-2xl border p-4 space-y-1.5 ${
        morning.deadUids.length === 0
          ? 'border-emerald-700/50 bg-emerald-950/30 text-emerald-100'
          : 'border-red-700/50 bg-red-950/30 text-red-100'
      }`}
    >
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide opacity-90">
        <Sun className="w-4 h-4 text-amber-300" aria-hidden="true" />
        <span>Tin sáng ngày {morning.round}</span>
      </div>
      {morning.deadUids.length === 0 ? (
        <p className="text-sm font-semibold">
          Một đêm bình yên! Không ai bị loại trong đêm qua.
        </p>
      ) : (
        <p className="text-sm font-semibold">
          Người đã tử vong:{' '}
          {morning.deadUids
            .map((uid) => room.players[uid]?.name ?? 'Người chơi')
            .join(', ')}
          .
        </p>
      )}
    </section>
  );

  // Secret Cursed Wolf transformation notice (ONLY visible on the bitten Cursed Wolf's device)
  const secretCursedBanner = showSecretCursedBite && (
    <div
      role="alert"
      className="rounded-2xl border border-orange-500/80 bg-orange-950/55 p-4 flex items-start gap-3 text-orange-100"
    >
      <ShieldAlert className="w-5 h-5 shrink-0 text-orange-400 mt-0.5" aria-hidden="true" />
      <div className="space-y-0.5">
        <div className="text-sm font-bold">Thông báo bí mật: Bạn đã hóa Sói!</div>
        <p className="text-xs leading-relaxed text-orange-200/95">
          Đêm qua bạn bị Sói cắn nhưng không được Bảo Vệ cứu. Chỉ riêng màn hình của bạn thấy tin này — từ đêm sau bạn thuộc <strong>Phe Sói</strong> và thấy đồng đội Sói.
        </p>
      </div>
    </div>
  );

  // HUNTER_SHOT phase
  if (room.phase === 'HUNTER_SHOT') {
    const activeHunterUid = room.hunterShot.activeHunterUid;
    const activeHunter = activeHunterUid ? room.players[activeHunterUid] : null;
    const isMyShot = activeHunterUid === currentUid;

    const handleConfirmShot = async () => {
      if (!selectedHunterTarget || !cooldown.canWrite()) return;
      setSubmitting(true);
      setError(null);
      try {
        await onSubmitHunterShot(selectedHunterTarget);
        cooldown.triggerCooldown();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không bắn được.');
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="mx-auto max-w-3xl px-3 sm:px-4 py-4 pb-24 space-y-4">
        <section className="rounded-2xl border border-amber-500/70 bg-amber-950/35 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-amber-300 font-bold text-base">
            <Crosshair className="w-5 h-5" aria-hidden="true" />
            <span>Thợ Săn bắn trả!</span>
          </div>
          <p className="text-xs text-amber-100/90 leading-relaxed">
            {isMyShot
              ? 'Bạn đã gục ngã! Hãy chọn 1 người còn sống để kéo theo trước khi rời cuộc chơi (20 giây).'
              : `Thợ Săn ${activeHunter?.name ?? ''} đã chết và đang chọn 1 người còn sống để bắn trả...`}
          </p>
        </section>

        {isMyShot && (
          <section className="space-y-3">
            <PlayerGrid
              players={room.players}
              currentUid={currentUid}
              selectedUid={selectedHunterTarget}
              confirmedUid={room.hunterShot.targetUid}
              onSelect={(uid) => setSelectedHunterTarget(uid)}
              allowSelectSelf={false}
            />
            {error && <p className="text-xs text-red-300">{error}</p>}
            <button
              type="button"
              disabled={!selectedHunterTarget || submitting || cooldown.isCoolingDown}
              onClick={() => void handleConfirmShot()}
              className="w-full rounded-xl bg-amber-600 hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500 px-4 py-3 text-sm font-bold text-slate-950 transition-colors"
            >
              {submitting ? 'Đang bóp cò...' : 'Chốt mục tiêu bắn trả'}
            </button>
          </section>
        )}

        {isHost && (
          <button
            type="button"
            onClick={() => void onForceAdvance()}
            className="w-full rounded-xl border border-sky-700/60 bg-sky-950/40 px-4 py-2.5 text-xs font-semibold text-sky-200"
          >
            {isLocalMode ? 'Tua nhanh (Test)' : 'Buộc chuyển pha / Tiếp tục'}
          </button>
        )}
      </div>
    );
  }

  // LAST_WORDS phase
  if (room.phase === 'LAST_WORDS') {
    const speakerNames = room.lastWordsUids
      .map((uid) => room.players[uid]?.name ?? 'Người chơi')
      .join(', ');
    return (
      <div className="mx-auto max-w-3xl px-3 sm:px-4 py-4 space-y-4">
        {morningBanner}
        {secretCursedBanner}
        <section className="surface-card rounded-2xl p-6 text-center space-y-3">
          <MessageSquare className="w-9 h-9 mx-auto text-amber-300" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Lời trăn trối cuối cùng
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Mời <strong className="text-white">{speakerNames}</strong> nói lời trăn trối ({room.hostSettings.lastWordsSeconds} giây).
          </p>
        </section>

        {isHost && (
          <button
            type="button"
            onClick={() => void onForceAdvance()}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-700/60 bg-sky-950/40 px-4 py-2.5 text-xs font-semibold text-sky-200"
          >
            <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Bỏ qua lời trăn trối & Tiếp tục</span>
          </button>
        )}
      </div>
    );
  }

  // DEFENSE phase (30s)
  if (room.phase === 'DEFENSE') {
    const accusedUid = room.accusedUid;
    const accusedPlayer = accusedUid ? room.players[accusedUid] : null;
    const isAccused = accusedUid === currentUid;
    const canFinishEarly = isAccused || isHost;

    return (
      <div className="mx-auto max-w-3xl px-3 sm:px-4 py-4 pb-24 space-y-4">
        <section className="rounded-2xl border border-amber-500/75 bg-amber-950/35 p-6 text-center space-y-3">
          <Scale className="w-10 h-10 mx-auto text-amber-300" aria-hidden="true" />
          <div className="text-xs font-semibold uppercase tracking-wider text-amber-200/85">
            Pha Biện Hộ (30 giây)
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
            {accusedPlayer?.name ?? 'Nghi phạm'}
          </h2>
          <p className="text-sm text-amber-100/90 max-w-md mx-auto leading-relaxed">
            {isAccused
              ? 'Bạn đang bị cả làng đề cử! Hãy giải trình ngay qua Discord hoặc trực tiếp để thuyết phục mọi người tha cho bạn.'
              : `${accusedPlayer?.name ?? 'Người bị đề cử'} có 30 giây để giải trình trước khi cả làng bỏ phiếu Treo cổ / Tha.`}
          </p>
        </section>

        {(canFinishEarly || (isHost && onExtendTime)) && (
          <div className="flex flex-wrap gap-2">
            {isHost && onExtendTime && (
              <button
                type="button"
                onClick={() => void onExtendTime(15_000)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/60 bg-amber-950/40 px-4 py-3 text-sm font-semibold text-amber-200 hover:bg-amber-900/50"
              >
                <Clock className="w-4 h-4" aria-hidden="true" />
                <span>+15s</span>
              </button>
            )}
            {canFinishEarly && (
              <button
                type="button"
                onClick={() => void onForceAdvance()}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-500 px-4 py-3 text-sm font-bold text-slate-950 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Đã biện hộ xong — Sang Phán quyết ngay</span>
              </button>
            )}
          </div>
        )}

        <RoleCardHold player={me} compact />
      </div>
    );
  }

  // TRIAL_VOTE phase (Round 2: Guilty vs Innocent)
  if (room.phase === 'TRIAL_VOTE') {
    const accusedUid = room.accusedUid;
    const accusedPlayer = accusedUid ? room.players[accusedUid] : null;
    const isAccused = accusedUid === currentUid;
    const canVote = me.alive && !isAccused;

    const guiltyVoters: string[] = [];
    const innocentVoters: string[] = [];
    for (const [voterUid, choice] of Object.entries(room.trialVotes)) {
      const voter = room.players[voterUid];
      if (!voter || !voter.alive || voterUid === accusedUid) continue;
      if (choice === 'GUILTY') guiltyVoters.push(voter.name);
      else if (choice === 'INNOCENT') innocentVoters.push(voter.name);
    }

    const myConfirmedTrial = room.trialVotes[currentUid] ?? null;

    const handleConfirmTrial = async () => {
      if (!selectedTrialChoice || !canVote || !cooldown.canWrite()) return;
      setSubmitting(true);
      setError(null);
      try {
        await onSubmitTrialVote(selectedTrialChoice);
        cooldown.triggerCooldown();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không thể gửi phán quyết.');
      } finally {
        setSubmitting(false);
      }
    };

    const isPublic = room.hostSettings.voteVisibility === 'PUBLIC';

    return (
      <div className="mx-auto max-w-3xl px-3 sm:px-4 py-4 pb-24 space-y-4">
        <section className="surface-card rounded-2xl p-4 text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-300">
            <Gavel className="w-4 h-4" aria-hidden="true" />
            <span>Vòng 2 — Phán quyết (Vòng {room.round})</span>
          </div>
          <h2 className="font-display text-2xl font-bold text-white">
            Treo cổ hay Tha cho {accusedPlayer?.name ?? 'nghi phạm'}?
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Chỉ treo cổ khi số phiếu <strong>Treo cổ &gt; Tha</strong>. Hòa hoặc ít hơn sẽ được tha và chuyển thẳng sang Đêm.
            {!isPublic && ' (Chỉ hiện tổng số phiếu).'}
          </p>
        </section>

        {/* Vote cards */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <button
              type="button"
              disabled={!canVote}
              onClick={() => {
                setSelectedTrialChoice('GUILTY');
                setError(null);
              }}
              className={`w-full min-h-[7rem] flex flex-col items-center justify-center gap-1.5 rounded-2xl border px-3 py-4 transition-colors ${
                selectedTrialChoice === 'GUILTY'
                  ? 'border-red-500 bg-red-950/55 text-white ring-1 ring-red-500/50'
                  : myConfirmedTrial === 'GUILTY'
                    ? 'border-red-700/70 bg-red-950/35 text-red-100'
                    : 'border-[var(--border-strong)] bg-[#131926] text-red-200 hover:border-red-600/70 disabled:opacity-60'
              }`}
            >
              <Gavel className="w-6 h-6 text-red-400" aria-hidden="true" />
              <span className="text-sm font-bold">TREO CỔ</span>
              <span className="text-[11px] opacity-80">Guilty</span>
            </button>
            <button
              type="button"
              disabled={!isPublic || guiltyVoters.length === 0}
              onClick={() => setInspectTrial('GUILTY')}
              className="w-full rounded-xl border border-red-800/45 bg-red-950/25 py-1.5 text-xs font-mono-num font-semibold text-red-200 disabled:opacity-65"
            >
              {guiltyVoters.length} phiếu{isPublic && guiltyVoters.length > 0 ? ' (xem)' : ''}
            </button>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={!canVote}
              onClick={() => {
                setSelectedTrialChoice('INNOCENT');
                setError(null);
              }}
              className={`w-full min-h-[7rem] flex flex-col items-center justify-center gap-1.5 rounded-2xl border px-3 py-4 transition-colors ${
                selectedTrialChoice === 'INNOCENT'
                  ? 'border-emerald-400 bg-emerald-950/55 text-white ring-1 ring-emerald-400/50'
                  : myConfirmedTrial === 'INNOCENT'
                    ? 'border-emerald-700/70 bg-emerald-950/35 text-emerald-100'
                    : 'border-[var(--border-strong)] bg-[#131926] text-emerald-200 hover:border-emerald-600/70 disabled:opacity-60'
              }`}
            >
              <ShieldCheck className="w-6 h-6 text-emerald-400" aria-hidden="true" />
              <span className="text-sm font-bold">THA</span>
              <span className="text-[11px] opacity-80">Innocent</span>
            </button>
            <button
              type="button"
              disabled={!isPublic || innocentVoters.length === 0}
              onClick={() => setInspectTrial('INNOCENT')}
              className="w-full rounded-xl border border-emerald-800/45 bg-emerald-950/25 py-1.5 text-xs font-mono-num font-semibold text-emerald-200 disabled:opacity-65"
            >
              {innocentVoters.length} phiếu{isPublic && innocentVoters.length > 0 ? ' (xem)' : ''}
            </button>
          </div>
        </div>

        {canVote ? (
          <div className="space-y-2">
            {error && <p className="text-xs text-red-300">{error}</p>}
            <button
              type="button"
              disabled={!selectedTrialChoice || submitting || cooldown.isCoolingDown}
              onClick={() => void handleConfirmTrial()}
              className="w-full rounded-xl bg-red-700 hover:bg-red-600 disabled:bg-slate-800 disabled:text-slate-500 px-4 py-3 text-sm font-semibold text-white transition-colors"
            >
              {submitting
                ? 'Đang gửi phán quyết...'
                : cooldown.isCoolingDown
                  ? `Đợi ${cooldown.remainingSeconds}s để đổi phiếu`
                  : myConfirmedTrial
                    ? 'Cập nhật phán quyết'
                    : 'Chốt lựa chọn'}
            </button>
          </div>
        ) : (
          <div className="surface-card rounded-xl p-3 text-center text-xs text-[var(--text-secondary)]">
            {isAccused
              ? 'Bạn là người bị đề cử nên không tham gia bỏ phiếu phán quyết.'
              : 'Bạn đã bị loại nên chỉ theo dõi kết quả.'}
          </div>
        )}

        {isHost && (
          <div className="flex gap-2">
            {onExtendTime && (
              <button
                type="button"
                onClick={() => void onExtendTime(15_000)}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-amber-600/60 bg-amber-950/35 px-3.5 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/45"
              >
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>+15s</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void onForceAdvance()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-700/60 bg-sky-950/40 px-4 py-2.5 text-xs font-semibold text-sky-200"
            >
              <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isLocalMode ? 'Tua nhanh chốt phán quyết (Test)' : 'Buộc chốt phán quyết / Tiếp tục'}</span>
            </button>
          </div>
        )}

        <dialog
          ref={trialDialogRef}
          onClose={() => setInspectTrial(null)}
          onClick={(e) => {
            if (e.target === trialDialogRef.current) setInspectTrial(null);
          }}
          className="app-popover-dialog"
          aria-label="Danh sách người bỏ phiếu phán quyết"
        >
          {inspectTrial && (
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Phiếu {inspectTrial === 'GUILTY' ? 'TREO CỔ' : 'THA'}
                </h3>
                <button
                  type="button"
                  onClick={() => setInspectTrial(null)}
                  aria-label="Đóng"
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <ul className="space-y-1.5 max-h-56 overflow-y-auto">
                {(inspectTrial === 'GUILTY' ? guiltyVoters : innocentVoters).map((name) => (
                  <li
                    key={name}
                    className="rounded-lg bg-[#0f1522] border border-[var(--border-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  >
                    {name}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </dialog>
      </div>
    );
  }

  // DISCUSSION phase
  if (room.phase === 'DISCUSSION') {
    const aliveHumans = getAlivePlayers(room).filter((p) => !p.isBot);
    const readyCount = aliveHumans.filter((p) => Boolean(room.readyToVote[p.uid])).length;
    const neededReady = Math.floor(aliveHumans.length / 2) + 1;
    const iAmReady = Boolean(room.readyToVote[currentUid]);

    return (
      <div className="mx-auto max-w-3xl px-3 sm:px-4 py-4 pb-24 space-y-4">
        {morningBanner}
        {secretCursedBanner}

        <section className="surface-card rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Thảo luận ban ngày (Vòng {room.round})
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Trao đổi qua Discord hoặc trực tiếp để tìm ra Ma Sói.
              </p>
            </div>
            <span className="rounded-lg border border-sky-700/50 bg-sky-950/40 px-2.5 py-1 text-xs font-mono-num text-sky-200">
              Sẵn sàng: {readyCount}/{neededReady}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {me.alive && (
              <button
                type="button"
                disabled={iAmReady}
                onClick={() => void onMarkReadyToVote()}
                className={`flex-1 min-w-[11rem] inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                  iAmReady
                    ? 'border-emerald-600/60 bg-emerald-950/40 text-emerald-200 cursor-default'
                    : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-emerald-500'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{iAmReady ? 'Đã sẵn sàng bỏ phiếu' : 'Sẵn sàng bỏ phiếu'}</span>
              </button>
            )}

            {isHost && onExtendTime && (
              <button
                type="button"
                onClick={() => void onExtendTime(60_000)}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-amber-600/60 bg-amber-950/35 px-3 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/45"
              >
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>+1 phút</span>
              </button>
            )}

            {isHost && (
              <button
                type="button"
                onClick={() => void onForceAdvance()}
                className="flex-1 min-w-[11rem] inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-700 hover:bg-red-600 px-3 py-2.5 text-xs font-semibold text-white transition-colors"
              >
                <Vote className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Chuyển sang Bỏ phiếu ngay</span>
              </button>
            )}
          </div>
        </section>

        <RoleCardHold player={me} compact />

        <section className="space-y-2">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Tình trạng người chơi ({getAlivePlayers(room).length}/{Object.keys(room.players).length} còn sống)
          </div>
          <PlayerGrid
            players={room.players}
            currentUid={currentUid}
            selectedUid={null}
            interactive={false}
          />
        </section>
      </div>
    );
  }

  // DAY_VOTE phase
  const badgeVoters: Record<string, string[]> = {};
  let skipCount = 0;
  for (const [voterUid, target] of Object.entries(room.dayVotes)) {
    const voter = room.players[voterUid];
    if (!voter || !voter.alive) continue;
    if (target === 'SKIP') {
      skipCount += 1;
    } else {
      badgeVoters[target] = [...(badgeVoters[target] ?? []), voter.name];
    }
  }
  const myConfirmedVote = room.dayVotes[currentUid] ?? null;

  const handleConfirmVote = async () => {
    if (!selectedVote || !cooldown.canWrite() || !me.alive) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmitDayVote(selectedVote);
      cooldown.triggerCooldown();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi phiếu.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-3 sm:px-4 py-4 pb-24 space-y-4">
      <section className="surface-card rounded-2xl p-4 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
            <Vote className="w-5 h-5 text-red-400" aria-hidden="true" />
            <span>
              {room.hostSettings.enableDefensePhase
                ? `Vòng 1: Đề cử nghi phạm (Vòng ${room.round})`
                : `Bỏ phiếu treo cổ (Vòng ${room.round})`}
            </span>
          </h2>
          <span className="text-[11px] rounded-md border border-[var(--border-strong)] bg-[#0f1522] px-2 py-0.5 text-[var(--text-secondary)]">
            {room.hostSettings.voteVisibility === 'PUBLIC'
              ? 'Công khai (bấm badge xem tên)'
              : 'Chỉ hiện số phiếu'}
          </span>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          {room.hostSettings.enableDefensePhase
            ? 'Người cao phiếu nhất sẽ lên bục Biện hộ 30 giây trước khi bỏ phiếu Treo/Tha. Hòa hoặc Bỏ qua = đi thẳng sang Đêm.'
            : 'Hòa phiếu hoặc đa số chọn Bỏ qua = không ai bị treo cổ.'}{' '}
          {me.alive ? 'Chọn 1 người hoặc Bỏ qua, rồi bấm "Chốt lựa chọn".' : 'Bạn đã bị loại nên chỉ theo dõi.'}
        </p>
      </section>

      <PlayerGrid
        players={room.players}
        currentUid={currentUid}
        selectedUid={selectedVote}
        confirmedUid={myConfirmedVote && myConfirmedVote !== 'SKIP' ? myConfirmedVote : null}
        onSelect={(uid) => {
          if (!me.alive) return;
          setSelectedVote(uid);
          setError(null);
        }}
        badgeVoters={badgeVoters}
        badgeLabel="phiếu"
        voteVisibility={room.hostSettings.voteVisibility}
        allowSelectSelf={false}
        interactive={me.alive}
      />

      {me.alive && (
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => {
              setSelectedVote('SKIP');
              setError(null);
            }}
            className={`w-full inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
              selectedVote === 'SKIP'
                ? 'border-amber-500 bg-amber-950/40 text-amber-200'
                : 'border-[var(--border-strong)] bg-[#101624] text-[var(--text-secondary)] hover:border-amber-600/60'
            }`}
          >
            <SkipForward className="w-4 h-4" aria-hidden="true" />
            <span>
              Bỏ qua (Skip){skipCount > 0 ? ` • ${skipCount} phiếu` : ''}
            </span>
          </button>

          {error && <p className="text-xs text-red-300">{error}</p>}

          <button
            type="button"
            disabled={!selectedVote || submitting || cooldown.isCoolingDown}
            onClick={() => void handleConfirmVote()}
            className="w-full rounded-xl bg-red-700 hover:bg-red-600 disabled:bg-slate-800 disabled:text-slate-500 px-4 py-3 text-sm font-semibold text-white transition-colors"
          >
            {submitting
              ? 'Đang gửi phiếu...'
              : cooldown.isCoolingDown
                ? `Đợi ${cooldown.remainingSeconds}s để đổi phiếu`
                : myConfirmedVote
                  ? 'Cập nhật phiếu bầu'
                  : 'Chốt lựa chọn'}
          </button>
        </div>
      )}

      {isHost && (
        <div className="flex gap-2">
          {onExtendTime && (
            <button
              type="button"
              onClick={() => void onExtendTime(30_000)}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-amber-600/60 bg-amber-950/35 px-3.5 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/45"
            >
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>+30s</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void onForceAdvance()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-700/60 bg-sky-950/40 px-4 py-2.5 text-xs font-semibold text-sky-200"
          >
            <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isLocalMode ? 'Tua nhanh chốt phiếu (Test)' : 'Buộc chốt phiếu / Tiếp tục'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
