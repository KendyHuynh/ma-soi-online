import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  FastForward,
  Flame,
  FlaskConical,
  Moon,
  Shield,
  Skull,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { ActiveCafeNightCue } from '../game/cafeSchedule';
import {
  getSeerInspectionResult,
  isWolfTeam,
} from '../game/engine';
import type { RoomDoc, SeerResult, WitchAction } from '../game/types';
import { useActionCooldown } from '../hooks/useActionCooldown';
import { PlayerGrid } from './PlayerGrid';
import { RoleCardHold } from './RoleCardHold';

interface NightPhaseViewProps {
  room: RoomDoc;
  currentUid: string;
  isLocalMode: boolean;
  activeNightCue?: ActiveCafeNightCue | null;
  onSubmitNight1: (targets: string[], seerResult?: SeerResult) => Promise<void>;
  onSubmitWitch: (action: WitchAction) => Promise<void>;
  onForceAdvance: () => Promise<void>;
  onExtendTime?: (extraMs: number) => Promise<void>;
}

export function NightPhaseView({
  room,
  currentUid,
  isLocalMode,
  activeNightCue = null,
  onSubmitNight1,
  onSubmitWitch,
  onForceAdvance,
  onExtendTime,
}: NightPhaseViewProps) {
  const me = room.players[currentUid];
  const isHost = room.hostUid === currentUid;
  const cooldown = useActionCooldown(2000);

  const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
  const [witchChoice, setWitchChoice] = useState<'SAVE' | 'POISON' | 'NONE'>('NONE');
  const [witchSaveTarget, setWitchSaveTarget] = useState<string | null>(null);
  const [witchPoisonTarget, setWitchPoisonTarget] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync local selection when phase/round changes
  useEffect(() => {
    setSelectedTargets(room.nightActions.step1[currentUid]?.targets ?? []);
    const existingWitch = room.nightActions.step2[currentUid];
    setWitchChoice(existingWitch?.type ?? 'NONE');
    setWitchSaveTarget(existingWitch?.type === 'SAVE' ? existingWitch.targetUid : null);
    setWitchPoisonTarget(existingWitch?.type === 'POISON' ? existingWitch.targetUid : null);
    setError(null);
  }, [room.phase, room.round, currentUid]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!me) return null;

  const myIsWolf = isWolfTeam(me);
  const isRageNight = myIsWolf && room.doubleKillActiveThisNight;
  const maxWolfTargets = isRageNight ? 2 : 1;

  const myConfirmedNight1 = room.nightActions.step1[currentUid]?.targets ?? [];
  const mySeerResult =
    room.nightActions.seerResults[currentUid]?.round === room.round
      ? room.nightActions.seerResults[currentUid]
      : null;
  const myConfirmedWitch = room.nightActions.step2[currentUid] ?? null;

  // Build wolf teammates badge markers for NIGHT_1 (supports multi-target picks)
  const wolfTagMap: Record<string, { label: string; className: string }> = {};
  const wolfPickBadges: Record<string, string[]> = {};
  const wolfDisabledSet = new Set<string>();
  if (myIsWolf && room.phase === 'NIGHT_1') {
    for (const p of Object.values(room.players)) {
      if (isWolfTeam(p)) {
        wolfDisabledSet.add(p.uid);
        if (p.uid !== currentUid) {
          wolfTagMap[p.uid] = {
            label: 'Đồng đội Sói',
            className: 'border-red-700/60 bg-red-950/70 text-red-300',
          };
        }
        const picks = room.nightActions.step1[p.uid]?.targets ?? [];
        for (const pick of picks) {
          wolfPickBadges[pick] = [...(wolfPickBadges[pick] ?? []), p.name];
        }
      }
    }
  }

  const disabledNight1 = new Set<string>(myIsWolf ? wolfDisabledSet : []);
  const disabledReasonMap: Record<string, string> = {};
  if (me.role === 'GUARD' && room.lastGuardTargetUid) {
    disabledNight1.add(room.lastGuardTargetUid);
    disabledReasonMap[room.lastGuardTargetUid] = 'Đã bảo vệ đêm trước';
  }

  const handleSelectNight1 = (uid: string) => {
    setError(null);
    if (isRageNight) {
      setSelectedTargets((prev) => {
        if (prev.includes(uid)) {
          return prev.filter((item) => item !== uid);
        }
        if (prev.length >= maxWolfTargets) {
          // Replace oldest pick so UX stays fluid on mobile
          return [prev[1], uid];
        }
        return [...prev, uid];
      });
    } else {
      setSelectedTargets([uid]);
    }
  };

  const handleConfirmNight1 = async () => {
    if (selectedTargets.length === 0 || !cooldown.canWrite()) return;
    setError(null);
    setSubmitting(true);
    try {
      const payloadTargets = isRageNight
        ? Array.from(new Set(selectedTargets)).slice(0, 2)
        : [selectedTargets[0]];
      let seerRes: SeerResult | undefined;
      if (me.role === 'SEER') {
        const primary = payloadTargets[0];
        const target = room.players[primary];
        if (target) {
          seerRes = {
            targetUid: primary,
            result: getSeerInspectionResult(target),
            round: room.round,
          };
        }
      }
      await onSubmitNight1(payloadTargets, seerRes);
      cooldown.triggerCooldown();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được lựa chọn.');
    } finally {
      setSubmitting(false);
    }
  };

  const wolfTargetUids = room.nightActions.wolfResolvedTargets ?? [];
  const savableWolfTargets = wolfTargetUids.filter((uid) => {
    const blockedSelfSave =
      room.round === 1 && !room.hostSettings.witchCanSelfSaveNight1 && uid === currentUid;
    return Boolean(room.players[uid]?.alive) && !blockedSelfSave;
  });

  const handleConfirmWitch = async () => {
    if (!cooldown.canWrite()) return;
    if (witchChoice === 'POISON' && !witchPoisonTarget) {
      setError('Hãy chọn 1 người còn sống để dùng bình độc.');
      return;
    }
    const resolvedSaveTarget =
      savableWolfTargets.length === 1 ? savableWolfTargets[0] : witchSaveTarget;
    if (witchChoice === 'SAVE' && !resolvedSaveTarget) {
      setError('Hãy chọn 1 trong các nạn nhân để cứu.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const action: WitchAction =
        witchChoice === 'SAVE'
          ? { type: 'SAVE', targetUid: resolvedSaveTarget }
          : witchChoice === 'POISON'
            ? { type: 'POISON', targetUid: witchPoisonTarget }
            : { type: 'NONE', targetUid: null };
      await onSubmitWitch(action);
      cooldown.triggerCooldown();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được hành động Phù Thủy.');
    } finally {
      setSubmitting(false);
    }
  };

  // Host override footer (used if coordinator drops OR in local test mode to skip fake wait)
  const hostControls = isHost && (
    <div className="surface-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
      <div className="text-xs text-[var(--text-muted)]">
        {isLocalMode
          ? 'Chế độ Test: Bạn có thể tua nhanh qua thời gian chờ giả Anti-leak.'
          : 'Đang chờ hết giờ pha đêm (Anti-leak). Chủ phòng có thể chuyển tiếp nếu cần.'}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {onExtendTime && (
          <button
            type="button"
            onClick={() => void onExtendTime(30_000)}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-600/60 bg-amber-950/35 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/45"
          >
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>+30s</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => void onForceAdvance()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-700/60 bg-sky-950/40 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-900/50"
        >
          <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isLocalMode ? 'Tua nhanh (Test)' : 'Buộc chuyển pha / Tiếp tục'}</span>
        </button>
      </div>
    </div>
  );

  // Dead player night screen
  if (!me.alive) {
    return (
      <div className="mx-auto max-w-3xl px-3 sm:px-4 py-5 space-y-4">
        <div className="surface-card rounded-2xl p-6 text-center space-y-3">
          <Skull className="w-10 h-10 mx-auto text-red-400/75" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Bạn đã bị loại khỏi ván đấu
          </h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-sm mx-auto">
            Vui lòng giữ yên lặng để đảm bảo công bằng cho các người chơi còn sống. Khi hết ván, mọi vai trò sẽ được lật mở.
          </p>
        </div>
        {hostControls}
      </div>
    );
  }

  const isMyTurnInCafe = Boolean(
    activeNightCue &&
      me.alive &&
      ((activeNightCue.slot.id === 'WOLF' && myIsWolf) ||
        (activeNightCue.slot.id === 'GUARD' && me.role === 'GUARD') ||
        (activeNightCue.slot.id === 'SEER' && me.role === 'SEER') ||
        (activeNightCue.slot.id === 'WITCH' && me.role === 'WITCH')),
  );

  const cafeCueBanner = activeNightCue && (
    <section
      role="status"
      aria-live="polite"
      className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 ${
        isMyTurnInCafe
          ? 'border-amber-400/80 bg-amber-950/45 text-amber-100'
          : 'border-sky-800/55 bg-[#101828] text-[var(--text-primary)]'
      }`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Volume2
          className={`w-4 h-4 shrink-0 mt-0.5 ${
            isMyTurnInCafe ? 'text-amber-300' : 'text-[var(--moon)]'
          }`}
          aria-hidden="true"
        />
        <div className="min-w-0">
          <div className="text-xs font-bold leading-snug">
            Quản Trò đang gọi:{' '}
            <span className={isMyTurnInCafe ? 'text-amber-200' : 'text-sky-200'}>
              {activeNightCue.slot.label}
            </span>
          </div>
          <div className="text-[11px] opacity-85 mt-0.5">
            {activeNightCue.slot.id === 'SLEEP'
              ? 'Cả làng nhắm mắt đi ngủ và lắng nghe hiệu lệnh...'
              : activeNightCue.isClosing
                ? 'Sắp hết lượt — chuẩn bị nhắm mắt đi ngủ lại!'
                : isMyTurnInCafe
                  ? 'ĐẾN LƯỢT BẠN MỞ MẮT HOẠT ĐỘNG!'
                  : 'Hãy giữ nhắm mắt chờ đến lượt vai của bạn...'}
          </div>
        </div>
      </div>

      <span className="font-mono-num text-sm font-bold shrink-0 rounded-lg border border-white/15 bg-black/25 px-2 py-1">
        00:{String(activeNightCue.remainingSeconds).padStart(2, '0')}
      </span>
    </section>
  );

  // NIGHT 1
  if (room.phase === 'NIGHT_1') {
    const canAct = myIsWolf || me.role === 'GUARD' || me.role === 'SEER';
    // Once Seer inspects this night, lock selection to prevent peeking multiple players
    const seerLocked = me.role === 'SEER' && Boolean(mySeerResult);

    return (
      <div className="mx-auto max-w-3xl px-3 sm:px-4 py-4 pb-24 space-y-4">
        {cafeCueBanner}

        {/* Secret Wolf Cub Rage Night banner (ONLY visible to alive Wolves) */}
        {isRageNight && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-500/80 bg-rose-950/55 p-4 flex items-start gap-3 text-rose-100"
          >
            <Flame className="w-5 h-5 shrink-0 text-rose-400 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5">
              <div className="text-sm font-bold">
                Đêm Cuồng Nộ — Được chọn tối đa 2 mục tiêu
              </div>
              <p className="text-xs leading-relaxed text-rose-200/90">
                Sói Con đã ngã xuống! Đêm nay cả bầy được cắn tối đa <strong>2 người khác nhau</strong> (không chọn Sói đồng đội). Đã chọn: <strong className="font-mono-num">{selectedTargets.length}/2</strong>.
              </p>
            </div>
          </div>
        )}

        <section className="surface-card rounded-2xl p-4 flex items-start gap-3">
          <div className="rounded-xl bg-[#162033] border border-sky-800/50 p-2.5 shrink-0">
            {myIsWolf ? (
              <Moon className="w-5 h-5 text-red-400" aria-hidden="true" />
            ) : me.role === 'GUARD' ? (
              <Shield className="w-5 h-5 text-emerald-400" aria-hidden="true" />
            ) : me.role === 'SEER' ? (
              <Eye className="w-5 h-5 text-sky-300" aria-hidden="true" />
            ) : (
              <Moon className="w-5 h-5 text-[var(--moon)]" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 space-y-1">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              {myIsWolf
                ? `Bầy Sói đi săn (Đêm ${room.round})`
                : me.role === 'GUARD'
                  ? `Bảo Vệ che chắn (Đêm ${room.round})`
                  : me.role === 'SEER'
                    ? `Tiên Tri soi bài (Đêm ${room.round})`
                    : `Đêm yên tĩnh (Đêm ${room.round})`}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {myIsWolf
                ? isRageNight
                  ? 'Chọn tối đa 2 nạn nhân. Hệ thống gộp phiếu cả đàn lấy 2 người cao phiếu nhất (hòa chọn ngẫu nhiên).'
                  : 'Chọn 1 nạn nhân. Các Sói khác thấy lựa chọn của bạn ngay trên thẻ. Hết giờ lấy người nhiều phiếu nhất (hòa chọn ngẫu nhiên).'
                : me.role === 'GUARD'
                  ? 'Chọn 1 người để che chắn khỏi nanh Sói. Không được bảo vệ trùng 1 người trong 2 đêm liên tiếp.'
                  : me.role === 'SEER'
                    ? 'Chọn 1 người để soi ngay kết quả (Sói / Dân). Sói Con soi ra "Sói"; Bán Sói chưa hóa Sói soi ra "Dân".'
                    : 'Hãy giữ vẻ mặt tự nhiên và chờ trời sáng! Thời gian đêm luôn chạy đủ nhịp để tránh lộ thông tin vai trò.'}
            </p>
          </div>
        </section>

        {/* Seer instant result box */}
        {mySeerResult && (
          <div
            role="status"
            className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${
              mySeerResult.result === 'WOLF'
                ? 'border-red-600/70 bg-red-950/45 text-red-100'
                : 'border-emerald-600/60 bg-emerald-950/35 text-emerald-100'
            }`}
          >
            <div>
              <div className="text-xs opacity-85">Kết quả soi Đêm {room.round}</div>
              <div className="text-base font-bold">
                {room.players[mySeerResult.targetUid]?.name ?? 'Người chơi'} là{' '}
                <span className="underline underline-offset-4">
                  {mySeerResult.result === 'WOLF' ? 'SÓI' : 'DÂN'}
                </span>
              </div>
            </div>
            <CheckCircle2 className="w-6 h-6 shrink-0" aria-hidden="true" />
          </div>
        )}

        {canAct && (
          <section className="space-y-3">
            <PlayerGrid
              players={room.players}
              currentUid={currentUid}
              selectedUid={selectedTargets[0] ?? null}
              selectedUids={selectedTargets}
              confirmedUid={myConfirmedNight1[0] ?? null}
              confirmedUids={myConfirmedNight1}
              disabledUids={disabledNight1}
              disabledReasonMap={disabledReasonMap}
              onSelect={(uid) => {
                if (seerLocked) return;
                handleSelectNight1(uid);
              }}
              badgeVoters={myIsWolf ? wolfPickBadges : undefined}
              badgeLabel="Sói"
              voteVisibility="PUBLIC"
              tagMap={myIsWolf ? wolfTagMap : undefined}
              allowSelectSelf={me.role === 'GUARD'}
              interactive={!seerLocked}
            />

            {error && (
              <p className="text-xs text-red-300 bg-red-950/40 border border-red-700/60 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            {!seerLocked && (
              <button
                type="button"
                disabled={selectedTargets.length === 0 || submitting || cooldown.isCoolingDown}
                onClick={() => void handleConfirmNight1()}
                className="w-full rounded-xl bg-red-700 hover:bg-red-600 disabled:bg-slate-800 disabled:text-slate-500 px-4 py-3 text-sm font-semibold text-white transition-colors"
              >
                {submitting
                  ? 'Đang gửi...'
                  : cooldown.isCoolingDown
                    ? `Đợi ${cooldown.remainingSeconds}s để đổi lựa chọn`
                    : myConfirmedNight1.length > 0
                      ? isRageNight
                        ? `Cập nhật lựa chọn (${selectedTargets.length}/2)`
                        : 'Cập nhật lựa chọn'
                      : isRageNight
                        ? `Chốt lựa chọn (${selectedTargets.length}/2)`
                        : 'Chốt lựa chọn'}
              </button>
            )}
          </section>
        )}

        <RoleCardHold player={me} compact />
        {hostControls}
      </div>
    );
  }

  // NIGHT 2 (Witch phase — anti-leak keeps this visible for everyone)
  const isAliveWitch = me.role === 'WITCH';
  const canUseSave = room.witchState.hasSave && savableWolfTargets.length > 0;
  const canUsePoison = room.witchState.hasPoison;
  const anySelfBlocked =
    room.round === 1 &&
    !room.hostSettings.witchCanSelfSaveNight1 &&
    wolfTargetUids.includes(currentUid);

  return (
    <div className="mx-auto max-w-3xl px-3 sm:px-4 py-4 pb-24 space-y-4">
      {cafeCueBanner}
      {isAliveWitch ? (
        <>
          <section className="surface-card rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-5 h-5 text-teal-400" aria-hidden="true" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Nhịp Đêm 2 — Phù Thủy hành động
              </h2>
            </div>

            {wolfTargetUids.length > 0 ? (
              <div className="text-sm text-[var(--text-secondary)] space-y-1">
                <p>
                  Đêm nay Sói đã chọn cắn:{' '}
                  <strong className="text-red-300 text-base">
                    {wolfTargetUids
                      .map((uid) => room.players[uid]?.name ?? 'Người chơi')
                      .join(' & ')}
                  </strong>
                  {wolfTargetUids.length > 1 && (
                    <span className="block text-xs text-rose-300 mt-1">
                      Bình cứu duy nhất chỉ được chọn cứu 1 trong 2 nạn nhân!
                    </span>
                  )}
                </p>
                {anySelfBlocked && (
                  <p className="text-xs text-amber-300">
                    Luật phòng đang cấm Phù Thủy tự cứu ở Đêm 1.
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-[var(--text-secondary)]">
                Đêm nay Sói không chọn mục tiêu nào.
              </p>
            )}

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                disabled={!canUseSave}
                onClick={() => {
                  setWitchChoice('SAVE');
                  setWitchPoisonTarget(null);
                  if (savableWolfTargets.length === 1) {
                    setWitchSaveTarget(savableWolfTargets[0]);
                  }
                  setError(null);
                }}
                className={`rounded-xl border px-2.5 py-2.5 text-xs font-semibold transition-colors ${
                  witchChoice === 'SAVE'
                    ? 'border-emerald-500 bg-emerald-950/50 text-emerald-100'
                    : 'border-[var(--border-subtle)] bg-[#0f1522] text-[var(--text-secondary)] disabled:opacity-35'
                }`}
              >
                <Sparkles className="w-4 h-4 mx-auto mb-1 text-emerald-400" aria-hidden="true" />
                Bình Cứu {room.witchState.hasSave ? '(Còn 1)' : '(Hết)'}
              </button>

              <button
                type="button"
                disabled={!canUsePoison}
                onClick={() => {
                  setWitchChoice('POISON');
                  setWitchSaveTarget(null);
                  setError(null);
                }}
                className={`rounded-xl border px-2.5 py-2.5 text-xs font-semibold transition-colors ${
                  witchChoice === 'POISON'
                    ? 'border-red-500 bg-red-950/50 text-red-100'
                    : 'border-[var(--border-subtle)] bg-[#0f1522] text-[var(--text-secondary)] disabled:opacity-35'
                }`}
              >
                <FlaskConical className="w-4 h-4 mx-auto mb-1 text-red-400" aria-hidden="true" />
                Bình Độc {room.witchState.hasPoison ? '(Còn 1)' : '(Hết)'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setWitchChoice('NONE');
                  setWitchSaveTarget(null);
                  setWitchPoisonTarget(null);
                  setError(null);
                }}
                className={`rounded-xl border px-2.5 py-2.5 text-xs font-semibold transition-colors ${
                  witchChoice === 'NONE'
                    ? 'border-sky-500 bg-sky-950/45 text-sky-100'
                    : 'border-[var(--border-subtle)] bg-[#0f1522] text-[var(--text-secondary)]'
                }`}
              >
                <Moon className="w-4 h-4 mx-auto mb-1 text-[var(--moon)]" aria-hidden="true" />
                Bỏ qua
              </button>
            </div>
          </section>

          {/* When wolves picked 2 victims, Witch must pick 1 to save */}
          {witchChoice === 'SAVE' && savableWolfTargets.length > 1 && (
            <section className="surface-card rounded-2xl p-4 space-y-2.5">
              <div className="text-xs font-semibold text-emerald-300">
                Chọn 1 trong 2 người bị cắn để dùng Bình Cứu:
              </div>
              <div className="grid grid-cols-2 gap-2">
                {savableWolfTargets.map((uid) => {
                  const name = room.players[uid]?.name ?? 'Người chơi';
                  const selected = witchSaveTarget === uid;
                  return (
                    <button
                      key={uid}
                      type="button"
                      onClick={() => {
                        setWitchSaveTarget(uid);
                        setError(null);
                      }}
                      className={`rounded-xl border px-3 py-3 text-sm font-semibold transition-colors ${
                        selected
                          ? 'border-emerald-400 bg-emerald-950/55 text-emerald-100'
                          : 'border-[var(--border-subtle)] bg-[#0f1522] text-[var(--text-primary)] hover:border-emerald-600/60'
                      }`}
                    >
                      Cứu {name}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {witchChoice === 'POISON' && (
            <section className="space-y-2">
              <div className="text-xs font-medium text-red-300">
                Chọn mục tiêu trúng bình độc (vượt qua cả Bảo Vệ):
              </div>
              <PlayerGrid
                players={room.players}
                currentUid={currentUid}
                selectedUid={witchPoisonTarget}
                onSelect={(uid) => setWitchPoisonTarget(uid)}
                allowSelectSelf={false}
              />
            </section>
          )}

          {error && (
            <p className="text-xs text-red-300 bg-red-950/40 border border-red-700/60 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={
              submitting ||
              cooldown.isCoolingDown ||
              (witchChoice === 'POISON' && !witchPoisonTarget) ||
              (witchChoice === 'SAVE' && savableWolfTargets.length > 1 && !witchSaveTarget)
            }
            onClick={() => void handleConfirmWitch()}
            className="w-full rounded-xl bg-teal-700 hover:bg-teal-600 disabled:bg-slate-800 disabled:text-slate-500 px-4 py-3 text-sm font-semibold text-white transition-colors"
          >
            {submitting
              ? 'Đang gửi...'
              : cooldown.isCoolingDown
                ? `Đợi ${cooldown.remainingSeconds}s để đổi lựa chọn`
                : myConfirmedWitch
                  ? 'Cập nhật lựa chọn Phù Thủy'
                  : 'Chốt lựa chọn Phù Thủy'}
          </button>
        </>
      ) : (
        <section className="surface-card rounded-2xl p-6 text-center space-y-2.5">
          <Moon className="w-9 h-9 mx-auto text-[var(--moon)] opacity-85" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Trời sắp sáng...
          </h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-sm mx-auto">
            Cả làng tiếp tục giữ yên lặng trong Nhịp Đêm 2. Khung thời gian luôn giữ nguyên để không làm lộ vai Phù Thủy.
          </p>
        </section>
      )}

      <RoleCardHold player={me} compact />
      {hostControls}
    </div>
  );
}
