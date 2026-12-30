import { INITIAL_FEN, applyMoveUciToFen, getPositionKeyFromFen } from './rules';
import type { BotStyle } from './types';

export interface EcoLineDefinition {
  readonly eco: string;
  readonly name: string;
  readonly movesUci: readonly string[];
  readonly tags: readonly string[];
  readonly volatility: number; // 0 = solid/positional, 1 = sharp/gambit
}

/**
 * Embedded public-domain ECO opening book (<= 12 plies per line, Assumption A-05).
 */
export const ECO_LINES: readonly EcoLineDefinition[] = [
  {
    eco: 'C50',
    name: 'Apertura Italiana',
    movesUci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d3', 'd7d6'],
    tags: ['eco_basic', 'eco_solid', 'eco_positional', 'eco_master'],
    volatility: 0.35,
  },
  {
    eco: 'C51',
    name: 'Gambito Evans',
    movesUci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'b2b4', 'c5b4', 'c2c3', 'b4a5', 'd2d4'],
    tags: ['eco_gambits_light', 'eco_gambits_full', 'eco_sharp', 'eco_master'],
    volatility: 0.92,
  },
  {
    eco: 'C65',
    name: 'Apertura Española (Ruy López)',
    movesUci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1', 'f8e7', 'f1e1', 'b7b5'],
    tags: ['eco_basic', 'eco_solid', 'eco_positional', 'eco_master'],
    volatility: 0.3,
  },
  {
    eco: 'C30',
    name: 'Gambito de Rey',
    movesUci: ['e2e4', 'e7e5', 'f2f4', 'e5f4', 'g1f3', 'g7g5', 'f1c4', 'f8g7', 'e1g1', 'd7d6'],
    tags: ['eco_gambits_light', 'eco_gambits_full', 'eco_sharp', 'eco_master'],
    volatility: 0.95,
  },
  {
    eco: 'C45',
    name: 'Apertura Escocesa',
    movesUci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f3d4', 'g8f6', 'b1c3', 'f8b4'],
    tags: ['eco_basic', 'eco_sharp', 'eco_master'],
    volatility: 0.65,
  },
  {
    eco: 'C42',
    name: 'Defensa Petrov',
    movesUci: ['e2e4', 'e7e5', 'g1f3', 'g8f6', 'f3e5', 'd7d6', 'e5f3', 'f6e4', 'd2d4', 'd6d5'],
    tags: ['eco_solid', 'eco_positional', 'eco_master'],
    volatility: 0.25,
  },
  {
    eco: 'B20',
    name: 'Defensa Siciliana (Abierta)',
    movesUci: ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'a7a6'],
    tags: ['eco_sharp', 'eco_master'],
    volatility: 0.82,
  },
  {
    eco: 'B21',
    name: 'Gambito Smith-Morra',
    movesUci: ['e2e4', 'c7c5', 'd2d4', 'c5d4', 'c2c3', 'd4c3', 'b1c3', 'b8c6', 'g1f3', 'd7d6'],
    tags: ['eco_gambits_light', 'eco_gambits_full', 'eco_sharp'],
    volatility: 0.9,
  },
  {
    eco: 'B33',
    name: 'Defensa Siciliana Sveshnikov',
    movesUci: ['e2e4', 'c7c5', 'g1f3', 'b8c6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'e7e5'],
    tags: ['eco_sharp', 'eco_master'],
    volatility: 0.85,
  },
  {
    eco: 'C00',
    name: 'Defensa Francesa',
    movesUci: ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'b1c3', 'g8f6', 'e4e5', 'f6d7', 'f2f4', 'c7c5'],
    tags: ['eco_basic', 'eco_solid', 'eco_positional', 'eco_master'],
    volatility: 0.45,
  },
  {
    eco: 'B12',
    name: 'Defensa Caro-Kann',
    movesUci: ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'e4e5', 'c8f5', 'g1f3', 'e7e6', 'f1e2', 'c6c5'],
    tags: ['eco_solid', 'eco_positional', 'eco_master'],
    volatility: 0.28,
  },
  {
    eco: 'D30',
    name: 'Gambito de Dama Declinado',
    movesUci: ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6', 'c1g5', 'f8e7', 'e2e3', 'e8g8'],
    tags: ['eco_basic', 'eco_solid', 'eco_positional', 'eco_master'],
    volatility: 0.22,
  },
  {
    eco: 'D20',
    name: 'Gambito de Dama Aceptado',
    movesUci: ['d2d4', 'd7d5', 'c2c4', 'd5c4', 'g1f3', 'g8f6', 'e2e3', 'e7e6', 'f1c4', 'c7c5'],
    tags: ['eco_gambits_light', 'eco_gambits_full', 'eco_solid', 'eco_master'],
    volatility: 0.48,
  },
  {
    eco: 'D00',
    name: 'Sistema Londres',
    movesUci: ['d2d4', 'd7d5', 'c1f4', 'g8f6', 'e2e3', 'c7c5', 'c2c3', 'b8c6', 'b1d2', 'e7e6'],
    tags: ['eco_basic', 'eco_solid', 'eco_positional', 'eco_master'],
    volatility: 0.18,
  },
  {
    eco: 'E60',
    name: 'Defensa India de Rey',
    movesUci: ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3', 'f8g7', 'e2e4', 'd7d6', 'g1f3', 'e8g8', 'f1e2', 'e7e5'],
    tags: ['eco_sharp', 'eco_master'],
    volatility: 0.78,
  },
  {
    eco: 'E20',
    name: 'Defensa Nimzoindia',
    movesUci: ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'b1c3', 'f8b4', 'e2e3', 'e8g8', 'f1d3', 'd7d5'],
    tags: ['eco_solid', 'eco_positional', 'eco_master'],
    volatility: 0.35,
  },
  {
    eco: 'A57',
    name: 'Gambito Benko',
    movesUci: ['d2d4', 'g8f6', 'c2c4', 'c7c5', 'd4d5', 'b7b5', 'c4b5', 'a7a6', 'b5a6', 'g7g6'],
    tags: ['eco_gambits_full', 'eco_sharp', 'eco_master'],
    volatility: 0.88,
  },
  {
    eco: 'A10',
    name: 'Apertura Inglesa',
    movesUci: ['c2c4', 'e7e5', 'b1c3', 'g8f6', 'g1f3', 'b8c6', 'g2g3', 'd7d5', 'c4d5', 'f6d5'],
    tags: ['eco_solid', 'eco_positional', 'eco_master'],
    volatility: 0.32,
  },
  {
    eco: 'A04',
    name: 'Apertura Réti',
    movesUci: ['g1f3', 'd7d5', 'g2g3', 'g8f6', 'f1g2', 'c7c6', 'e1g1', 'c8f5', 'd2d3', 'e7e6'],
    tags: ['eco_positional', 'eco_master'],
    volatility: 0.25,
  },
  {
    eco: 'B01',
    name: 'Defensa Escandinava',
    movesUci: ['e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5a5', 'd2d4', 'g8f6', 'g1f3', 'c7c6'],
    tags: ['eco_basic', 'eco_gambits_light', 'eco_sharp'],
    volatility: 0.62,
  },
  {
    eco: 'C41',
    name: 'Defensa Philidor',
    movesUci: ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'd2d4', 'e5d4', 'f3d4', 'g8f6', 'b1c3', 'f8e7'],
    tags: ['eco_basic', 'eco_solid'],
    volatility: 0.3,
  },
  {
    eco: 'D10',
    name: 'Defensa Eslava',
    movesUci: ['d2d4', 'd7d5', 'c2c4', 'c7c6', 'g1f3', 'g8f6', 'b1c3', 'd5c4', 'a2a4', 'c8f5'],
    tags: ['eco_solid', 'eco_positional', 'eco_master'],
    volatility: 0.38,
  },
];

