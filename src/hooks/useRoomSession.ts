import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { areAllRequiredActionsSubmitted } from '../game/engine';
import type { RoomDoc, TransportMode } from '../game/types';
import {
  loadCafeAudioPrefs,
  saveCafeAudioPrefs,
  type CafeAudioPrefs,
} from '../services/cafeAudio';
import { isFirebaseConfigured } from '../services/firebase';
import {
  createRoomTransport,
  type RoomTransport,
} from '../services/roomTransport';
import { clearSession, loadSession, saveSession } from '../services/sessionStorage';
import { clearInviteRoomCodeFromUrl } from '../utils/inviteLink';

export interface ActiveSession {
  roomCode: string;
  playerName: string;
  uid: string;
  transportMode: TransportMode;
}

export function useRoomSession() {
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [storedSession, setStoredSession] = useState(() => loadSession());
  const [room, setRoom] = useState<RoomDoc | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speakerEnabledOverride, setSpeakerEnabledOverride] = useState<boolean | null>(null);
  const [audioPrefs, setAudioPrefsState] = useState<CafeAudioPrefs>(() => loadCafeAudioPrefs());

  const transportRef = useRef<RoomTransport | null>(null);
  const advancingRef = useRef<number>(-1);

  const updateAudioPrefs = useCallback((patch: Partial<CafeAudioPrefs>) => {
    setAudioPrefsState((prev) => {
      const next = { ...prev, ...patch };
      saveCafeAudioPrefs(next);
      return next;
    });
  }, []);

  const getTransport = useCallback((mode: TransportMode): RoomTransport => {
    if (!transportRef.current || transportRef.current.mode !== mode) {
      transportRef.current = createRoomTransport(mode);
    }
    return transportRef.current;
  }, []);

  // Single onSnapshot subscription per active room session
  useEffect(() => {
    if (!session) {
      setRoom(null);
      return;
    }

    const transport = getTransport(session.transportMode);
    let active = true;
    const unsubscribe = transport.subscribeRoom(
      session.roomCode,
      (nextRoom) => {
        if (!active) return;
        if (!nextRoom) {
          setError(`Không tìm thấy phòng ${session.roomCode}.`);
          setRoom(null);
          return;
        }
        // Check if current player was kicked from lobby
        if (nextRoom.phase === 'LOBBY' && !nextRoom.players[session.uid]) {
          setError('Bạn đã bị chủ phòng mời ra khỏi phòng.');
          clearSession();
          setStoredSession(null);
          setSession(null);
          setRoom(null);
          return;
        }
        setRoom(nextRoom);
      },
      (err) => {
        if (!active) return;
        setError(err.message || 'Mất kết nối tới phòng chơi.');
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [session, getTransport]);

  // Coordinator automatic phase transition (host primary + seated player fallback after +5s)
  useEffect(() => {
    if (!room || !session) return;
    if (room.phase === 'LOBBY' || room.phase === 'GAME_OVER') return;
    if (!room.players[session.uid]) return;

    const isHost = room.hostUid === session.uid;
    const isLocalMode = session.transportMode === 'LOCAL';
    const transport = getTransport(session.transportMode);

    const checkAndAdvance = () => {
      if (advancingRef.current === room.stateVersion) return;

      const allReady = areAllRequiredActionsSubmitted(room);
      const now = Date.now();
      const timedOut = room.phaseEndTime > 0 && now >= room.phaseEndTime;
      const fallbackTimedOut = room.phaseEndTime > 0 && now >= room.phaseEndTime + 5000;

      const shouldHostAdvance = isHost && (timedOut || allReady);
      const shouldFallbackAdvance = !isHost && !isLocalMode && fallbackTimedOut;

      if (!shouldHostAdvance && !shouldFallbackAdvance) return;

      advancingRef.current = room.stateVersion;
      void transport
        .advancePhase(room.roomCode, session.uid, room.stateVersion)
        .catch(() => {
          // Reset guard so retry is possible if network hiccups
          if (advancingRef.current === room.stateVersion) {
            advancingRef.current = -1;
          }
        });
    };

    checkAndAdvance();
    const timer = window.setInterval(checkAndAdvance, 750);
    return () => window.clearInterval(timer);
  }, [room, session, getTransport]);

  const createRoom = useCallback(
    async (playerName: string, mode: TransportMode) => {
      setError(null);
      setLoading(true);
      try {
        if (mode === 'FIRESTORE' && !isFirebaseConfigured) {
          throw new Error(
            'Chưa cấu hình Firebase (.env). Vui lòng chọn Chế độ Test Cục Bộ hoặc điền config Firebase.',
          );
        }
        const transport = getTransport(mode);
        const result = await transport.createRoom(playerName);
        const nextSession: ActiveSession = {
          roomCode: result.roomCode,
          playerName: playerName.trim(),
          uid: result.uid,
          transportMode: mode,
        };
        saveSession(nextSession);
        setStoredSession({ ...nextSession, updatedAt: Date.now() });
        setSession(nextSession);
        clearInviteRoomCodeFromUrl();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Không thể tạo phòng.';
        setError(message);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [getTransport],
  );

  const joinRoom = useCallback(
    async (roomCode: string, playerName: string, mode: TransportMode) => {
      setError(null);
      setLoading(true);
      try {
        if (mode === 'FIRESTORE' && !isFirebaseConfigured) {
          throw new Error(
            'Chưa cấu hình Firebase (.env). Vui lòng chọn Chế độ Test Cục Bộ hoặc điền config Firebase.',
          );
        }
        const transport = getTransport(mode);
        const result = await transport.joinRoom(roomCode, playerName);
        const nextSession: ActiveSession = {
          roomCode: result.roomCode,
          playerName: playerName.trim(),
          uid: result.uid,
          transportMode: mode,
        };
        saveSession(nextSession);
        setStoredSession({ ...nextSession, updatedAt: Date.now() });
        setSession(nextSession);
        clearInviteRoomCodeFromUrl();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Không thể vào phòng.';
        setError(message);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [getTransport],
  );

  const restoreLastSession = useCallback(async () => {
    const saved = loadSession();
    if (!saved) return;
    setError(null);
    setLoading(true);
    try {
      const mode: TransportMode =
        saved.transportMode === 'FIRESTORE' && isFirebaseConfigured ? 'FIRESTORE' : 'LOCAL';
      const transport = getTransport(mode);
      const uid = await transport.ensureUser(saved.playerName, saved.uid);
      setSession({
        roomCode: saved.roomCode,
        playerName: saved.playerName,
        uid,
        transportMode: mode,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không khôi phục được phiên trước.');
    } finally {
      setLoading(false);
    }
  }, [getTransport]);

  const leaveRoom = useCallback(() => {
    setSession(null);
    setRoom(null);
    setError(null);
    clearSession();
    setStoredSession(null);
    clearInviteRoomCodeFromUrl();
  }, []);

  const transport = useMemo(() => {
    if (!session) return null;
    return getTransport(session.transportMode);
  }, [session, getTransport]);

  const speakerEnabled =
    speakerEnabledOverride !== null
      ? speakerEnabledOverride
      : Boolean(room && session && room.hostUid === session.uid);

  const setSpeakerEnabled = useCallback((next: boolean) => {
    setSpeakerEnabledOverride(next);
  }, []);

  return {
    session,
    storedSession,
    room,
    loading,
    error,
    setError,
    transport,
    speakerEnabled,
    setSpeakerEnabled,
    audioPrefs,
    updateAudioPrefs,
    createRoom,
    joinRoom,
    restoreLastSession,
    leaveRoom,
  };
}
