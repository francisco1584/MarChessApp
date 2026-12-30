import {
  InternalPosition,
  applyMoveToPosition,
  generateLegalMoves,
  getPositionKey,
  isInCheck,
  oppositeColor,
  parseFen,
  squareToIndex,
} from '../chess/rules';
import type { EvalScore, LegalMove, PieceType, PvLine } from '../chess/types';
import { evalScoreToExpectedPoints, evalScoreToWinPercent, formatEvalLabel } from './math';

const MATE_SCORE = 30000;
const INF = 100000;

const PIECE_CP: Readonly<Record<PieceType, number>> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 920,
  k: 0,
};

// Piece-square tables (from White's perspective, index 0 = a8 .. 63 = h1)
const PST_PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  12, 12, 22, 32, 32, 22, 12, 12,
  6, 6, 12, 26, 26, 12, 6, 6,
  0, 0, 4, 22, 22, 4, 0, 0,
  5, -4, -8, 2, 2, -8, -4, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const PST_KNIGHT = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 4, 4, 0, -20, -40,
  -30, 4, 14, 18, 18, 14, 4, -30,
  -30, 6, 18, 24, 24, 18, 6, -30,
  -30, 2, 16, 22, 22, 16, 2, -30,
  -30, 6, 12, 16, 16, 12, 6, -30,
  -40, -20, 0, 6, 6, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const PST_BISHOP = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 2, 0, 0, 0, 0, 2, -10,
  -10, 4, 8, 12, 12, 8, 4, -10,
  -10, 6, 10, 14, 14, 10, 6, -10,
  -10, 2, 12, 14, 14, 12, 2, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 6, 0, 0, 0, 0, 6, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const PST_ROOK = [
  0, 0, 2, 6, 6, 2, 0, 0,
  6, 12, 12, 12, 12, 12, 12, 6,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  0, 0, 4, 10, 10, 4, 0, 0,
];

const PST_QUEEN = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 6, 6, 6, 6, 0, -10,
  -5, 0, 6, 8, 8, 6, 0, -5,
  0, 0, 6, 8, 8, 6, 0, -5,
  -10, 5, 6, 6, 6, 6, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const PST_KING_MID = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 32, 12, 0, 0, 12, 32, 20,
];

const PST_KING_END = [
  -50, -35, -25, -20, -20, -25, -35, -50,
  -30, -15, -5, 0, 0, -5, -15, -30,
  -25, -5, 16, 22, 22, 16, -5, -25,
  -20, 0, 22, 30, 30, 22, 0, -20,
  -20, 0, 22, 30, 30, 22, 0, -20,
  -25, -5, 16, 22, 22, 16, -5, -25,
  -30, -20, -5, 0, 0, -5, -20, -30,
  -50, -35, -25, -20, -20, -25, -35, -50,
];

function mirrorIndex(idx: number): number {
  const r = Math.floor(idx / 8);
  const f = idx % 8;
  return (7 - r) * 8 + f;
}

/**
 * Static evaluation from the perspective of pos.turn (in centipawns).
 */
