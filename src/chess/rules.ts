import type {
  CastlingRights,
  Color,
  DrawReason,
  GameOutcome,
  GameState,
  LegalMove,
  PieceOnBoard,
  PieceType,
  PromotionPiece,
  Square,
} from './types';

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const PIECE_VALUES: Readonly<Record<PieceType, number>> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export const ALL_SQUARES: readonly Square[] = RANKS.flatMap((r) =>
  FILES.map((f) => `${f}${r}` as Square),
);

export function squareToIndex(sq: Square): number {
  const file = sq.charCodeAt(0) - 97; // 'a' = 0
  const rank = 8 - parseInt(sq[1], 10); // '8' = 0, '1' = 7
  return rank * 8 + file;
}

export function indexToSquare(idx: number): Square {
  const rank = Math.floor(idx / 8);
  const file = idx % 8;
  return `${FILES[file]}${RANKS[rank]}` as Square;
}

export function oppositeColor(color: Color): Color {
  return color === 'w' ? 'b' : 'w';
}

export interface InternalPosition {
  board: (PieceOnBoard | null)[];
  turn: Color;
  castling: CastlingRights;
  enPassantIndex: number | null;
  halfMoveClock: number;
  fullMoveNumber: number;
}

export interface FenValidationResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly position?: InternalPosition;
}

const PIECE_CHAR_MAP: Readonly<Record<string, PieceOnBoard>> = {
  P: { type: 'p', color: 'w' },
  N: { type: 'n', color: 'w' },
  B: { type: 'b', color: 'w' },
  R: { type: 'r', color: 'w' },
  Q: { type: 'q', color: 'w' },
  K: { type: 'k', color: 'w' },
  p: { type: 'p', color: 'b' },
  n: { type: 'n', color: 'b' },
  b: { type: 'b', color: 'b' },
  r: { type: 'r', color: 'b' },
  q: { type: 'q', color: 'b' },
  k: { type: 'k', color: 'b' },
};

export function validateFen(rawFen: string): FenValidationResult {
  const fen = rawFen.trim();
  if (fen.length < 15 || fen.length > 100) {
    return { ok: false, error: 'La cadena FEN debe tener entre 15 y 100 caracteres.' };
  }
  const parts = fen.split(/\s+/);
  if (parts.length !== 6) {
    return { ok: false, error: 'El FEN debe contener exactamente 6 campos separados por espacios.' };
  }

  const [placement, turnStr, castlingStr, epStr, halfStr, fullStr] = parts;
  const ranks = placement.split('/');
  if (ranks.length !== 8) {
    return { ok: false, error: 'El campo de piezas debe contener exactamente 8 filas.' };
  }

  const board: (PieceOnBoard | null)[] = new Array(64).fill(null);
  let whiteKings = 0;
  let blackKings = 0;

  for (let r = 0; r < 8; r++) {
    let f = 0;
    for (const ch of ranks[r]) {
      if (ch >= '1' && ch <= '8') {
        f += parseInt(ch, 10);
      } else {
        const piece = PIECE_CHAR_MAP[ch];
        if (!piece) {
          return { ok: false, error: `Carácter de pieza no válido "${ch}" en la fila ${8 - r}.` };
        }
        if (piece.type === 'p' && (r === 0 || r === 7)) {
          return { ok: false, error: 'No puede haber peones en las filas 1 u 8.' };
        }
        if (piece.type === 'k') {
          if (piece.color === 'w') whiteKings++;
          else blackKings++;
        }
        if (f >= 8) {
          return { ok: false, error: `La fila ${8 - r} excede las 8 columnas.` };
        }
        board[r * 8 + f] = piece;
        f++;
      }
    }
    if (f !== 8) {
      return { ok: false, error: `La fila ${8 - r} no suma exactamente 8 casillas.` };
    }
  }

  if (whiteKings !== 1 || blackKings !== 1) {
    return {
      ok: false,
      error: 'La posición FEN debe contener exactamente un rey blanco y un rey negro.',
    };
  }

  if (turnStr !== 'w' && turnStr !== 'b') {
    return { ok: false, error: 'El turno debe ser "w" (Blancas) o "b" (Negras).' };
  }

  if (castlingStr !== '-' && !/^[KQkq]{1,4}$/.test(castlingStr)) {
    return { ok: false, error: 'Derechos de enroque no válidos en FEN.' };
  }
  if (new Set(castlingStr.split('')).size !== castlingStr.length) {
    return { ok: false, error: 'Derechos de enroque duplicados en FEN.' };
  }

  const castling: CastlingRights = {
    whiteKingSide: castlingStr.includes('K'),
    whiteQueenSide: castlingStr.includes('Q'),
    blackKingSide: castlingStr.includes('k'),
    blackQueenSide: castlingStr.includes('q'),
  };

  let enPassantIndex: number | null = null;
  if (epStr !== '-') {
    if (!/^[a-h][36]$/.test(epStr)) {
      return { ok: false, error: 'Casilla de captura al paso no válida en FEN.' };
    }
    if ((turnStr === 'w' && epStr[1] !== '6') || (turnStr === 'b' && epStr[1] !== '3')) {
      return { ok: false, error: 'La fila de captura al paso no coincide con el turno activo.' };
    }
    enPassantIndex = squareToIndex(epStr as Square);
  }

  if (!/^\d+$/.test(halfStr) || !/^\d+$/.test(fullStr)) {
    return { ok: false, error: 'Los contadores de jugadas del FEN deben ser enteros no negativos.' };
  }
  const halfMoveClock = parseInt(halfStr, 10);
  const fullMoveNumber = parseInt(fullStr, 10);
  if (halfMoveClock < 0 || halfMoveClock > 150 || fullMoveNumber < 1 || fullMoveNumber > 500) {
    return { ok: false, error: 'Contadores de jugadas fuera de rango permitido.' };
  }

  const position: InternalPosition = {
    board,
    turn: turnStr,
    castling,
    enPassantIndex,
    halfMoveClock,
    fullMoveNumber,
  };

  // Ensure the side NOT to move is not currently in check
  const opponentKingIdx = findKingIndex(position, oppositeColor(turnStr));
  if (opponentKingIdx !== -1 && isIndexAttacked(position, opponentKingIdx, turnStr)) {
    return {
      ok: false,
      error: 'Posición ilegal: el rey del bando sin turno ya se encuentra en jaque.',
    };
  }

  return { ok: true, position };
}

