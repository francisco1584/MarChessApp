import type { EvalScore } from '../chess/types';

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.max(min, Math.min(max, value));
}

/**
 * Exact Section 2.1 formula:
 * W%(cp) = 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)
 */
export function cpToWinPercent(cp: number): number {
  const bounded = clamp(cp, -10000, 10000);
  const w = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * bounded)) - 1);
  return clamp(Number(w.toFixed(2)), 0, 100);
}

/**
 * Converts an EvalScore (from the perspective of the evaluated player)
 * into Win Percentage [0, 100].
 */
export function evalScoreToWinPercent(score: EvalScore): number {
  if (score.kind === 'mate') {
    if (score.value > 0) return 100.0;
    if (score.value < 0) return 0.0;
    return 100.0;
  }
  return cpToWinPercent(score.value);
}

/**
 * Expected Points EP = W% / 100 in [0, 1].
 */
export function evalScoreToExpectedPoints(score: EvalScore): number {
  return clamp(evalScoreToWinPercent(score) / 100, 0, 1);
}

export function formatEvalLabel(score: EvalScore, isCheckmateExecuted = false): string {
  if (isCheckmateExecuted || (score.kind === 'mate' && score.value === 0)) {
    return '#';
  }
  if (score.kind === 'mate') {
    return score.value > 0 ? `M+${score.value}` : `M${score.value}`;
  }
  const pawns = score.value / 100;
  if (Math.abs(pawns) < 0.005) return '0.00';
  return pawns > 0 ? `+${pawns.toFixed(2)}` : pawns.toFixed(2);
}

export function flipEvalScore(score: EvalScore): EvalScore {
  return { kind: score.kind, value: -score.value };
}

/**
 * Converts an EvalScore into clamped centipawns [-1000, +1000] for ACPL calculation (Section 2.2).
 */
export function evalScoreToClampedCp(score: EvalScore): number {
  if (score.kind === 'mate') {
    if (score.value > 0) return 1000;
    if (score.value < 0) return -1000;
    return 1000;
  }
  return clamp(Math.round(score.value), -1000, 1000);
}

/**
 * Exact Section 2.2 Move Accuracy formula:
 * MoveAcc_i = clamp(103.1668 * exp(-0.04354 * (100 * EP_loss)) - 3.1669, 0, 100)
 */
export function computeMoveAccuracy(epLoss: number): number {
  const loss = clamp(epLoss, 0, 1);
  if (loss === 0) return 100.0;
  const raw = 103.1668 * Math.exp(-0.04354 * (100 * loss)) - 3.1669;
  return clamp(Number(raw.toFixed(2)), 0, 100);
}

/**
 * Exact Section 2.2 Player Global Accuracy formula:
 * Acc_ACPL = clamp(100 * exp(-0.0045 * ACPL), 0, 100)
 * Accuracy% = clamp(0.75 * mean(MoveAcc) + 0.25 * Acc_ACPL, 0, 100)
 * Returns null when N === 0 (never NaN).
 */
export function computePlayerAccuracy(
  moveAccuracies: readonly number[],
  cpLossesClamped: readonly number[],
): { accuracyPercent: number | null; acpl: number } {
  const n = moveAccuracies.length;
  if (n === 0) {
    return { accuracyPercent: null, acpl: 0 };
  }

  const meanMoveAcc = moveAccuracies.reduce((a, b) => a + b, 0) / n;
  const acpl =
    cpLossesClamped.length > 0
      ? cpLossesClamped.reduce((a, b) => a + b, 0) / cpLossesClamped.length
      : 0;
  const accAcpl = clamp(100 * Math.exp(-0.0045 * acpl), 0, 100);
  const accuracy = clamp(0.75 * meanMoveAcc + 0.25 * accAcpl, 0, 100);

  return {
    accuracyPercent: Number(accuracy.toFixed(1)),
    acpl: Number(acpl.toFixed(1)),
  };
}

export function estimatePerformanceElo(accuracyPercent: number | null, acpl: number): number {
  if (accuracyPercent === null) return 1200;
  const fromAcc = 400 + Math.pow(clamp(accuracyPercent, 0, 100) / 100, 1.55) * 2450;
  const fromAcpl = 2900 * Math.exp(-0.0075 * clamp(acpl, 0, 600));
  return Math.round(clamp(0.65 * fromAcc + 0.35 * fromAcpl, 400, 3100));
}