interface BookCandidate {
  readonly uci: string;
  readonly eco: string;
  readonly name: string;
  readonly tags: readonly string[];
  readonly volatility: number;
}

export interface BookLookupEntry {
  readonly eco: string;
  readonly name: string;
  readonly candidates: readonly BookCandidate[];
}

const BOOK_INDEX = new Map<string, BookLookupEntry>();
const POSITION_NAMES = new Map<string, { eco: string; name: string }>();

function buildBookIndex(): void {
  if (BOOK_INDEX.size > 0) return;

  for (const line of ECO_LINES) {
    let fen = INITIAL_FEN;
    for (let i = 0; i < line.movesUci.length && i < 12; i++) {
      const key = getPositionKeyFromFen(fen);
      const uci = line.movesUci[i];
      const existing = BOOK_INDEX.get(key);
      const cand: BookCandidate = {
        uci,
        eco: line.eco,
        name: line.name,
        tags: line.tags,
        volatility: line.volatility,
      };
      if (!existing) {
        BOOK_INDEX.set(key, {
          eco: line.eco,
          name: line.name,
          candidates: [cand],
        });
      } else {
        const alreadyHas = existing.candidates.some((c) => c.uci === uci && c.eco === line.eco);
        if (!alreadyHas) {
          BOOK_INDEX.set(key, {
            ...existing,
            candidates: [...existing.candidates, cand],
          });
        }
      }

      const applied = applyMoveUciToFen(fen, uci);
      if (!applied) break;
      fen = applied.nextFen;
      const afterKey = getPositionKeyFromFen(fen);
      if (!POSITION_NAMES.has(afterKey)) {
        POSITION_NAMES.set(afterKey, { eco: line.eco, name: line.name });
      }
    }
  }
}

