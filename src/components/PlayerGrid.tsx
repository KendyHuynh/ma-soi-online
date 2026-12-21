import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Skull,
  UserCheck,
  X,
} from 'lucide-react';
import { getSortedPlayers } from '../game/engine';
import type { DeathCause, PlayerState, VoteVisibility } from '../game/types';

export interface PlayerGridProps {
  players: Record<string, PlayerState>;
  currentUid: string;
  selectedUid: string | null;
  selectedUids?: string[];
  confirmedUid?: string | null;
  confirmedUids?: string[];
  disabledUids?: Set<string>;
  disabledReasonMap?: Record<string, string>;
  onSelect?: (uid: string) => void;
  /** Map targetUid -> array of voter names (used for Day vote badges OR Wolf teammate picks) */
  badgeVoters?: Record<string, string[]>;
  /** Label suffix on badge */
  badgeLabel?: string;
  voteVisibility?: VoteVisibility;
  /** Optional marker tags on specific player cards (e.g. "Đồng đội Sói") */
  tagMap?: Record<string, { label: string; className: string }>;
  allowSelectDead?: boolean;
  allowSelectSelf?: boolean;
  interactive?: boolean;
}

const DEATH_CAUSE_LABELS: Record<DeathCause, string> = {
  WOLF_BITE: 'Bị Sói cắn',
  WITCH_POISON: 'Trúng độc',
  LYNCH: 'Bị treo cổ',
  HUNTER_SHOT: 'Bị bắn trả',
};