export function parseFen(fen: string): InternalPosition {
  const res = validateFen(fen);
  if (!res.ok || !res.position) {
    throw new Error(res.error ?? 'FEN inválido');
  }
  return res.position;
}

export function serializeFen(pos: InternalPosition): string {
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let row = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = pos.board[r * 8 + f];
      if (!p) {
        empty++;
      } else {
        if (empty > 0) {
          row += String(empty);
          empty = 0;
        }
        row += p.color === 'w' ? p.type.toUpperCase() : p.type;
      }
    }
    if (empty > 0) row += String(empty);
    rows.push(row);
  }

  let castlingStr = '';
  if (pos.castling.whiteKingSide) castlingStr += 'K';
  if (pos.castling.whiteQueenSide) castlingStr += 'Q';
  if (pos.castling.blackKingSide) castlingStr += 'k';
  if (pos.castling.blackQueenSide) castlingStr += 'q';
  if (!castlingStr) castlingStr = '-';

  const epStr = pos.enPassantIndex !== null ? indexToSquare(pos.enPassantIndex) : '-';

  return `${rows.join('/')} ${pos.turn} ${castlingStr} ${epStr} ${pos.halfMoveClock} ${pos.fullMoveNumber}`;
}

export function getPositionKey(pos: InternalPosition): string {
  const full = serializeFen(pos);
  const parts = full.split(' ');
  return `${parts[0]} ${parts[1]} ${parts[2]} ${parts[3]}`;
}

export function getPositionKeyFromFen(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  return `${parts[0]} ${parts[1]} ${parts[2]} ${parts[3]}`;
}

export function findKingIndex(pos: InternalPosition, color: Color): number {
  for (let i = 0; i < 64; i++) {
    const p = pos.board[i];
    if (p && p.type === 'k' && p.color === color) return i;
  }
  return -1;
}

const KNIGHT_OFFSETS: readonly [number, number][] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

const KING_OFFSETS: readonly [number, number][] = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

const BISHOP_DIRS: readonly [number, number][] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

const ROOK_DIRS: readonly [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export function isIndexAttacked(pos: InternalPosition, sqIdx: number, byColor: Color): boolean {
  const r = Math.floor(sqIdx / 8);
  const f = sqIdx % 8;

  // Pawn attacks
  const pawnFromRank = byColor === 'w' ? r + 1 : r - 1;
  if (pawnFromRank >= 0 && pawnFromRank < 8) {
    for (const df of [-1, 1]) {
      const pf = f + df;
      if (pf >= 0 && pf < 8) {
        const p = pos.board[pawnFromRank * 8 + pf];
        if (p && p.color === byColor && p.type === 'p') return true;
      }
    }
  }

  // Knight attacks
  for (const [dr, df] of KNIGHT_OFFSETS) {
    const nr = r + dr;
    const nf = f + df;
    if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const p = pos.board[nr * 8 + nf];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // King attacks
  for (const [dr, df] of KING_OFFSETS) {
    const nr = r + dr;
    const nf = f + df;
    if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const p = pos.board[nr * 8 + nf];
      if (p && p.color === byColor && p.type === 'k') return true;
    }
  }

  // Diagonal sliding (Bishop / Queen)
  for (const [dr, df] of BISHOP_DIRS) {
    let nr = r + dr;
    let nf = f + df;
    while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const p = pos.board[nr * 8 + nf];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nf += df;
    }
  }

  // Orthogonal sliding (Rook / Queen)
  for (const [dr, df] of ROOK_DIRS) {
    let nr = r + dr;
    let nf = f + df;
    while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
      const p = pos.board[nr * 8 + nf];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nf += df;
    }
  }

  return false;
}

