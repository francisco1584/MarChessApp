import { ECO_BOOK_MAX_PLY, isPositionInEcoBook } from '../chess/ecoBook';
import {
  PIECE_VALUES,
  applyMoveToPosition,
  applyMoveUciToFen,
  findKingIndex,
  generateLegalMoves,
  indexToSquare,
  isInCheck,
  isIndexAttacked,
  materialBalance,
  oppositeColor,
  parseFen,
  squareToIndex,
  staticExchangeEval,
} from '../chess/rules';
import type {
  ClassificationCode,
  CoachingHint,
  Color,
  EvalScore,
  LegalMove,
  MoveClassificationRecord,
  PvLine,
  Square,
  TacticalMotif,
} from '../chess/types';
import {
  clamp,
  computeMoveAccuracy,
  evalScoreToClampedCp,
  evalScoreToExpectedPoints,
  flipEvalScore,
} from './math';

export interface ClassificationMeta {
  readonly code: ClassificationCode;
  readonly labelEs: string;
  readonly shortSymbol: string;
  readonly colorHex: string;
  readonly textColorHex: string;
  readonly priority: number;
  readonly descriptionEs: string;
}

/**
 * Original 12-category nomenclature & accessible visual palette (Section 2.4 & 6.2).
 */
export const CLASSIFICATION_META: Readonly<Record<ClassificationCode, ClassificationMeta>> = {
  forced: {
    code: 'forced',
    labelEs: 'Forzada',
    shortSymbol: '→',
    colorHex: '#64748B',
    textColorHex: '#F8FAFC',
    priority: 1,
    descriptionEs: 'Única jugada legal disponible en la posición.',
  },
  mate: {
    code: 'mate',
    labelEs: 'Mate',
    shortSymbol: '#',
    colorHex: '#B45309',
    textColorHex: '#FEF3C7',
    priority: 2,
    descriptionEs: 'Ejecuta jaque mate o mantiene una secuencia de mate inevitable.',
  },
  book: {
    code: 'book',
    labelEs: 'Teórica',
    shortSymbol: 'B',
    colorHex: '#A67C52',
    textColorHex: '#FFFBEB',
    priority: 3,
    descriptionEs: 'Jugada perteneciente al repertorio estándar de aperturas ECO.',
  },
  brilliant: {
    code: 'brilliant',
    labelEs: 'Brillante',
    shortSymbol: '!!',
    colorHex: '#0D9488',
    textColorHex: '#F0FDFA',
    priority: 4,
    descriptionEs: 'Sacrificio material táctico de alta precisión que conserva o amplía la ventaja.',
  },
  great: {
    code: 'great',
    labelEs: 'Excepcional',
    shortSymbol: '!',
    colorHex: '#2563EB',
    textColorHex: '#EFF6FF',
    priority: 5,
    descriptionEs: 'Única jugada sobresaliente en una posición crítica con gran brecha frente a alternativas.',
  },
  best: {
    code: 'best',
    labelEs: 'Mejor',
    shortSymbol: '★',
    colorHex: '#15803D',
    textColorHex: '#F0FDF4',
    priority: 6,
    descriptionEs: 'Coincide con la línea óptima del motor sin pérdida de puntos esperados.',
  },
  excellent: {
    code: 'excellent',
    labelEs: 'Excelente',
    shortSymbol: '✓',
    colorHex: '#16A34A',
    textColorHex: '#F0FDF4',
    priority: 7,
    descriptionEs: 'Jugada muy sólida con pérdida mínima de puntos esperados (≤ 0.02).',
  },
  good: {
    code: 'good',
    labelEs: 'Buena',
    shortSymbol: '•',
    colorHex: '#4D7C0F',
    textColorHex: '#F7FEE7',
    priority: 8,
    descriptionEs: 'Jugada razonable que mantiene el plan general (pérdida ≤ 0.05).',
  },
  inaccuracy: {
    code: 'inaccuracy',
    labelEs: 'Imprecisión',
    shortSymbol: '?!',
    colorHex: '#CA8A04',
    textColorHex: '#1C1917',
    priority: 9,
    descriptionEs: 'Pequeña concesión táctica o posicional (pérdida entre 0.05 y 0.10).',
  },
  miss: {
    code: 'miss',
    labelEs: 'Omisión',
    shortSymbol: '⊘',
    colorHex: '#EA580C',
    textColorHex: '#FFF7ED',
    priority: 10,
    descriptionEs: 'Se dejó pasar una oportunidad táctica relevante creada por el error rival previo.',
  },
  mistake: {
    code: 'mistake',
    labelEs: 'Error',
    shortSymbol: '?',
    colorHex: '#D97706',
    textColorHex: '#FFFBEB',
    priority: 11,
    descriptionEs: 'Error claro que empeora la evaluación (pérdida entre 0.10 y 0.20).',
  },
  blunder: {
    code: 'blunder',
    labelEs: 'Error Grave',
    shortSymbol: '??',
    colorHex: '#DC2626',
    textColorHex: '#FEF2F2',
    priority: 12,
    descriptionEs: 'Fallo decisivo (> 0.20 EP) o transición nueva hacia mate forzado en contra.',
  },
};