export function PlayerGrid({
  players,
  currentUid,
  selectedUid,
  selectedUids,
  confirmedUid = null,
  confirmedUids,
  disabledUids,
  disabledReasonMap,
  onSelect,
  badgeVoters,
  badgeLabel = 'phiếu',
  voteVisibility = 'PUBLIC',
  tagMap,
  allowSelectDead = false,
  allowSelectSelf = true,
  interactive = true,
}: PlayerGridProps) {
  const [inspectTarget, setInspectTarget] = useState<{
    name: string;
    voters: string[];
  } | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (inspectTarget && !dialog.open) {
      dialog.showModal();
    } else if (!inspectTarget && dialog.open) {
      dialog.close();
    }
  }, [inspectTarget]);

  // Living players always come first, dead players sorted to the bottom
  const sorted = getSortedPlayers(players);

  const selectedSet = new Set(selectedUids ?? (selectedUid ? [selectedUid] : []));
  const confirmedSet = new Set(confirmedUids ?? (confirmedUid ? [confirmedUid] : []));

  const handleBadgeClick = (e: React.MouseEvent, player: PlayerState, voters: string[]) => {
    e.stopPropagation();
    if (voteVisibility !== 'PUBLIC' || voters.length === 0) return;
    setInspectTarget({ name: player.name, voters });
  };

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
        {sorted.map((p) => {
          const isMe = p.uid === currentUid;
          const isSelected = selectedSet.has(p.uid);
          const isConfirmed = confirmedSet.has(p.uid);
          const isDisabled =
            !interactive ||
            (!allowSelectDead && !p.alive) ||
            (!allowSelectSelf && isMe) ||
            Boolean(disabledUids?.has(p.uid));

          const voters = badgeVoters?.[p.uid] ?? [];
          const tag = tagMap?.[p.uid];
          const disabledReason = disabledReasonMap?.[p.uid];

          return (
            <div key={p.uid} className="relative">
              <button
                type="button"
                disabled={isDisabled}
                onClick={() => onSelect?.(p.uid)}
                className={`w-full min-h-[4.25rem] flex flex-col justify-between items-start gap-1.5 rounded-xl border px-3 py-2.5 text-left transition-all ${
                  !p.alive
                    ? 'border-[var(--border-subtle)] bg-[#0b0e16]/70 text-[var(--text-muted)] opacity-60'
                    : isSelected
                      ? 'border-red-500 bg-red-950/35 text-white ring-1 ring-red-500/40'
                      : isConfirmed
                        ? 'border-emerald-500/70 bg-emerald-950/25 text-emerald-50'
                        : 'border-[var(--border-subtle)] bg-[#121826] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                } ${isDisabled && p.alive ? 'opacity-55' : ''}`}
              >
                <div className="w-full flex items-start justify-between gap-1.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 min-w-0">
                      {!p.alive && (
                        <Skull className="w-3.5 h-3.5 shrink-0 text-red-400/80" aria-hidden="true" />
                      )}
                      <span
                        className={`text-sm font-semibold truncate ${
                          !p.alive ? 'line-through decoration-slate-500' : ''
                        }`}
                      >
                        {p.name}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1 mt-0.5">
                      {isMe && (
                        <span className="text-[10px] font-medium text-[var(--moon)]">Bạn</span>
                      )}
                      {p.isBot && (
                        <span className="text-[10px] font-medium text-slate-400 bg-slate-800/80 px-1 rounded">
                          BOT
                        </span>
                      )}
                      {tag && (
                        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${tag.className}`}>
                          {tag.label}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Selection / Confirmed indicator */}
                  {isSelected ? (
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-600 text-white">
                      <Check className="w-3 h-3" aria-hidden="true" />
                    </span>
                  ) : isConfirmed ? (
                    <UserCheck className="w-4 h-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  ) : null}
                </div>

                {/* Bottom row: death state, disabled hint, or compact vote badge */}
                <div className="w-full flex items-center justify-between gap-1 min-h-[1.15rem]">
                  {!p.alive ? (
                    <span className="text-[10px] text-red-300/80">
                      {p.deathCause ? DEATH_CAUSE_LABELS[p.deathCause] : 'Đã loại'}
                      {p.deathRound ? ` (N${p.deathRound})` : ''}
                    </span>
                  ) : disabledReason ? (
                    <span className="text-[10px] text-amber-300/90">{disabledReason}</span>
                  ) : isConfirmed ? (
                    <span className="text-[10px] text-emerald-300">Đã chốt</span>
                  ) : (
                    <span />
                  )}

                  {voters.length > 0 && (
                    <span className="w-12" />
                  )}
                </div>
              </button>

              {/* Separate clickable vote count badge (avoids nested button accessibility issue) */}
              {voters.length > 0 && (
                <button
                  type="button"
                  onClick={(e) => handleBadgeClick(e, p, voters)}
                  disabled={voteVisibility !== 'PUBLIC'}
                  aria-label={`${p.name} có ${voters.length} ${badgeLabel}${voteVisibility === 'PUBLIC' ? '. Bấm để xem danh sách' : ''}`}
                  className={`absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-mono-num font-bold border transition-colors ${
                    voteVisibility === 'PUBLIC'
                      ? 'border-amber-500/70 bg-amber-950/85 text-amber-200 hover:bg-amber-900'
                      : 'border-slate-600 bg-slate-900/90 text-slate-200 cursor-default'
                  }`}
                >
                  {voters.length} {badgeLabel}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Native dialog to inspect who voted for a player */}
      <dialog
        ref={dialogRef}
        onClose={() => setInspectTarget(null)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setInspectTarget(null);
        }}
        className="app-popover-dialog"
        aria-label="Danh sách người bỏ phiếu"
      >
        {inspectTarget && (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Phiếu vào {inspectTarget.name}
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Tổng {inspectTarget.voters.length} {badgeLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectTarget(null)}
                aria-label="Đóng"
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <ul className="space-y-1.5 max-h-56 overflow-y-auto">
              {inspectTarget.voters.map((voterName) => (
                <li
                  key={voterName}
                  className="rounded-lg bg-[#0f1522] border border-[var(--border-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  {voterName}
                </li>
              ))}
            </ul>
          </div>
        )}
      </dialog>
    </>
  );
}
