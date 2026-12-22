import { useState } from 'react';
import { CheckCircle2, FastForward } from 'lucide-react';
import { useRoomSession } from './hooks/useRoomSession';
import { useCafeNarrator } from './hooks/useCafeNarrator';
import { HomeScreen } from './components/HomeScreen';
import { TopBar } from './components/TopBar';
import { LobbyView } from './components/LobbyView';
import { RoleCardHold } from './components/RoleCardHold';
import { NightPhaseView } from './components/NightPhaseView';
import { DayPhaseView } from './components/DayPhaseView';
import { GameOverView } from './components/GameOverView';
import { RulesGuideModal } from './components/RulesGuideModal';

export default function App() {
  const {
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
  } = useRoomSession();

  const {
    activeNightCue,
    replayLastAnnouncement,
    hasLastAnnouncement,
  } = useCafeNarrator(room, session?.uid ?? null, speakerEnabled, audioPrefs);

  const [rulesModalOpen, setRulesModalOpen] = useState(false);

  if (!session || !room || !transport) {
    return (
      <HomeScreen
        storedSession={storedSession}
        loading={loading}
        error={error}
        onCreateRoom={createRoom}
        onJoinRoom={joinRoom}
        onRestoreSession={restoreLastSession}
        onClearError={() => setError(null)}
      />
    );
  }

  const me = room.players[session.uid];
  const isHost = room.hostUid === session.uid;
  const isLocalMode = session.transportMode === 'LOCAL';

  return (
    <div className="min-h-[100svh] flex flex-col">
      <TopBar
        room={room}
        transportMode={session.transportMode}
        speakerEnabled={speakerEnabled}
        canReplayAudio={hasLastAnnouncement}
        onToggleSpeaker={() => setSpeakerEnabled(!speakerEnabled)}
        onReplayAudio={replayLastAnnouncement}
        onOpenRules={() => setRulesModalOpen(true)}
        onLeaveRoom={leaveRoom}
      />

      <main className="flex-1">
        {room.phase === 'LOBBY' && (
          <LobbyView
            room={room}
            currentUid={session.uid}
            transportMode={session.transportMode}
            audioPrefs={audioPrefs}
            onUpdateAudioPrefs={updateAudioPrefs}
            onUpdateConfig={(patch) =>
              transport.updateLobbyConfig(room.roomCode, session.uid, patch)
            }
            onKickPlayer={(targetUid) =>
              transport.kickPlayer(room.roomCode, session.uid, targetUid)
            }
            onFillBots={() => transport.fillBots(room.roomCode, session.uid)}
            onClearBots={() => transport.clearBots(room.roomCode, session.uid)}
            onStartGame={() => transport.startGame(room.roomCode, session.uid)}
          />
        )}

        {room.phase === 'ROLE_REVEAL' && me && (
          <div className="mx-auto max-w-md px-4 py-6 space-y-4">
            <div className="text-center space-y-1">
              <h2 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                Nhận lá bài bí mật
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Ấn giữ nút bên dưới để xem vai trò, sau đó xác nhận để vào Đêm 1.
              </p>
            </div>

            <RoleCardHold player={me} />

            <button
              type="button"
              disabled={Boolean(room.roleAck[session.uid])}
              onClick={() => void transport.ackRoleReveal(room.roomCode, session.uid)}
              className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-colors ${
                room.roleAck[session.uid]
                  ? 'border border-emerald-600/60 bg-emerald-950/40 text-emerald-200 cursor-default'
                  : 'bg-red-700 hover:bg-red-600 text-white'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>
                {room.roleAck[session.uid]
                  ? 'Đã xác nhận — chờ Đêm 1'
                  : 'Tôi đã ghi nhớ vai trò'}
              </span>
            </button>

            {isHost && (
              <button
                type="button"
                onClick={() =>
                  void transport.advancePhase(room.roomCode, session.uid, room.stateVersion, {
                    force: true,
                  })
                }
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-700/60 bg-sky-950/40 px-4 py-2.5 text-xs font-semibold text-sky-200"
              >
                <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Bắt đầu Đêm 1 ngay</span>
              </button>
            )}
          </div>
        )}

        {(room.phase === 'NIGHT_1' || room.phase === 'NIGHT_2') && (
          <NightPhaseView
            room={room}
            currentUid={session.uid}
            isLocalMode={isLocalMode}
            activeNightCue={activeNightCue}
            onSubmitNight1={(targets, seerRes) =>
              transport.submitNight1Action(room.roomCode, session.uid, targets, seerRes)
            }
            onSubmitWitch={(action) =>
              transport.submitWitchAction(room.roomCode, session.uid, action)
            }
            onForceAdvance={async () => {
              await transport.advancePhase(room.roomCode, session.uid, room.stateVersion, {
                force: true,
              });
            }}
            onExtendTime={async (extraMs) => {
              await transport.extendPhaseTime(room.roomCode, session.uid, extraMs);
            }}
          />
        )}

        {(room.phase === 'HUNTER_SHOT' ||
          room.phase === 'LAST_WORDS' ||
          room.phase === 'DISCUSSION' ||
          room.phase === 'DAY_VOTE' ||
          room.phase === 'DEFENSE' ||
          room.phase === 'TRIAL_VOTE') && (
          <DayPhaseView
            room={room}
            currentUid={session.uid}
            isLocalMode={isLocalMode}
            onSubmitHunterShot={(targetUid) =>
              transport.submitHunterShot(room.roomCode, session.uid, targetUid)
            }
            onMarkReadyToVote={() =>
              transport.markReadyToVote(room.roomCode, session.uid)
            }
            onSubmitDayVote={(targetUid) =>
              transport.submitDayVote(room.roomCode, session.uid, targetUid)
            }
            onSubmitTrialVote={(choice) =>
              transport.submitTrialVote(room.roomCode, session.uid, choice)
            }
            onForceAdvance={async () => {
              await transport.advancePhase(room.roomCode, session.uid, room.stateVersion, {
                force: true,
              });
            }}
            onExtendTime={async (extraMs) => {
              await transport.extendPhaseTime(room.roomCode, session.uid, extraMs);
            }}
          />
        )}

        {room.phase === 'GAME_OVER' && (
          <GameOverView
            room={room}
            currentUid={session.uid}
            onResetNewGame={() =>
              transport.resetForNewGame(room.roomCode, session.uid)
            }
          />
        )}
      </main>

      <RulesGuideModal
        open={rulesModalOpen}
        onClose={() => setRulesModalOpen(false)}
        targetPlayerCount={room.targetPlayerCount}
        roleCounts={room.roleCounts}
        hostSettings={room.hostSettings}
        presetId={room.preset}
      />
    </div>
  );
}