export const CLASSIFICATION_ORDER: readonly ClassificationCode[] = [
  'forced',
  'mate',
  'book',
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'inaccuracy',
  'miss',
  'mistake',
  'blunder',
];

/**
 * Deterministic Material Sacrifice Detector (Section 2.3 A).
 */
export function detectMaterialSacrifice(
  fenBefore: string,
  fenAfter: string,
  move: LegalMove,
  moverColor: Color,
  numLegalMoves: number,
  pvAfterResponse: readonly string[],
): boolean {
  if (numLegalMoves <= 1) return false;

  const posBefore = parseFen(fenBefore);
  const posAfter = parseFen(fenAfter);
  const baseMat = materialBalance(posBefore, moverColor);

  // (i) Net material delta along optimal 4-ply PV horizon after the move
  let simFen = fenAfter;
  let minDelta = materialBalance(posAfter, moverColor) - baseMat;
  for (let i = 0; i < Math.min(4, pvAfterResponse.length); i++) {
    const applied = applyMoveUciToFen(simFen, pvAfterResponse[i]);
    if (!applied) break;
    simFen = applied.nextFen;
    const matAfterStep = materialBalance(parseFen(simFen), moverColor);
    if (i === 0 || i === 1 || i === 3) {
      const delta = matAfterStep - baseMat;
      if (i === 1 && delta <= -2) {
        return true;
      }
      if (delta < minDelta) minDelta = delta;
    }
  }
  if (pvAfterResponse.length >= 2 && minDelta <= -2) {
    return true;
  }

  // (ii) Piece left en prise / under-defended (SEE <= -2) on destination or own piece >= 3
  const movedPieceVal = PIECE_VALUES[move.promotion ?? move.piece];
  if (movedPieceVal >= 3) {
    const seeMoved = staticExchangeEval(posAfter, move.to);
    if (seeMoved <= -2) return true;
  }

  for (let i = 0; i < 64; i++) {
    const p = posAfter.board[i];
    if (p && p.color === moverColor && PIECE_VALUES[p.type] >= 3) {
      const sq = indexToSquare(i);
      if (staticExchangeEval(posAfter, sq) <= -2) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Deterministic Missed Opportunity Detector (Section 2.3 B).
 */
export function detectMissedOpportunity(
  hasPrevOpponentMove: boolean,
  opponentJumpForCurrentPlayer: number,
  epLoss: number,
): boolean {
  if (!hasPrevOpponentMove) return false;
  return opponentJumpForCurrentPlayer >= 0.15 && epLoss >= 0.15;
}

export interface ClassificationInput {
  readonly ply: number;
  readonly fenAfter: string;
  readonly moveUci: string;
  readonly pv1FirstMoveUci: string | null;
  readonly numLegalMoves: number;
  readonly isCheckmate: boolean;
  readonly evalBefore: EvalScore; // Perspective of moving player
  readonly evalAfter: EvalScore; // Perspective of moving player
  readonly epBefore: number;
  readonly epBest: number;
  readonly epSecond: number | null;
  readonly epAfter: number;
  readonly isMaterialSacrifice: boolean;
  readonly isMissedOpportunity: boolean;
}

/**
 * Strict 12-category precedence matrix (Section 2.4).
 * Strictly mutually exclusive and partitions EP_loss in [0, 1] without gaps.
 */
export function classifyMoveStrict(input: ClassificationInput): ClassificationCode {
  const epLoss = clamp(Math.max(0, input.epBest - input.epAfter), 0, 1);
  const mateBefore = input.evalBefore.kind === 'mate' ? input.evalBefore.value : null;
  const mateAfter = input.evalAfter.kind === 'mate' ? input.evalAfter.value : null;

  // 1. Forzada
  if (input.numLegalMoves === 1) {
    return 'forced';
  }

  // 2. Mate (executes mate, initiates/maintains winning forced mate, or already mated before)
  if (
    input.isCheckmate ||
    (mateAfter !== null && mateAfter > 0) ||
    (mateBefore !== null && mateBefore < 0 && mateAfter !== null && mateAfter < 0)
  ) {
    return 'mate';
  }

  // 3. Teórica (ECO book within max ply)
  if (input.ply <= ECO_BOOK_MAX_PLY && isPositionInEcoBook(input.fenAfter, input.ply)) {
    return 'book';
  }

  // 4. Brillante
  if (
    input.isMaterialSacrifice &&
    epLoss <= 0.02 &&
    input.epBefore < 0.9 &&
    input.epAfter >= 0.45
  ) {
    return 'brilliant';
  }

  // 5. Excepcional
  if (
    input.numLegalMoves >= 2 &&
    epLoss <= 0.02 &&
    input.epSecond !== null &&
    input.epBest - input.epSecond >= 0.15
  ) {
    return 'great';
  }

  // 6. Mejor
  if (epLoss === 0 || (input.pv1FirstMoveUci !== null && input.moveUci === input.pv1FirstMoveUci)) {
    return 'best';
  }

  // 7. Excelente
  if (epLoss > 0 && epLoss <= 0.02) {
    return 'excellent';
  }

  // 8. Buena
  if (epLoss > 0.02 && epLoss <= 0.05) {
    return 'good';
  }

  // 9. Imprecisión
  if (epLoss > 0.05 && epLoss <= 0.1) {
    return 'inaccuracy';
  }

  // 10. Omisión (takes precedence over Error/Error Grave when triggered)
  if (input.isMissedOpportunity) {
    return 'miss';
  }

  // Check transition from non-mated position to forced mate against player -> Blunder (12)
  const newMateAgainst = (mateBefore === null || mateBefore > 0) && mateAfter !== null && mateAfter < 0;
  if (newMateAgainst) {
    return 'blunder';
  }

  // 11. Error
  if (epLoss > 0.1 && epLoss <= 0.2) {
    return 'mistake';
  }

  // 12. Error Grave (covers remaining EP_loss > 0.20)
  return 'blunder';
}

const CENTER_SQUARES = new Set<Square>(['d4', 'e4', 'd5', 'e5', 'c4', 'f4', 'c5', 'f5']);

export function detectTacticalMotifs(
  fenBefore: string,
  fenAfter: string,
  move: LegalMove,
  moverColor: Color,
  isSacrifice: boolean,
  isMissedOpp: boolean,
  evalBefore: EvalScore,
  evalAfter: EvalScore,
): TacticalMotif[] {
  const motifs = new Set<TacticalMotif>();
  const posAfter = parseFen(fenAfter);
  const enemy = oppositeColor(moverColor);

  if (isSacrifice) motifs.add('material_sacrifice');
  if (isMissedOpp) motifs.add('missed_tactic');

  // Promotion race
  if (move.promotion) {
    motifs.add('promotion_race');
  } else if (move.piece === 'p') {
    const rankNum = parseInt(move.to[1], 10);
    if ((moverColor === 'w' && rankNum >= 6) || (moverColor === 'b' && rankNum <= 3)) {
      motifs.add('promotion_race');
    }
  }

  // King safety / Castling
  if (move.flags.includes('castle_k') || move.flags.includes('castle_q')) {
    motifs.add('king_safety');
  }

  // Back rank threat / mate
  const enemyKingIdx = findKingIndex(posAfter, enemy);
  if (enemyKingIdx !== -1) {
    const ekRank = Math.floor(enemyKingIdx / 8);
    if ((ekRank === 0 || ekRank === 7) && isInCheck(posAfter, enemy)) {
      motifs.add('back_rank');
    }
  }

  // Transition to forced mate against mover
  const mateBefore = evalBefore.kind === 'mate' ? evalBefore.value : null;
  const mateAfter = evalAfter.kind === 'mate' ? evalAfter.value : null;
  if ((mateBefore === null || mateBefore > 0) && mateAfter !== null && mateAfter < 0) {
    motifs.add('back_rank');
    motifs.add('king_safety');
  }

  // Fork detection: moved piece attacks >= 2 valuable enemy pieces (or king + valuable piece)
  const movedIdx = squareToIndex(move.to);
  const pseudoNextOwn = generateLegalMoves({ ...posAfter, turn: moverColor });
  const targetsFromMoved = pseudoNextOwn.filter(
    (m) =>
      m.from === move.to &&
      m.capturedPiece !== null &&
      (PIECE_VALUES[m.capturedPiece] >= 3 || m.capturedPiece === 'k'),
  );
  if (targetsFromMoved.length >= 2) {
    motifs.add('fork');
  }

  // Hanging piece detection (either captured an undefended piece or left own piece hanging)
  if (move.capturedPiece && PIECE_VALUES[move.capturedPiece] >= 3) {
    const posBefore = parseFen(fenBefore);
    if (!isIndexAttacked(posBefore, movedIdx, enemy)) {
      motifs.add('hanging_piece');
    }
  }
  if (staticExchangeEval(posAfter, move.to) <= -2 && !isSacrifice) {
    motifs.add('hanging_piece');
  }

  // Pin / Skewer heuristic for sliding pieces
  if (move.piece === 'b' || move.piece === 'r' || move.piece === 'q') {
    if (targetsFromMoved.length === 1 && isInCheck(posAfter, enemy)) {
      motifs.add('skewer');
    } else if (targetsFromMoved.length === 1) {
      motifs.add('pin');
    }
  }

  // Control center
  if (CENTER_SQUARES.has(move.to)) {
    motifs.add('control_center');
  }

  if (motifs.size === 0) {
    motifs.add('control_center');
  }

  return Array.from(motifs).slice(0, 6);
}

const MOTIF_LABEL_ES: Readonly<Record<TacticalMotif, string>> = {
  hanging_piece: 'Pieza indefensa',
  fork: 'Ataque doble (tenedor)',
  pin: 'Clavada táctica',
  skewer: 'Enfilada (rayos X)',
  discovered_attack: 'Ataque a la descubierta',
  back_rank: 'Debilidad de última fila',
  promotion_race: 'Carrera de coronación',
  king_safety: 'Seguridad del rey',
  control_center: 'Control del centro y actividad',
  material_sacrifice: 'Sacrificio material compensado',
  missed_tactic: 'Oportunidad táctica desaprovechada',
};

export function getMotifLabelEs(motif: TacticalMotif): string {
  return MOTIF_LABEL_ES[motif];
}

export function explainMoveReviewSpanish(record: MoveClassificationRecord): string {
  const meta = CLASSIFICATION_META[record.classification];
  const epLossPct = Math.round(record.epLoss * 100);
  const primaryMotif = record.tacticalMotifs[0];
  const motifPhrase = primaryMotif ? MOTIF_LABEL_ES[primaryMotif] : 'equilibrio posicional';
  const bestUci = record.pvTopLines[0]?.movesUci[0];

  switch (record.classification) {
    case 'forced':
      return `${record.moveSan} es la única jugada legal disponible en esta posición.`;
    case 'mate':
      return `${record.moveSan} consolida una secuencia de jaque mate forzado vinculada a ${motifPhrase.toLowerCase()}.`;
    case 'book':
      return `${record.moveSan} sigue la teoría estándar de aperturas ECO, priorizando desarrollo y ${motifPhrase.toLowerCase()}.`;
    case 'brilliant':
      return `Sacrificio preciso con ${record.moveSan}: entrega material a corto plazo a cambio de iniciativa decisiva (${motifPhrase.toLowerCase()}).`;
    case 'great':
      return `${record.moveSan} encuentra la única continuación crítica que mantiene la ventaja frente a alternativas mucho inferiores.`;
    case 'best':
      return `${record.moveSan} coincide con la mejor elección del motor, optimizando ${motifPhrase.toLowerCase()}.`;
    case 'excellent':
      return `${record.moveSan} es muy precisa (pérdida de solo ${epLossPct}% EP) y sostiene el plan sobre ${motifPhrase.toLowerCase()}.`;
    case 'good':
      return `${record.moveSan} es jugable (${epLossPct}% EP perdidos), aunque ${bestUci ?? 'la línea principal'} ofrecía algo más de actividad.`;
    case 'inaccuracy':
      return `${record.moveSan} cede ${epLossPct}% de expectativa; el motor prefería ${bestUci ?? 'otra respuesta'} para reforzar ${motifPhrase.toLowerCase()}.`;
    case 'miss':
      return `Omisión táctica: el error previo del rival abría una ventaja clara, pero ${record.moveSan} deja escapar ${epLossPct}% EP. Conviene revisar ${bestUci ?? 'PV1'}.`;
    case 'mistake':
      return `Error de cálculo (${epLossPct}% EP perdidos) relacionado con ${motifPhrase.toLowerCase()}. La alternativa ${bestUci ?? 'PV1'} conservaba mejores opciones.`;
    case 'blunder': {
      const mateAgainst = record.evalAfter.kind === 'mate' && record.evalAfter.value < 0;
      if (mateAgainst) {
        return `Error grave: ${record.moveSan} permite un mate forzado en contra (${Math.abs(record.evalAfter.value)} jugadas). La defensa ${bestUci ?? 'PV1'} evitaba el colapso.`;
      }
      return `Error grave (${epLossPct}% EP perdidos) por ${motifPhrase.toLowerCase()}. ${bestUci ? `La jugada ${bestUci}` : 'La línea PV1'} mantenía la posición bajo control.`;
    }
    default:
      return meta.descriptionEs;
  }
}

/**
 * Deterministic 3-level CoachingHint generator (Section 3.2, 100% local).
 */
export function buildCoachingHint(
  fen: string,
  level: 1 | 2 | 3,
  pvLines: readonly PvLine[],
): CoachingHint | null {
  const pv1 = pvLines[0];
  if (!pv1 || pv1.movesUci.length === 0) return null;

  const bestUci = pv1.movesUci[0];
  const pos = parseFen(fen);
  const legal = generateLegalMoves(pos);
  const move = legal.find((m) => m.uci === bestUci);
  if (!move) return null;

  const nextPos = applyMoveToPosition(pos, move);
  const nextFen = `${fen}`; // only needed for motif check
  const motifs = detectTacticalMotifs(
    nextFen,
    `${nextPos ? applyMoveUciToFen(fen, bestUci)?.nextFen ?? fen : fen}`,
    move,
    pos.turn,
    false,
    false,
    pv1.score,
    pv1.score,
  );
  const primaryMotif = motifs[0] ?? 'control_center';

  const epBest = pv1.expectedPoints;
  const epSecond = pvLines[1]?.expectedPoints ?? Math.max(0, epBest - 0.05);
  const expectedPointsGain = clamp(Number(Math.max(0, epBest - epSecond).toFixed(3)), 0, 1);

  if (level === 1) {
    const strategicAdvice: Record<TacticalMotif, string> = {
      hanging_piece: 'Observa las piezas rivales sin defensa suficiente antes de definir tu plan.',
      fork: 'Busca una casilla desde la que una sola pieza amenace dos objetivos clave a la vez.',
      pin: 'Una pieza rival está alineada con otra de mayor valor; explota la clavada.',
      skewer: 'Evalúa un jaque o ataque lineal que obligue al rival a exponer la pieza trasera.',
      discovered_attack: 'Apartar una pieza propia puede abrir líneas de ataque ocultas.',
      back_rank: 'Vigila la seguridad de la octava/primera fila; hay un tema táctico sobre el rey.',
      promotion_race: 'Prioriza el avance o bloqueo de los peones pasados hacia la coronación.',
      king_safety: 'Refuerza la protección de tu rey o abre líneas contra el rey enemigo.',
      control_center: 'Mejora la actividad de tus piezas y disputa las casillas centrales.',
      material_sacrifice: 'Existe un recurso dinámico donde la iniciativa compensa el material.',
      missed_tactic: 'Hay un recurso táctico inmediato disponible en el tablero.',
    };

    return {
      hintId: `hint-l1-${Date.now()}`,
      fen,
      level: 1,
      motif: primaryMotif,
      summaryText: `Plan estratégico (${MOTIF_LABEL_ES[primaryMotif]}): ${strategicAdvice[primaryMotif]}`,
      highlightSquares: [],
      recommendedMoveUci: null,
      expectedLineUci: [],
      expectedPointsGain,
    };
  }

  if (level === 2) {
    return {
      hintId: `hint-l2-${Date.now()}`,
      fen,
      level: 2,
      motif: primaryMotif,
      summaryText: `Pista focalizada: activa tu pieza en ${move.from} buscando ${MOTIF_LABEL_ES[primaryMotif].toLowerCase()}.`,
      highlightSquares: [move.from],
      recommendedMoveUci: null,
      expectedLineUci: [],
      expectedPointsGain,
    };
  }

  const line4 = pv1.movesUci.slice(0, 4);
  return {
    hintId: `hint-l3-${Date.now()}`,
    fen,
    level: 3,
    motif: primaryMotif,
    summaryText: `Jugada recomendada: ${move.san} (${bestUci}) · EP estimado ${(epBest * 100).toFixed(1)}% (+${(expectedPointsGain * 100).toFixed(1)}% sobre la segunda opción).`,
    highlightSquares: [move.from, move.to],
    recommendedMoveUci: bestUci,
    expectedLineUci: line4,
    expectedPointsGain,
  };
}

export function buildMoveClassificationRecord(params: {
  ply: number;
  color: Color;
  move: LegalMove;
  fenBefore: string;
  fenAfter: string;
  numLegalMoves: number;
  pvBeforeLines: readonly PvLine[]; // perspective of moving player (turn in fenBefore)
  evalAfterMoverPerspective: EvalScore;
  pvAfterResponseUci: readonly string[];
  hasPrevOpponentMove: boolean;
  opponentJumpForCurrentPlayer: number;
}): MoveClassificationRecord {
  const pv1 = params.pvBeforeLines[0];
  const pv2 = params.pvBeforeLines[1] ?? null;

  const evalBefore = pv1 ? pv1.score : { kind: 'cp' as const, value: 0 };
  const epBefore = pv1 ? pv1.expectedPoints : 0.5;
  const epBest = epBefore;
  const epSecond = pv2 ? pv2.expectedPoints : null;

  const isCheckmate = params.move.san.endsWith('#');
  const evalAfter: EvalScore = isCheckmate
    ? { kind: 'mate', value: 0 }
    : params.evalAfterMoverPerspective;
  const epAfter = isCheckmate ? 1.0 : evalScoreToExpectedPoints(evalAfter);
  const epLoss = clamp(Math.max(0, epBest - epAfter), 0, 1);

  const cpBest = evalScoreToClampedCp(evalBefore);
  const cpAfter = evalScoreToClampedCp(evalAfter);
  const cpLossClamped = clamp(Math.max(0, cpBest - cpAfter), 0, 1000);

  const isMaterialSacrifice = detectMaterialSacrifice(
    params.fenBefore,
    params.fenAfter,
    params.move,
    params.color,
    params.numLegalMoves,
    params.pvAfterResponseUci,
  );

  const isMissedOpportunity = detectMissedOpportunity(
    params.hasPrevOpponentMove,
    params.opponentJumpForCurrentPlayer,
    epLoss,
  );

  const classification = classifyMoveStrict({
    ply: params.ply,
    fenAfter: params.fenAfter,
    moveUci: params.move.uci,
    pv1FirstMoveUci: pv1?.movesUci[0] ?? null,
    numLegalMoves: params.numLegalMoves,
    isCheckmate,
    evalBefore,
    evalAfter,
    epBefore,
    epBest,
    epSecond,
    epAfter,
    isMaterialSacrifice,
    isMissedOpportunity,
  });

  const moveAccuracy = computeMoveAccuracy(epLoss);
  const tacticalMotifs = detectTacticalMotifs(
    params.fenBefore,
    params.fenAfter,
    params.move,
    params.color,
    isMaterialSacrifice,
    isMissedOpportunity,
    evalBefore,
    evalAfter,
  );

  return {
    ply: params.ply,
    color: params.color,
    moveUci: params.move.uci,
    moveSan: params.move.san,
    fenBefore: params.fenBefore,
    fenAfter: params.fenAfter,
    numLegalMoves: params.numLegalMoves,
    epBefore,
    epBest,
    epSecond,
    epAfter,
    epLoss,
    cpLossClamped,
    evalBefore,
    evalAfter,
    isMaterialSacrifice,
    isMissedOpportunity,
    classification,
    moveAccuracy,
    tacticalMotifs,
    pvTopLines: params.pvBeforeLines.slice(0, 3),
  };
}

export { flipEvalScore };
