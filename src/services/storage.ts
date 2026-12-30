import type { SavedGameRecord, ThemeVfxProfile } from '../chess/types';

const DB_NAME = 'marchessapp_offline_db';
const DB_VERSION = 1;
const STORE_GAMES = 'games';
const PREFS_KEY = 'marchessapp_theme_vfx_v1';
const FALLBACK_GAMES_KEY = 'marchessapp_games_fallback_v1';

export function getDefaultThemeVfxProfile(): ThemeVfxProfile {
  const prefersReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return {
    id: 'marble_ivory',
    label: 'Mármol y Marfil',
    rendererMode: 'webgl2',
    usePbrTextures: true,
    textureResolution: 512,
    particlePreset: prefersReduced ? 'none' : 'standard',
    maxParticlesPerCapture: prefersReduced ? 0 : 24,
    cameraShakeEnabled: false,
    audioEnabled: true,
    audioVolume: 0.6,
    reducedMotionActive: prefersReduced,
    highContrastMode: false,
  };
}

export function loadThemeVfxProfile(): ThemeVfxProfile {
  const defaults = getDefaultThemeVfxProfile();
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ThemeVfxProfile>;
    const reducedMotion = Boolean(parsed.reducedMotionActive ?? defaults.reducedMotionActive);
    return {
      ...defaults,
      ...parsed,
      reducedMotionActive: reducedMotion,
      particlePreset: reducedMotion ? 'none' : (parsed.particlePreset ?? defaults.particlePreset),
      maxParticlesPerCapture: reducedMotion
        ? 0
        : Math.min(60, Math.max(0, Number(parsed.maxParticlesPerCapture ?? defaults.maxParticlesPerCapture))),
    };
  } catch {
    return defaults;
  }
}

export function saveThemeVfxProfile(profile: ThemeVfxProfile): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_GAMES)) {
          const store = db.createObjectStore(STORE_GAMES, { keyPath: 'id' });
          store.createIndex('updatedAtIso', 'updatedAtIso', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readFallbackGames(): SavedGameRecord[] {
  try {
    const raw = window.localStorage.getItem(FALLBACK_GAMES_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as SavedGameRecord[];
  } catch {
    return [];
  }
}

function writeFallbackGames(games: SavedGameRecord[]): void {
  try {
    window.localStorage.setItem(FALLBACK_GAMES_KEY, JSON.stringify(games.slice(0, 40)));
  } catch {
    // ignore
  }
}

export async function listSavedGames(): Promise<SavedGameRecord[]> {
  const db = await openDb();
  if (!db) {
    return readFallbackGames().sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_GAMES, 'readonly');
      const store = tx.objectStore(STORE_GAMES);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as SavedGameRecord[]) ?? [];
        rows.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
        resolve(rows);
      };
      req.onerror = () => resolve(readFallbackGames());
    } catch {
      resolve(readFallbackGames());
    }
  });
}

export async function saveGameRecord(record: SavedGameRecord): Promise<void> {
  const db = await openDb();
  if (!db) {
    const current = readFallbackGames().filter((g) => g.id !== record.id);
    writeFallbackGames([record, ...current]);
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_GAMES, 'readwrite');
      tx.objectStore(STORE_GAMES).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteGameRecord(id: string): Promise<void> {
  const db = await openDb();
  if (!db) {
    writeFallbackGames(readFallbackGames().filter((g) => g.id !== id));
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_GAMES, 'readwrite');
      tx.objectStore(STORE_GAMES).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
