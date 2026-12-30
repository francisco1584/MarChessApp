import { pickBookMoveForBot } from '../chess/ecoBook';
import type { BotProfile, BotStyle, PvLine } from '../chess/types';
import { evalScoreToClampedCp } from './math';

export const BOT_STYLE_LABELS_ES: Readonly<Record<BotStyle, string>> = {
  chaotic: 'Caótico',
  gambiteer: 'Gambitero',
  positional: 'Posicional',
  aggressive: 'Agresivo',
  endgame: 'Finalista',
  archetype_creator: 'Arquetipo Táctico',
  engine_max: 'Motor Máximo',
};

/**
 * Exact catalog of 12 fictional bot profiles (Section 3.1, Elo 400 to 3100).
 * Every profile strictly carries licenseStatus: "fictional" (Assumption A-08).
 */
export const BOT_PROFILES: readonly BotProfile[] = [
  {
    id: 'bot_01',
    displayName: 'Brote Inicial',
    description: 'Juega de forma intuitiva y desordenada; ideal para primeras partidas sin presión.',
    targetElo: 400,
    style: 'chaotic',
    licenseStatus: 'fictional',
    avatarAssetId: 'emblem_sprout',
    bookId: null,
    bookMaxPly: 0,
    multiPv: 8,
    softmaxTemp: 2.8,
    maxDepth: 2,
    maxNodes: 1500,
    maxMoveTimeMs: 150,
    deliberateBlunderRate: 0.38,
    maxCpLossCap: 900,
  },
  {
    id: 'bot_02',
    displayName: 'Aprendiz de Esquina',
    description: 'Conoce aperturas básicas pero suele distraerse con piezas en los flancos.',
    targetElo: 650,
    style: 'chaotic',
    licenseStatus: 'fictional',
    avatarAssetId: 'emblem_corner',
    bookId: 'eco_basic',
    bookMaxPly: 2,
    multiPv: 6,
    softmaxTemp: 2.1,
    maxDepth: 3,
    maxNodes: 3500,
    maxMoveTimeMs: 200,
    deliberateBlunderRate: 0.28,
    maxCpLossCap: 700,
  },
  {
    id: 'bot_03',
    displayName: 'Gambito Errante',
    description: 'Acepta y propone gambitos rápidos buscando complicaciones tácticas tempranas.',
    targetElo: 900,
    style: 'gambiteer',
    licenseStatus: 'fictional',
    avatarAssetId: 'emblem_gambit',
    bookId: 'eco_gambits_light',
    bookMaxPly: 4,
    multiPv: 5,
    softmaxTemp: 1.65,
    maxDepth: 4,
    maxNodes: 8000,
    maxMoveTimeMs: 250,
    deliberateBlunderRate: 0.2,
    maxCpLossCap: 550,
  },
  {
    id: 'bot_04',
    displayName: 'Peón de Mercado',
    description: 'Prefiere estructuras de peones firmes y cambios ordenados en el centro.',
    targetElo: 1150,
    style: 'positional',
    licenseStatus: 'fictional',
    avatarAssetId: 'emblem_pawn',
    bookId: 'eco_solid',
    bookMaxPly: 5,
    multiPv: 5,
    softmaxTemp: 1.3,
    maxDepth: 5,
    maxNodes: 16000,
    maxMoveTimeMs: 300,
    deliberateBlunderRate: 0.14,
    maxCpLossCap: 420,
  },
  {
    id: 'bot_05',
    displayName: 'Chispa de Flanco',
    description: 'Lanza ataques directos sobre el enroque rival con desarrollo veloz.',
    targetElo: 1350,
    style: 'aggressive',
    licenseStatus: 'fictional',
    avatarAssetId: 'emblem_spark',
    bookId: 'eco_sharp',
    bookMaxPly: 6,
    multiPv: 4,
    softmaxTemp: 1.05,
    maxDepth: 6,
    maxNodes: 32000,
    maxMoveTimeMs: 350,
    deliberateBlunderRate: 0.1,
    maxCpLossCap: 320,
  },
  {
    id: 'bot_06',
    displayName: 'Relojero de Club',
    description: 'Busca simplificar hacia finales técnicos donde calcula con calma.',
    targetElo: 1550,
    style: 'endgame',
    licenseStatus: 'fictional',
    avatarAssetId: 'emblem_clock',
    bookId: 'eco_solid',
    bookMaxPly: 7,
    multiPv: 4,
    softmaxTemp: 0.85,
    maxDepth: 8,
    maxNodes: 60000,
    maxMoveTimeMs: 400,
    deliberateBlunderRate: 0.07,
    maxCpLossCap: 240,
  },
  {
    id: 'bot_07',
    displayName: 'Corsario de la Diagonal',
    description: 'Especialista en sacrificios de apertura y presión sobre diagonales abiertas.',
    targetElo: 1750,
    style: 'gambiteer',
    licenseStatus: 'fictional',
    avatarAssetId: 'emblem_bishop',
    bookId: 'eco_gambits_full',
    bookMaxPly: 8,
    multiPv: 4,
    softmaxTemp: 0.7,
    maxDepth: 10,
    maxNodes: 120000,
    maxMoveTimeMs: 450,
    deliberateBlunderRate: 0.045,
    maxCpLossCap: 180,
  },
  {
    id: 'bot_08',
    displayName: 'Arquitecto de Casillas',
    description: 'Controla casillas débiles, columnas abiertas y profilaxis posicional.',
    targetElo: 1950,
    style: 'positional',
    licenseStatus: 'fictional',
    avatarAssetId: 'emblem_architect',
    bookId: 'eco_positional',
    bookMaxPly: 10,
    multiPv: 3,
    softmaxTemp: 0.5,
    maxDepth: 12,
    maxNodes: 250000,
    maxMoveTimeMs: 550,
    deliberateBlunderRate: 0.025,
    maxCpLossCap: 140,
  },
  {
    id: 'bot_09',
    displayName: 'Tormenta de Éter',
    description: 'Estilo agudo y táctico que castiga cualquier retraso en el desarrollo.',
    targetElo: 2150,
    style: 'aggressive',
    licenseStatus: 'fictional',
    avatarAssetId: 'emblem_storm',
    bookId: 'eco_sharp',
    bookMaxPly: 10,
    multiPv: 3,
    softmaxTemp: 0.38,
    maxDepth: 14,
    maxNodes: 500000,
    maxMoveTimeMs: 650,
    deliberateBlunderRate: 0.015,
    maxCpLossCap: 110,
  },
  {
    id: 'bot_10',
    displayName: 'Oráculo de Plata',
    description: 'Precisión quirúrgica en la transición al final y aprovechamiento de ventajas mínimas.',
    targetElo: 2400,
    style: 'endgame',
    licenseStatus: 'fictional',
    avatarAssetId: 'emblem_oracle',
    bookId: 'eco_master',
    bookMaxPly: 12,
    multiPv: 3,
    softmaxTemp: 0.22,
    maxDepth: 16,
    maxNodes: 1000000,
    maxMoveTimeMs: 800,
    deliberateBlunderRate: 0.005,
    maxCpLossCap: 70,
  },
  {
    id: 'bot_11',
    displayName: 'Espectro Táctico',
    description: 'Arquetipo de élite que combina cálculo profundo con líneas sorpresivas.',
    targetElo: 2700,
    style: 'archetype_creator',
    licenseStatus: 'fictional',
    avatarAssetId: 'emblem_specter',
    bookId: 'eco_master',
    bookMaxPly: 12,
    multiPv: 2,
    softmaxTemp: 0.12,
    maxDepth: 18,
    maxNodes: 2000000,
    maxMoveTimeMs: 1000,
    deliberateBlunderRate: 0.001,
    maxCpLossCap: 40,
  },
  {
    id: 'bot_12',
    displayName: 'Motor Absoluto',
    description: 'Fuerza plena sin concesiones; elige estrictamente la línea óptima del motor.',
    targetElo: 3100,
    style: 'engine_max',
    licenseStatus: 'fictional',
    avatarAssetId: 'emblem_engine',
    bookId: 'eco_master',
    bookMaxPly: 12,
    multiPv: 1,
    softmaxTemp: 0.0,
    maxDepth: 22,
    maxNodes: 5000000,
    maxMoveTimeMs: 1500,
    deliberateBlunderRate: 0.0,
    maxCpLossCap: 0,
  },
];

