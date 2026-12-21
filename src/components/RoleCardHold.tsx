import { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { ROLE_META } from '../game/roles';
import type { PlayerState } from '../game/types';

interface RoleCardHoldProps {
  player: PlayerState;
  compact?: boolean;
}

export function RoleCardHold({ player, compact = false }: RoleCardHoldProps) {
  const [holding, setHolding] = useState(false);

  const effectiveRoleId = player.role ?? 'VILLAGER';
  const becameWolf = player.role === 'CURSED_WOLF' && player.wasBitten;
  const meta = ROLE_META[effectiveRoleId];

  const startHold = () => setHolding(true);
  const stopHold = () => setHolding(false);

  return (
    <div className="surface-card rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <Lock className="w-3.5 h-3.5 text-[var(--moon)]" aria-hidden="true" />
          <span>Lá bài bí mật của bạn</span>
        </div>
        <span className="text-[11px] text-[var(--text-muted)]">
          {holding ? 'Đang mở — thả tay để giấu' : 'Ấn giữ để tránh nhìn lén'}
        </span>
      </div>

      <div
        className={`relative rounded-xl border transition-all overflow-hidden ${
          holding
            ? 'border-[var(--border-strong)] bg-[#0f1624]'
            : 'border-dashed border-[var(--border-strong)] bg-[#0b1019]'
        } ${compact ? 'min-h-[7rem]' : 'min-h-[11rem]'} flex flex-col items-center justify-center p-4 text-center`}
      >
        {holding ? (
          <div className="space-y-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                becameWolf ? 'bg-red-950/80 text-red-200 border-red-600/60' : meta.badgeClass
              }`}
            >
              {becameWolf ? 'Phe Sói (Đã hóa Sói!)' : meta.factionLabel}
            </span>
            <div
              className={`${compact ? 'text-xl' : 'text-2xl'} font-display font-bold`}
              style={{ color: becameWolf ? '#f87171' : meta.accentColor }}
            >
              {becameWolf ? 'Bán Sói → Sói' : meta.name}
            </div>
            <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto leading-relaxed">
              {becameWolf
                ? 'Bạn đã bị Sói cắn và chính thức gia nhập phe Sói! Từ đêm nay bạn nhìn thấy đồng đội Sói và cùng săn mồi.'
                : meta.shortDescription}
            </p>
            {!compact && !becameWolf && (
              <p className="text-[11px] text-[var(--text-muted)] max-w-xs mx-auto">
                {meta.specialNote}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-2 text-[var(--text-muted)]">
            <EyeOff className="w-8 h-8 mx-auto opacity-75" aria-hidden="true" />
            <p className="text-xs font-medium">Lá bài đang úp để bảo mật</p>
          </div>
        )}
      </div>

      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          startHold();
        }}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') startHold();
        }}
        onKeyUp={stopHold}
        onBlur={stopHold}
        className={`hold-reveal-btn w-full inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors ${
          holding
            ? 'border-sky-400 bg-sky-900/40 text-sky-100'
            : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--moon)]'
        }`}
      >
        {holding ? (
          <>
            <ShieldCheck className="w-4 h-4 text-sky-300" aria-hidden="true" />
            <span>Đang xem bài (thả tay để ẩn)</span>
          </>
        ) : (
          <>
            <Eye className="w-4 h-4 text-[var(--moon)]" aria-hidden="true" />
            <span>Ấn giữ để xem lá bài của tôi</span>
          </>
        )}
      </button>
    </div>
  );
}