buildBookIndex();

export const ECO_BOOK_MAX_PLY = 12;

export function isPositionInEcoBook(fen: string, ply: number): boolean {
  if (ply > ECO_BOOK_MAX_PLY) return false;
  const key = getPositionKeyFromFen(fen);
  return POSITION_NAMES.has(key);
}

export function identifyOpening(fenHistory: readonly string[]): { eco: string; name: string } | null {
  for (let i = fenHistory.length - 1; i >= 0; i--) {
    const key = getPositionKeyFromFen(fenHistory[i]);
    const found = POSITION_NAMES.get(key);
    if (found) return found;
  }
  return null;
}

export function pickBookMoveForBot(
  fen: string,
  ply: number,
  bookId: string | null,
  bookMaxPly: number,
  style: BotStyle,
  rng: () => number,
): { uci: string; openingName: string } | null {
  if (!bookId || ply >= bookMaxPly) return null;
  const key = getPositionKeyFromFen(fen);
  const entry = BOOK_INDEX.get(key);
  if (!entry) return null;

  const filtered = entry.candidates.filter((c) => c.tags.includes(bookId));
  const pool = filtered.length > 0 ? filtered : bookId === 'eco_master' ? entry.candidates : [];
  if (pool.length === 0) return null;

  // Weight candidates by bot style (aggressive/gambiteer prefer high volatility; positional/endgame prefer low)
  const weights = pool.map((c) => {
    if (style === 'aggressive' || style === 'gambiteer') {
      return 0.25 + c.volatility * 1.5;
    }
    if (style === 'positional' || style === 'endgame') {
      return 0.25 + (1 - c.volatility) * 1.5;
    }
    return 1.0;
  });

  const total = weights.reduce((acc, w) => acc + w, 0);
  let r = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) {
      return { uci: pool[i].uci, openingName: `${pool[i].eco} · ${pool[i].name}` };
    }
  }
  return { uci: pool[0].uci, openingName: `${pool[0].eco} · ${pool[0].name}` };
}