export function evaluatePosition(pos: InternalPosition): number {
  let scoreWhite = 0;
  let whiteBishops = 0;
  let blackBishops = 0;
  let nonPawnMaterial = 0;

  const whitePawnFiles = new Int8Array(8);
  const blackPawnFiles = new Int8Array(8);

  for (let i = 0; i < 64; i++) {
    const p = pos.board[i];
    if (!p) continue;
    const f = i % 8;
    if (p.type !== 'p' && p.type !== 'k') {
      nonPawnMaterial += PIECE_CP[p.type];
    }
    if (p.type === 'p') {
      if (p.color === 'w') whitePawnFiles[f]++;
      else blackPawnFiles[f]++;
    }
    if (p.type === 'b') {
      if (p.color === 'w') whiteBishops++;
      else blackBishops++;
    }
  }

  // Tapered phase: 0 = endgame, 1 = midgame
  const phase = Math.min(1, nonPawnMaterial / 5400);

  for (let i = 0; i < 64; i++) {
    const p = pos.board[i];
    if (!p) continue;
    const idx = p.color === 'w' ? i : mirrorIndex(i);
    let val = PIECE_CP[p.type];

    switch (p.type) {
      case 'p': {
        val += PST_PAWN[idx];
        const f = i % 8;
        const ownFiles = p.color === 'w' ? whitePawnFiles : blackPawnFiles;
        const enemyFiles = p.color === 'w' ? blackPawnFiles : whitePawnFiles;
        if (ownFiles[f] > 1) val -= 14; // doubled pawn
        const hasNeighbor = (f > 0 && ownFiles[f - 1] > 0) || (f < 7 && ownFiles[f + 1] > 0);
        if (!hasNeighbor) val -= 12; // isolated pawn
        const passed =
          enemyFiles[f] === 0 &&
          (f === 0 || enemyFiles[f - 1] === 0) &&
          (f === 7 || enemyFiles[f + 1] === 0);
        if (passed) {
          const rankAdv = p.color === 'w' ? 7 - Math.floor(i / 8) : Math.floor(i / 8);
          val += rankAdv * rankAdv * 4;
        }
        break;
      }
      case 'n':
        val += PST_KNIGHT[idx];
        break;
      case 'b':
        val += PST_BISHOP[idx];
        break;
      case 'r': {
        val += PST_ROOK[idx];
        const f = i % 8;
        const ownFiles = p.color === 'w' ? whitePawnFiles : blackPawnFiles;
        const enemyFiles = p.color === 'w' ? blackPawnFiles : whitePawnFiles;
        if (ownFiles[f] === 0) {
          val += enemyFiles[f] === 0 ? 20 : 10; // open / semi-open file
        }
        break;
      }
      case 'q':
        val += PST_QUEEN[idx];
        break;
      case 'k':
        val += Math.round(phase * PST_KING_MID[idx] + (1 - phase) * PST_KING_END[idx]);
        break;
    }

    scoreWhite += p.color === 'w' ? val : -val;
  }

  if (whiteBishops >= 2) scoreWhite += 32;
  if (blackBishops >= 2) scoreWhite -= 32;

  return pos.turn === 'w' ? scoreWhite : -scoreWhite;
}

interface TTEntry {
  depth: number;
  score: number;
  flag: 0 | 1 | 2; // 0 = exact, 1 = lowerbound, 2 = upperbound
  bestUci: string;
}

function scoreMoveOrdering(m: LegalMove, ttBestUci: string): number {
  if (m.uci === ttBestUci) return 100000;
  let score = 0;
  if (m.capturedPiece) {
    score += 10000 + PIECE_CP[m.capturedPiece] * 10 - PIECE_CP[m.piece];
  }
  if (m.promotion) {
    score += 8000 + PIECE_CP[m.promotion];
  }
  if (m.san.endsWith('+')) score += 400;
  if (m.flags.includes('castle_k') || m.flags.includes('castle_q')) score += 300;
  const toIdx = squareToIndex(m.to);
  const f = toIdx % 8;
  const r = Math.floor(toIdx / 8);
  if (f >= 2 && f <= 5 && r >= 2 && r <= 5) score += 20;
  return score;
}

function rawScoreToEvalScore(raw: number): EvalScore {
  if (Math.abs(raw) > MATE_SCORE - 500) {
    const pliesToMate = Math.max(1, MATE_SCORE - Math.abs(raw));
    const movesToMate = Math.ceil(pliesToMate / 2);
    return {
      kind: 'mate',
      value: raw > 0 ? movesToMate : -movesToMate,
    };
  }
  return {
    kind: 'cp',
    value: Math.max(-10000, Math.min(10000, Math.round(raw))),
  };
}

export interface SearchOptions {
  readonly fen: string;
  readonly multiPv: number;
  readonly maxDepth: number;
  readonly maxNodes: number;
  readonly maxTimeMs: number;
  readonly isCancelled?: () => boolean;
}

export interface SearchOutput {
  readonly cancelled: boolean;
  readonly elapsedMs: number;
  readonly lines: readonly PvLine[];
}

