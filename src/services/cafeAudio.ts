import type { CafeSoundEffect } from '../game/cafeSchedule';
import type { GamePhase, RoomDoc } from '../game/types';
import type { RuleAudioSegment, VoiceClipId } from '../game/voiceClips';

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
  clipId: VoiceClipId;
}

export const CAFE_PREVIEW_CUES: CafePreviewCue[] = [
  {
    id: 'wolf',
    label: 'Ma Sói dậy',
    sound: 'WOLF_WAKE',
    speech: 'Ma Sói ơi, thức dậy đi. Bầy Sói hãy nhìn nhau và chọn con mồi đêm nay.',
    clipId: 'wolf_wake',
  },
  {
    id: 'guard',
    label: 'Bảo Vệ dậy',
    sound: 'GUARD_WAKE',
    speech: 'Bảo Vệ ơi, thức dậy đi. Hãy chọn người cần che chắn đêm nay.',
    clipId: 'guard_wake',
  },
  {
    id: 'seer',
    label: 'Tiên Tri dậy',
    sound: 'SEER_WAKE',
    speech: 'Tiên Tri ơi, thức dậy đi. Hãy chọn một người để soi.',
    clipId: 'seer_wake',
  },
  {
    id: 'witch',
    label: 'Phù Thủy dậy',
    sound: 'WITCH_WAKE',
    speech: 'Phù Thủy ơi, thức dậy đi. Xem nạn nhân của Sói và quyết định dùng bình thuốc.',
    clipId: 'witch_wake',
  },
  {
    id: 'dawn',
    label: 'Trời sáng',
    sound: 'DAWN',
    speech: 'Trời sáng rồi! Cả làng mở mắt ra nào.',
    clipId: 'dawn_peaceful',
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

let activeVoiceAudio: HTMLAudioElement | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  const refreshVoices = () => {
    try {
      cachedVoices = window.speechSynthesis.getVoices();
    } catch {
      cachedVoices = [];
    }
  };
  refreshVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
}

export function getVoiceClipUrl(clipId: VoiceClipId): string {
  const base = import.meta.env.BASE_URL || '/';
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return `${prefix}audio/vi/${clipId}.mp3`;
}

function findVietnameseVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  let voices = cachedVoices;
  if (voices.length === 0) {
    try {
      voices = window.speechSynthesis.getVoices();
      cachedVoices = voices;
    } catch {
      return null;
    }
  }
  const viVoices = voices.filter(
    (v) =>
      v.lang.toLowerCase().startsWith('vi') ||
      /vietnam|tiếng việt/i.test(v.name),
  );
  if (viVoices.length === 0) return null;

  const preferredOrder = [/hoaimy/i, /namminh/i, /natural/i, /google/i, /linh/i, /\ban\b/i];
  for (const pattern of preferredOrder) {
    const match = viVoices.find((v) => pattern.test(v.name));
    if (match) return match;
  }
  return viVoices[0];
}

