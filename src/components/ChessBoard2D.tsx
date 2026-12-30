import React, { useMemo, useRef, useState } from 'react';
import { indexToSquare, parseFen, squareToIndex } from '../chess/rules';
import type {
  BoardArrow,
  ClassificationCode,
  Color,
  LegalMove,
  Square,
} from '../chess/types';
import { ChessPieceSvg } from './ChessPieceSvg';
import { ClassificationIcon } from './ClassificationIcons';

interface ChessBoard2DProps {
  readonly fen: string;
  readonly orientation: Color;
  readonly legalMoves: readonly LegalMove[];
  readonly selectedSquare: Square | null;
  readonly lastMove: { readonly from: Square; readonly to: Square } | null;
  readonly inCheckSquare: Square | null;
  readonly highlightSquares: readonly Square[];
  readonly arrows: readonly BoardArrow[];
  readonly lastMoveClassification: ClassificationCode | null;
  readonly interactive: boolean;
  readonly highContrast: boolean;
  readonly reducedMotion: boolean;
  readonly onSelectSquare: (sq: Square) => void;
  readonly onAttemptMove: (from: Square, to: Square) => void;
}

const PIECE_NAME_ES: Record<string, string> = {
  p: 'Peón',
  n: 'Caballo',
  b: 'Alfil',
  r: 'Torre',
  q: 'Dama',
  k: 'Rey',
};

function squareToGridCoords(sq: Square, orientation: Color): { col: number; row: number } {
  const idx = squareToIndex(sq);
  const rank = Math.floor(idx / 8);
  const file = idx % 8;
  if (orientation === 'w') {
    return { col: file, row: rank };
  }
  return { col: 7 - file, row: 7 - rank };
}