export function isInCheck(pos: InternalPosition, color: Color = pos.turn): boolean {
  const kIdx = findKingIndex(pos, color);
  if (kIdx === -1) return false;
  return isIndexAttacked(pos, kIdx, oppositeColor(color));
}

interface RawMove {
  from: number;
  to: number;
  piece: PieceType;
  capturedPiece: PieceType | null;
  promotion: PromotionPiece | null;
  isEnPassant: boolean;
  isCastleK: boolean;
  isCastleQ: boolean;
}

function generatePseudoMoves(pos: InternalPosition): RawMove[] {
  const moves: RawMove[] = [];
  const us = pos.turn;
  const them = oppositeColor(us);

  for (let idx = 0; idx < 64; idx++) {
    const p = pos.board[idx];
    if (!p || p.color !== us) continue;
    const r = Math.floor(idx / 8);
    const f = idx % 8;

    if (p.type === 'p') {
      const dir = us === 'w' ? -1 : 1;
      const startRank = us === 'w' ? 6 : 1;
      const promoRank = us === 'w' ? 0 : 7;
      const nextR = r + dir;

      if (nextR >= 0 && nextR < 8) {
        const oneStep = nextR * 8 + f;
        if (!pos.board[oneStep]) {
          if (nextR === promoRank) {
            for (const promo of ['q', 'r', 'b', 'n'] as const) {
              moves.push({
                from: idx,
                to: oneStep,
                piece: 'p',
                capturedPiece: null,
                promotion: promo,
                isEnPassant: false,
                isCastleK: false,
                isCastleQ: false,
              });
            }
          } else {
            moves.push({
              from: idx,
              to: oneStep,
              piece: 'p',
              capturedPiece: null,
              promotion: null,
              isEnPassant: false,
              isCastleK: false,
              isCastleQ: false,
            });
            if (r === startRank) {
              const twoStep = (r + dir * 2) * 8 + f;
              if (!pos.board[twoStep]) {
                moves.push({
                  from: idx,
                  to: twoStep,
                  piece: 'p',
                  capturedPiece: null,
                  promotion: null,
                  isEnPassant: false,
                  isCastleK: false,
                  isCastleQ: false,
                });
              }
            }
          }
        }

        // Captures & En Passant
        for (const df of [-1, 1]) {
          const cf = f + df;
          if (cf < 0 || cf >= 8) continue;
          const capIdx = nextR * 8 + cf;
          const target = pos.board[capIdx];
          if (target && target.color === them) {
            if (nextR === promoRank) {
              for (const promo of ['q', 'r', 'b', 'n'] as const) {
                moves.push({
                  from: idx,
                  to: capIdx,
                  piece: 'p',
                  capturedPiece: target.type,
                  promotion: promo,
                  isEnPassant: false,
                  isCastleK: false,
                  isCastleQ: false,
                });
              }
            } else {
              moves.push({
                from: idx,
                to: capIdx,
                piece: 'p',
                capturedPiece: target.type,
                promotion: null,
                isEnPassant: false,
                isCastleK: false,
                isCastleQ: false,
              });
            }
          } else if (pos.enPassantIndex === capIdx) {
            moves.push({
              from: idx,
              to: capIdx,
              piece: 'p',
              capturedPiece: 'p',
              promotion: null,
              isEnPassant: true,
              isCastleK: false,
              isCastleQ: false,
            });
          }
        }
      }
    } else if (p.type === 'n') {
      for (const [dr, df] of KNIGHT_OFFSETS) {
        const nr = r + dr;
        const nf = f + df;
        if (nr < 0 || nr >= 8 || nf < 0 || nf >= 8) continue;
        const to = nr * 8 + nf;
        const target = pos.board[to];
        if (!target || target.color === them) {
          moves.push({
            from: idx,
            to,
            piece: 'n',
            capturedPiece: target ? target.type : null,
            promotion: null,
            isEnPassant: false,
            isCastleK: false,
            isCastleQ: false,
          });
        }
      }
    } else if (p.type === 'b' || p.type === 'r' || p.type === 'q') {
      const dirs =
        p.type === 'b' ? BISHOP_DIRS : p.type === 'r' ? ROOK_DIRS : [...BISHOP_DIRS, ...ROOK_DIRS];
      for (const [dr, df] of dirs) {
        let nr = r + dr;
        let nf = f + df;
        while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
          const to = nr * 8 + nf;
          const target = pos.board[to];
          if (!target) {
            moves.push({
              from: idx,
              to,
              piece: p.type,
              capturedPiece: null,
              promotion: null,
              isEnPassant: false,
              isCastleK: false,
              isCastleQ: false,
            });
          } else {
            if (target.color === them) {
              moves.push({
                from: idx,
                to,
                piece: p.type,
                capturedPiece: target.type,
                promotion: null,
                isEnPassant: false,
                isCastleK: false,
                isCastleQ: false,
              });
            }
            break;
          }
          nr += dr;
          nf += df;
        }
      }
    } else if (p.type === 'k') {
      for (const [dr, df] of KING_OFFSETS) {
        const nr = r + dr;
        const nf = f + df;
        if (nr < 0 || nr >= 8 || nf < 0 || nf >= 8) continue;
        const to = nr * 8 + nf;
        const target = pos.board[to];
        if (!target || target.color === them) {
          moves.push({
            from: idx,
            to,
            piece: 'k',
            capturedPiece: target ? target.type : null,
            promotion: null,
            isEnPassant: false,
            isCastleK: false,
            isCastleQ: false,
          });
        }
      }

      // Castling
      if (us === 'w' && idx === 60) {
        if (
          pos.castling.whiteKingSide &&
          !pos.board[61] &&
          !pos.board[62] &&
          pos.board[63]?.type === 'r' &&
          pos.board[63]?.color === 'w' &&
          !isIndexAttacked(pos, 60, 'b') &&
          !isIndexAttacked(pos, 61, 'b') &&
          !isIndexAttacked(pos, 62, 'b')
        ) {
          moves.push({
            from: 60,
            to: 62,
            piece: 'k',
            capturedPiece: null,
            promotion: null,
            isEnPassant: false,
            isCastleK: true,
            isCastleQ: false,
          });
        }
        if (
          pos.castling.whiteQueenSide &&
          !pos.board[59] &&
          !pos.board[58] &&
          !pos.board[57] &&
          pos.board[56]?.type === 'r' &&
          pos.board[56]?.color === 'w' &&
          !isIndexAttacked(pos, 60, 'b') &&
          !isIndexAttacked(pos, 59, 'b') &&
          !isIndexAttacked(pos, 58, 'b')
        ) {
          moves.push({
            from: 60,
            to: 58,
            piece: 'k',
            capturedPiece: null,
            promotion: null,
            isEnPassant: false,
            isCastleK: false,
            isCastleQ: true,
          });
        }
      } else if (us === 'b' && idx === 4) {
        if (
          pos.castling.blackKingSide &&
          !pos.board[5] &&
          !pos.board[6] &&
          pos.board[7]?.type === 'r' &&
          pos.board[7]?.color === 'b' &&
          !isIndexAttacked(pos, 4, 'w') &&
          !isIndexAttacked(pos, 5, 'w') &&
          !isIndexAttacked(pos, 6, 'w')
        ) {
          moves.push({
            from: 4,
            to: 6,
            piece: 'k',
            capturedPiece: null,
            promotion: null,
            isEnPassant: false,
            isCastleK: true,
            isCastleQ: false,
          });
        }
        if (
          pos.castling.blackQueenSide &&
          !pos.board[3] &&
          !pos.board[2] &&
          !pos.board[1] &&
          pos.board[0]?.type === 'r' &&
          pos.board[0]?.color === 'b' &&
          !isIndexAttacked(pos, 4, 'w') &&
          !isIndexAttacked(pos, 3, 'w') &&
          !isIndexAttacked(pos, 2, 'w')
        ) {
          moves.push({
            from: 4,
            to: 2,
            piece: 'k',
            capturedPiece: null,
            promotion: null,
            isEnPassant: false,
            isCastleK: false,
            isCastleQ: true,
          });
        }
      }
    }
  }

  return moves;
}

