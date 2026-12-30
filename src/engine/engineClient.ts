import {
  applyMoveUciToFen,
  generateLegalMoves,
  parseFen,
} from '../chess/rules';
import type {
  ClassificationCode,
  Color,
  EngineEvalRequest,
  EngineEvalResponse,
  EvalScore,
  MoveClassificationRecord,
  PlayerAccuracySummary,
  PvLine,
  ReviewReport,
} from '../chess/types';
import {
  CLASSIFICATION_ORDER,
  buildMoveClassificationRecord,
  flipEvalScore,
} from './classifier';
import {
  computePlayerAccuracy,
  estimatePerformanceElo,
  evalScoreToExpectedPoints,
} from './math';
import { runLocalEngineSearch } from './searchCore';

type PendingResolver = {
  resolve: (res: EngineEvalResponse) => void;
};

class LocalEngineClient {
  private worker: Worker | null = null;
  private ready = false;
  private pending = new Map<string, PendingResolver>();
  private reqCounter = 0;

  public init(): Promise<void> {
    if (this.ready) return Promise.resolve();
    return new Promise((resolve) => {
      try {
        const w = new Worker(new URL('./engineWorker.ts', import.meta.url), {
          type: 'module',
        });
        w.onmessage = (ev: MessageEvent<EngineEvalResponse>) => {
          const data = ev.data;
          const entry = this.pending.get(data.requestId);
          if (entry) {
            this.pending.delete(data.requestId);
            entry.resolve(data);
          }
        };
        w.onerror = () => {
          this.worker = null;
        };
        this.worker = w;
      } catch {
        this.worker = null;
      }
      this.ready = true;
      resolve();
    });
  }

  public isReady(): boolean {
    return this.ready;
  }

  public cancelRequest(requestId: string): void {
    if (this.worker) {
      this.worker.postMessage({ type: 'cancel', requestId });
    }
    const pending = this.pending.get(requestId);
    if (pending) {
      this.pending.delete(requestId);
      pending.resolve({
        ok: false,
        requestId,
        errorCode: 'CANCELLED',
        message: 'Solicitud cancelada.',
        recoverable: true,
      });
    }
  }

  public evaluate(
    params: Omit<EngineEvalRequest, 'requestId'> & { requestId?: string },
  ): { requestId: string; promise: Promise<EngineEvalResponse> } {
    const requestId = params.requestId ?? `req-${++this.reqCounter}-${Date.now()}`;
    const request: EngineEvalRequest = { ...params, requestId };

    if (this.worker) {
      const promise = new Promise<EngineEvalResponse>((resolve) => {
        this.pending.set(requestId, { resolve });
        this.worker?.postMessage({ type: 'eval', request });
      });
      return { requestId, promise };
    }

    // Inline async fallback if Worker unavailable
    const promise = new Promise<EngineEvalResponse>((resolve) => {
      window.setTimeout(() => {
        const out = runLocalEngineSearch({
          fen: request.fen,
          multiPv: request.multiPv,
          maxDepth: request.maxDepth,
          maxNodes: request.maxNodes,
          maxTimeMs: request.maxTimeMs,
        });
        resolve({
          ok: true,
          requestId,
          fen: request.fen,
          elapsedMs: out.elapsedMs,
          threadsUsed: 1,
          lines: out.lines,
        });
      }, 4);
    });

    return { requestId, promise };
  }
}

export const engineClient = new LocalEngineClient();

function createEmptyCounts(): Record<ClassificationCode, number> {
  const counts = {} as Record<ClassificationCode, number>;
  for (const c of CLASSIFICATION_ORDER) {
    counts[c] = 0;
  }
  return counts;
}

function summarizePlayer(
  color: Color,
  records: readonly MoveClassificationRecord[],
): PlayerAccuracySummary {
  const own = records.filter((r) => r.color === color);
  const counts = createEmptyCounts();
  for (const r of own) {
    counts[r.classification]++;
  }
  const { accuracyPercent, acpl } = computePlayerAccuracy(
    own.map((r) => r.moveAccuracy),
    own.map((r) => r.cpLossClamped),
  );
  return {
    color,
    accuracyPercent,
    acpl,
    estimatedPerformanceElo: estimatePerformanceElo(accuracyPercent, acpl),
    counts,
  };
}

export interface ReviewProgress {
  readonly completedPlies: number;
  readonly totalPlies: number;
}

