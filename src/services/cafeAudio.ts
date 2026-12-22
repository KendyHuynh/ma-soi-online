import type { CafeSoundEffect } from '../game/cafeSchedule';
import type { GamePhase, RoomDoc } from '../game/types';

export type CafeSpeechRate = 0.85 | 1 | 1.15;

export interface CafeAudioPrefs {
  rate: CafeSpeechRate;
  ambientNightEnabled: boolean;
}

const PREFS_KEY = 'masoi_cafe_audio_prefs_v1';

export const DEFAULT_CAFE_AUDIO_PREFS: CafeAudioPrefs = {
  rate: 1,
  ambientNightEnabled: true,
};

export function loadCafeAudioPrefs(): CafeAudioPrefs {
  if (typeof window === 'undefined') return DEFAULT_CAFE_AUDIO_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_CAFE_AUDIO_PREFS;
    const parsed = JSON.parse(raw) as Partial<CafeAudioPrefs>;
    const rate: CafeSpeechRate =
      parsed.rate === 0.85 || parsed.rate === 1 || parsed.rate === 1.15 ? parsed.rate : 1;
    return {
      rate,
      ambientNightEnabled:
        typeof parsed.ambientNightEnabled === 'boolean' ? parsed.ambientNightEnabled : true,
    };
  } catch {
    return DEFAULT_CAFE_AUDIO_PREFS;
  }
}