export function getBotProfileById(id: string): BotProfile {
  return BOT_PROFILES.find((b) => b.id === id) ?? BOT_PROFILES[3];
}

/**
 * Deterministic PRNG (Mulberry32) for reproducible bot move selection (BDD-18).
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Exact Section 3.1 deterministic bot move selection rule:
 * 1. ECO book candidate if ply < bookMaxPly
 * 2. Engine MultiPV lines
 * 3. Deliberate blunder rate capped by maxCpLossCap
 * 4. Softmax temperature sampling over centipawn differences
 * 5. Strictly PV1 when softmaxTemp === 0
 */
export function selectBotMoveFromPvLines(
  bot: BotProfile,
  fen: string,
  ply: number,
  pvLines: readonly PvLine[],
  rng: () => number = Math.random,
): { uci: string; source: 'book' | 'pv1' | 'softmax' | 'blunder_cap' } | null {
  const bookPick = pickBookMoveForBot(fen, ply, bot.bookId, bot.bookMaxPly, bot.style, rng);
  if (bookPick) {
    return { uci: bookPick.uci, source: 'book' };
  }

  if (pvLines.length === 0) return null;
  if (pvLines.length === 1 || bot.softmaxTemp === 0) {
    return { uci: pvLines[0].movesUci[0], source: 'pv1' };
  }

  const cp1 = evalScoreToClampedCp(pvLines[0].score);

  // Filter non-blunder pool within maxCpLossCap (unless only PV1 fits)
  const withinCap = pvLines.filter((line) => {
    const loss = Math.max(0, cp1 - evalScoreToClampedCp(line.score));
    return loss <= bot.maxCpLossCap;
  });
  const pool = withinCap.length > 0 ? withinCap : [pvLines[0]];

  // Deliberate blunder check
  const rBlunder = rng();
  if (rBlunder < bot.deliberateBlunderRate && pool.length >= 2) {
    const subOptimal = pool.slice(1);
    const chosen = subOptimal[Math.floor(rng() * subOptimal.length)] ?? pool[pool.length - 1];
    return { uci: chosen.movesUci[0], source: 'blunder_cap' };
  }

  // Softmax over normalized centipawn delta
  const weights = pool.map((line) => {
    const cpk = evalScoreToClampedCp(line.score);
    return Math.exp((cpk - cp1) / (100 * bot.softmaxTemp));
  });
  const sumW = weights.reduce((a, b) => a + b, 0);
  let rSoft = rng() * sumW;
  for (let i = 0; i < pool.length; i++) {
    rSoft -= weights[i];
    if (rSoft <= 0) {
      return { uci: pool[i].movesUci[0], source: i === 0 ? 'pv1' : 'softmax' };
    }
  }
  return { uci: pool[0].movesUci[0], source: 'pv1' };
}