export function cancelSpeech(): void {
  if (activeVoiceAudio) {
    try {
      activeVoiceAudio.onended = null;
      activeVoiceAudio.onerror = null;
      activeVoiceAudio.pause();
      activeVoiceAudio.currentTime = 0;
    } catch {
      // Ignore
    }
    activeVoiceAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

/**
 * Only speaks via Web Speech API if a genuine Vietnamese voice is installed.
 * Never falls back to an English voice reading Vietnamese text.
 */
export function speakVietnamese(text: string, rate: CafeSpeechRate = 1): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  const viVoice = findVietnameseVoice();
  if (!viVoice) {
    return false;
  }
  try {
    cancelSpeech();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'vi-VN';
    utter.rate = rate;
    utter.pitch = 0.96;
    utter.voice = viVoice;
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

export function playVietnameseClip(
  clipId: VoiceClipId,
  rate: CafeSpeechRate = 1,
  fallbackText?: string,
): void {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
  cancelSpeech();

  try {
    const audio = new Audio(getVoiceClipUrl(clipId));
    audio.playbackRate = rate;
    activeVoiceAudio = audio;

    const handleFailure = () => {
      if (activeVoiceAudio === audio) {
        activeVoiceAudio = null;
      }
      if (fallbackText) {
        speakVietnamese(fallbackText, rate);
      }
    };

    audio.onended = () => {
      if (activeVoiceAudio === audio) {
        activeVoiceAudio = null;
      }
    };
    audio.onerror = handleFailure;

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(handleFailure);
    }
  } catch {
    if (fallbackText) {
      speakVietnamese(fallbackText, rate);
    }
  }
}

export interface SpeakSequenceOptions {
  rate?: CafeSpeechRate;
  onSegmentChange?: (index: number, text: string) => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
}

/**
 * Plays a sequence of pre-recorded Vietnamese neural MP3 voice clips with live subtitles.
 * Returns a stop() function to cancel playback immediately.
 */
export function playVietnameseClipSequence(
  segments: RuleAudioSegment[],
  options: SpeakSequenceOptions = {},
): () => void {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    options.onError?.('Trình duyệt này chưa hỗ trợ phát âm thanh.');
    return () => {};
  }

  if (segments.length === 0) {
    options.onEnd?.();
    return () => {};
  }

  unlockCafeAudio();
  const rate = options.rate ?? 1;
  let cancelled = false;
  let index = 0;
  let nextTimer: number | null = null;

  const stop = () => {
    cancelled = true;
    if (nextTimer !== null) {
      window.clearTimeout(nextTimer);
      nextTimer = null;
    }
    cancelSpeech();
  };

  cancelSpeech();

  const scheduleNext = (delayMs = 180) => {
    if (cancelled) return;
    index += 1;
    nextTimer = window.setTimeout(playNext, delayMs);
  };

  const fallbackSegmentToWebSpeech = (text: string, isFirst: boolean) => {
    const viVoice = findVietnameseVoice();
    if (!viVoice) {
      if (isFirst) {
        options.onError?.('Không tải được file giọng đọc tiếng Việt. Hãy kiểm tra mạng và thử lại.');
        return;
      }
      scheduleNext(120);
      return;
    }
    try {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'vi-VN';
      utter.rate = rate;
      utter.pitch = 0.96;
      utter.voice = viVoice;
      utter.onend = () => scheduleNext(160);
      utter.onerror = () => scheduleNext(120);
      window.speechSynthesis.speak(utter);
    } catch {
      scheduleNext(120);
    }
  };

  const playNext = () => {
    if (cancelled) return;
    if (index >= segments.length) {
      options.onEnd?.();
      return;
    }

    const segment = segments[index];
    options.onSegmentChange?.(index, segment.text);

    try {
      const audio = new Audio(getVoiceClipUrl(segment.clipId));
      audio.playbackRate = rate;
      activeVoiceAudio = audio;

      let handledError = false;
      const onClipError = () => {
        if (cancelled || handledError) return;
        handledError = true;
        if (activeVoiceAudio === audio) {
          activeVoiceAudio = null;
        }
        fallbackSegmentToWebSpeech(segment.text, index === 0);
      };

      audio.onended = () => {
        if (cancelled) return;
        if (activeVoiceAudio === audio) {
          activeVoiceAudio = null;
        }
        scheduleNext(180);
      };
      audio.onerror = onClipError;

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(onClipError);
      }
    } catch {
      fallbackSegmentToWebSpeech(segment.text, index === 0);
    }
  };

  nextTimer = window.setTimeout(playNext, 60);
  return stop;
}

/**
 * Reads an array of short Vietnamese sentences sequentially via Web Speech API.
 * Strictly requires an installed Vietnamese voice so it never speaks in English.
 */