export function saveCafeAudioPrefs(prefs: CafeAudioPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export interface CafePreviewCue {
  id: string;
  label: string;
  sound: CafeSoundEffect;
  speech: string;
}

export const CAFE_PREVIEW_CUES: CafePreviewCue[] = [
  {
    id: 'wolf',
    label: 'Ma Sói dậy',
    sound: 'WOLF_WAKE',
    speech: 'Ma Sói ơi, thức dậy đi. Bầy Sói hãy nhìn nhau và chọn con mồi đêm nay.',
  },
  {
    id: 'guard',
    label: 'Bảo Vệ dậy',
    sound: 'GUARD_WAKE',
    speech: 'Bảo Vệ ơi, thức dậy đi. Hãy chọn người cần che chắn đêm nay.',
  },
  {
    id: 'seer',
    label: 'Tiên Tri dậy',
    sound: 'SEER_WAKE',
    speech: 'Tiên Tri ơi, thức dậy đi. Hãy chọn một người để soi.',
  },
  {
    id: 'witch',
    label: 'Phù Thủy dậy',
    sound: 'WITCH_WAKE',
    speech: 'Phù Thủy ơi, thức dậy đi. Xem nạn nhân của Sói và quyết định dùng bình thuốc.',
  },
  {
    id: 'dawn',
    label: 'Trời sáng',
    sound: 'DAWN',
    speech: 'Trời sáng rồi! Cả làng mở mắt ra nào.',
  },
];

let audioCtx: AudioContext | null = null;
let ambientSource: AudioBufferSourceNode | null = null;
let ambientGain: GainNode | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Call inside a user gesture (click/tap) on mobile so Safari iOS / Chrome Android
 * allows subsequent automatic narrator audio and chimes.
 */
export function unlockCafeAudio(): void {
  const ctx = getAudioContext();
  if (ctx) {
    try {
      const silent = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      silent.connect(gain);
      gain.connect(ctx.destination);
      silent.start();
      silent.stop(ctx.currentTime + 0.02);
    } catch {
      // Ignore
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.getVoices();
      const prime = new SpeechSynthesisUtterance('');
      prime.volume = 0;
      window.speechSynthesis.speak(prime);
    } catch {
      // Ignore
    }
  }
}

export function playSoundEffect(effect: CafeSoundEffect): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const playTone = (
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startOffset: number,
    duration: number,
    peakGain: number,
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now + startOffset);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + startOffset + duration);
    }
    gain.gain.setValueAtTime(0.001, now + startOffset);
    gain.gain.linearRampToValueAtTime(peakGain, now + startOffset + Math.min(0.06, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.04);
  };

  switch (effect) {
    case 'NIGHT_FALL': {
      // Deep temple gong descending
      playTone('sine', 196, 130.8, 0, 1.25, 0.2);
      playTone('triangle', 293.6, 220, 0.08, 0.9, 0.09);
      break;
    }
    case 'WOLF_WAKE': {
      // Stylized eerie wolf howl sweep through lowpass filter
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      sub.type = 'sine';
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(750, now);
      filter.frequency.exponentialRampToValueAtTime(1250, now + 0.45);
      filter.frequency.exponentialRampToValueAtTime(520, now + 1.25);

      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(392, now + 0.42);
      osc.frequency.exponentialRampToValueAtTime(280, now + 1.25);

      sub.frequency.setValueAtTime(110, now);
      sub.frequency.exponentialRampToValueAtTime(196, now + 0.42);
      sub.frequency.exponentialRampToValueAtTime(140, now + 1.25);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.22);
      gain.gain.setValueAtTime(0.1, now + 0.65);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.32);

      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      sub.start(now);
      osc.stop(now + 1.38);
      sub.stop(now + 1.38);
      break;
    }
    case 'GUARD_WAKE': {
      // Warm protective two-note brass-like chord
      playTone('triangle', 261.63, 261.63, 0, 0.35, 0.14);
      playTone('sine', 329.63, 329.63, 0.18, 0.5, 0.15);
      break;
    }
    case 'SEER_WAKE': {
      // Mystical crystal arpeggio
      playTone('sine', 587.33, 587.33, 0, 0.42, 0.11);
      playTone('sine', 783.99, 783.99, 0.14, 0.45, 0.1);
      playTone('sine', 1046.5, 1046.5, 0.28, 0.6, 0.08);
      break;
    }
    case 'WITCH_WAKE': {
      // Bubbling mystical bell chime
      playTone('triangle', 349.23, 415.3, 0, 0.38, 0.12);
      playTone('sine', 523.25, 493.88, 0.18, 0.6, 0.12);
      break;
    }
    case 'ROLE_SLEEP': {
      // Soft descending hush cue
      playTone('sine', 349.23, 261.63, 0, 0.35, 0.1);
      playTone('sine', 261.63, 196.0, 0.2, 0.45, 0.08);
      break;
    }
    case 'DAWN': {
      // Bright morning rising chord
      playTone('sine', 392.0, 392.0, 0, 0.55, 0.12);
      playTone('sine', 493.88, 493.88, 0.14, 0.55, 0.11);
      playTone('sine', 587.33, 587.33, 0.28, 0.85, 0.13);
      break;
    }
    case 'HUNTER_ALERT': {
      // Urgent double pulse
      playTone('triangle', 523.25, 440, 0, 0.22, 0.16);
      playTone('triangle', 587.33, 493.88, 0.26, 0.35, 0.17);
      break;
    }
    case 'VOTE_BELL': {
      // Village bell double strike
      playTone('sine', 440, 436, 0, 0.55, 0.15);
      playTone('sine', 440, 436, 0.42, 0.65, 0.15);
      break;
    }
    case 'VICTORY': {
      // Celebratory major triad fanfare
      playTone('triangle', 392.0, 392.0, 0, 0.45, 0.12);
      playTone('triangle', 493.88, 493.88, 0.16, 0.45, 0.12);
      playTone('triangle', 587.33, 587.33, 0.32, 0.45, 0.13);
      playTone('sine', 783.99, 783.99, 0.48, 0.9, 0.15);
      break;
    }
  }
}

export function startNightAmbient(): void {
  const ctx = getAudioContext();
  if (!ctx || ambientSource) return;

  try {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 3;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // Soft pink-ish filtered noise for gentle night wind masking phone taps
    let lastOut = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = lastOut * 2.5;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.045, ctx.currentTime + 0.8);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    ambientSource = source;
    ambientGain = gain;
  } catch {
    // Ignore
  }
}

