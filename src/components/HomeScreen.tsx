import { useState } from 'react';
import {
  AlertCircle,
  FlaskConical,
  Link2,
  LogIn,
  Moon,
  Plus,
  RotateCcw,
  Users,
  Wifi,
} from 'lucide-react';
import { isValidRoomCode } from '../game/engine';
import { MAX_NAME_LENGTH } from '../game/roles';
import type { TransportMode } from '../game/types';
import { isFirebaseConfigured } from '../services/firebase';
import type { StoredSession } from '../services/sessionStorage';
import { readInviteRoomCodeFromUrl } from '../utils/inviteLink';

interface HomeScreenProps {
  storedSession: StoredSession | null;
  loading: boolean;
  error: string | null;
  onCreateRoom: (name: string, mode: TransportMode) => Promise<void>;
  onJoinRoom: (code: string, name: string, mode: TransportMode) => Promise<void>;
  onRestoreSession: () => Promise<void>;
  onClearError: () => void;
}

export function HomeScreen({
  storedSession,
  loading,
  error,
  onCreateRoom,
  onJoinRoom,
  onRestoreSession,
  onClearError,
}: HomeScreenProps) {
  const [invitedCode] = useState<string | null>(() => readInviteRoomCodeFromUrl());
  const [name, setName] = useState(storedSession?.playerName ?? '');
  const [roomCode, setRoomCode] = useState(invitedCode ?? '');
  const [mode, setMode] = useState<TransportMode>(
    isFirebaseConfigured ? 'FIRESTORE' : 'LOCAL',
  );
  const [nameTouched, setNameTouched] = useState(false);
  const [codeTouched, setCodeTouched] = useState(false);

  const trimmedName = name.trim();
  const normalizedCode = roomCode.trim().toUpperCase();

  const nameError =
    nameTouched && trimmedName.length === 0
      ? 'Vui lòng nhập tên hiển thị của bạn.'
      : trimmedName.length > MAX_NAME_LENGTH
        ? `Tên tối đa ${MAX_NAME_LENGTH} ký tự.`
        : null;

  const codeError =
    codeTouched && normalizedCode.length > 0 && !isValidRoomCode(normalizedCode)
      ? 'Mã phòng gồm đúng 5 ký tự chữ hoa hoặc số.'
      : null;

  const handleCreate = async () => {
    setNameTouched(true);
    onClearError();
    if (!trimmedName || trimmedName.length > MAX_NAME_LENGTH) return;
    try {
      await onCreateRoom(trimmedName, mode);
    } catch {
      // Handled via error banner
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameTouched(true);
    setCodeTouched(true);
    onClearError();
    if (!trimmedName || trimmedName.length > MAX_NAME_LENGTH) return;
    if (!isValidRoomCode(normalizedCode)) return;
    try {
      await onJoinRoom(normalizedCode, trimmedName, mode);
    } catch {
      // Handled via error banner
    }
  };

  const renderJoinForm = (isPrimary: boolean) => (
    <form onSubmit={(e) => void handleJoin(e)} className="space-y-2.5">
      <div className="flex gap-2">
        <label htmlFor="room-code-input" className="sr-only">
          Mã phòng 5 ký tự
        </label>
        <input
          id="room-code-input"
          type="text"
          inputMode="text"
          maxLength={5}
          placeholder="MÃ 5 KÝ TỰ"
          value={roomCode}
          onChange={(e) => {
            setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
            if (error) onClearError();
          }}
          onBlur={() => setCodeTouched(true)}
          aria-invalid={Boolean(codeError)}
          className="flex-1 min-w-0 rounded-xl border border-[var(--border-strong)] bg-[#0c101a] px-3.5 py-2.5 text-center font-mono-num text-base font-bold tracking-[0.2em] uppercase text-[var(--text-primary)] placeholder:text-xs placeholder:tracking-normal placeholder:font-sans placeholder:text-[var(--text-muted)]"
        />
        <button
          type="submit"
          disabled={loading}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl disabled:opacity-50 px-4 py-2.5 text-sm font-semibold transition-colors shrink-0 ${
            isPrimary
              ? 'bg-red-700 hover:bg-red-600 active:bg-red-800 text-white'
              : 'border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-[var(--moon)] text-[var(--text-primary)]'
          }`}
        >
          <LogIn
            className={`w-4 h-4 ${isPrimary ? 'text-white' : 'text-[var(--moon)]'}`}
            aria-hidden="true"
          />
          <span>{loading && isPrimary ? 'Đang vào...' : 'Vào phòng'}</span>
        </button>
      </div>
      {codeError && <p className="text-xs text-red-300">{codeError}</p>}
    </form>
  );

  const renderCreateButton = (isPrimary: boolean) => (
    <button
      type="button"
      disabled={loading}
      onClick={() => void handleCreate()}
      className={`w-full inline-flex items-center justify-center gap-2 rounded-xl disabled:opacity-50 px-4 py-3 text-sm font-semibold transition-colors ${
        isPrimary
          ? 'bg-red-700 hover:bg-red-600 active:bg-red-800 text-white'
          : 'border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-[var(--moon)] text-[var(--text-primary)]'
      }`}
    >
      <Plus className="w-4 h-4" aria-hidden="true" />
      <span>{loading && isPrimary ? 'Đang xử lý...' : 'Tạo phòng mới'}</span>
    </button>
  );

  return (
    <main className="mx-auto max-w-md px-4 py-8 sm:py-12 safe-top safe-bottom space-y-6">
      {/* Header */}
      <header className="text-center space-y-2.5">
        <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#151e30] border border-[var(--border-strong)] shadow-lg">
          <Moon className="w-7 h-7 text-[var(--moon)]" aria-hidden="true" />
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
          Ma Sói
        </h1>
        <p className="text-sm text-[var(--text-secondary)] max-w-xs mx-auto">
          Tự động hóa hoàn toàn vai trò Quản Trò cho nhóm 5–20 người. Không cần tài khoản, không cần chat trong app.
        </p>
      </header>

      {/* Invite Banner */}
      {invitedCode && (
        <section className="rounded-2xl border border-sky-500/50 bg-sky-950/35 p-4 flex items-start gap-3">
          <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 border border-sky-400/40">
            <Link2 className="w-4 h-4 text-[var(--moon)]" aria-hidden="true" />
          </div>
          <div className="space-y-0.5 min-w-0">
            <div className="text-sm font-semibold text-sky-100">
              Bạn được mời vào phòng{' '}
              <span className="font-mono-num tracking-wider text-[var(--moon)]">
                {invitedCode}
              </span>
            </div>
            <p className="text-xs text-sky-200/80">
              Nhập tên hiển thị của bạn rồi bấm &ldquo;Vào phòng&rdquo; bên dưới để tham gia ngay.
            </p>
          </div>
        </section>
      )}

      {/* Restore previous session card */}
      {storedSession && (
        <section className="surface-elevated rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-[var(--moon)] font-medium">Phiên chơi gần nhất</div>
            <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
              Phòng <span className="font-mono-num">{storedSession.roomCode}</span> • {storedSession.playerName}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {storedSession.transportMode === 'LOCAL' ? 'Chế độ Test Cục Bộ' : 'Online (Firebase)'}
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void onRestoreSession()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600/20 border border-sky-500/50 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-600/30 transition-colors shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Vào lại</span>
          </button>
        </section>
      )}

      {/* Main Entry Form */}
      <section className="surface-card rounded-2xl p-5 space-y-5">
        {/* Connection Mode Toggle */}
        <div className="space-y-2">
          <div className="text-xs font-medium text-[var(--text-secondary)]">Chế độ kết nối</div>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Chọn chế độ kết nối">
            <button
              type="button"
              role="radio"
              aria-checked={mode === 'FIRESTORE'}
              onClick={() => {
                setMode('FIRESTORE');
                onClearError();
              }}
              className={`flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                mode === 'FIRESTORE'
                  ? 'border-sky-500/70 bg-sky-950/35 text-sky-100'
                  : 'border-[var(--border-subtle)] bg-[#0e131e] text-[var(--text-muted)] hover:border-[var(--border-strong)]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
                Online (Firebase)
              </span>
              <span className="text-[11px] opacity-80">
                {isFirebaseConfigured ? 'Đã sẵn sàng đồng bộ' : 'Cần điền file .env'}
              </span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={mode === 'LOCAL'}
              onClick={() => {
                setMode('LOCAL');
                onClearError();
              }}
              className={`flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                mode === 'LOCAL'
                  ? 'border-emerald-500/70 bg-emerald-950/35 text-emerald-100'
                  : 'border-[var(--border-subtle)] bg-[#0e131e] text-[var(--text-muted)] hover:border-[var(--border-strong)]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                Test Cục Bộ + Bot
              </span>
              <span className="text-[11px] opacity-80">Chạy ngay không cần .env</span>
            </button>
          </div>

          {!isFirebaseConfigured && mode === 'FIRESTORE' && (
            <p className="text-xs text-amber-300 bg-amber-950/30 border border-amber-700/40 rounded-lg px-3 py-2">
              Web này chưa kết nối Firebase Online (thiếu biến <code>VITE_FIREBASE_*</code> trong GitHub Secrets hoặc <code>.env</code>). Hãy kết nối Firebase Spark miễn phí để chơi cùng bạn bè trên nhiều máy, hoặc chọn <strong>Test Cục Bộ + Bot</strong> để chơi thử trên 1 máy.
            </p>
          )}
        </div>

        {/* Display Name */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="player-name" className="text-xs font-medium text-[var(--text-secondary)]">
              Tên hiển thị
            </label>
            <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
              {trimmedName.length}/{MAX_NAME_LENGTH}
            </span>
          </div>
          <input
            id="player-name"
            type="text"
            autoComplete="nickname"
            maxLength={MAX_NAME_LENGTH}
            placeholder="Ví dụ: Minh, Lan Anh..."
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) onClearError();
            }}
            onBlur={() => setNameTouched(true)}
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? 'player-name-error' : undefined}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[#0c101a] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--moon)]"
          />
          {nameError && (
            <p id="player-name-error" className="text-xs text-red-300">
              {nameError}
            </p>
          )}
        </div>

        {/* Error alert */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-700/60 bg-red-950/45 px-3 py-2.5 text-xs text-red-200"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {invitedCode ? (
          <>
            {/* Prioritized Action when arriving via invite link */}
            {renderJoinForm(true)}

            <div className="relative flex items-center">
              <div className="flex-grow border-t border-[var(--border-subtle)]" />
              <span className="mx-3 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                hoặc tạo phòng riêng
              </span>
              <div className="flex-grow border-t border-[var(--border-subtle)]" />
            </div>

            {renderCreateButton(false)}
          </>
        ) : (
          <>
            {/* Primary Action: Create Room */}
            {renderCreateButton(true)}

            {/* Divider */}
            <div className="relative flex items-center">
              <div className="flex-grow border-t border-[var(--border-subtle)]" />
              <span className="mx-3 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                hoặc vào bằng mã phòng
              </span>
              <div className="flex-grow border-t border-[var(--border-subtle)]" />
            </div>

            {/* Join Room Form */}
            {renderJoinForm(false)}
          </>
        )}
      </section>

      {/* Brief feature highlight footer */}
      <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1">
          <Users className="w-3.5 h-3.5" aria-hidden="true" />
          5–20 người chơi
        </span>
        <span>•</span>
        <span>1 document Firestore</span>
        <span>•</span>
        <span>Mobile-first Dark Mode</span>
      </footer>
    </main>
  );
}