export function applyRawMove(pos: InternalPosition, m: RawMove): InternalPosition {
  const board = pos.board.slice();
  const us = pos.turn;

  board[m.from] = null;
  if (m.isEnPassant) {
    const capSq = us === 'w' ? m.to + 8 : m.to - 8;
    board[capSq] = null;
  }

  board[m.to] = { type: m.promotion ?? m.piece, color: us };

  if (m.isCastleK) {
    if (us === 'w') {
      board[61] = board[63];
      board[63] = null;
    } else {
      board[5] = board[7];
      board[7] = null;
    }
  } else if (m.isCastleQ) {
    if (us === 'w') {
      board[59] = board[56];
      board[56] = null;
    } else {
      board[3] = board[0];
      board[0] = null;
    }
  }

  let { whiteKingSide, whiteQueenSide, blackKingSide, blackQueenSide } = pos.castling;
  if (m.from === 60 || m.to === 60) {
    whiteKingSide = false;
    whiteQueenSide = false;
  }
  if (m.from === 4 || m.to === 4) {
    blackKingSide = false;
    blackQueenSide = false;
  }
  if (m.from === 63 || m.to === 63) whiteKingSide = false;
  if (m.from === 56 || m.to === 56) whiteQueenSide = false;
  if (m.from === 7 || m.to === 7) blackKingSide = false;
  if (m.from === 0 || m.to === 0) blackQueenSide = false;

  let enPassantIndex: number | null = null;
  if (m.piece === 'p' && Math.abs(m.to - m.from) === 16) {
    enPassantIndex = (m.from + m.to) / 2;
  }

  const halfMoveClock = m.piece === 'p' || m.capturedPiece !== null ? 0 : pos.halfMoveClock + 1;
  const fullMoveNumber = us === 'b' ? pos.fullMoveNumber + 1 : pos.fullMoveNumber;

  return {
    board,
    turn: oppositeColor(us),
    castling: { whiteKingSide, whiteQueenSide, blackKingSide, blackQueenSide },
    enPassantIndex,
    halfMoveClock,
    fullMoveNumber,
  };
}