export function stopNightAmbient(): void {
  if (!ambientSource) return;
  const src = ambientSource;
  const gain = ambientGain;
  ambientSource = null;
  ambientGain = null;

  try {
    if (audioCtx && gain) {
      const now = audioCtx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.001, gain.gain.value), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      window.setTimeout(() => {
        try {
          src.stop();
          src.disconnect();
        } catch {
          // Ignore already stopped
        }
      }, 420);
    } else {
      src.stop();
      src.disconnect();
    }
  } catch {
    // Ignore
  }
}

export function cancelSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

export function speakVietnamese(text: string, rate: CafeSpeechRate = 1): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'vi-VN';
    utter.rate = rate;
    utter.pitch = 0.96;

    const voices = window.speechSynthesis.getVoices();
    const viVoice = voices.find((v) => v.lang.toLowerCase().startsWith('vi'));
    if (viVoice) {
      utter.voice = viVoice;
    }
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

export interface SpeakSequenceOptions {
  rate?: CafeSpeechRate;
  onSegmentChange?: (index: number, text: string) => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
}

/**
 * Reads an array of short Vietnamese sentences sequentially via Web Speech API.
 * Returns a stop() function to cancel playback immediately.
 */
export function speakVietnameseSequence(
  segments: string[],
  options: SpeakSequenceOptions = {},
): () => void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onError?.('Trình duyệt này chưa hỗ trợ đọc giọng nói.');
    return () => {};
  }

  const cleanSegments = segments.map((s) => s.trim()).filter(Boolean);
  if (cleanSegments.length === 0) {
    options.onEnd?.();
    return () => {};
  }

  unlockCafeAudio();
  const rate = options.rate ?? 1;
  let cancelled = false;
  let index = 0;

  const stop = () => {
    cancelled = true;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  };

  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }

  const speakNext = () => {
    if (cancelled) return;
    if (index >= cleanSegments.length) {
      options.onEnd?.();
      return;
    }

    const text = cleanSegments[index];
    options.onSegmentChange?.(index, text);

    try {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'vi-VN';
      utter.rate = rate;
      utter.pitch = 0.96;

      const voices = window.speechSynthesis.getVoices();
      const viVoice = voices.find((v) => v.lang.toLowerCase().startsWith('vi'));
      if (viVoice) {
        utter.voice = viVoice;
      }

      utter.onend = () => {
        if (cancelled) return;
        index += 1;
        window.setTimeout(speakNext, 160);
      };
      utter.onerror = (ev) => {
        if (cancelled) return;
        if (ev.error === 'canceled' || ev.error === 'interrupted') return;
        // Skip problematic segment or report if very first one fails
        if (index === 0) {
          options.onError?.('Không thể phát giọng nói trên thiết bị này. Hãy kiểm tra âm lượng hoặc cài gói giọng Tiếng Việt.');
          return;
        }
        index += 1;
        window.setTimeout(speakNext, 120);
      };

      window.speechSynthesis.speak(utter);
    } catch {
      options.onError?.('Không thể phát giọng nói trên thiết bị này.');
    }
  };

  window.setTimeout(speakNext, 80);
  return stop;
}

export function playCueWithOptionalVoice(
  sound: CafeSoundEffect,
  speech: string,
  voiceEnabled: boolean,
  rate: CafeSpeechRate = 1,
): void {
  playSoundEffect(sound);
  if (voiceEnabled && speech) {
    // Delay voice slightly so the sound effect lands cleanly before speech
    const delayMs = sound === 'WOLF_WAKE' ? 900 : 420;
    window.setTimeout(() => {
      speakVietnamese(speech, rate);
    }, delayMs);
  }
}

export function triggerHaptic(pattern: number | number[] = 60): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore
    }
  }
}

