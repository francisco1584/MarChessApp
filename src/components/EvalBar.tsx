import type { Color, EvalScore } from '../chess/types';
import { evalScoreToWinPercent, formatEvalLabel } from '../engine/math';

interface EvalBarProps {
  readonly scoreWhitePerspective: EvalScore;
  readonly isCheckmate: boolean;
  readonly checkmateWinner: Color | null;
  readonly orientation: Color;
  readonly isEvaluating: boolean;
  readonly reducedMotion: boolean;
}

/**
 * Live Win-Probability Bar derived from Section 2.1 formula W%(cp) and Mate-en-N.
 */
export function EvalBar({
  scoreWhitePerspective,
  isCheckmate,
  checkmateWinner,
  orientation,
  isEvaluating,
  reducedMotion,
}: EvalBarProps) {
  let whiteWinPct = evalScoreToWinPercent(scoreWhitePerspective);
  let label = formatEvalLabel(scoreWhitePerspective, isCheckmate);

  if (isCheckmate && checkmateWinner) {
    whiteWinPct = checkmateWinner === 'w' ? 100 : 0;
    label = '#';
  }

  const blackWinPct = Math.max(0, Math.min(100, Number((100 - whiteWinPct).toFixed(1))));
  const whiteHeightPct = Math.max(4, Math.min(96, whiteWinPct));
  const whiteOnBottom = orientation === 'w';

  return (
    <div
      className="flex flex-col items-center h-full w-10 sm:w-11 shrink-0 select-none"
      role="meter"
      aria-label={`Probabilidad de victoria: Blancas ${whiteWinPct.toFixed(1)} por ciento, evaluación ${label}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(whiteWinPct)}
    >
      {/* Top evaluation numeric badge */}
      <div className="mb-1.5 text-[11px] font-mono font-semibold tabular-nums text-[#E5DFD3] text-center leading-tight">
        {label}
      </div>

      {/* Vertical probability bar */}
      <div className="relative flex-1 w-6 sm:w-7 rounded-md overflow-hidden border border-white/15 bg-[#1B1F27] flex flex-col">
        {whiteOnBottom ? (
          <>
            <div
              className={`w-full bg-[#242934] ${reducedMotion ? '' : 'transition-all duration-300 ease-out'}`}
              style={{ height: `${100 - whiteHeightPct}%` }}
            />
            <div
              className={`w-full bg-[#EFE9DD] ${reducedMotion ? '' : 'transition-all duration-300 ease-out'}`}
              style={{ height: `${whiteHeightPct}%` }}
            />
          </>
        ) : (
          <>
            <div
              className={`w-full bg-[#EFE9DD] ${reducedMotion ? '' : 'transition-all duration-300 ease-out'}`}
              style={{ height: `${whiteHeightPct}%` }}
            />
            <div
              className={`w-full bg-[#242934] ${reducedMotion ? '' : 'transition-all duration-300 ease-out'}`}
              style={{ height: `${100 - whiteHeightPct}%` }}
            />
          </>
        )}

        {/* Center 50% equilibrium tick */}
        <div
          className="absolute left-0 right-0 top-1/2 h-[1px] bg-[#C9A25B]/80 pointer-events-none"
          aria-hidden="true"
        />
      </div>

      {/* Bottom White Win% readout */}
      <div className="mt-1.5 text-[10px] font-mono tabular-nums text-[#9BA3B4] text-center leading-tight">
        {isEvaluating ? '...' : `${whiteOnBottom ? whiteWinPct.toFixed(0) : blackWinPct.toFixed(0)}%`}
      </div>
    </div>
  );
}