export function runLocalEngineSearch(options: SearchOptions): SearchOutput {
  const startTime = performance.now();
  const pos = parseFen(options.fen);
  const legal = generateLegalMoves(pos);

  if (legal.length === 0) {
    const inCheck = isInCheck(pos, pos.turn);
    const score: EvalScore = inCheck ? { kind: 'mate', value: 0 } : { kind: 'cp', value: 0 };
    return {
      cancelled: false,
      elapsedMs: performance.now() - startTime,
      lines: [
        {
          rank: 1,
          score,
          winPercent: inCheck ? 0 : 50,
          expectedPoints: inCheck ? 0 : 0.5,
          displayLabel: inCheck ? '#' : '0.00',
          depth: 1,
          nodes: 1,
          movesUci: [],
        },
      ],
    };
  }

  const tt = new Map<string, TTEntry>();
  let nodes = 0;
  let aborted = false;

  // Practical search depth cap so JS engine consistently stays well under time budgets (NFR-03/04)
  const effectiveMaxDepth = Math.max(1, Math.min(options.maxDepth, 6));
  const multiPvCount = Math.max(1, Math.min(options.multiPv, legal.length, 8));

  const checkStop = (): boolean => {
    if (aborted) return true;
    if ((nodes & 255) === 0) {
      if (options.isCancelled && options.isCancelled()) {
        aborted = true;
        return true;
      }
      if (nodes >= options.maxNodes || performance.now() - startTime >= options.maxTimeMs) {
        aborted = true;
        return true;
      }
    }
    return false;
  };

  const quiesce = (p: InternalPosition, alpha: number, beta: number, qDepth: number): number => {
    nodes++;
    if (checkStop()) return 0;

    const standPat = evaluatePosition(p);
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
    if (qDepth >= 4) return alpha;

    const moves = generateLegalMoves(p).filter((m) => m.capturedPiece !== null || m.promotion !== null);
    moves.sort((a, b) => scoreMoveOrdering(b, '') - scoreMoveOrdering(a, ''));

    for (const m of moves) {
      const next = applyMoveToPosition(p, m);
      const score = -quiesce(next, -beta, -alpha, qDepth + 1);
      if (aborted) return 0;
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  };

  const negamax = (
    p: InternalPosition,
    depth: number,
    alpha: number,
    beta: number,
    ply: number,
  ): { score: number; pv: string[] } => {
    nodes++;
    if (checkStop()) return { score: 0, pv: [] };

    const key = getPositionKey(p);
    const cached = tt.get(key);
    const origAlpha = alpha;

    if (cached && cached.depth >= depth) {
      if (cached.flag === 0) return { score: cached.score, pv: cached.bestUci ? [cached.bestUci] : [] };
      if (cached.flag === 1 && cached.score > alpha) alpha = cached.score;
      else if (cached.flag === 2 && cached.score < beta) beta = cached.score;
      if (alpha >= beta) return { score: cached.score, pv: cached.bestUci ? [cached.bestUci] : [] };
    }

    const moves = generateLegalMoves(p);
    if (moves.length === 0) {
      if (isInCheck(p, p.turn)) {
        return { score: -MATE_SCORE + ply, pv: [] };
      }
      return { score: 0, pv: [] };
    }

    if (depth <= 0) {
      return { score: quiesce(p, alpha, beta, 0), pv: [] };
    }

    const ttBest = cached?.bestUci ?? '';
    moves.sort((a, b) => scoreMoveOrdering(b, ttBest) - scoreMoveOrdering(a, ttBest));

    let bestScore = -INF;
    let bestPv: string[] = [];
    let bestUci = moves[0].uci;

    for (const m of moves) {
      const next = applyMoveToPosition(p, m);
      const child = negamax(next, depth - 1, -beta, -alpha, ply + 1);
      if (aborted) return { score: 0, pv: [] };

      const score = -child.score;
      if (score > bestScore) {
        bestScore = score;
        bestUci = m.uci;
        bestPv = [m.uci, ...child.pv];
      }
      if (score > alpha) {
        alpha = score;
      }
      if (alpha >= beta) break;
    }

    if (tt.size > 40000) {
      tt.clear();
    }
    const flag: 0 | 1 | 2 = bestScore <= origAlpha ? 2 : bestScore >= beta ? 1 : 0;
    tt.set(key, { depth, score: bestScore, flag, bestUci });

    return { score: bestScore, pv: bestPv };
  };

  interface RootResult {
    move: LegalMove;
    score: number;
    pv: string[];
    depth: number;
  }

  // Initial depth-1 baseline so we always have valid sorted MultiPV results even under tight budgets
  let lastCompleteRoot: RootResult[] = legal.map((m) => {
    const next = applyMoveToPosition(pos, m);
    const nextMoves = generateLegalMoves(next);
    let sc: number;
    if (nextMoves.length === 0) {
      sc = isInCheck(next, next.turn) ? MATE_SCORE - 1 : 0;
    } else {
      sc = -evaluatePosition(next);
    }
    return { move: m, score: sc, pv: [m.uci], depth: 1 };
  });
  lastCompleteRoot.sort((a, b) => b.score - a.score);

  // Iterative deepening with MultiPV
  for (let d = 2; d <= effectiveMaxDepth; d++) {
    const currentRound: RootResult[] = [];
    // Order root moves by previous iteration scores
    const orderedRoot = lastCompleteRoot.map((r) => r.move);
    let roundCompleted = true;

    for (let i = 0; i < orderedRoot.length; i++) {
      const m = orderedRoot[i];
      const next = applyMoveToPosition(pos, m);

      // For MultiPV we keep a full window for the top K moves, then prune against the K-th best score
      let alpha = -INF;
      if (currentRound.length >= multiPvCount) {
        currentRound.sort((a, b) => b.score - a.score);
        alpha = currentRound[multiPvCount - 1].score - 1;
      }

      const child = negamax(next, d - 1, -INF, -alpha, 1);
      if (aborted) {
        roundCompleted = false;
        break;
      }

      const score = -child.score;
      currentRound.push({
        move: m,
        score,
        pv: [m.uci, ...child.pv],
        depth: d,
      });
    }

    if (roundCompleted && currentRound.length > 0) {
      currentRound.sort((a, b) => b.score - a.score);
      lastCompleteRoot = currentRound;
      // Early exit if forced mate found at top of single-PV search
      if (multiPvCount === 1 && Math.abs(lastCompleteRoot[0].score) > MATE_SCORE - 50) {
        break;
      }
    } else {
      break;
    }
  }

  if (options.isCancelled && options.isCancelled()) {
    return {
      cancelled: true,
      elapsedMs: performance.now() - startTime,
      lines: [],
    };
  }

  const top = lastCompleteRoot.slice(0, multiPvCount);
  const lines: PvLine[] = top.map((entry, idx) => {
    const evalScore = rawScoreToEvalScore(entry.score);
    const winPercent = evalScoreToWinPercent(evalScore);
    const expectedPoints = evalScoreToExpectedPoints(evalScore);
    const displayLabel = formatEvalLabel(evalScore);
    return {
      rank: (idx + 1) as PvLine['rank'],
      score: evalScore,
      winPercent,
      expectedPoints,
      displayLabel,
      depth: entry.depth,
      nodes: Math.max(1, nodes),
      movesUci: entry.pv.slice(0, 12),
    };
  });

  return {
    cancelled: false,
    elapsedMs: Math.max(1, Math.round(performance.now() - startTime)),
    lines,
  };
}

/**
 * Helper to quickly evaluate a single position in white's perspective (for instant UI feedback).
 */
export function quickEvalWhitePerspective(fen: string): EvalScore {
  const pos = parseFen(fen);
  const raw = evaluatePosition(pos);
  const whiteRaw = pos.turn === 'w' ? raw : -raw;
  return { kind: 'cp', value: Math.max(-10000, Math.min(10000, Math.round(whiteRaw))) };
}

export { oppositeColor };
