import { useEffect, useState } from 'react';
import {
  Crosshair,
  FastForward,
  MessageSquare,
  ShieldAlert,
  SkipForward,
  Sun,
  ThumbsUp,
  Vote,
} from 'lucide-react';
import { getAlivePlayers } from '../game/engine';
import type { RoomDoc } from '../game/types';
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
  onForceAdvance: () => Promise<void>;
}

export function DayPhaseView({
  room,
  currentUid,
  isLocalMode,
  onSubmitHunterShot,
  onMarkReadyToVote,
  onSubmitDayVote,
  onForceAdvance,
}: DayPhaseViewProps) {
  const me = room.players[currentUid];
  const isHost = room.hostUid === currentUid;
  const cooldown = useActionCooldown(2000);

  const [selectedVote, setSelectedVote] = useState<string | null>(null);
  const [selectedHunterTarget, setSelectedHunterTarget] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedVote(room.dayVotes[currentUid] ?? null);
    setSelectedHunterTarget(room.hunterShot.targetUid ?? null);
    setError(null);
  }, [room.phase, room.round, currentUid]); // eslint-disable-line react-hooks/exhaustive-deps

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
            <span>Bỏ phiếu treo cổ (Vòng {room.round})</span>
          </h2>
          <span className="text-[11px] rounded-md border border-[var(--border-strong)] bg-[#0f1522] px-2 py-0.5 text-[var(--text-secondary)]">
            {room.hostSettings.voteVisibility === 'PUBLIC'
              ? 'Công khai (bấm badge xem tên)'
              : 'Chỉ hiện số phiếu'}
          </span>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          Hòa phiếu hoặc đa số chọn Bỏ qua = không ai bị treo cổ.{' '}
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
        <button
          type="button"
          onClick={() => void onForceAdvance()}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-700/60 bg-sky-950/40 px-4 py-2.5 text-xs font-semibold text-sky-200"
        >
          <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isLocalMode ? 'Tua nhanh chốt phiếu (Test)' : 'Buộc chốt phiếu / Tiếp tục'}</span>
        </button>
      )}
    </div>
  );
}
