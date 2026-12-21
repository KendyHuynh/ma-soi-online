import { useEffect, useState } from 'react';

export function useCountdown(phaseEndTime: number): {
  secondsLeft: number;
  isExpired: boolean;
  formatted: string;
} {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!phaseEndTime || phaseEndTime <= 0) return;
    setNow(Date.now());
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [phaseEndTime]);

  if (!phaseEndTime || phaseEndTime <= 0) {
    return { secondsLeft: 0, isExpired: false, formatted: '--:--' };
  }

  const diffMs = Math.max(0, phaseEndTime - now);
  const secondsLeft = Math.ceil(diffMs / 1000);
  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return {
    secondsLeft,
    isExpired: diffMs <= 0,
    formatted,
  };
}