export function generateLegalRawMoves(pos: InternalPosition): RawMove[] {
  const pseudo = generatePseudoMoves(pos);
  const legal: RawMove[] = [];
  for (const m of pseudo) {
    const next = applyRawMove(pos, m);
    if (!isInCheck(next, pos.turn)) {
      legal.push(m);
    }
  }
  return legal;
}

export function generateLegalMoves(pos: InternalPosition): LegalMove[] {
  const rawLegal = generateLegalRawMoves(pos);
  const result: LegalMove[] = [];

  for (const m of rawLegal) {
    const fromSq = indexToSquare(m.from);
    const toSq = indexToSquare(m.to);
    const uci = `${fromSq}${toSq}${m.promotion ?? ''}`;
    const flags: ('normal' | 'capture' | 'en_passant' | 'castle_k' | 'castle_q' | 'promotion')[] = [];

    if (m.isCastleK) flags.push('castle_k');
    else if (m.isCastleQ) flags.push('castle_q');
    else {
      if (m.isEnPassant) {
        flags.push('capture', 'en_passant');
      } else if (m.capturedPiece !== null) {
        flags.push('capture');
      } else if (!m.promotion) {
        flags.push('normal');
      }
      if (m.promotion) {
        flags.push('promotion');
      }
    }

    // Build SAN
    let san = '';
    if (m.isCastleK) {
      san = 'O-O';
    } else if (m.isCastleQ) {
      san = 'O-O-O';
    } else {
      if (m.piece === 'p') {
        if (m.capturedPiece !== null) {
          san += `${fromSq[0]}x`;
        }
        san += toSq;
        if (m.promotion) {
          san += `=${m.promotion.toUpperCase()}`;
        }
      } else {
        san += m.piece.toUpperCase();
        // Disambiguation
        const ambiguous = rawLegal.filter(
          (other) => other !== m && other.piece === m.piece && other.to === m.to,
        );
        if (ambiguous.length > 0) {
          const sameFile = ambiguous.some((other) => other.from % 8 === m.from % 8);
          const sameRank = ambiguous.some(
            (other) => Math.floor(other.from / 8) === Math.floor(m.from / 8),
          );
          if (!sameFile) {
            san += fromSq[0];
          } else if (!sameRank) {
            san += fromSq[1];
          } else {
            san += fromSq;
          }
        }
        if (m.capturedPiece !== null) {
          san += 'x';
        }
        san += toSq;
      }
    }

    const nextPos = applyRawMove(pos, m);
    if (isInCheck(nextPos, nextPos.turn)) {
      const nextLegalCount = generateLegalRawMoves(nextPos).length;
      san += nextLegalCount === 0 ? '#' : '+';
    }

    result.push({
      from: fromSq,
      to: toSq,
      uci,
      san,
      piece: m.piece,
      capturedPiece: m.capturedPiece,
      promotion: m.promotion,
      flags,
    });
  }

  return result;
}

