import type { EngineEvalRequest, EngineEvalResponse } from '../chess/types';
import { runLocalEngineSearch } from './searchCore';

type WorkerIncoming =
  | { readonly type: 'eval'; readonly request: EngineEvalRequest }
  | { readonly type: 'cancel'; readonly requestId: string };

const cancelledIds = new Set<string>();

self.onmessage = (event: MessageEvent<WorkerIncoming>) => {
  const msg = event.data;
  if (msg.type === 'cancel') {
    cancelledIds.add(msg.requestId);
    return;
  }

  if (msg.type === 'eval') {
    const req = msg.request;
    if (cancelledIds.has(req.requestId)) {
      cancelledIds.delete(req.requestId);
      const res: EngineEvalResponse = {
        ok: false,
        requestId: req.requestId,
        errorCode: 'CANCELLED',
        message: 'Evaluación cancelada por el usuario.',
        recoverable: true,
      };
      self.postMessage(res);
      return;
    }

    try {
      const out = runLocalEngineSearch({
        fen: req.fen,
        multiPv: req.multiPv,
        maxDepth: req.maxDepth,
        maxNodes: req.maxNodes,
        maxTimeMs: req.maxTimeMs,
        isCancelled: () => cancelledIds.has(req.requestId),
      });

      if (out.cancelled) {
        cancelledIds.delete(req.requestId);
        const res: EngineEvalResponse = {
          ok: false,
          requestId: req.requestId,
          errorCode: 'CANCELLED',
          message: 'Evaluación cancelada antes de completarse.',
          recoverable: true,
        };
        self.postMessage(res);
        return;
      }

      const res: EngineEvalResponse = {
        ok: true,
        requestId: req.requestId,
        fen: req.fen,
        elapsedMs: out.elapsedMs,
        threadsUsed: 1,
        lines: out.lines,
      };
      self.postMessage(res);
    } catch (err) {
      const res: EngineEvalResponse = {
        ok: false,
        requestId: req.requestId,
        errorCode: 'ENGINE_CRASH',
        message: err instanceof Error ? err.message : 'Error interno en el motor local.',
        recoverable: true,
      };
      self.postMessage(res);
    }
  }
};
