import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Quota guard cooldown between consecutive personal writes (default 2000ms).
 */
export function useActionCooldown(cooldownMs = 2000): {
  remainingSeconds: number;
  isCoolingDown: boolean;
  triggerCooldown: () => void;
  canWrite: () => boolean;
} {
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    setNow(Date.now());
    timerRef.current = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= cooldownUntil && timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }, 150);
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [cooldownUntil]);

  const remainingMs = Math.max(0, cooldownUntil - now);

  const canWrite = useCallback(() => Date.now() >= cooldownUntil, [cooldownUntil]);

  const triggerCooldown = useCallback(() => {
    const until = Date.now() + cooldownMs;
    setCooldownUntil(until);
    setNow(Date.now());
  }, [cooldownMs]);

  return {
    remainingSeconds: Math.ceil(remainingMs / 1000),
    isCoolingDown: remainingMs > 0,
    triggerCooldown,
    canWrite,
  };
}