export function isInsufficientMaterial(pos: InternalPosition): boolean {
  const pieces: { piece: PieceOnBoard; idx: number }[] = [];
  for (let i = 0; i < 64; i++) {
    const p = pos.board[i];
    if (p && p.type !== 'k') {
      pieces.push({ piece: p, idx: i });
    }
  }
  if (pieces.length === 0) return true; // K vs K
  if (pieces.length === 1) {
    const t = pieces[0].piece.type;
    return t === 'n' || t === 'b'; // K+N vs K or K+B vs K
  }
  if (pieces.length === 2) {
    const [a, b] = pieces;
    // K+B vs K+B on same color squares
    if (a.piece.type === 'b' && b.piece.type === 'b' && a.piece.color !== b.piece.color) {
      const colorA = (Math.floor(a.idx / 8) + (a.idx % 8)) % 2;
      const colorB = (Math.floor(b.idx / 8) + (b.idx % 8)) % 2;
      return colorA === colorB;
    }
  }
  return false;
}

export function createInitialGameState(
  id: string,
  initialFen: string = INITIAL_FEN,
): GameState {
  const pos = parseFen(initialFen);
  const legalMoves = generateLegalMoves(pos);
  const inCheck = isInCheck(pos, pos.turn);
  const key = getPositionKey(pos);
  const positionHashCounts: Record<string, number> = { [key]: 1 };

  let status: GameState['status'] = 'active';
  let outcome: GameOutcome | null = null;
  const drawClaimAvailable: DrawReason[] = [];

  if (legalMoves.length === 0) {
    status = 'ended';
    outcome = inCheck
      ? { kind: 'checkmate', winner: oppositeColor(pos.turn) }
      : { kind: 'draw', reason: 'stalemate' };
  } else if (isInsufficientMaterial(pos)) {
    status = 'ended';
    outcome = { kind: 'draw', reason: 'insufficient_material' };
  } else if (pos.halfMoveClock >= 100) {
    drawClaimAvailable.push('fifty_move_rule');
  }

  return {
    id,
    fen: serializeFen(pos),
    initialFen: serializeFen(pos),
    turn: pos.turn,
    ply: 0,
    halfMoveClock: pos.halfMoveClock,
    fullMoveNumber: pos.fullMoveNumber,
    castling: pos.castling,
    enPassantTarget: pos.enPassantIndex !== null ? indexToSquare(pos.enPassantIndex) : null,
    inCheck,
    status,
    outcome,
    drawClaimAvailable,
    moveHistoryUci: [],
    legalMoves,
    positionHashCounts,
  };
}

export type MoveAttemptResult =
  | { readonly ok: true; readonly move: LegalMove; readonly nextState: GameState }
  | {
      readonly ok: false;
      readonly reason: 'GAME_ENDED' | 'CASTLE_THROUGH_CHECK' | 'PROMOTION_REQUIRED' | 'ILLEGAL_MOVE';
      readonly message: string;
    };

export function applyMoveToPosition(pos: InternalPosition, move: LegalMove): InternalPosition {
  const raw: RawMove = {
    from: squareToIndex(move.from),
    to: squareToIndex(move.to),
    piece: move.piece,
    capturedPiece: move.capturedPiece,
    promotion: move.promotion,
    isEnPassant: move.flags.includes('en_passant'),
    isCastleK: move.flags.includes('castle_k'),
    isCastleQ: move.flags.includes('castle_q'),
  };
  return applyRawMove(pos, raw);
}

export function applyMoveUciToFen(fen: string, uci: string): { nextFen: string; move: LegalMove } | null {
  const pos = parseFen(fen);
  const legal = generateLegalMoves(pos);
  const found = legal.find((m) => m.uci === uci);
  if (!found) return null;
  const next = applyMoveToPosition(pos, found);
  return { nextFen: serializeFen(next), move: found };
}

export function applyLegalMoveToState(state: GameState, move: LegalMove): GameState {
  const pos = parseFen(state.fen);
  const nextPos = applyMoveToPosition(pos, move);
  const nextFen = serializeFen(nextPos);
  const nextLegal = generateLegalMoves(nextPos);
  const nextInCheck = isInCheck(nextPos, nextPos.turn);
  const key = getPositionKey(nextPos);

  const positionHashCounts: Record<string, number> = { ...state.positionHashCounts };
  positionHashCounts[key] = (positionHashCounts[key] ?? 0) + 1;

  let status: GameState['status'] = 'active';
  let outcome: GameOutcome | null = null;
  const drawClaimAvailable: DrawReason[] = [];

  if (nextLegal.length === 0) {
    status = 'ended';
    outcome = nextInCheck
      ? { kind: 'checkmate', winner: oppositeColor(nextPos.turn) }
      : { kind: 'draw', reason: 'stalemate' };
  } else if (isInsufficientMaterial(nextPos)) {
    status = 'ended';
    outcome = { kind: 'draw', reason: 'insufficient_material' };
  } else {
    if (positionHashCounts[key] >= 3) {
      drawClaimAvailable.push('threefold_repetition');
    }
    if (nextPos.halfMoveClock >= 100) {
      drawClaimAvailable.push('fifty_move_rule');
    }
  }

  return {
    ...state,
    fen: nextFen,
    turn: nextPos.turn,
    ply: state.ply + 1,
    halfMoveClock: nextPos.halfMoveClock,
    fullMoveNumber: nextPos.fullMoveNumber,
    castling: nextPos.castling,
    enPassantTarget: nextPos.enPassantIndex !== null ? indexToSquare(nextPos.enPassantIndex) : null,
    inCheck: nextInCheck,
    status,
    outcome,
    drawClaimAvailable,
    moveHistoryUci: [...state.moveHistoryUci, move.uci],
    legalMoves: nextLegal,
    positionHashCounts,
  };
}

