import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getActiveCafeNightCue,
  type ActiveCafeNightCue,
  type CafeSoundEffect,
} from '../game/cafeSchedule';
import type { GamePhase, RoomDoc } from '../game/types';
import type { VoiceClipId } from '../game/voiceClips';
import {
  buildNonNightPhaseAnnouncement,
  cancelSpeech,
  playCueWithOptionalVoice,
  startNightAmbient,
  stopNightAmbient,
  triggerHaptic,
  type CafeAudioPrefs,
} from '../services/cafeAudio';

interface LastAnnouncement {
  sound: CafeSoundEffect;
  speech: string;
  clipId: VoiceClipId;
}

export function useCafeNarrator(
  room: RoomDoc | null,
  currentUid: string | null,
  speakerEnabled: boolean,
  audioPrefs: CafeAudioPrefs,
): {
  activeNightCue: ActiveCafeNightCue | null;
  replayLastAnnouncement: () => void;
  hasLastAnnouncement: boolean;
} {
  const [activeNightCue, setActiveNightCue] = useState<ActiveCafeNightCue | null>(null);
  const [hasLastAnnouncement, setHasLastAnnouncement] = useState(false);

  const prevPhaseRef = useRef<GamePhase | null>(null);
  const lastPhaseKeyRef = useRef<string>('');
  const spokenNightKeysRef = useRef<Set<string>>(new Set());
  const lastAnnouncementRef = useRef<LastAnnouncement | null>(null);

  const isCafe = room?.hostSettings.experienceMode === 'CAFE';
  const voiceEnabled = Boolean(room?.hostSettings.cafeVoiceEnabled);

  // Stop ambient & speech on unmount or when leaving Cafe/Night
  useEffect(() => {
    const isNight = room?.phase === 'NIGHT_1' || room?.phase === 'NIGHT_2';
    if (isCafe && speakerEnabled && isNight && audioPrefs.ambientNightEnabled) {
      startNightAmbient();
    } else {
      stopNightAmbient();
    }
  }, [isCafe, speakerEnabled, room?.phase, audioPrefs.ambientNightEnabled]);

  useEffect(() => {
    return () => {
      stopNightAmbient();
      cancelSpeech();
    };
  }, []);

  // Reset per-phase tracking when returning to LOBBY or changing room
  useEffect(() => {
    if (!room || room.phase === 'LOBBY') {
      spokenNightKeysRef.current.clear();
      lastPhaseKeyRef.current = '';
      prevPhaseRef.current = room?.phase ?? null;
      setActiveNightCue(null);
    }
  }, [room?.roomCode, room?.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Handle non-night phase announcements (and Discord haptics)
  useEffect(() => {
    if (!room || !currentUid) return;
    if (room.phase === 'LOBBY') return;

    const phaseKey = `${room.roomCode}:${room.phase}:${room.round}:${room.phaseStartedAt}`;
    if (lastPhaseKeyRef.current === phaseKey) return;

    const prevPhase = prevPhaseRef.current;
    prevPhaseRef.current = room.phase;
    lastPhaseKeyRef.current = phaseKey;

    if (room.hostSettings.experienceMode === 'DISCORD') {
      if (
        room.phase === 'NIGHT_1' ||
        room.phase === 'DAY_VOTE' ||
        room.phase === 'HUNTER_SHOT' ||
        room.phase === 'GAME_OVER'
      ) {
        triggerHaptic(room.phase === 'HUNTER_SHOT' || room.phase === 'DAY_VOTE' ? [50, 40, 50] : 50);
      }
      return;
    }

    // In CAFE mode, night wake-up cues are driven by the scheduled night interval below
    if (room.phase === 'NIGHT_1' || room.phase === 'NIGHT_2') {
      if (!speakerEnabled) triggerHaptic(45);
      return;
    }

    const announcement = buildNonNightPhaseAnnouncement(room, prevPhase);
    if (!announcement) return;

    lastAnnouncementRef.current = announcement;
    setHasLastAnnouncement(true);

    if (speakerEnabled) {
      playCueWithOptionalVoice(
        announcement.sound,
        announcement.speech,
        voiceEnabled,
        audioPrefs.rate,
        announcement.clipId,
      );
    } else {
      triggerHaptic(45);
    }
  }, [room, currentUid, speakerEnabled, voiceEnabled, audioPrefs.rate]);

  // Scheduled night wake/sleep narrator for Cafe mode
  useEffect(() => {
    if (!room || !isCafe) {
      setActiveNightCue(null);
      return;
    }
    if (room.phase !== 'NIGHT_1' && room.phase !== 'NIGHT_2') {
      setActiveNightCue(null);
      return;
    }

    const tick = () => {
      const cue = getActiveCafeNightCue(room, Date.now());
      setActiveNightCue(cue);
      if (!cue) return;

      const baseKey = `${room.roomCode}:${room.phase}:${room.round}:${room.phaseStartedAt}:${cue.slot.id}`;
      const wakeKey = `${baseKey}:wake`;
      const sleepKey = `${baseKey}:sleep`;

      if (!spokenNightKeysRef.current.has(wakeKey)) {
        spokenNightKeysRef.current.add(wakeKey);
        const announcement: LastAnnouncement = {
          sound: cue.slot.sound,
          speech: cue.slot.wakeSpeech,
          clipId: cue.slot.wakeClipId,
        };
        lastAnnouncementRef.current = announcement;
        setHasLastAnnouncement(true);

        if (speakerEnabled) {
          playCueWithOptionalVoice(
            cue.slot.sound,
            cue.slot.wakeSpeech,
            voiceEnabled,
            audioPrefs.rate,
            cue.slot.wakeClipId,
          );
        }
      }

      if (cue.isClosing && cue.slot.sleepSpeech && cue.slot.sleepClipId && !spokenNightKeysRef.current.has(sleepKey)) {
        spokenNightKeysRef.current.add(sleepKey);
        const sleepAnnouncement: LastAnnouncement = {
          sound: 'ROLE_SLEEP',
          speech: cue.slot.sleepSpeech,
          clipId: cue.slot.sleepClipId,
        };
        lastAnnouncementRef.current = sleepAnnouncement;
        setHasLastAnnouncement(true);

        if (speakerEnabled) {
          playCueWithOptionalVoice(
            'ROLE_SLEEP',
            cue.slot.sleepSpeech,
            voiceEnabled,
            audioPrefs.rate,
            cue.slot.sleepClipId,
          );
        }
      }
    };

    tick();
    const id = window.setInterval(tick, 300);
    return () => window.clearInterval(id);
  }, [room, isCafe, speakerEnabled, voiceEnabled, audioPrefs.rate]);

  const replayLastAnnouncement = useCallback(() => {
    const last = lastAnnouncementRef.current;
    if (!last || !room) return;
    playCueWithOptionalVoice(
      last.sound,
      last.speech,
      room.hostSettings.cafeVoiceEnabled,
      audioPrefs.rate,
      last.clipId,
    );
  }, [room, audioPrefs.rate]);

  return {
    activeNightCue,
    replayLastAnnouncement,
    hasLastAnnouncement,
  };
}