export function speakVietnameseSequence(
  segments: string[],
  options: SpeakSequenceOptions = {},
): () => void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onError?.('Trình duyệt này chưa hỗ trợ đọc giọng nói.');
    return () => {};
  }

  const viVoice = findVietnameseVoice();
  if (!viVoice) {
    options.onError?.('Thiết bị chưa cài giọng Tiếng Việt. Hãy dùng nút Nghe tóm tắt luật (giọng thu sẵn).');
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
    cancelSpeech();
  };

  cancelSpeech();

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
      utter.voice = viVoice;

      utter.onend = () => {
        if (cancelled) return;
        index += 1;
        window.setTimeout(speakNext, 160);
      };
      utter.onerror = (ev) => {
        if (cancelled) return;
        if (ev.error === 'canceled' || ev.error === 'interrupted') return;
        if (index === 0) {
          options.onError?.('Không thể phát giọng nói trên thiết bị này.');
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
  clipId?: VoiceClipId,
): void {
  playSoundEffect(sound);
  if (voiceEnabled && (clipId || speech)) {
    // Delay voice slightly so the sound effect lands cleanly before speech
    const delayMs = sound === 'WOLF_WAKE' ? 900 : 420;
    window.setTimeout(() => {
      if (clipId) {
        playVietnameseClip(clipId, rate, speech);
      } else {
        speakVietnamese(speech, rate);
      }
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

function getMorningHasDeaths(room: RoomDoc): boolean {
  const morning = room.lastMorningSummary?.round === room.round ? room.lastMorningSummary : null;
  return Boolean(morning && morning.deadUids.length > 0);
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
): { sound: CafeSoundEffect; speech: string; clipId: VoiceClipId } | null {
  switch (room.phase) {
    case 'ROLE_REVEAL':
      return {
        sound: 'VOTE_BELL',
        speech: 'Đã chia bài xong. Mọi người ấn giữ để xem lá bài bí mật của mình, rồi úp điện thoại xuống.',
        clipId: 'role_reveal',
      };
    case 'HUNTER_SHOT': {
      const hunterName = room.hunterShot.activeHunterUid
        ? room.players[room.hunterShot.activeHunterUid]?.name ?? 'Thợ Săn'
        : 'Thợ Săn';
      return {
        sound: 'HUNTER_ALERT',
        speech: `Thợ Săn ${hunterName} đã gục ngã! Hãy mở mắt và chọn một người để bắn trả.`,
        clipId: 'hunter_shot',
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
          clipId: 'last_words',
        };
      }
      return {
        sound: 'DAWN',
        speech: `${getMorningSummarySpeech(room)} Mời ${speakerNames} nói lời trăn trối.`,
        clipId: getMorningHasDeaths(room) ? 'dawn_death' : 'dawn_peaceful',
      };
    }
    case 'DISCUSSION': {
      // Avoid repeating death announcement when transitioning straight from LAST_WORDS
      if (prevPhase === 'LAST_WORDS') {
        return {
          sound: 'VOTE_BELL',
          speech: `Sáng ngày ${room.round}. Cả làng bắt đầu thảo luận.`,
          clipId: 'discussion_start',
        };
      }
      return {
        sound: 'DAWN',
        speech: `${getMorningSummarySpeech(room)} Cả làng bắt đầu thảo luận.`,
        clipId: getMorningHasDeaths(room) ? 'dawn_death' : 'dawn_peaceful',
      };
    }
    case 'DAY_VOTE':
      return {
        sound: 'VOTE_BELL',
        speech: room.hostSettings.enableDefensePhase
          ? 'Hết giờ thảo luận. Mời cả làng bỏ phiếu vòng một để đề cử nghi phạm.'
          : 'Hết giờ thảo luận. Mời cả làng bỏ phiếu treo cổ.',
        clipId: room.hostSettings.enableDefensePhase ? 'day_vote_2round' : 'day_vote',
      };
    case 'DEFENSE': {
      const accusedName = room.accusedUid
        ? room.players[room.accusedUid]?.name ?? 'người bị đề cử'
        : 'người bị đề cử';
      return {
        sound: 'HUNTER_ALERT',
        speech: `Người bị đề cử là ${accusedName}. Mời ${accusedName} biện hộ trong ba mươi giây.`,
        clipId: 'defense_start',
      };
    }
    case 'TRIAL_VOTE':
      return {
        sound: 'VOTE_BELL',
        speech: 'Hết giờ biện hộ. Mời cả làng bỏ phiếu phán quyết Treo cổ hoặc Tha.',
        clipId: 'trial_vote',
      };
    case 'GAME_OVER': {
      if (room.winner === 'WOLVES') {
        return {
          sound: 'VICTORY',
          speech: 'Ván đấu kết thúc! Phe Ma Sói đã chiến thắng.',
          clipId: 'win_wolves',
        };
      }
      if (room.winner === 'TANNER') {
        return {
          sound: 'VICTORY',
          speech: 'Ván đấu kết thúc! Thằng Ngố đã thắng đơn độc.',
          clipId: 'win_tanner',
        };
      }
      return {
        sound: 'VICTORY',
        speech: 'Ván đấu kết thúc! Phe Dân Làng đã chiến thắng.',
        clipId: 'win_villagers',
      };
    }
    default:
      return null;
  }
}