export function attemptMoveOnState(
  state: GameState,
  from: Square,
  to: Square,
  promotion?: PromotionPiece,
): MoveAttemptResult {
  if (state.status === 'ended') {
    return {
      ok: false,
      reason: 'GAME_ENDED',
      message: 'La partida ya ha finalizado.',
    };
  }

  const matching = state.legalMoves.filter((m) => m.from === from && m.to === to);
  if (matching.length === 0) {
    // Check specifically for BDD-01 CASTLE_THROUGH_CHECK
    const pos = parseFen(state.fen);
    const fromIdx = squareToIndex(from);
    const toIdx = squareToIndex(to);
    const movingPiece = pos.board[fromIdx];
    if (movingPiece?.type === 'k' && Math.abs(toIdx - fromIdx) === 2) {
      const isWhiteK = movingPiece.color === 'w' && from === 'e1' && to === 'g1' && state.castling.whiteKingSide;
      const isWhiteQ = movingPiece.color === 'w' && from === 'e1' && to === 'c1' && state.castling.whiteQueenSide;
      const isBlackK = movingPiece.color === 'b' && from === 'e8' && to === 'g8' && state.castling.blackKingSide;
      const isBlackQ = movingPiece.color === 'b' && from === 'e8' && to === 'c8' && state.castling.blackQueenSide;
      if (isWhiteK || isWhiteQ || isBlackK || isBlackQ) {
        return {
          ok: false,
          reason: 'CASTLE_THROUGH_CHECK',
          message: 'Enroque ilegal: el rey no puede pasar por una casilla atacada ni estar en jaque.',
        };
      }
    }
    return {
      ok: false,
      reason: 'ILLEGAL_MOVE',
      message: 'Movimiento ilegal según las reglas de ajedrez.',
    };
  }

  if (matching.length > 1) {
    if (!promotion) {
      return {
        ok: false,
        reason: 'PROMOTION_REQUIRED',
        message: 'Selecciona la pieza de coronación.',
      };
    }
    const chosen = matching.find((m) => m.promotion === promotion);
    if (!chosen) {
      return {
        ok: false,
        reason: 'ILLEGAL_MOVE',
        message: 'Pieza de coronación no válida.',
      };
    }
    return { ok: true, move: chosen, nextState: applyLegalMoveToState(state, chosen) };
  }

  const move = matching[0];
  return { ok: true, move, nextState: applyLegalMoveToState(state, move) };
}

export function endGameByResignation(state: GameState, resigningColor: Color): GameState {
  if (state.status === 'ended') return state;
  return {
    ...state,
    status: 'ended',
    outcome: { kind: 'resignation', winner: oppositeColor(resigningColor) },
  };
}

export function endGameByDraw(state: GameState, reason: DrawReason): GameState {
  if (state.status === 'ended') return state;
  return {
    ...state,
    status: 'ended',
    outcome: { kind: 'draw', reason },
  };
}

/**
 * Standard perft verification function (NFR-01).
 */
export function perft(fen: string, depth: number): number {
  const pos = parseFen(fen);
  const walk = (p: InternalPosition, d: number): number => {
    if (d === 0) return 1;
    const moves = generateLegalRawMoves(p);
    if (d === 1) return moves.length;
    let nodes = 0;
    for (const m of moves) {
      nodes += walk(applyRawMove(p, m), d - 1);
    }
    return nodes;
  };
  return walk(pos, depth);
}

/**
 * Material sum for a color (excluding king).
 */
export function materialForColor(pos: InternalPosition, color: Color): number {
  let total = 0;
  for (let i = 0; i < 64; i++) {
    const p = pos.board[i];
    if (p && p.color === color) {
      total += PIECE_VALUES[p.type];
    }
  }
  return total;
}

export function materialBalance(pos: InternalPosition, perspective: Color): number {
  return materialForColor(pos, perspective) - materialForColor(pos, oppositeColor(perspective));
}

/**
 * Static Exchange Evaluation (SEE) on a target square from the perspective
 * of the piece currently occupying that square (returns <= -2 if losing material).
 */