function getMorningSummarySpeech(room: RoomDoc): string {
  const morning = room.lastMorningSummary?.round === room.round ? room.lastMorningSummary : null;
  if (!morning || morning.deadUids.length === 0) {
    return 'Trời sáng rồi! Cả làng mở mắt ra. Đêm qua là một đêm bình yên, không ai bị loại.';
  }
  const names = morning.deadUids
    .map((uid) => room.players[uid]?.name ?? 'một người chơi')
    .join(', ');
  return `Trời sáng rồi! Cả làng mở mắt ra. Đêm qua ${names} đã bị loại.`;
}

export function buildNonNightPhaseAnnouncement(
  room: RoomDoc,
  prevPhase: GamePhase | null,
): { sound: CafeSoundEffect; speech: string } | null {
  switch (room.phase) {
    case 'ROLE_REVEAL':
      return {
        sound: 'VOTE_BELL',
        speech: 'Đã chia bài xong. Mọi người ấn giữ để xem lá bài bí mật của mình, rồi úp điện thoại xuống.',
      };
    case 'HUNTER_SHOT': {
      const hunterName = room.hunterShot.activeHunterUid
        ? room.players[room.hunterShot.activeHunterUid]?.name ?? 'Thợ Săn'
        : 'Thợ Săn';
      return {
        sound: 'HUNTER_ALERT',
        speech: `Thợ Săn ${hunterName} đã gục ngã! Hãy mở mắt và chọn một người để bắn trả.`,
      };
    }
    case 'LAST_WORDS': {
      const speakerNames = room.lastWordsUids
        .map((uid) => room.players[uid]?.name ?? 'người bị loại')
        .join(', ');
      if (room.lastWordsNextContext === 'NEXT_NIGHT') {
        return {
          sound: 'VOTE_BELL',
          speech: `Mời ${speakerNames} nói lời trăn trối cuối cùng.`,
        };
      }
      return {
        sound: 'DAWN',
        speech: `${getMorningSummarySpeech(room)} Mời ${speakerNames} nói lời trăn trối.`,
      };
    }
    case 'DISCUSSION': {
      // Avoid repeating death announcement when transitioning straight from LAST_WORDS
      if (prevPhase === 'LAST_WORDS') {
        return {
          sound: 'VOTE_BELL',
          speech: `Sáng ngày ${room.round}. Cả làng bắt đầu thảo luận.`,
        };
      }
      return {
        sound: 'DAWN',
        speech: `${getMorningSummarySpeech(room)} Cả làng bắt đầu thảo luận.`,
      };
    }
    case 'DAY_VOTE':
      return {
        sound: 'VOTE_BELL',
        speech: room.hostSettings.enableDefensePhase
          ? 'Hết giờ thảo luận. Mời cả làng bỏ phiếu vòng một để đề cử nghi phạm.'
          : 'Hết giờ thảo luận. Mời cả làng bỏ phiếu treo cổ.',
      };
    case 'DEFENSE': {
      const accusedName = room.accusedUid
        ? room.players[room.accusedUid]?.name ?? 'người bị đề cử'
        : 'người bị đề cử';
      return {
        sound: 'HUNTER_ALERT',
        speech: `Người bị đề cử là ${accusedName}. Mời ${accusedName} biện hộ trong ba mươi giây.`,
      };
    }
    case 'TRIAL_VOTE':
      return {
        sound: 'VOTE_BELL',
        speech: 'Hết giờ biện hộ. Mời cả làng bỏ phiếu phán quyết Treo cổ hoặc Tha.',
      };
    case 'GAME_OVER': {
      const winText =
        room.winner === 'WOLVES'
          ? 'Ván đấu kết thúc! Phe Ma Sói đã chiến thắng.'
          : room.winner === 'TANNER'
            ? 'Ván đấu kết thúc! Thằng Ngố đã thắng đơn độc.'
            : 'Ván đấu kết thúc! Phe Dân Làng đã chiến thắng.';
      return {
        sound: 'VICTORY',
        speech: winText,
      };
    }
    default:
      return null;
  }
}
