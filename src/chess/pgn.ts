import {
  INITIAL_FEN,
  applyMoveToPosition,
  generateLegalMoves,
  parseFen,
  validateFen,
} from './rules';
import type { GameState, PgnImportResult } from './types';

export const MAX_PGN_BYTES = 204800; // 200 KB strict limit (Section 5.2 & 6.2)
export const MAX_PGN_PLIES = 1000;
export const MAX_PGN_HEADERS = 40;

const UNSAFE_PATTERNS = [
  /<\s*script\b/i,
  /<\s*iframe\b/i,
  /<\s*object\b/i,
  /<\s*embed\b/i,
  /<\s*svg\b/i,
  /<\s*img\b/i,
  /<\s*\/?[a-z][a-z0-9]*\b[^>]*>/i,
  /javascript\s*:/i,
  /\bon[a-z]+\s*=/i,
];

function findLineCol(text: string, index: number): { line: number; col: number } {
  const before = text.slice(0, Math.max(0, index));
  const lines = before.split('\n');
  return { line: lines.length, col: lines[lines.length - 1].length + 1 };
}

export function importPgnStrict(rawInput: string): PgnImportResult {
  const byteLength = new TextEncoder().encode(rawInput).length;
  if (byteLength === 0 || rawInput.trim().length === 0) {
    return {
      ok: false,
      errorCode: 'EMPTY_INPUT',
      message: 'El texto PGN está vacío. Pega una partida PGN o carga un archivo .pgn.',
      lineNumber: 1,
      columnNumber: 1,
    };
  }

  if (byteLength > MAX_PGN_BYTES) {
    return {
      ok: false,
      errorCode: 'SIZE_LIMIT_EXCEEDED',
      message: `El archivo PGN excede el límite máximo de ${MAX_PGN_BYTES} bytes (${byteLength} bytes recibidos).`,
      lineNumber: 1,
      columnNumber: 1,
    };
  }

  // Reject HTML / XSS / script content immediately (BDD-22 & Section 6.2)
  for (const rx of UNSAFE_PATTERNS) {
    const match = rx.exec(rawInput);
    if (match) {
      const { line, col } = findLineCol(rawInput, match.index);
      return {
        ok: false,
        errorCode: 'UNSAFE_CONTENT_DETECTED',
        message: 'Contenido inseguro o etiquetas HTML/script detectadas en el PGN. Importación rechazada.',
        lineNumber: line,
        columnNumber: col,
      };
    }
  }

  const headers: Record<string, string> = {};
  const lines = rawInput.replace(/\r\n/g, '\n').split('\n');
  let moveTextStartLine = 0;
  let headerCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed === '') {
      if (headerCount > 0) {
        moveTextStartLine = i + 1;
        break;
      }
      continue;
    }
    if (trimmed.startsWith('[')) {
      const hMatch = /^\[([A-Za-z0-9_]+)\s+"([^"]{0,200})"\]$/.exec(trimmed);
      if (!hMatch) {
        return {
          ok: false,
          errorCode: 'MALFORMED_PGN',
          message: `Encabezado PGN mal formado en la línea ${i + 1}.`,
          lineNumber: i + 1,
          columnNumber: 1,
        };
      }
      headerCount++;
      if (headerCount > MAX_PGN_HEADERS) {
        return {
          ok: false,
          errorCode: 'MALFORMED_PGN',
          message: `Se excedió el límite de ${MAX_PGN_HEADERS} encabezados PGN.`,
          lineNumber: i + 1,
          columnNumber: 1,
        };
      }
      headers[hMatch[1]] = hMatch[2];
      moveTextStartLine = i + 1;
    } else {
      moveTextStartLine = i;
      break;
    }
  }

  const initialFen = headers.FEN ? headers.FEN.trim() : INITIAL_FEN;
  const fenCheck = validateFen(initialFen);
  if (!fenCheck.ok) {
    return {
      ok: false,
      errorCode: 'INVALID_FEN',
      message: fenCheck.error ?? 'FEN inicial inválido en el encabezado PGN.',
      lineNumber: 1,
      columnNumber: 1,
    };
  }

  // Strip comments {...}, ;...\n and recursive variations (...) while preserving line numbers roughly
  const moveSection = lines.slice(moveTextStartLine).join('\n');
  let cleaned = '';
  let inBrace = false;
  let parenDepth = 0;
  let inLineComment = false;

  for (let i = 0; i < moveSection.length; i++) {
    const ch = moveSection[i];
    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
        cleaned += '\n';
      }
      continue;
    }
    if (inBrace) {
      if (ch === '}') inBrace = false;
      else if (ch === '\n') cleaned += '\n';
      continue;
    }
    if (ch === ';') {
      inLineComment = true;
      continue;
    }
    if (ch === '{') {
      inBrace = true;
      continue;
    }
    if (ch === '(') {
      parenDepth++;
      continue;
    }
    if (ch === ')') {
      if (parenDepth === 0) {
        const posInfo = findLineCol(moveSection, i);
        return {
          ok: false,
          errorCode: 'MALFORMED_PGN',
          message: 'Paréntesis de cierre inesperado en el PGN.',
          lineNumber: moveTextStartLine + posInfo.line,
          columnNumber: posInfo.col,
        };
      }
      parenDepth--;
      continue;
    }
    if (parenDepth === 0) {
      cleaned += ch;
    } else if (ch === '\n') {
      cleaned += '\n';
    }
  }

  if (inBrace || parenDepth !== 0) {
    return {
      ok: false,
      errorCode: 'MALFORMED_PGN',
      message: 'Comentario o variante sin cerrar en el texto PGN.',
      lineNumber: lines.length,
      columnNumber: 1,
    };
  }

  const tokenRegex = /\S+/g;
  const movesUci: string[] = [];
  const movesSan: string[] = [];
  let pos = parseFen(initialFen);
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(cleaned)) !== null) {
    let tok = match[0];
    // Strip move numbers like "1.", "12...", "1.e4"
    if (/^\d+\.+$/.test(tok)) continue;
    tok = tok.replace(/^\d+\.+/, '');
    if (!tok) continue;
    // Strip NAG annotations like $1, $2
    if (/^\$\d+$/.test(tok)) continue;
    // Result markers terminate move parsing
    if (tok === '1-0' || tok === '0-1' || tok === '1/2-1/2' || tok === '*') {
      break;
    }

    // Strip trailing check/annotation symbols (!, ?, +, #) for matching
    const normalized = tok.replace(/[!?]+$/g, '').replace(/[+#]+$/g, '').replace(/0-0-0/g, 'O-O-O').replace(/0-0/g, 'O-O');

    if (movesUci.length >= MAX_PGN_PLIES) {
      const posInfo = findLineCol(cleaned, match.index);
      return {
        ok: false,
        errorCode: 'MAX_PLY_EXCEEDED',
        message: `La partida supera el límite máximo permitido de ${MAX_PGN_PLIES} medios movimientos.`,
        lineNumber: moveTextStartLine + posInfo.line,
        columnNumber: posInfo.col,
      };
    }

    const legal = generateLegalMoves(pos);
    const found = legal.find(
      (m) => m.san.replace(/[+#]+$/g, '') === normalized || m.uci === normalized.toLowerCase(),
    );
    if (!found) {
      const posInfo = findLineCol(cleaned, match.index);
      return {
        ok: false,
        errorCode: 'ILLEGAL_MOVE_SEQUENCE',
        message: `Jugada ilegal o no reconocida "${tok}" en el medio movimiento ${movesUci.length + 1}.`,
        lineNumber: moveTextStartLine + posInfo.line,
        columnNumber: posInfo.col,
      };
    }

    movesUci.push(found.uci);
    movesSan.push(found.san);
    pos = applyMoveToPosition(pos, found);
  }

  if (movesUci.length === 0 && !headers.FEN) {
    return {
      ok: false,
      errorCode: 'MALFORMED_PGN',
      message: 'No se encontraron jugadas válidas en el texto PGN.',
      lineNumber: moveTextStartLine + 1,
      columnNumber: 1,
    };
  }

  return {
    ok: true,
    headers,
    initialFen,
    movesUci,
    movesSan,
    byteLength,
  };
}

export function exportPgn(
  state: GameState,
  movesSan: readonly string[],
  meta: {
    whiteName: string;
    blackName: string;
    event?: string;
    opening?: string | null;
  },
): string {
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
  let resultStr = '*';
  if (state.outcome) {
    if (state.outcome.kind === 'draw') resultStr = '1/2-1/2';
    else resultStr = state.outcome.winner === 'w' ? '1-0' : '0-1';
  }

  const headerLines = [
    `[Event "${meta.event ?? 'Partida Offline MarChessApp'}"]`,
    `[Site "Dispositivo Local"]`,
    `[Date "${today}"]`,
    `[Round "-"]`,
    `[White "${meta.whiteName}"]`,
    `[Black "${meta.blackName}"]`,
    `[Result "${resultStr}"]`,
  ];

  if (meta.opening) {
    headerLines.push(`[Opening "${meta.opening}"]`);
  }
  if (state.initialFen !== INITIAL_FEN) {
    headerLines.push(`[SetUp "1"]`);
    headerLines.push(`[FEN "${state.initialFen}"]`);
  }

  const tokens: string[] = [];
  for (let i = 0; i < movesSan.length; i++) {
    if (i % 2 === 0) {
      tokens.push(`${Math.floor(i / 2) + 1}.`);
    }
    tokens.push(movesSan[i]);
  }
  tokens.push(resultStr);

  return `${headerLines.join('\n')}\n\n${tokens.join(' ')}\n`;
}
