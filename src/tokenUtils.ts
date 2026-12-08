import { TokenMode } from './types';

export const AUTO_TOKEN_INTERVAL_SECONDS = 900; // 15 menit

const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Menghitung slot waktu 15 menit berdasarkan epoch detik.
 */
export function getAutoTokenSlot(epochSeconds = Math.floor(Date.now() / 1000)): number {
  return Math.floor(epochSeconds / AUTO_TOKEN_INTERVAL_SECONDS);
}

/**
 * Menghitung sisa detik sebelum token 15 menit berganti.
 */
export function getRemainingAutoTokenSeconds(epochSeconds = Math.floor(Date.now() / 1000)): number {
  const remainder = epochSeconds % AUTO_TOKEN_INTERVAL_SECONDS;
  return AUTO_TOKEN_INTERVAL_SECONDS - remainder;
}

/**
 * Format detik menjadi MM:SS (contoh: 04:35)
 */
export function formatCountdownMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Generator token deterministik untuk fallback Mode Lokal (tanpa PHP/MySQL).
 * Saat di-hosting di Hostinger/cPanel, token dihitung & divalidasi langsung di server api.php.
 */
export function generateLocalAutoToken(sessionId: number, slot = getAutoTokenSlot()): string {
  const seed = `CBT-LOCAL-AUTO-5M:${sessionId}:${slot}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  let token = '';
  let state = (h1 >>> 0) ^ (h2 >>> 0);
  for (let i = 0; i < 6; i++) {
    state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) >>> 0;
    const idx = (state + i * 7) % TOKEN_ALPHABET.length;
    token += TOKEN_ALPHABET[idx];
  }
  return token;
}

/**
 * Validasi token otomatis untuk fallback Mode Lokal (dengan toleransi 15 detik pergantian slot).
 */
export function verifyLocalAutoToken(sessionId: number, inputToken: string): boolean {
  const normalized = (inputToken || '').toUpperCase().trim();
  if (!normalized) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  const currentSlot = getAutoTokenSlot(nowSec);
  if (normalized === generateLocalAutoToken(sessionId, currentSlot)) {
    return true;
  }
  // Toleransi 15 detik di awal pergantian blok 15 menit
  if (nowSec % AUTO_TOKEN_INTERVAL_SECONDS < 15 && currentSlot > 0) {
    return normalized === generateLocalAutoToken(sessionId, currentSlot - 1);
  }
  return false;
}

export function resolveSessionTokenMode(
  sessionId: number,
  sessionTokenModes: Record<number, TokenMode>,
  sessionTokensRequired: Record<number, boolean>
): TokenMode {
  const explicit = sessionTokenModes?.[sessionId];
  if (explicit === 'manual' || explicit === 'auto5m' || explicit === 'none') {
    return explicit;
  }
  return sessionTokensRequired?.[sessionId] === false ? 'none' : 'manual';
}