export function ChessBoard2D({
  fen,
  orientation,
  legalMoves,
  selectedSquare,
  lastMove,
  inCheckSquare,
  highlightSquares,
  arrows,
  lastMoveClassification,
  interactive,
  highContrast,
  reducedMotion,
  onSelectSquare,
  onAttemptMove,
}: ChessBoard2DProps) {
  const pos = useMemo(() => parseFen(fen), [fen]);
  const [focusedSquare, setFocusedSquare] = useState<Square>('e2');
  const [dragFrom, setDragFrom] = useState<Square | null>(null);
  const buttonRefs = useRef<Partial<Record<Square, HTMLButtonElement | null>>>({});

  const legalTargets = useMemo(() => {
    if (!selectedSquare) return new Map<Square, LegalMove>();
    const map = new Map<Square, LegalMove>();
    for (const m of legalMoves) {
      if (m.from === selectedSquare && !map.has(m.to)) {
        map.set(m.to, m);
      }
    }
    return map;
  }, [legalMoves, selectedSquare]);

  const highlightSet = useMemo(() => new Set<Square>(highlightSquares), [highlightSquares]);

  const orderedSquares = useMemo(() => {
    const list: Square[] = [];
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const boardRank = orientation === 'w' ? row : 7 - row;
        const boardFile = orientation === 'w' ? col : 7 - col;
        list.push(indexToSquare(boardRank * 8 + boardFile));
      }
    }
    return list;
  }, [orientation]);

  const handleKeyDown = (e: React.KeyboardEvent, sq: Square) => {
    const { col, row } = squareToGridCoords(sq, orientation);
    let nextCol = col;
    let nextRow = row;

    if (e.key === 'ArrowRight') nextCol = Math.min(7, col + 1);
    else if (e.key === 'ArrowLeft') nextCol = Math.max(0, col - 1);
    else if (e.key === 'ArrowDown') nextRow = Math.min(7, row + 1);
    else if (e.key === 'ArrowUp') nextRow = Math.max(0, row - 1);
    else if (e.key === 'Escape') {
      if (selectedSquare) {
        onSelectSquare(selectedSquare);
      }
      return;
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!interactive) return;
      if (selectedSquare && legalTargets.has(sq)) {
        onAttemptMove(selectedSquare, sq);
      } else {
        onSelectSquare(sq);
      }
      return;
    } else {
      return;
    }

    e.preventDefault();
    const boardRank = orientation === 'w' ? nextRow : 7 - nextRow;
    const boardFile = orientation === 'w' ? nextCol : 7 - nextCol;
    const targetSq = indexToSquare(boardRank * 8 + boardFile);
    setFocusedSquare(targetSq);
    buttonRefs.current[targetSq]?.focus();
  };

  // Luxury Marble & Ivory square palette calibrated for crisp White & Black piece contrast
  const lightSquareBg = highContrast ? '#F8FAFC' : '#F1EAE0';
  const darkSquareBg = highContrast ? '#1E293B' : '#3C4A58';
  const lightLabelColor = highContrast ? '#0F172A' : '#4A5564';
  const darkLabelColor = highContrast ? '#F8FAFC' : '#E7DEC9';

  return (
    <div
      className="relative w-full h-full flex items-center justify-center p-2.5 sm:p-4 select-none"
      role="region"
      aria-label="Tablero de ajedrez interactivo 2D en mármol y marfil"
    >
      {/* Dark marble outer bezel frame with brass hairline trim */}
      <div className="relative aspect-square w-full max-w-[min(100%,calc(100vh-11.5rem))] p-2 sm:p-2.5 rounded-xl bg-[#1D222B] border border-[#C9A25B]/45 shadow-2xl">
        <div
          className="relative w-full h-full rounded-[4px] overflow-hidden border border-[#C9A25B]/60"
          role="grid"
          aria-label="Casillas del tablero 8 por 8. Usa las flechas para desplazarte y Enter para seleccionar o mover."
        >
          <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
            {orderedSquares.map((sq, gridIdx) => {
              const boardIdx = squareToIndex(sq);
              const r = Math.floor(boardIdx / 8);
              const f = boardIdx % 8;
              const isLight = (r + f) % 2 === 0;
              const piece = pos.board[boardIdx];
              const isSelected = selectedSquare === sq;
              const isLegalTarget = legalTargets.has(sq);
              const isLastFrom = lastMove?.from === sq;
              const isLastTo = lastMove?.to === sq;
              const isCheck = inCheckSquare === sq;
              const isHintHighlight = highlightSet.has(sq);

              const visualRow = Math.floor(gridIdx / 8);
              const visualCol = gridIdx % 8;
              const showRank = visualCol === 0;
              const showFile = visualRow === 7;

              let bgColor = isLight ? lightSquareBg : darkSquareBg;
              if (isSelected) {
                bgColor = highContrast ? '#FACC15' : '#D2A853';
              } else if (isLastFrom || isLastTo) {
                bgColor = isLight
                  ? highContrast
                    ? '#FEF08A'
                    : '#E2D098'
                  : highContrast
                    ? '#475569'
                    : '#5A6D53';
              }

              // Subtle marble veining CSS gradient overlay (non-distracting, preserves WCAG contrast)
              const marbleTexture = !highContrast && !isSelected
                ? isLight
                  ? 'linear-gradient(128deg, rgba(255,255,255,0.42) 0%, rgba(196,184,166,0.16) 44%, rgba(255,255,255,0.32) 66%, rgba(180,168,150,0.22) 100%)'
                  : 'linear-gradient(132deg, rgba(132,155,178,0.2) 0%, rgba(30,40,50,0.24) 48%, rgba(162,181,199,0.14) 72%, rgba(24,32,42,0.26) 100%)'
                : undefined;

              const pieceLabel = piece
                ? `${PIECE_NAME_ES[piece.type]} ${piece.color === 'w' ? 'blanco' : 'negro'}`
                : 'vacía';

              return (
                <button
                  key={sq}
                  ref={(el) => {
                    buttonRefs.current[sq] = el;
                  }}
                  type="button"
                  role="gridcell"
                  tabIndex={focusedSquare === sq ? 0 : -1}
                  aria-label={`Casilla ${sq}, ${pieceLabel}${isLegalTarget ? ', destino legal' : ''}${isSelected ? ', seleccionada' : ''}`}
                  style={{
                    backgroundColor: bgColor,
                    backgroundImage: marbleTexture,
                  }}
                  draggable={Boolean(interactive && piece && piece.color === pos.turn)}
                  onFocus={() => setFocusedSquare(sq)}
                  onKeyDown={(e) => handleKeyDown(e, sq)}
                  onDragStart={(e) => {
                    if (!interactive || !piece || piece.color !== pos.turn) {
                      e.preventDefault();
                      return;
                    }
                    setDragFrom(sq);
                    if (selectedSquare !== sq) onSelectSquare(sq);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', sq);
                  }}
                  onDragOver={(e) => {
                    if (interactive) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!interactive) return;
                    const fromSq = (dragFrom ?? e.dataTransfer.getData('text/plain')) as Square;
                    setDragFrom(null);
                    if (fromSq && fromSq !== sq) {
                      onAttemptMove(fromSq, sq);
                    }
                  }}
                  onClick={() => {
                    if (!interactive) return;
                    setFocusedSquare(sq);
                    if (selectedSquare && legalTargets.has(sq)) {
                      onAttemptMove(selectedSquare, sq);
                    } else {
                      onSelectSquare(sq);
                    }
                  }}
                  className={`relative flex items-center justify-center w-full h-full focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-[#FFD447] focus-visible:-outline-offset-2 ${
                    reducedMotion ? '' : 'transition-colors duration-100'
                  }`}
                >
                  {/* Check warning radial glow */}
                  {isCheck && (
                    <span
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(220,38,38,0.88) 0%, rgba(220,38,38,0.38) 62%, transparent 100%)',
                      }}
                    />
                  )}

                  {/* Coach highlight border */}
                  {isHintHighlight && (
                    <span className="absolute inset-1 rounded-sm border-2 border-[#38BDF8] pointer-events-none" />
                  )}

                  {/* Coordinates */}
                  {showRank && (
                    <span
                      className="absolute top-0.5 left-1 text-[10px] font-mono font-semibold leading-none pointer-events-none"
                      style={{ color: isLight ? lightLabelColor : darkLabelColor }}
                    >
                      {sq[1]}
                    </span>
                  )}
                  {showFile && (
                    <span
                      className="absolute bottom-0.5 right-1 text-[10px] font-mono font-semibold leading-none pointer-events-none"
                      style={{ color: isLight ? lightLabelColor : darkLabelColor }}
                    >
                      {sq[0]}
                    </span>
                  )}

                  {/* High-contrast piece */}
                  {piece && (
                    <ChessPieceSvg
                      type={piece.type}
                      color={piece.color}
                      className="w-[84%] h-[84%] z-10 drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]"
                    />
                  )}

                  {/* Legal target dot or capture ring */}
                  {isLegalTarget && !piece && (
                    <span
                      className={`w-[28%] h-[28%] rounded-full z-20 pointer-events-none ${
                        isLight ? 'bg-[#1E293B]/35' : 'bg-[#F8FAFC]/45'
                      }`}
                    />
                  )}
                  {isLegalTarget && piece && (
                    <span className="absolute inset-[6%] rounded-full border-[4px] border-[#F59E0B]/85 z-20 pointer-events-none" />
                  )}

                  {/* Classification badge on last moved square */}
                  {isLastTo && lastMoveClassification && (
                    <span className="absolute -top-0.5 -right-0.5 z-30 pointer-events-none shadow-md">
                      <ClassificationIcon code={lastMoveClassification} size={18} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* SVG Arrows overlay for MultiPV & Coaching Hints */}
          {arrows.length > 0 && (
            <svg
              viewBox="0 0 800 800"
              className="absolute inset-0 w-full h-full pointer-events-none z-20"
              aria-hidden="true"
            >
              <defs>
                {arrows.map((arrow, i) => (
                  <marker
                    key={`head-${i}`}
                    id={`arrow-head-${i}`}
                    markerWidth="4.2"
                    markerHeight="4.2"
                    refX="2.4"
                    refY="2.1"
                    orient="auto"
                  >
                    <polygon points="0 0, 4.2 2.1, 0 4.2" fill={arrow.color} />
                  </marker>
                ))}
              </defs>
              {arrows.map((arrow, i) => {
                const fromC = squareToGridCoords(arrow.from, orientation);
                const toC = squareToGridCoords(arrow.to, orientation);
                const x1 = fromC.col * 100 + 50;
                const y1 = fromC.row * 100 + 50;
                const x2 = toC.col * 100 + 50;
                const y2 = toC.row * 100 + 50;
                const dx = x2 - x1;
                const dy = y2 - y1;
                const len = Math.hypot(dx, dy) || 1;
                const shorten = 22;
                const ex = x2 - (dx / len) * shorten;
                const ey = y2 - (dy / len) * shorten;

                return (
                  <line
                    key={`${arrow.from}-${arrow.to}-${i}`}
                    x1={x1}
                    y1={y1}
                    x2={ex}
                    y2={ey}
                    stroke={arrow.color}
                    strokeWidth={i === 0 ? 15 : 11}
                    strokeLinecap="round"
                    strokeOpacity={arrow.opacity ?? 0.88}
                    markerEnd={`url(#arrow-head-${i})`}
                  />
                );
              })}
            </svg>
          )}
        </div>
      </div>
    </div>
  );
}
