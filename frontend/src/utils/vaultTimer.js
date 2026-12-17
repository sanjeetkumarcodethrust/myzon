const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Returns the end timestamp (ms) for the current recurring 3-day Curated Vault cycle,
 * aligned to local 23:59:59 so the countdown reflects real wall-clock time across reloads.
 */
export const getVaultCycleEndMs = (nowMs = Date.now()) => {
  const now = new Date(nowMs);
  const utcToday = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const utcAnchor = Date.UTC(2026, 0, 1);
  const daysSinceAnchor = Math.max(0, Math.floor((utcToday - utcAnchor) / ONE_DAY_MS));
  const daysUntilCycleEnd = 2 - (daysSinceAnchor % 3);

  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + daysUntilCycleEnd,
    23,
    59,
    59,
    999
  ).getTime();
};

/**
 * Returns the end timestamp (ms) for today's Flash Vault window (local 23:59:59).
 */
export const getDailyFlashVaultEndMs = (nowMs = Date.now()) => {
  const now = new Date(nowMs);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
};

/**
 * Breaks remaining milliseconds into zero-padded days, hours, minutes, and seconds.
 */
export const getRemainingTimeParts = (targetEndMs, nowMs = Date.now()) => {
  const totalSeconds = Math.max(0, Math.floor((targetEndMs - nowMs) / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    totalSeconds,
    days,
    hours,
    minutes,
    seconds,
    padDays: String(days).padStart(2, '0'),
    padHours: String(hours).padStart(2, '0'),
    padMinutes: String(minutes).padStart(2, '0'),
    padSeconds: String(seconds).padStart(2, '0'),
  };
};