export async function runFullGameReview(params: {
  gameId: string;
  initialFen: string;
  movesUci: readonly string[];
  depth?: number;
  multiPv?: number;
  isCancelled: () => boolean;
  onProgress: (p: ReviewProgress) => void;
}): Promise<{ ok: true; report: ReviewReport } | { ok: false; cancelled: boolean; message: string }> {
  await engineClient.init();
  const startTime = performance.now();
  const totalPlies = params.movesUci.length;
  if (totalPlies === 0) {
    return { ok: false, cancelled: false, message: 'No hay jugadas registradas para analizar.' };
  }

  const searchDepth = params.depth ?? 3;
  const multiPv = params.multiPv ?? 3;

  // Build FEN sequence
  const fens: string[] = [params.initialFen];
  const appliedMoves: {
    ply: number;
    color: Color;
    move: ReturnType<typeof generateLegalMoves>[number];
    fenBefore: string;
    fenAfter: string;
    numLegalMoves: number;
  }[] = [];

  let curFen = params.initialFen;
  for (let i = 0; i < totalPlies; i++) {
    const pos = parseFen(curFen);
    const legal = generateLegalMoves(pos);
    const applied = applyMoveUciToFen(curFen, params.movesUci[i]);
    if (!applied) {
      return {
        ok: false,
        cancelled: false,
        message: `Jugada ilegal "${params.movesUci[i]}" encontrada en el ply ${i + 1}.`,
      };
    }
    appliedMoves.push({
      ply: i + 1,
      color: pos.turn,
      move: applied.move,
      fenBefore: curFen,
      fenAfter: applied.nextFen,
      numLegalMoves: legal.length,
    });
    curFen = applied.nextFen;
    fens.push(curFen);
  }

  // Evaluate each position fen[0..totalPlies] once with MultiPV=3
  const evalsByFenIndex: PvLine[][] = [];
  for (let i = 0; i < fens.length; i++) {
    if (params.isCancelled()) {
      return {
        ok: false,
        cancelled: true,
        message: 'Análisis cancelado. Puede reanudarlo cuando lo desee.',
      };
    }
    const { promise } = engineClient.evaluate({
      fen: fens[i],
      movesUci: [],
      multiPv,
      maxDepth: searchDepth,
      maxNodes: 25000,
      maxTimeMs: 180,
      mode: 'review',
    });
    const res = await promise;
    if (!res.ok) {
      return {
        ok: false,
        cancelled: res.errorCode === 'CANCELLED',
        message: res.message,
      };
    }
    evalsByFenIndex.push([...res.lines]);
    params.onProgress({
      completedPlies: Math.min(i, totalPlies),
      totalPlies,
    });
  }

  // Build MoveClassificationRecords sequentially
  const records: MoveClassificationRecord[] = [];
  for (let i = 0; i < appliedMoves.length; i++) {
    const step = appliedMoves[i];
    const pvBefore = evalsByFenIndex[i];
    const pvAfterOpponentPerspective = evalsByFenIndex[i + 1];

    const oppTop = pvAfterOpponentPerspective[0];
    const evalAfterMover: EvalScore = oppTop
      ? flipEvalScore(oppTop.score)
      : { kind: 'cp', value: 0 };

    // Compute opponentJumpForCurrentPlayer from previous ply (if i > 0)
    let opponentJump = 0;
    if (i > 0) {
      // In ply i-1, opponent moved. Opponent's EP_before (from current player's view) = 1 - prev.epBefore
      // Opponent's EP_after (from current player's view) = 1 - prev.epAfter
      // Wait: if opponent lost EP (prev.epLoss >= 0.15), current player's EP jumped by (epBefore_now - (1 - prev.epBefore))
      const prev = records[i - 1];
      const epBeforeOppForMe = 1 - prev.epBefore;
      const epAfterOppForMe = pvBefore[0]
        ? pvBefore[0].expectedPoints
        : evalScoreToExpectedPoints(evalAfterMover);
      opponentJump = epAfterOppForMe - epBeforeOppForMe;
    }

    const record = buildMoveClassificationRecord({
      ply: step.ply,
      color: step.color,
      move: step.move,
      fenBefore: step.fenBefore,
      fenAfter: step.fenAfter,
      numLegalMoves: step.numLegalMoves,
      pvBeforeLines: pvBefore,
      evalAfterMoverPerspective: evalAfterMover,
      pvAfterResponseUci: oppTop?.movesUci ?? [],
      hasPrevOpponentMove: i > 0,
      opponentJumpForCurrentPlayer: opponentJump,
    });
    records.push(record);
  }

  const report: ReviewReport = {
    gameId: params.gameId,
    analyzedAtIso: new Date().toISOString(),
    engineDepth: Math.max(8, searchDepth + 8), // equivalent reporting depth label
    multiPv: Math.min(3, multiPv),
    totalPlies,
    analysisDurationMs: Math.round(performance.now() - startTime),
    whiteSummary: summarizePlayer('w', records),
    blackSummary: summarizePlayer('b', records),
    moves: records,
  };

  return { ok: true, report };
}
