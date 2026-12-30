import { useState } from 'react';
import { Lightbulb, ShieldCheck, Trash2 } from 'lucide-react';
import type {
  BotProfile,
  BotStyle,
  CoachingHint,
  Color,
  PlayOpponentKind,
  PvLine,
  SavedGameRecord,
} from '../chess/types';
import { BOT_PROFILES, BOT_STYLE_LABELS_ES } from '../engine/bots';
import { BotEmblem } from './ClassificationIcons';

interface BotSelectorPanelProps {
  readonly selectedBotId: string;
  readonly opponentKind: PlayOpponentKind;
  readonly playerColor: Color;
  readonly onStartGame: (opts: {
    opponentKind: PlayOpponentKind;
    botId: string;
    playerColor: Color;
  }) => void;
}

export function BotSelectorPanel({
  selectedBotId,
  opponentKind,
  playerColor,
  onStartGame,
}: BotSelectorPanelProps) {
  const [styleFilter, setStyleFilter] = useState<'all' | BotStyle>('all');
  const [pickedBotId, setPickedBotId] = useState(selectedBotId);
  const [pickedColor, setPickedColor] = useState<Color>(playerColor);
  const [pickedMode, setPickedMode] = useState<PlayOpponentKind>(opponentKind);

  const visibleBots =
    styleFilter === 'all'
      ? BOT_PROFILES
      : BOT_PROFILES.filter((b) => b.style === styleFilter);

  const activeBot: BotProfile =
    BOT_PROFILES.find((b) => b.id === pickedBotId) ?? BOT_PROFILES[3];

  return (
    <div className="flex flex-col gap-4 h-full overflow-y-auto pr-1">
      {/* Mode selector */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-[#D6D3CD]">Modalidad de partida</div>
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#14171D] border border-white/8">
          {(
            [
              { id: 'bot', label: 'Contra Bot' },
              { id: 'coach', label: 'Entrenador' },
              { id: 'local_2p', label: '2 Jugadores' },
              { id: 'analysis', label: 'Análisis Libre' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPickedMode(tab.id)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                pickedMode === tab.id
                  ? 'bg-[#282E3A] text-[#F2EFE9]'
                  : 'text-[#9BA3B4] hover:text-[#F2EFE9]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Player Color */}
      {(pickedMode === 'bot' || pickedMode === 'coach') && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-semibold text-[#D6D3CD]">Tu bando</span>
          <div className="inline-flex gap-1 p-1 rounded-lg bg-[#14171D] border border-white/8">
            <button
              type="button"
              onClick={() => setPickedColor('w')}
              className={`px-3 py-1 rounded text-xs font-medium whitespace-nowrap ${
                pickedColor === 'w'
                  ? 'bg-[#F2EFE9] text-[#121419]'
                  : 'text-[#9BA3B4] hover:text-[#F2EFE9]'
              }`}
            >
              Blancas
            </button>
            <button
              type="button"
              onClick={() => setPickedColor('b')}
              className={`px-3 py-1 rounded text-xs font-medium whitespace-nowrap ${
                pickedColor === 'b'
                  ? 'bg-[#333B4B] text-[#F2EFE9]'
                  : 'text-[#9BA3B4] hover:text-[#F2EFE9]'
              }`}
            >
              Negras
            </button>
          </div>
        </div>
      )}

      {/* 12 Fictional Bots Catalog */}
      {(pickedMode === 'bot' || pickedMode === 'coach') && (
        <div className="space-y-2.5 flex-1 min-h-0 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#D6D3CD]">
              Catálogo de 12 Bots (400 – 3100 Elo)
            </span>
          </div>

          {/* Style filter */}
          <div className="flex flex-wrap gap-1">
            {(
              [
                ['all', 'Todos'],
                ['chaotic', 'Caótico'],
                ['gambiteer', 'Gambitero'],
                ['positional', 'Posicional'],
                ['aggressive', 'Agresivo'],
                ['endgame', 'Finalista'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStyleFilter(key)}
                className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                  styleFilter === key
                    ? 'bg-[#C9A25B]/20 text-[#E8C987] border border-[#C9A25B]/45'
                    : 'bg-[#171B22] text-[#9BA3B4] border border-white/8 hover:text-[#F2EFE9]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5 overflow-y-auto flex-1 pr-1 max-h-[280px]">
            {visibleBots.map((bot) => {
              const selected = bot.id === pickedBotId;
              return (
                <button
                  key={bot.id}
                  type="button"
                  onClick={() => setPickedBotId(bot.id)}
                  className={`w-full flex items-start gap-3 p-2.5 rounded-lg text-left transition-colors border ${
                    selected
                      ? 'bg-[#222630] border-[#C9A25B]/60'
                      : 'bg-[#161920] border-white/8 hover:bg-[#1C2029]'
                  }`}
                >
                  <BotEmblem avatarAssetId={bot.avatarAssetId} elo={bot.targetElo} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#F2EFE9] truncate">
                        {bot.displayName}
                      </span>
                      <span className="text-xs font-mono tabular-nums font-semibold text-[#E2BC72] shrink-0">
                        {bot.targetElo}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#9BA3B4] mt-0.5">
                      {BOT_STYLE_LABELS_ES[bot.style]} · Arquetipo ficticio · Softmax{' '}
                      {bot.softmaxTemp.toFixed(2)}
                    </div>
                    <p className="text-[11px] text-[#B8BFC9] mt-1 line-clamp-2 leading-snug">
                      {bot.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Primary Launch Button */}
      <div className="pt-2 border-t border-white/10">
        <button
          type="button"
          onClick={() =>
            onStartGame({
              opponentKind: pickedMode,
              botId: activeBot.id,
              playerColor: pickedColor,
            })
          }
          className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold bg-[#C9A25B] text-[#121419] hover:bg-[#D8B46E] transition-colors whitespace-nowrap"
        >
          {pickedMode === 'bot'
            ? `Jugar contra ${activeBot.displayName} (${activeBot.targetElo})`
            : pickedMode === 'coach'
              ? `Iniciar sesión con Entrenador vs ${activeBot.displayName}`
              : pickedMode === 'local_2p'
                ? 'Iniciar partida local (2 jugadores)'
                : 'Abrir tablero de análisis libre'}
        </button>
      </div>
    </div>
  );
}

interface CoachPanelProps {
  readonly blunderGuardEnabled: boolean;
  readonly showLiveArrows: boolean;
  readonly currentHint: CoachingHint | null;
  readonly livePvLines: readonly PvLine[];
  readonly isEvaluating: boolean;
  readonly canRequestHint: boolean;
  readonly onToggleBlunderGuard: (enabled: boolean) => void;
  readonly onToggleLiveArrows: (enabled: boolean) => void;
  readonly onRequestHint: (level: 1 | 2 | 3) => void;
  readonly onClearHint: () => void;
}

export function CoachPanel({
  blunderGuardEnabled,
  showLiveArrows,
  currentHint,
  livePvLines,
  isEvaluating,
  canRequestHint,
  onToggleBlunderGuard,
  onToggleLiveArrows,
  onRequestHint,
  onClearHint,
}: CoachPanelProps) {
  return (
    <div className="flex flex-col gap-5 h-full overflow-y-auto pr-1">
      <div className="pb-3 border-b border-white/10">
        <h2 className="font-display text-lg font-semibold text-[#F2EFE9]">
          Entrenador Interactivo
        </h2>
        <p className="text-xs text-[#9BA3B4] mt-0.5">
          Pistas determinísticas locales en 3 niveles · Sin llamadas de red
        </p>
      </div>

      {/* Blunder Guard Switch */}
      <div className="flex items-start justify-between gap-3 p-3 rounded-lg bg-[#181B22] border border-white/10">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F2EFE9]">
            <ShieldCheck className="w-4 h-4 text-[#C9A25B]" />
            Guardián de Error Grave
          </div>
          <p className="text-[11px] text-[#9BA3B4] leading-relaxed">
            Intercepta jugadas con pérdida EP &gt; 20% o mate en contra antes de confirmar el turno.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={blunderGuardEnabled}
          onClick={() => onToggleBlunderGuard(!blunderGuardEnabled)}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
            blunderGuardEnabled ? 'bg-[#C9A25B]' : 'bg-[#2E3440]'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 rounded-full bg-[#121419] transition-transform ${
              blunderGuardEnabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* Show MultiPV Arrows Switch */}
      <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#181B22] border border-white/10">
        <div>
          <div className="text-xs font-semibold text-[#F2EFE9]">Flechas de líneas del motor</div>
          <div className="text-[11px] text-[#9BA3B4]">Muestra PV1 en tiempo real sobre el tablero</div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={showLiveArrows}
          onClick={() => onToggleLiveArrows(!showLiveArrows)}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
            showLiveArrows ? 'bg-[#C9A25B]' : 'bg-[#2E3440]'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 rounded-full bg-[#121419] transition-transform ${
              showLiveArrows ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* 3-Level Progressive Hints */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#D6D3CD]">Pistas escalonadas</span>
          {currentHint && (
            <button
              type="button"
              onClick={onClearHint}
              className="text-[11px] text-[#9BA3B4] hover:text-[#F2EFE9]"
            >
              Limpiar pista
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { lvl: 1, title: 'Nivel 1', sub: 'Estratégica' },
              { lvl: 2, title: 'Nivel 2', sub: 'Focalizada' },
              { lvl: 3, title: 'Nivel 3', sub: 'Explícita' },
            ] as const
          ).map((item) => (
            <button
              key={item.lvl}
              type="button"
              disabled={!canRequestHint || isEvaluating}
              onClick={() => onRequestHint(item.lvl)}
              className={`p-2.5 rounded-lg border text-left transition-colors disabled:opacity-40 ${
                currentHint?.level === item.lvl
                  ? 'bg-[#242934] border-[#C9A25B]'
                  : 'bg-[#171A21] border-white/10 hover:bg-[#1F242E]'
              }`}
            >
              <div className="text-xs font-semibold text-[#F2EFE9]">{item.title}</div>
              <div className="text-[11px] text-[#9BA3B4]">{item.sub}</div>
            </button>
          ))}
        </div>

        {currentHint && (
          <div
            role="status"
            aria-live="polite"
            className="p-3.5 rounded-lg bg-[#1A222E] border border-[#38BDF8]/40 space-y-2"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[#7DD3FC]">
              <Lightbulb className="w-4 h-4 shrink-0" />
              Pista Nivel {currentHint.level}
            </div>
            <p className="text-xs text-[#F2EFE9] leading-relaxed">{currentHint.summaryText}</p>
            {currentHint.expectedLineUci.length > 0 && (
              <div className="text-[11px] font-mono text-[#CBD5E1] pt-1 border-t border-white/10">
                Variante esperada: {currentHint.expectedLineUci.join(' ')}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live MultiPV Readout */}
      <div className="space-y-2 pt-2 border-t border-white/10">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#D6D3CD]">Evaluación en vivo (MultiPV)</span>
          <span className="text-[11px] font-mono text-[#9BA3B4]">
            {isEvaluating ? 'Calculando...' : livePvLines[0] ? `Prof. ${livePvLines[0].depth}` : '—'}
          </span>
        </div>
        <div className="space-y-1.5">
          {livePvLines.slice(0, 3).map((line) => (
            <div
              key={line.rank}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#15181F] border border-white/6 text-xs font-mono tabular-nums"
            >
              <span className="text-[#C9A25B]">PV{line.rank}</span>
              <span className="text-[#E5DFD3] truncate flex-1">
                {line.movesUci.slice(0, 5).join(' ') || '—'}
              </span>
              <span className="text-[#9BA3B4] shrink-0">
                {line.displayLabel} · {line.winPercent.toFixed(0)}%
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface HistoryPanelProps {
  readonly games: readonly SavedGameRecord[];
  readonly currentGameId: string;
  readonly onLoadGame: (game: SavedGameRecord) => void;
  readonly onDeleteGame: (id: string) => void;
}

export function HistoryPanel({
  games,
  currentGameId,
  onLoadGame,
  onDeleteGame,
}: HistoryPanelProps) {
  return (
    <div className="flex flex-col gap-4 h-full overflow-y-auto pr-1">
      <div className="pb-3 border-b border-white/10">
        <h2 className="font-display text-lg font-semibold text-[#F2EFE9]">
          Historial Local (IndexedDB)
        </h2>
        <p className="text-xs text-[#9BA3B4] mt-0.5">
          {games.length} {games.length === 1 ? 'partida guardada' : 'partidas guardadas'} en el dispositivo
        </p>
      </div>

      {games.length === 0 ? (
        <div className="p-4 rounded-lg bg-[#181B22] border border-white/8 text-xs text-[#9BA3B4] leading-relaxed">
          Aún no hay partidas guardadas. Cada partida con al menos una jugada se guarda automáticamente en el almacenamiento local del dispositivo.
        </div>
      ) : (
        <div className="space-y-2">
          {games.map((g) => {
            const isCurrent = g.id === currentGameId;
            const dateStr = new Date(g.updatedAtIso).toLocaleDateString('es-ES', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            });
            const outcomeLabel = !g.outcome
              ? 'En curso'
              : g.outcome.kind === 'draw'
                ? 'Tablas'
                : g.outcome.winner === 'w'
                  ? 'Ganan Blancas'
                  : 'Ganan Negras';

            return (
              <div
                key={g.id}
                className={`p-3 rounded-lg border transition-colors ${
                  isCurrent
                    ? 'bg-[#212530] border-[#C9A25B]/55'
                    : 'bg-[#161920] border-white/8 hover:bg-[#1B1F28]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onLoadGame(g)}
                    className="text-left flex-1 min-w-0"
                  >
                    <div className="text-xs font-semibold text-[#F2EFE9] truncate">{g.title}</div>
                    <div className="text-[11px] text-[#9BA3B4] mt-0.5 font-mono tabular-nums">
                      {dateStr} · {g.movesUci.length} plies · {outcomeLabel}
                    </div>
                    {g.openingName && (
                      <div className="text-[11px] text-[#C9A25B] mt-0.5 truncate">
                        {g.openingName}
                      </div>
                    )}
                    {g.reviewReport && (
                      <div className="text-[11px] text-[#9BA3B4] mt-0.5 font-mono tabular-nums">
                        Precisión B:{' '}
                        {g.reviewReport.whiteSummary.accuracyPercent?.toFixed(0) ?? '—'}% · N:{' '}
                        {g.reviewReport.blackSummary.accuracyPercent?.toFixed(0) ?? '—'}%
                      </div>
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`Eliminar partida ${g.title}`}
                    onClick={() => onDeleteGame(g.id)}
                    className="p-1.5 rounded text-[#9BA3B4] hover:text-[#FCA5A5] hover:bg-[#2A1D1D] shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