export function staticExchangeEval(pos: InternalPosition, targetSquare: Square): number {
  const targetIdx = squareToIndex(targetSquare);
  const occupant = pos.board[targetIdx];
  if (!occupant || occupant.type === 'k') return 0;

  const owner = occupant.color;
  const enemy = oppositeColor(owner);

  const findLeastValuableAttacker = (
    p: InternalPosition,
    sq: number,
    side: Color,
  ): { idx: number; value: number } | null => {
    const pseudo = generateLegalRawMoves({ ...p, turn: side });
    let best: { idx: number; value: number } | null = null;
    for (const m of pseudo) {
      if (m.to === sq) {
        const val = m.piece === 'k' ? 100 : PIECE_VALUES[m.piece];
        if (!best || val < best.value) {
          best = { idx: m.from, value: val };
        }
      }
    }
    return best;
  };

  // Check if enemy can capture the occupant immediately
  const firstAttacker = findLeastValuableAttacker(pos, targetIdx, enemy);
  if (!firstAttacker) return 0;

  const gains: number[] = [];
  let simBoard = pos.board.slice();
  let side: Color = enemy;
  let pieceValueOnSquare = PIECE_VALUES[occupant.type];
  let depth = 0;

  while (depth < 8) {
    const simPos: InternalPosition = { ...pos, board: simBoard, turn: side };
    const attacker = findLeastValuableAttacker(simPos, targetIdx, side);
    if (!attacker) break;

    gains.push(pieceValueOnSquare);
    const attackerPiece = simBoard[attacker.idx];
    if (!attackerPiece) break;
    simBoard = simBoard.slice();
    simBoard[attacker.idx] = null;
    simBoard[targetIdx] = attackerPiece;
    pieceValueOnSquare = attackerPiece.type === 'k' ? 100 : PIECE_VALUES[attackerPiece.type];
    side = oppositeColor(side);
    depth++;
  }

  if (gains.length === 0) return 0;

  // Negamax back through exchange sequence (from enemy's point of view capturing first)
  const score = gains.slice();
  for (let i = score.length - 2; i >= 0; i--) {
    score[i] = Math.max(0, score[i] - score[i + 1]);
  }
  // Return negative from owner's perspective if enemy wins material
  return -score[0];
}

const PIECE_NAME_ES: Readonly<Record<PieceType, string>> = {
  p: 'Peón',
  n: 'Caballo',
  b: 'Alfil',
  r: 'Torre',
  q: 'Dama',
  k: 'Rey',
};

export function getMoveSpeechSpanish(move: LegalMove, moverColor: Color): string {
  const side = moverColor === 'w' ? 'Blancas' : 'Negras';
  if (move.flags.includes('castle_k')) {
    return `${side} enrocan en corto`;
  }
  if (move.flags.includes('castle_q')) {
    return `${side} enrocan en largo`;
  }
  const pieceName = PIECE_NAME_ES[move.piece];
  const captureText = move.capturedPiece ? ' captura en ' : ' ';
  const promoText = move.promotion ? `, coronando a ${PIECE_NAME_ES[move.promotion]}` : '';
  const suffix = move.san.endsWith('#')
    ? ', jaque mate'
    : move.san.endsWith('+')
      ? ', jaque'
      : '';
  return `${side} juegan ${pieceName}${captureText}${move.to}${promoText}${suffix}`;
}

export function getCapturedMaterialDiff(fen: string): {
  whiteCaptured: PieceType[];
  blackCaptured: PieceType[];
  whiteAdvantage: number;
} {
  const pos = parseFen(fen);
  const startCounts: Record<PieceType, number> = { q: 1, r: 2, b: 2, n: 2, p: 8, k: 1 };
  const wCounts: Record<PieceType, number> = { q: 0, r: 0, b: 0, n: 0, p: 0, k: 0 };
  const bCounts: Record<PieceType, number> = { q: 0, r: 0, b: 0, n: 0, p: 0, k: 0 };

  for (const p of pos.board) {
    if (!p) continue;
    if (p.color === 'w') wCounts[p.type]++;
    else bCounts[p.type]++;
  }

  const order: PieceType[] = ['q', 'r', 'b', 'n', 'p'];
  const whiteCaptured: PieceType[] = [];
  const blackCaptured: PieceType[] = [];

  for (const t of order) {
    const missingBlack = Math.max(0, startCounts[t] - bCounts[t]);
    const missingWhite = Math.max(0, startCounts[t] - wCounts[t]);
    for (let i = 0; i < missingBlack; i++) whiteCaptured.push(t);
    for (let i = 0; i < missingWhite; i++) blackCaptured.push(t);
  }

  return {
    whiteCaptured,
    blackCaptured,
    whiteAdvantage: materialBalance(pos, 'w'),
  };
}
