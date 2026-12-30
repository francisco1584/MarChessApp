import { ChevronLeft, ChevronRight, Play, RotateCcw, Square as StopIcon } from 'lucide-react';
import type { MoveClassificationRecord, ReviewReport } from '../chess/types';
import {
  CLASSIFICATION_META,
  CLASSIFICATION_ORDER,
  explainMoveReviewSpanish,
  getMotifLabelEs,
} from '../engine/classifier';
import type { ReviewProgress } from '../engine/engineClient';
import { ClassificationIcon } from './ClassificationIcons';

interface ReviewPanelProps {
  readonly report: ReviewReport | null;
  readonly isAnalyzing: boolean;
  readonly progress: ReviewProgress | null;
  readonly cancelledMessage: string | null;
  readonly totalMovesInGame: number;
  readonly activeReviewPly: number | null;
  readonly onStartReview: () => void;
  readonly onCancelReview: () => void;
  readonly onSelectPly: (ply: number) => void;
}

export function ReviewPanel({
  report,
  isAnalyzing,
  progress,
  cancelledMessage,
  totalMovesInGame,
  activeReviewPly,
  onStartReview,
  onCancelReview,
  onSelectPly,
}: ReviewPanelProps) {
  const selectedRecord: MoveClassificationRecord | null =
    report && activeReviewPly !== null
      ? report.moves.find((m) => m.ply === activeReviewPly) ?? null
      : null;

  const progressPct =
    progress && progress.totalPlies > 0
      ? Math.round((progress.completedPlies / progress.totalPlies) * 100)
      : 0;

  return (
    <div className="flex flex-col gap-5 h-full">
      {/* Action Header */}
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#F2EFE9]">
            Revisión de Partida
          </h2>
          <p className="text-xs text-[#9BA3B4] mt-0.5">
            {totalMovesInGame === 0
              ? 'Juega o importa una partida para generar el informe.'
              : `${totalMovesInGame} medios movimientos · MultiPV 3 · 12 categorías`}
          </p>
        </div>
        {isAnalyzing ? (
          <button
            type="button"
            onClick={onCancelReview}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-[#2A1D1D] text-[#FCA5A5] border border-[#DC2626]/40 hover:bg-[#3A2323] whitespace-nowrap shrink-0"
          >
            <StopIcon className="w-3.5 h-3.5" />
            Cancelar
          </button>
        ) : (
          <button
            type="button"
            disabled={totalMovesInGame === 0}
            onClick={onStartReview}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold bg-[#C9A25B] text-[#121419] hover:bg-[#D8B46E] disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            {report ? <RotateCcw className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {report ? 'Reanalizar' : 'Analizar partida'}
          </button>
        )}
      </div>

      {/* Recoverable Cancellation Notice (Section 6.1) */}
      {cancelledMessage && !isAnalyzing && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#23201A] border border-[#C9A25B]/40 text-xs text-[#F2EFE9]"
        >
          <span>{cancelledMessage}</span>
          <button
            type="button"
            onClick={onStartReview}
            className="px-2.5 py-1 rounded bg-[#C9A25B] text-[#121419] font-semibold whitespace-nowrap shrink-0"
          >
            Reanudar análisis
          </button>
        </div>
      )}

      {/* Progress Bar */}
      {isAnalyzing && (
        <div className="space-y-2 p-3 rounded-lg bg-[#1A1D24] border border-white/10" role="status" aria-live="polite">
          <div className="flex items-center justify-between text-xs text-[#D1D5DB]">
            <span>Analizando jugadas localmente...</span>
            <span className="font-mono tabular-nums">
              {progress?.completedPlies ?? 0}/{progress?.totalPlies ?? totalMovesInGame} ({progressPct}%)
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#2A303C] overflow-hidden">
            <div
              className="h-full bg-[#C9A25B] transition-all duration-150"
              style={{ width: `${Math.max(4, progressPct)}%` }}
            />
          </div>
        </div>
      )}

      {!report && !isAnalyzing && (
        <div className="p-4 rounded-lg bg-[#181B22] border border-white/8 text-sm text-[#9BA3B4] leading-relaxed">
          Ejecuta el análisis local para calcular la precisión porcentual de Blancas y Negras, el
          gráfico de puntos esperados (EP), las 12 clasificaciones de jugadas y las líneas MultiPV
          alternativas sin conexión a internet.
        </div>
      )}

      {report && (
        <div className="flex flex-col gap-5 overflow-y-auto pr-1">
          {/* Player Accuracy Summaries */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Blancas', summary: report.whiteSummary },
              { label: 'Negras', summary: report.blackSummary },
            ].map(({ label, summary }) => (
              <div
                key={label}
                className="p-3 rounded-lg bg-[#191C23] border border-white/10 flex flex-col gap-1"
              >
                <span className="text-xs text-[#9BA3B4]">{label}</span>
                <div className="text-2xl font-mono font-semibold tabular-nums text-[#F2EFE9]">
                  {summary.accuracyPercent !== null ? `${summary.accuracyPercent.toFixed(1)}%` : '—'}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#9BA3B4]">
                  ACPL {summary.acpl.toFixed(1)} · Elo ~{summary.estimatedPerformanceElo}
                </div>
              </div>
            ))}
          </div>

          {/* Interactive Expected Points (EP) Graph */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[#9BA3B4]">
              <span>Curva de Expectativa (Blancas)</span>
              <span className="font-mono tabular-nums">
                {(report.analysisDurationMs / 1000).toFixed(1)}s · {report.totalPlies} plies
              </span>
            </div>
            <div className="p-2 rounded-lg bg-[#161920] border border-white/10">
              <svg
                viewBox="0 0 320 76"
                className="w-full h-20 overflow-visible"
                role="img"
                aria-label="Gráfico interactivo de probabilidad de victoria por medio movimiento"
              >
                <line x1="0" y1="38" x2="320" y2="38" stroke="#334155" strokeDasharray="3 3" strokeWidth="1" />
                {report.moves.length > 0 && (() => {
                  const pts = report.moves.map((m, i) => {
                    const x =
                      report.moves.length === 1
                        ? 160
                        : (i / (report.moves.length - 1)) * 312 + 4;
                    const whiteEp = m.color === 'w' ? m.epAfter : 1 - m.epAfter;
                    const y = 70 - whiteEp * 64;
                    return { x, y, ply: m.ply, cls: m.classification };
                  });
                  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
                  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} 70 L ${pts[0].x.toFixed(1)} 70 Z`;

                  return (
                    <>
                      <path d={areaPath} fill="#C9A25B" fillOpacity="0.14" />
                      <path d={linePath} fill="none" stroke="#E2BC72" strokeWidth="1.8" />
                      {pts.map((pt) => {
                        const isSelected = activeReviewPly === pt.ply;
                        const dotColor = CLASSIFICATION_META[pt.cls].colorHex;
                        return (
                          <circle
                            key={pt.ply}
                            cx={pt.x}
                            cy={pt.y}
                            r={isSelected ? 4.8 : 2.6}
                            fill={isSelected ? '#F2EFE9' : dotColor}
                            stroke={isSelected ? '#C9A25B' : '#121419'}
                            strokeWidth={isSelected ? 2 : 0.8}
                            className="cursor-pointer"
                            onClick={() => onSelectPly(pt.ply)}
                          />
                        );
                      })}
                    </>
                  );
                })()}
              </svg>
            </div>
          </div>

          {/* Active Ply Deep-Dive Explanation & MultiPV */}
          {selectedRecord && (
            <div className="p-3.5 rounded-lg bg-[#1A1E26] border border-white/12 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ClassificationIcon code={selectedRecord.classification} size={22} />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#F2EFE9] truncate">
                      Jugada {Math.ceil(selectedRecord.ply / 2)}
                      {selectedRecord.color === 'w' ? '.' : '...'} {selectedRecord.moveSan} ·{' '}
                      {CLASSIFICATION_META[selectedRecord.classification].labelEs}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#9BA3B4]">
                      ΔEP −{(selectedRecord.epLoss * 100).toFixed(1)}% · Precisión{' '}
                      {selectedRecord.moveAccuracy.toFixed(0)}%
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Jugada anterior"
                    disabled={selectedRecord.ply <= 1}
                    onClick={() => onSelectPly(Math.max(1, selectedRecord.ply - 1))}
                    className="p-1.5 rounded bg-[#252A34] text-[#F2EFE9] hover:bg-[#323846] disabled:opacity-35"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Jugada siguiente"
                    disabled={selectedRecord.ply >= report.totalPlies}
                    onClick={() => onSelectPly(Math.min(report.totalPlies, selectedRecord.ply + 1))}
                    className="p-1.5 rounded bg-[#252A34] text-[#F2EFE9] hover:bg-[#323846] disabled:opacity-35"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <p className="text-xs text-[#E5DFD3] leading-relaxed">
                {explainMoveReviewSpanish(selectedRecord)}
              </p>

              {/* Motifs as clean unboxed typographic metadata (Zero-Pill rule) */}
              {selectedRecord.tacticalMotifs.length > 0 && (
                <div className="text-[11px] text-[#9BA3B4]">
                  Motivos:{' '}
                  <span className="text-[#D6D3CD]">
                    {selectedRecord.tacticalMotifs.map(getMotifLabelEs).join(' · ')}
                  </span>
                </div>
              )}

              {/* MultiPV Comparison */}
              <div className="space-y-1.5 pt-2 border-t border-white/10">
                <div className="text-[11px] font-medium text-[#9BA3B4]">
                  Líneas alternativas del motor (MultiPV)
                </div>
                {selectedRecord.pvTopLines.map((line) => (
                  <div
                    key={line.rank}
                    className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums py-1 px-2 rounded bg-[#14171D]"
                  >
                    <span className="text-[#C9A25B] shrink-0">PV{line.rank}</span>
                    <span className="text-[#E5DFD3] truncate flex-1">
                      {line.movesUci.slice(0, 5).join(' ')}
                    </span>
                    <span className="text-[#9BA3B4] shrink-0">{line.displayLabel}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 12-Category Counts Matrix */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-[#D6D3CD]">
              Desglose de las 12 categorías
            </h3>
            <div className="divide-y divide-white/6 border border-white/8 rounded-lg bg-[#161920]">
              {CLASSIFICATION_ORDER.map((code) => {
                const wCount = report.whiteSummary.counts[code];
                const bCount = report.blackSummary.counts[code];
                const meta = CLASSIFICATION_META[code];
                return (
                  <div
                    key={code}
                    className="grid grid-cols-[1fr_auto_auto] items-center gap-3 px-3 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ClassificationIcon code={code} size={16} />
                      <span className="text-[#E5DFD3] truncate">{meta.labelEs}</span>
                    </div>
                    <span className="font-mono tabular-nums w-8 text-right text-[#F2EFE9]">
                      {wCount}
                    </span>
                    <span className="font-mono tabular-nums w-8 text-right text-[#9BA3B4]">
                      {bCount}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive Move-by-Move Classification List */}
          <div className="space-y-1.5">
            <h3 className="text-xs font-semibold text-[#D6D3CD]">
              Lista ply por ply
            </h3>
            <div className="max-h-52 overflow-y-auto divide-y divide-white/6 border border-white/8 rounded-lg bg-[#161920]">
              {report.moves.map((m) => {
                const active = activeReviewPly === m.ply;
                return (
                  <button
                    key={m.ply}
                    type="button"
                    onClick={() => onSelectPly(m.ply)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? 'bg-[#C9A25B]/20 text-[#F2EFE9]'
                        : 'hover:bg-white/5 text-[#D1D5DB]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono tabular-nums text-[#9BA3B4] w-9 shrink-0">
                        {Math.ceil(m.ply / 2)}
                        {m.color === 'w' ? '.' : '...'}
                      </span>
                      <ClassificationIcon code={m.classification} size={15} />
                      <span className="font-mono font-medium">{m.moveSan}</span>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] text-[#9BA3B4] shrink-0">
                      {CLASSIFICATION_META[m.classification].labelEs} · {m.moveAccuracy.toFixed(0)}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
