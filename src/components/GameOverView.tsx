import { useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Download,
  History,
  RotateCcw,
  Skull,
  Trophy,
} from 'lucide-react';
import { ROLE_META } from '../game/roles';
import type { RoomDoc } from '../game/types';
import {
  buildMatchHistoryRecord,
  downloadMatchHistoryJson,
  isGoogleDriveConfigured,
  saveMatchHistoryToGoogleDrive,
} from '../services/historyStorage';

interface GameOverViewProps {
  room: RoomDoc;
  currentUid: string;
  onResetNewGame: () => Promise<void>;
}

export function GameOverView({ room, currentUid, onResetNewGame }: GameOverViewProps) {
  const [driveStatus, setDriveStatus] = useState<string | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [savingDrive, setSavingDrive] = useState(false);
  const [resetting, setResetting] = useState(false);

  const isHost = room.hostUid === currentUid;
  const driveReady = isGoogleDriveConfigured();
  const players = Object.values(room.players).sort((a, b) => a.joinedAt - b.joinedAt);

  const winnerStyle =
    room.winner === 'WOLVES'
      ? 'border-red-600/70 bg-red-950/40 text-red-100'
      : room.winner === 'TANNER'
        ? 'border-amber-500/70 bg-amber-950/40 text-amber-100'
        : 'border-sky-500/70 bg-sky-950/40 text-sky-100';

  const winnerTitle =
    room.winner === 'WOLVES'
      ? 'Phe Ma Sói chiến thắng!'
      : room.winner === 'TANNER'
        ? 'Thằng Ngố chiến thắng đơn độc!'
        : 'Phe Dân Làng chiến thắng!';

  const handleDownloadJson = () => {
    const record = buildMatchHistoryRecord(room);
    downloadMatchHistoryJson(record);
    setDriveStatus('Đã tải xuống file lịch sử .json!');
    setDriveError(null);
  };

  const handleSaveDrive = async () => {
    setDriveError(null);
    setDriveStatus(null);
    setSavingDrive(true);
    try {
      const record = buildMatchHistoryRecord(room);
      const res = await saveMatchHistoryToGoogleDrive(record);
      setDriveStatus(
        `Đã lưu lên Google Drive (ma-soi-history.json • ${res.totalRecords} ván).`,
      );
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Lưu Google Drive thất bại.');
    } finally {
      setSavingDrive(false);
    }
  };

  const handleNewGame = async () => {
    setResetting(true);
    try {
      await onResetNewGame();
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-3 sm:px-4 py-5 pb-16 space-y-4">
      {/* Winner Banner */}
      <section className={`rounded-2xl border p-5 text-center space-y-2 ${winnerStyle}`}>
        <Trophy className="w-10 h-10 mx-auto text-amber-300" aria-hidden="true" />
        <h2 className="font-display text-2xl sm:text-3xl font-bold">{winnerTitle}</h2>
        <p className="text-sm opacity-90 max-w-md mx-auto">{room.winReason}</p>
      </section>

      {/* Primary actions */}
      <section className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          {isHost && (
            <button
              type="button"
              disabled={resetting}
              onClick={() => void handleNewGame()}
              className="flex-1 min-w-[13rem] inline-flex items-center justify-center gap-2 rounded-xl bg-red-700 hover:bg-red-600 disabled:opacity-50 px-4 py-3 text-sm font-semibold text-white transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Chơi ván mới (Giữ nguyên phòng)</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-[var(--moon)] px-4 py-3 text-sm font-medium text-[var(--text-primary)]"
          >
            <Download className="w-4 h-4 text-[var(--moon)]" aria-hidden="true" />
            <span>Tải lịch sử (.json)</span>
          </button>

          {isHost && (
            <button
              type="button"
              disabled={savingDrive}
              onClick={() => void handleSaveDrive()}
              title={
                driveReady
                  ? 'Lưu/nối vào file ma-soi-history.json trên Google Drive'
                  : 'Cần cấu hình VITE_GOOGLE_DRIVE_CLIENT_ID trong .env'
              }
              className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition-colors ${
                driveReady
                  ? 'border-emerald-600/60 bg-emerald-950/35 text-emerald-200 hover:bg-emerald-900/45'
                  : 'border-[var(--border-subtle)] bg-[#0f1420] text-[var(--text-muted)]'
              }`}
            >
              <CloudUpload className="w-4 h-4" aria-hidden="true" />
              <span>{savingDrive ? 'Đang lưu...' : 'Lưu ván đấu lên Drive'}</span>
            </button>
          )}
        </div>

        {driveStatus && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-700/50 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{driveStatus}</span>
          </div>
        )}

        {driveError && (
          <div className="rounded-xl border border-amber-700/50 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
            {driveError}
          </div>
        )}

        {!isHost && (
          <p className="text-xs text-[var(--text-muted)]">
            Đợi chủ phòng bấm "Chơi ván mới" để tái sử dụng phòng này.
          </p>
        )}
      </section>

      {/* Revealed Roles */}
      <section className="surface-card rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          Lật mở toàn bộ vai trò ({players.length} người)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {players.map((p) => {
            const roleMeta = ROLE_META[p.role ?? 'VILLAGER'];
            const becameWolf = p.role === 'CURSED_WOLF' && p.wasBitten;
            return (
              <div
                key={p.uid}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                  p.alive
                    ? 'border-[var(--border-subtle)] bg-[#101624]'
                    : 'border-[var(--border-subtle)] bg-[#0b0e16]/75 opacity-75'
                }`}
              >
                <div className="min-w-0 flex items-center gap-2">
                  {!p.alive && <Skull className="w-3.5 h-3.5 shrink-0 text-red-400" aria-hidden="true" />}
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {p.name}
                      {p.uid === currentUid ? ' (Bạn)' : ''}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {p.alive ? 'Còn sống' : `Loại vòng ${p.deathRound ?? '?'}`}
                    </div>
                  </div>
                </div>

                <span
                  className={`shrink-0 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                    becameWolf
                      ? 'bg-red-950/80 text-red-200 border-red-600/60'
                      : roleMeta.badgeClass
                  }`}
                >
                  {becameWolf ? 'Bán Sói → Sói' : roleMeta.shortName}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Hidden Pool Unused Roles Reveal */}
      {room.hiddenUnusedRoles && room.hiddenUnusedRoles.length > 0 && (
        <section className="rounded-2xl border border-amber-600/55 bg-amber-950/25 p-4 space-y-2.5">
          <div>
            <h3 className="text-sm font-semibold text-amber-200">
              Các lá bị giấu ngoài ván đấu ({room.hiddenUnusedRoles.length} lá)
            </h3>
            <p className="text-xs text-amber-100/75">
              Những vai trò này nằm trong Bể Role ẩn và không được chia cho ai trong ván vừa rồi.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {room.hiddenUnusedRoles.map((roleId, idx) => {
              const meta = ROLE_META[roleId];
              return (
                <span
                  key={`${roleId}-${idx}`}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${meta.badgeClass}`}
                >
                  <span>{meta.name}</span>
                  <span className="opacity-75">({meta.factionLabel})</span>
                </span>
              );
            })}
          </div>
        </section>
      )}

      {/* Match History Summary */}
      <section className="surface-card rounded-2xl p-4 space-y-2.5">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
          <History className="w-4 h-4 text-[var(--moon)]" aria-hidden="true" />
          <span>Tóm tắt diễn biến ({room.history.length} dòng)</span>
        </h3>
        <ul className="space-y-1.5 max-h-64 overflow-y-auto pr-1 text-xs">
          {room.history.map((entry) => (
            <li
              key={entry.id}
              className="rounded-lg bg-[#0d1320] border border-[var(--border-subtle)] px-3 py-2 text-[var(--text-secondary)]"
            >
              <span className="font-mono-num text-[var(--moon)] mr-2">[V{entry.round}]</span>
              <span>{entry.text}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
