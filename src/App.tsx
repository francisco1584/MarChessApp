import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Flag,
  Grid2x2,
  Handshake,
  Info,
  RotateCw,
  Sliders,
} from 'lucide-react';
import { identifyOpening } from './chess/ecoBook';
import { exportPgn } from './chess/pgn';
import {
  INITIAL_FEN,
  applyLegalMoveToState,
  applyMoveUciToFen,
  attemptMoveOnState,
  createInitialGameState,
  endGameByDraw,
  endGameByResignation,
  findKingIndex,
  getCapturedMaterialDiff,
  getMoveSpeechSpanish,
  indexToSquare,
  oppositeColor,
  parseFen,
} from './chess/rules';
import type {
  BlunderGuardPending,
  BoardArrow,
  ClassificationCode,
  CoachingHint,
  Color,
  DrawReason,
  EvalScore,
  GameState,
  LegalMove,
  PgnImportResult,
  PlayOpponentKind,
  PromotionPiece,
  PvLine,
  ReviewReport,
  SavedGameRecord,
  Square,
  ThemeVfxProfile,
  WorkspaceSection,
} from './chess/types';
import { ChessBoard2D } from './components/ChessBoard2D';
import { ChessBoard3D } from './components/ChessBoard3D';
import { ChessPieceSvg } from './components/ChessPieceSvg';
import { BotEmblem, ClassificationIcon } from './components/ClassificationIcons';
import { BotSelectorPanel, CoachPanel, HistoryPanel } from './components/CoachAndBotPanel';
import { EvalBar } from './components/EvalBar';
import {
  AboutLicensesModal,
  BlunderGuardModal,
  PromotionModal,
  VisualSettingsModal,
} from './components/Modals';
import { PgnFenPanel } from './components/PgnFenPanel';
import { ReviewPanel } from './components/ReviewPanel';
import { BOT_STYLE_LABELS_ES, getBotProfileById, selectBotMoveFromPvLines } from './engine/bots';
import { buildCoachingHint, flipEvalScore } from './engine/classifier';
import { engineClient, runFullGameReview, type ReviewProgress } from './engine/engineClient';
import { evalScoreToExpectedPoints } from './engine/math';
import { chessAudio } from './services/audio';
import {
  deleteGameRecord,
  listSavedGames,
  loadThemeVfxProfile,
  saveGameRecord,
  saveThemeVfxProfile,
} from './services/storage';

function makeGameId(): string {
  return `game-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const DRAW_REASON_LABEL_ES: Readonly<Record<DrawReason, string>> = {
  stalemate: 'Ahogado',
  threefold_repetition: 'Triple repetición',
  fifty_move_rule: 'Regla de 50 jugadas',
  insufficient_material: 'Material insuficiente',
  agreement: 'Tablas por acuerdo',
};

export default function App() {
  // Core Game State + Full Ply Snapshot History
  const [gameState, setGameState] = useState<GameState>(() =>
    createInitialGameState(makeGameId(), INITIAL_FEN),
  );
  const [fenHistory, setFenHistory] = useState<string[]>([INITIAL_FEN]);
  const [sanHistory, setSanHistory] = useState<string[]>([]);
  const [moveDetailsHistory, setMoveDetailsHistory] = useState<
    { from: Square; to: Square; isCapture: boolean }[]
  >([]);
  const [viewPly, setViewPly] = useState<number>(0);
  const [createdAtIso, setCreatedAtIso] = useState<string>(() => new Date().toISOString());

  // Mode, Bot & Coach Configuration
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('play');
  const [opponentKind, setOpponentKind] = useState<PlayOpponentKind>('bot');
  const [selectedBotId, setSelectedBotId] = useState<string>('bot_04');
  const [playerColor, setPlayerColor] = useState<Color>('w');
  const [orientation, setOrientation] = useState<Color>('w');
  const [showNewGameSetup, setShowNewGameSetup] = useState<boolean>(false);

  // Coach & Analysis State
  const [blunderGuardEnabled, setBlunderGuardEnabled] = useState<boolean>(true);
  const [showLiveArrows, setShowLiveArrows] = useState<boolean>(false);
  const [currentHint, setCurrentHint] = useState<CoachingHint | null>(null);
  const [blunderPending, setBlunderPending] = useState<BlunderGuardPending | null>(null);
  const [engineBooting, setEngineBooting] = useState<boolean>(true);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [isBotThinking, setIsBotThinking] = useState<boolean>(false);
  const [livePvLines, setLivePvLines] = useState<readonly PvLine[]>([]);
  const [evalWhiteScore, setEvalWhiteScore] = useState<EvalScore>({ kind: 'cp', value: 15 });

  // Board Selection & Promotion State
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(
    null,
  );
  const [moveNotice, setMoveNotice] = useState<string | null>(null);

  // Review Report State
  const [reviewReport, setReviewReport] = useState<ReviewReport | null>(null);
  const [isReviewing, setIsReviewing] = useState<boolean>(false);
  const [reviewProgress, setReviewProgress] = useState<ReviewProgress | null>(null);
  const [reviewCancelledMsg, setReviewCancelledMsg] = useState<string | null>(null);
  const reviewCancelFlagRef = useRef<boolean>(false);

  // Visual / VFX / Accessibility Profile & Modals
  const [vfxProfile, setVfxProfile] = useState<ThemeVfxProfile>(() => loadThemeVfxProfile());
  const [webglLostBanner, setWebglLostBanner] = useState<boolean>(false);
  const [simulateLossToken, setSimulateLossToken] = useState<number>(0);
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [showAboutModal, setShowAboutModal] = useState<boolean>(false);

  // Local Persistence (IndexedDB)
  const [savedGames, setSavedGames] = useState<SavedGameRecord[]>([]);

  // Accessibility Live Announcements
  const [politeAnnouncement, setPoliteAnnouncement] = useState<string>('');
  const [assertiveAnnouncement, setAssertiveAnnouncement] = useState<string>('');

  const activeLiveReqRef = useRef<string | null>(null);
  const botTimerRef = useRef<number | null>(null);

  const activeBot = useMemo(() => getBotProfileById(selectedBotId), [selectedBotId]);
  const currentOpening = useMemo(() => identifyOpening(fenHistory), [fenHistory]);

  // Boot local worker + load saved games + observe prefers-reduced-motion
  useEffect(() => {
    let mounted = true;
    setPoliteAnnouncement('Inicializando motor local de análisis');
    void engineClient.init().then(() => {
      if (mounted) {
        setEngineBooting(false);
        setPoliteAnnouncement('Motor local listo.');
      }
    });
    void listSavedGames().then((rows) => {
      if (mounted) setSavedGames(rows);
    });

    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const handleMq = (e: MediaQueryListEvent) => {
      setVfxProfile((prev) => {
        const next: ThemeVfxProfile = {
          ...prev,
          reducedMotionActive: e.matches,
          particlePreset: e.matches ? 'none' : prev.particlePreset,
          maxParticlesPerCapture: e.matches ? 0 : prev.maxParticlesPerCapture,
        };
        saveThemeVfxProfile(next);
        return next;
      });
    };
    mq?.addEventListener?.('change', handleMq);

    return () => {
      mounted = false;
      mq?.removeEventListener?.('change', handleMq);
      if (botTimerRef.current !== null) window.clearTimeout(botTimerRef.current);
    };
  }, []);

  const updateVfxProfile = useCallback((next: ThemeVfxProfile) => {
    setVfxProfile(next);
    saveThemeVfxProfile(next);
    if (next.rendererMode === 'webgl2') {
      setWebglLostBanner(false);
    }
  }, []);

  // Derived Displayed Board State (live ply vs historical ply scrubber / review ply)
  const isViewingLive = viewPly === gameState.ply;
  const displayedFen = fenHistory[viewPly] ?? gameState.fen;
  const displayedLastMove = viewPly > 0 ? moveDetailsHistory[viewPly - 1] ?? null : null;

  const displayedInCheckSquare = useMemo<Square | null>(() => {
    try {
      const pos = parseFen(displayedFen);
      const isLiveCheck = isViewingLive ? gameState.inCheck : false;
      if (isLiveCheck) {
        const kIdx = findKingIndex(pos, pos.turn);
        return kIdx !== -1 ? indexToSquare(kIdx) : null;
      }
      return null;
    } catch {
      return null;
    }
  }, [displayedFen, isViewingLive, gameState.inCheck]);

  const materialInfo = useMemo(() => getCapturedMaterialDiff(displayedFen), [displayedFen]);

  // Persist current game locally whenever moves or review report change
  const persistCurrentGame = useCallback(
    async (
      state: GameState,
      sans: readonly string[],
      fens: readonly string[],
      report: ReviewReport | null,
    ) => {
      if (state.moveHistoryUci.length === 0) return;
      const opening = identifyOpening(fens);
      const opponentLabel =
        opponentKind === 'bot'
          ? activeBot.displayName
          : opponentKind === 'coach'
            ? `Entrenador (${activeBot.displayName})`
            : opponentKind === 'local_2p'
              ? 'Local 2 Jugadores'
              : 'Análisis Libre';

      const record: SavedGameRecord = {
        id: state.id,
        title:
          opponentKind === 'bot' || opponentKind === 'coach'
            ? `Tú vs ${opponentLabel}`
            : opponentLabel,
        createdAtIso,
        updatedAtIso: new Date().toISOString(),
        opponentKind,
        botId: opponentKind === 'bot' || opponentKind === 'coach' ? activeBot.id : null,
        playerColor,
        initialFen: state.initialFen,
        finalFen: state.fen,
        movesUci: state.moveHistoryUci,
        movesSan: sans,
        outcome: state.outcome,
        openingName: opening ? `${opening.eco} · ${opening.name}` : null,
        reviewReport: report,
      };
      await saveGameRecord(record);
      const rows = await listSavedGames();
      setSavedGames(rows);
    },
    [activeBot.displayName, activeBot.id, createdAtIso, opponentKind, playerColor],
  );

  // Live Engine Evaluation for the currently displayed FEN
  useEffect(() => {
    if (engineBooting) return;
    if (activeLiveReqRef.current) {
      engineClient.cancelRequest(activeLiveReqRef.current);
    }

    let active = true;
    setIsEvaluating(true);
    const { requestId, promise } = engineClient.evaluate({
      fen: displayedFen,
      movesUci: [],
      multiPv: 3,
      maxDepth: 3,
      maxNodes: 24000,
      maxTimeMs: 240,
      mode: 'live',
    });
    activeLiveReqRef.current = requestId;

    void promise.then((res) => {
      if (!active) return;
      setIsEvaluating(false);
      if (res.ok && res.lines.length > 0) {
        setLivePvLines(res.lines);
        const turn = parseFen(displayedFen).turn;
        const topScore = res.lines[0].score;
        setEvalWhiteScore(turn === 'w' ? topScore : flipEvalScore(topScore));
      }
    });

    return () => {
      active = false;
      engineClient.cancelRequest(requestId);
    };
  }, [displayedFen, engineBooting]);

  // Execute a verified LegalMove on live GameState
  const commitLegalMove = useCallback(
    (move: LegalMove, baseState: GameState) => {
      const moverColor = baseState.turn;
      const nextState = applyLegalMoveToState(baseState, move);
      const nextFens = [...fenHistory, nextState.fen];
      const nextSans = [...sanHistory, move.san];
      const nextDetails = [
        ...moveDetailsHistory,
        { from: move.from, to: move.to, isCapture: move.capturedPiece !== null },
      ];

      setGameState(nextState);
      setFenHistory(nextFens);
      setSanHistory(nextSans);
      setMoveDetailsHistory(nextDetails);
      setViewPly(nextState.ply);
      setSelectedSquare(null);
      setCurrentHint(null);
      setMoveNotice(null);
      setReviewReport(null);

      // Audio feedback
      if (nextState.status === 'ended') {
        chessAudio.play('game_end', vfxProfile.audioEnabled, vfxProfile.audioVolume);
      } else if (nextState.inCheck) {
        chessAudio.play('check', vfxProfile.audioEnabled, vfxProfile.audioVolume);
      } else if (move.flags.includes('castle_k') || move.flags.includes('castle_q')) {
        chessAudio.play('castle', vfxProfile.audioEnabled, vfxProfile.audioVolume);
      } else if (move.capturedPiece) {
        chessAudio.play('capture', vfxProfile.audioEnabled, vfxProfile.audioVolume);
      } else {
        chessAudio.play('move', vfxProfile.audioEnabled, vfxProfile.audioVolume);
      }

      // BDD-21 ARIA live move speech announcement in Spanish
      setPoliteAnnouncement(getMoveSpeechSpanish(move, moverColor));

      void persistCurrentGame(nextState, nextSans, nextFens, null);
    },
    [fenHistory, moveDetailsHistory, persistCurrentGame, sanHistory, vfxProfile.audioEnabled, vfxProfile.audioVolume],
  );

  // Automatic Bot Turn Execution
  const isHumanTurn =
    opponentKind === 'local_2p' ||
    opponentKind === 'analysis' ||
    gameState.turn === playerColor;

  useEffect(() => {
    if (engineBooting) return;
    if (gameState.status !== 'active') return;
    if (opponentKind !== 'bot' && opponentKind !== 'coach') return;
    if (gameState.turn === playerColor) return;

    let cancelled = false;
    setIsBotThinking(true);

    const thinkStart = performance.now();
    const { requestId, promise } = engineClient.evaluate({
      fen: gameState.fen,
      movesUci: gameState.moveHistoryUci,
      multiPv: activeBot.multiPv,
      maxDepth: Math.min(activeBot.maxDepth, 4),
      maxNodes: Math.min(activeBot.maxNodes, 35000),
      maxTimeMs: Math.min(activeBot.maxMoveTimeMs, 450),
      mode: 'bot_think',
    });

    void promise.then((res) => {
      if (cancelled) return;
      const elapsed = performance.now() - thinkStart;
      const remainingDelay = Math.max(220, 420 - elapsed);

      botTimerRef.current = window.setTimeout(() => {
        if (cancelled) return;
        setIsBotThinking(false);
        if (!res.ok) return;

        const picked = selectBotMoveFromPvLines(
          activeBot,
          gameState.fen,
          gameState.ply,
          res.lines,
        );
        const targetUci = picked?.uci ?? gameState.legalMoves[0]?.uci;
        const legalMove =
          gameState.legalMoves.find((m) => m.uci === targetUci) ?? gameState.legalMoves[0];
        if (legalMove) {
          commitLegalMove(legalMove, gameState);
        }
      }, remainingDelay);
    });

    return () => {
      cancelled = true;
      setIsBotThinking(false);
      engineClient.cancelRequest(requestId);
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [
    activeBot,
    commitLegalMove,
    engineBooting,
    gameState,
    opponentKind,
    playerColor,
  ]);

  // Human Move Attempt (with Promotion Modal + Blunder Guard BDD-17)
  const executeHumanMoveWithGuard = useCallback(
    async (move: LegalMove) => {
      const guardShouldRun =
        blunderGuardEnabled &&
        (opponentKind === 'coach' || activeSection === 'coach') &&
        gameState.legalMoves.length > 1;

      if (!guardShouldRun) {
        commitLegalMove(move, gameState);
        return;
      }

      // Compute EP_before from live PV1 and EP_after by evaluating resulting position
      const pv1 = livePvLines[0];
      const epBefore = pv1 ? pv1.expectedPoints : 0.5;
      const bestMoveUci = pv1?.movesUci[0] ?? move.uci;

      if (bestMoveUci === move.uci || move.san.endsWith('#')) {
        commitLegalMove(move, gameState);
        return;
      }

      const applied = applyMoveUciToFen(gameState.fen, move.uci);
      if (!applied) {
        commitLegalMove(move, gameState);
        return;
      }

      const { promise } = engineClient.evaluate({
        fen: applied.nextFen,
        movesUci: [],
        multiPv: 1,
        maxDepth: 3,
        maxNodes: 20000,
        maxTimeMs: 220,
        mode: 'live',
      });
      const res = await promise;
      if (!res.ok || res.lines.length === 0) {
        commitLegalMove(move, gameState);
        return;
      }

      const oppScore = res.lines[0].score;
      const myScoreAfter = flipEvalScore(oppScore);
      const epAfter = evalScoreToExpectedPoints(myScoreAfter);
      const epLoss = Math.max(0, epBefore - epAfter);
      const mateAgainst = myScoreAfter.kind === 'mate' && myScoreAfter.value < 0;

      if (epLoss > 0.2 || mateAgainst) {
        const bestLegal = gameState.legalMoves.find((m) => m.uci === bestMoveUci);
        setBlunderPending({
          move,
          epLoss,
          epBefore,
          epAfter,
          bestMoveUci,
          bestMoveSan: bestLegal?.san ?? bestMoveUci,
          reasonText: mateAgainst
            ? 'Esta jugada permite un mate forzado en contra.'
            : 'Existe una continuación mucho más sólida para conservar la ventaja o el equilibrio.',
        });
        return;
      }

      commitLegalMove(move, gameState);
    },
    [activeSection, blunderGuardEnabled, commitLegalMove, gameState, livePvLines, opponentKind],
  );

  const handleSelectSquare = useCallback(
    (sq: Square) => {
      if (!isViewingLive || gameState.status !== 'active' || !isHumanTurn || isBotThinking) return;
      const pos = parseFen(gameState.fen);
      const idx = sq.charCodeAt(0) - 97 + (8 - parseInt(sq[1], 10)) * 8;
      const piece = pos.board[idx];

      if (selectedSquare === sq) {
        setSelectedSquare(null);
        return;
      }
      if (piece && piece.color === gameState.turn) {
        setSelectedSquare(sq);
      } else {
        setSelectedSquare(null);
      }
    },
    [gameState.fen, gameState.status, gameState.turn, isBotThinking, isHumanTurn, isViewingLive, selectedSquare],
  );

  const handleAttemptMove = useCallback(
    (from: Square, to: Square) => {
      if (!isViewingLive || gameState.status !== 'active' || !isHumanTurn || isBotThinking) return;
      const attempt = attemptMoveOnState(gameState, from, to);
      if (attempt.ok) {
        void executeHumanMoveWithGuard(attempt.move);
      } else if (attempt.reason === 'PROMOTION_REQUIRED') {
        setPendingPromotion({ from, to });
      } else {
        chessAudio.play('illegal', vfxProfile.audioEnabled, vfxProfile.audioVolume);
        setMoveNotice(attempt.message);
        setSelectedSquare(null);
        window.setTimeout(() => setMoveNotice(null), 3200);
      }
    },
    [
      executeHumanMoveWithGuard,
      gameState,
      isBotThinking,
      isHumanTurn,
      isViewingLive,
      vfxProfile.audioEnabled,
      vfxProfile.audioVolume,
    ],
  );

  const handleSelectPromotion = (piece: PromotionPiece) => {
    if (!pendingPromotion) return;
    const attempt = attemptMoveOnState(gameState, pendingPromotion.from, pendingPromotion.to, piece);
    setPendingPromotion(null);
    if (attempt.ok) {
      void executeHumanMoveWithGuard(attempt.move);
    }
  };

  // Start a fresh game
  const handleStartNewGame = useCallback(
    (opts: { opponentKind: PlayOpponentKind; botId: string; playerColor: Color; customFen?: string }) => {
      const fen = opts.customFen ?? INITIAL_FEN;
      const fresh = createInitialGameState(makeGameId(), fen);
      setGameState(fresh);
      setFenHistory([fresh.fen]);
      setSanHistory([]);
      setMoveDetailsHistory([]);
      setViewPly(0);
      setCreatedAtIso(new Date().toISOString());
      setOpponentKind(opts.opponentKind);
      setSelectedBotId(opts.botId);
      setPlayerColor(opts.playerColor);
      setOrientation(opts.opponentKind === 'bot' || opts.opponentKind === 'coach' ? opts.playerColor : 'w');
      setSelectedSquare(null);
      setCurrentHint(null);
      setBlunderPending(null);
      setReviewReport(null);
      setReviewCancelledMsg(null);
      setShowNewGameSetup(false);
      if (opts.opponentKind === 'coach') {
        setBlunderGuardEnabled(true);
        setActiveSection('coach');
      } else {
        setActiveSection('play');
      }
      setPoliteAnnouncement('Nueva partida iniciada.');
    },
    [],
  );

  // Load imported PGN
  const handleLoadImportedPgn = useCallback(
    (imported: Extract<PgnImportResult, { ok: true }>) => {
      let state = createInitialGameState(makeGameId(), imported.initialFen);
      const fens: string[] = [state.fen];
      const sans: string[] = [];
      const details: { from: Square; to: Square; isCapture: boolean }[] = [];

      for (const uci of imported.movesUci) {
        const found = state.legalMoves.find((m) => m.uci === uci);
        if (!found) break;
        state = applyLegalMoveToState(state, found);
        fens.push(state.fen);
        sans.push(found.san);
        details.push({
          from: found.from,
          to: found.to,
          isCapture: found.capturedPiece !== null,
        });
      }

      setGameState(state);
      setFenHistory(fens);
      setSanHistory(sans);
      setMoveDetailsHistory(details);
      setViewPly(state.ply);
      setCreatedAtIso(new Date().toISOString());
      setOpponentKind('analysis');
      setSelectedSquare(null);
      setReviewReport(null);
      setActiveSection('review');
      setPoliteAnnouncement(`Partida PGN importada con ${sans.length} medios movimientos.`);
      void persistCurrentGame(state, sans, fens, null);
    },
    [persistCurrentGame],
  );

  // Load custom FEN
  const handleLoadCustomFen = useCallback(
    (fen: string) => {
      handleStartNewGame({
        opponentKind: 'analysis',
        botId: selectedBotId,
        playerColor: 'w',
        customFen: fen,
      });
    },
    [handleStartNewGame, selectedBotId],
  );

  // Load saved game from IndexedDB
  const handleLoadSavedGame = useCallback((saved: SavedGameRecord) => {
    let state = createInitialGameState(saved.id, saved.initialFen);
    const fens: string[] = [state.fen];
    const sans: string[] = [];
    const details: { from: Square; to: Square; isCapture: boolean }[] = [];

    for (const uci of saved.movesUci) {
      const found = state.legalMoves.find((m) => m.uci === uci);
      if (!found) break;
      state = applyLegalMoveToState(state, found);
      fens.push(state.fen);
      sans.push(found.san);
      details.push({
        from: found.from,
        to: found.to,
        isCapture: found.capturedPiece !== null,
      });
    }

    if (saved.outcome && state.status !== 'ended') {
      state = { ...state, status: 'ended', outcome: saved.outcome };
    }

    setGameState(state);
    setFenHistory(fens);
    setSanHistory(sans);
    setMoveDetailsHistory(details);
    setViewPly(state.ply);
    setCreatedAtIso(saved.createdAtIso);
    setOpponentKind(saved.opponentKind);
    if (saved.botId) setSelectedBotId(saved.botId);
    setPlayerColor(saved.playerColor);
    setOrientation(saved.playerColor);
    setReviewReport(saved.reviewReport);
    setSelectedSquare(null);
    setActiveSection(saved.reviewReport ? 'review' : 'play');
  }, []);

  // Run Full Post-Game Review
  const handleStartReview = useCallback(async () => {
    if (gameState.moveHistoryUci.length === 0) return;
    reviewCancelFlagRef.current = false;
    setIsReviewing(true);
    setReviewCancelledMsg(null);
    setReviewProgress({ completedPlies: 0, totalPlies: gameState.moveHistoryUci.length });

    const res = await runFullGameReview({
      gameId: gameState.id,
      initialFen: gameState.initialFen,
      movesUci: gameState.moveHistoryUci,
      depth: 3,
      multiPv: 3,
      isCancelled: () => reviewCancelFlagRef.current,
      onProgress: (p) => setReviewProgress(p),
    });

    setIsReviewing(false);
    if (!res.ok) {
      if (res.cancelled) {
        const msg = 'Análisis cancelado. Puede reanudarlo cuando lo desee.';
        setReviewCancelledMsg(msg);
        setPoliteAnnouncement(msg);
      } else {
        setReviewCancelledMsg(res.message);
      }
      return;
    }

    setReviewReport(res.report);
    setViewPly(res.report.totalPlies);
    const wAcc = res.report.whiteSummary.accuracyPercent ?? 0;
    const bAcc = res.report.blackSummary.accuracyPercent ?? 0;
    setPoliteAnnouncement(
      `Revisión completada. Precisión Blancas ${wAcc.toFixed(1)}%, Negras ${bAcc.toFixed(1)}%.`,
    );
    void persistCurrentGame(gameState, sanHistory, fenHistory, res.report);
  }, [fenHistory, gameState, persistCurrentGame, sanHistory]);

  const handleCancelReview = () => {
    reviewCancelFlagRef.current = true;
  };

  // Coach progressive hint handler
  const handleRequestHint = (level: 1 | 2 | 3) => {
    const hint = buildCoachingHint(displayedFen, level, livePvLines);
    if (hint) {
      setCurrentHint(hint);
      setPoliteAnnouncement(hint.summaryText);
    }
  };

  // BDD-20 WebGL Context Lost -> Canvas 2D fallback in <= 250ms
  const handleWebGlContextLost = useCallback(() => {
    setVfxProfile((prev) => {
      const next: ThemeVfxProfile = {
        ...prev,
        rendererMode: 'canvas2d_fallback',
        usePbrTextures: false,
        particlePreset: 'none',
        maxParticlesPerCapture: 0,
      };
      saveThemeVfxProfile(next);
      return next;
    });
    setWebglLostBanner(true);
    setAssertiveAnnouncement('Modo gráfico cambiado a 2D para mantener la partida activa.');
  }, []);

  // Compute Board Arrows & Highlight Squares (from Review PV, Live PV, or Coach Hint)
  const boardArrows = useMemo<BoardArrow[]>(() => {
    const list: BoardArrow[] = [];

    if (activeSection === 'review' && reviewReport && viewPly > 0) {
      const rec = reviewReport.moves.find((m) => m.ply === viewPly);
      const pv1 = rec?.pvTopLines[0]?.movesUci[0];
      const pv2 = rec?.pvTopLines[1]?.movesUci[0];
      if (pv1 && pv1.length >= 4) {
        list.push({
          from: pv1.slice(0, 2) as Square,
          to: pv1.slice(2, 4) as Square,
          color: '#10B981',
          opacity: 0.88,
        });
      }
      if (pv2 && pv2.length >= 4) {
        list.push({
          from: pv2.slice(0, 2) as Square,
          to: pv2.slice(2, 4) as Square,
          color: '#38BDF8',
          opacity: 0.55,
        });
      }
      return list;
    }

    if (currentHint?.recommendedMoveUci && currentHint.recommendedMoveUci.length >= 4) {
      list.push({
        from: currentHint.recommendedMoveUci.slice(0, 2) as Square,
        to: currentHint.recommendedMoveUci.slice(2, 4) as Square,
        color: '#38BDF8',
        opacity: 0.9,
      });
    } else if (showLiveArrows && livePvLines[0]?.movesUci[0]?.length >= 4) {
      const u = livePvLines[0].movesUci[0];
      list.push({
        from: u.slice(0, 2) as Square,
        to: u.slice(2, 4) as Square,
        color: '#C9A25B',
        opacity: 0.82,
      });
    }
    return list;
  }, [activeSection, currentHint, livePvLines, reviewReport, showLiveArrows, viewPly]);

  const highlightSquares = useMemo<readonly Square[]>(() => {
    return currentHint?.highlightSquares ?? [];
  }, [currentHint]);

  const activePlyClassification: ClassificationCode | null = useMemo(() => {
    if (!reviewReport || viewPly === 0) return null;
    return reviewReport.moves.find((m) => m.ply === viewPly)?.classification ?? null;
  }, [reviewReport, viewPly]);

  const currentPgnText = useMemo(() => {
    const whiteName =
      opponentKind === 'bot' || opponentKind === 'coach'
        ? playerColor === 'w'
          ? 'Jugador'
          : activeBot.displayName
        : 'Blancas';
    const blackName =
      opponentKind === 'bot' || opponentKind === 'coach'
        ? playerColor === 'b'
          ? 'Jugador'
          : activeBot.displayName
        : 'Negras';
    return exportPgn(gameState, sanHistory, {
      whiteName,
      blackName,
      opening: currentOpening ? `${currentOpening.eco} ${currentOpening.name}` : null,
    });
  }, [activeBot.displayName, currentOpening, gameState, opponentKind, playerColor, sanHistory]);

  // Top & Bottom Player Display Info based on board orientation
  const topColor: Color = orientation === 'w' ? 'b' : 'w';
  const bottomColor: Color = orientation;

  const getPlayerLabel = (side: Color) => {
    if (opponentKind === 'bot' || opponentKind === 'coach') {
      if (side === playerColor) {
        return { name: 'Tú', sub: side === 'w' ? 'Blancas' : 'Negras', isBot: false };
      }
      return {
        name: activeBot.displayName,
        sub: `Elo ${activeBot.targetElo} · ${BOT_STYLE_LABELS_ES[activeBot.style]}`,
        isBot: true,
      };
    }
    return {
      name: side === 'w' ? 'Blancas' : 'Negras',
      sub: opponentKind === 'analysis' ? 'Análisis libre' : 'Turno local',
      isBot: false,
    };
  };

  const topInfo = getPlayerLabel(topColor);
  const bottomInfo = getPlayerLabel(bottomColor);

  const outcomeBannerText = useMemo(() => {
    if (!gameState.outcome) return null;
    if (gameState.outcome.kind === 'checkmate') {
      return `Jaque mate · Ganan ${gameState.outcome.winner === 'w' ? 'Blancas' : 'Negras'}`;
    }
    if (gameState.outcome.kind === 'resignation') {
      return `Rendición · Ganan ${gameState.outcome.winner === 'w' ? 'Blancas' : 'Negras'}`;
    }
    return `Tablas · ${DRAW_REASON_LABEL_ES[gameState.outcome.reason]}`;
  }, [gameState.outcome]);

  // Pair SAN moves into full move rows for classic algebraic ledger
  const moveRows = useMemo(() => {
    const rows: {
      num: number;
      white?: { san: string; ply: number; cls?: ClassificationCode };
      black?: { san: string; ply: number; cls?: ClassificationCode };
    }[] = [];
    for (let i = 0; i < sanHistory.length; i += 2) {
      const wPly = i + 1;
      const bPly = i + 2;
      rows.push({
        num: Math.floor(i / 2) + 1,
        white: {
          san: sanHistory[i],
          ply: wPly,
          cls: reviewReport?.moves.find((m) => m.ply === wPly)?.classification,
        },
        black:
          i + 1 < sanHistory.length
            ? {
                san: sanHistory[i + 1],
                ply: bPly,
                cls: reviewReport?.moves.find((m) => m.ply === bPly)?.classification,
              }
            : undefined,
      });
    }
    return rows;
  }, [reviewReport, sanHistory]);

  return (
    <div
      className={`min-h-screen flex flex-col bg-[#121419] text-[#F2EFE9] ${
        vfxProfile.highContrastMode ? 'high-contrast' : ''
      } ${vfxProfile.reducedMotionActive ? 'reduced-motion' : ''}`}
    >
      {/* Visually hidden ARIA live regions (BDD-21 & Section 6.1) */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {politeAnnouncement}
      </div>
      <div className="sr-only" role="alert" aria-live="assertive" aria-atomic="true">
        {assertiveAnnouncement}
      </div>

      {/* Strict 3-Zone Top Navigation Bar Contract */}
      <header className="h-14 shrink-0 px-4 sm:px-6 border-b border-white/10 bg-[#15181F] flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveSection('play');
          }}
          className="font-display text-lg font-bold tracking-tight text-[#F2EFE9] whitespace-nowrap shrink-0"
        >
          MarChessApp
        </a>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav
          aria-label="Secciones principales"
          className="flex items-center gap-5 sm:gap-7 overflow-x-auto text-sm font-medium"
        >
          {(
            [
              { id: 'play', label: 'Jugar' },
              { id: 'coach', label: 'Entrenador' },
              { id: 'review', label: 'Revisión' },
              { id: 'pgn', label: 'PGN' },
              { id: 'history', label: 'Historial' },
            ] as const
          ).map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection(item.id);
                  if (item.id === 'play') setShowNewGameSetup(false);
                }}
                className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  active
                    ? 'border-[#C9A25B] text-[#F2EFE9]'
                    : 'border-transparent text-[#9BA3B4] hover:text-[#F2EFE9]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action CTA */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveSection('play');
              setShowNewGameSetup(true);
            }}
            className="px-4 py-2 rounded-md text-xs font-semibold bg-[#C9A25B] text-[#121419] hover:bg-[#D8B46E] transition-colors whitespace-nowrap shrink-0"
          >
            Nueva partida
          </button>
        </div>
      </header>

      {/* Critical WebGL Fallback Banner (BDD-20 & Section 6.1) */}
      {webglLostBanner && (
        <div
          role="alert"
          className="px-4 sm:px-6 py-2.5 bg-[#2A2016] border-b border-[#C9A25B]/45 flex flex-wrap items-center justify-between gap-3 text-xs text-[#F2EFE9]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#E2BC72] shrink-0" />
            <span>
              Modo gráfico cambiado a 2D por pérdida de contexto WebGL. Tu partida permanece intacta.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              updateVfxProfile({
                ...vfxProfile,
                rendererMode: 'webgl2',
                usePbrTextures: true,
              });
            }}
            className="px-3 py-1 rounded bg-[#C9A25B] text-[#121419] font-semibold whitespace-nowrap shrink-0"
          >
            Reintentar 3D
          </button>
        </div>
      )}

      {/* Main Responsive Workspace (1440px native 2-column layout) */}
      <main className="flex-1 min-h-0 max-w-[1480px] w-full mx-auto px-3 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-[1fr_400px] xl:grid-cols-[1fr_430px] gap-5 items-stretch">
        {/* LEFT COLUMN: Dominant Board Stage + Live EvalBar + Compact Controls */}
        <section className="flex flex-col min-h-[540px] lg:h-[calc(100vh-5.5rem)] gap-2.5">
          {/* Top Player Strip */}
          <div className="flex items-center justify-between gap-3 px-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {topInfo.isBot ? (
                <BotEmblem
                  avatarAssetId={activeBot.avatarAssetId}
                  elo={activeBot.targetElo}
                  size={32}
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-[#222630] border border-white/10 flex items-center justify-center shrink-0">
                  <ChessPieceSvg type="k" color={topColor} size={22} />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#F2EFE9] truncate">
                  {topInfo.name}
                  {isBotThinking && topColor === gameState.turn && (
                    <span className="ml-2 text-xs font-normal text-[#C9A25B]">Pensando...</span>
                  )}
                </div>
                <div className="text-[11px] text-[#9BA3B4] truncate">{topInfo.sub}</div>
              </div>
            </div>

            {/* Captured material by top player */}
            <div className="flex items-center gap-1 text-xs font-mono tabular-nums text-[#9BA3B4]">
              {(topColor === 'w' ? materialInfo.whiteCaptured : materialInfo.blackCaptured)
                .slice(0, 10)
                .map((p, idx) => (
                  <ChessPieceSvg
                    key={`${p}-${idx}`}
                    type={p}
                    color={oppositeColor(topColor)}
                    size={16}
                  />
                ))}
              {topColor === 'w' && materialInfo.whiteAdvantage > 0 && (
                <span className="ml-1 text-[#E2BC72]">+{materialInfo.whiteAdvantage}</span>
              )}
              {topColor === 'b' && materialInfo.whiteAdvantage < 0 && (
                <span className="ml-1 text-[#E2BC72]">+{Math.abs(materialInfo.whiteAdvantage)}</span>
              )}
            </div>
          </div>

          {/* Board Viewport + Live Win% Bar */}
          <div className="flex-1 min-h-[380px] flex items-stretch gap-2.5 sm:gap-3">
            <EvalBar
              scoreWhitePerspective={evalWhiteScore}
              isCheckmate={gameState.outcome?.kind === 'checkmate'}
              checkmateWinner={
                gameState.outcome?.kind === 'checkmate' ? gameState.outcome.winner : null
              }
              orientation={orientation}
              isEvaluating={isEvaluating}
              reducedMotion={vfxProfile.reducedMotionActive}
            />

            <div className="flex-1 min-w-0 relative rounded-xl bg-[#161920] border border-white/10 overflow-hidden flex items-center justify-center">
              {vfxProfile.rendererMode === 'webgl2' ? (
                <ChessBoard3D
                  fen={displayedFen}
                  orientation={orientation}
                  legalMoves={isViewingLive ? gameState.legalMoves : []}
                  selectedSquare={selectedSquare}
                  lastMove={displayedLastMove}
                  inCheckSquare={displayedInCheckSquare}
                  highlightSquares={highlightSquares}
                  arrows={boardArrows}
                  interactive={isViewingLive && gameState.status === 'active' && isHumanTurn && !isBotThinking}
                  usePbrTextures={vfxProfile.usePbrTextures}
                  textureResolution={vfxProfile.textureResolution}
                  particlePreset={vfxProfile.particlePreset}
                  maxParticlesPerCapture={vfxProfile.maxParticlesPerCapture}
                  reducedMotion={vfxProfile.reducedMotionActive}
                  highContrast={vfxProfile.highContrastMode}
                  simulateLossToken={simulateLossToken}
                  onSelectSquare={handleSelectSquare}
                  onAttemptMove={handleAttemptMove}
                  onContextLost={handleWebGlContextLost}
                />
              ) : (
                <ChessBoard2D
                  fen={displayedFen}
                  orientation={orientation}
                  legalMoves={isViewingLive ? gameState.legalMoves : []}
                  selectedSquare={selectedSquare}
                  lastMove={displayedLastMove}
                  inCheckSquare={displayedInCheckSquare}
                  highlightSquares={highlightSquares}
                  arrows={boardArrows}
                  lastMoveClassification={activePlyClassification}
                  interactive={isViewingLive && gameState.status === 'active' && isHumanTurn && !isBotThinking}
                  highContrast={vfxProfile.highContrastMode}
                  reducedMotion={vfxProfile.reducedMotionActive}
                  onSelectSquare={handleSelectSquare}
                  onAttemptMove={handleAttemptMove}
                />
              )}

              {/* Engine Boot Notice (non-blocking, solid surface, zero backdrop-blur) */}
              {engineBooting && (
                <div
                  role="status"
                  className="absolute top-3 left-3 px-3 py-1.5 rounded-md bg-[#121419] border border-white/15 text-xs text-[#E5DFD3]"
                >
                  Inicializando motor local de análisis...
                </div>
              )}

              {/* Illegal move / Castle through check feedback */}
              {moveNotice && (
                <div
                  role="alert"
                  className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-2 rounded-md bg-[#2A1818] border border-[#DC2626]/60 text-xs text-[#FECACA] shadow-lg max-w-[90%] text-center"
                >
                  {moveNotice}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Player Strip */}
          <div className="flex items-center justify-between gap-3 px-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {bottomInfo.isBot ? (
                <BotEmblem
                  avatarAssetId={activeBot.avatarAssetId}
                  elo={activeBot.targetElo}
                  size={32}
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-[#222630] border border-white/10 flex items-center justify-center shrink-0">
                  <ChessPieceSvg type="k" color={bottomColor} size={22} />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#F2EFE9] truncate">
                  {bottomInfo.name}
                  {gameState.status === 'active' && gameState.turn === bottomColor && (
                    <span className="ml-2 text-xs font-normal text-[#E2BC72]">Tu turno</span>
                  )}
                </div>
                <div className="text-[11px] text-[#9BA3B4] truncate">
                  {currentOpening ? `${currentOpening.eco} · ${currentOpening.name}` : bottomInfo.sub}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 text-xs font-mono tabular-nums text-[#9BA3B4]">
              {(bottomColor === 'w' ? materialInfo.whiteCaptured : materialInfo.blackCaptured)
                .slice(0, 10)
                .map((p, idx) => (
                  <ChessPieceSvg
                    key={`${p}-${idx}`}
                    type={p}
                    color={oppositeColor(bottomColor)}
                    size={16}
                  />
                ))}
              {bottomColor === 'w' && materialInfo.whiteAdvantage > 0 && (
                <span className="ml-1 text-[#E2BC72]">+{materialInfo.whiteAdvantage}</span>
              )}
              {bottomColor === 'b' && materialInfo.whiteAdvantage < 0 && (
                <span className="ml-1 text-[#E2BC72]">
                  +{Math.abs(materialInfo.whiteAdvantage)}
                </span>
              )}
            </div>
          </div>

          {/* Unified Compact Bottom Board Toolbar (zero viewport occlusion) */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#181B22] border border-white/10">
            {/* Ply navigation */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Ir al inicio"
                disabled={viewPly === 0}
                onClick={() => setViewPly(0)}
                className="p-1.5 rounded text-[#D1D5DB] hover:bg-white/8 disabled:opacity-35"
              >
                <ChevronFirst className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Jugada anterior"
                disabled={viewPly === 0}
                onClick={() => setViewPly((p) => Math.max(0, p - 1))}
                className="p-1.5 rounded text-[#D1D5DB] hover:bg-white/8 disabled:opacity-35"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-mono tabular-nums text-[#9BA3B4] whitespace-nowrap">
                {viewPly}/{gameState.ply}
              </span>
              <button
                type="button"
                aria-label="Jugada siguiente"
                disabled={viewPly >= gameState.ply}
                onClick={() => setViewPly((p) => Math.min(gameState.ply, p + 1))}
                className="p-1.5 rounded text-[#D1D5DB] hover:bg-white/8 disabled:opacity-35"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Ir a la última jugada"
                disabled={viewPly >= gameState.ply}
                onClick={() => setViewPly(gameState.ply)}
                className="p-1.5 rounded text-[#D1D5DB] hover:bg-white/8 disabled:opacity-35"
              >
                <ChevronLast className="w-4 h-4" />
              </button>
            </div>

            {/* Game & Display Utilities */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs text-[#D6D3CD] hover:bg-white/8 whitespace-nowrap"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Girar
              </button>

              <button
                type="button"
                onClick={() =>
                  updateVfxProfile({
                    ...vfxProfile,
                    rendererMode:
                      vfxProfile.rendererMode === 'webgl2' ? 'canvas2d_fallback' : 'webgl2',
                  })
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs text-[#D6D3CD] hover:bg-white/8 whitespace-nowrap"
              >
                {vfxProfile.rendererMode === 'webgl2' ? (
                  <>
                    <Grid2x2 className="w-3.5 h-3.5" />
                    Vista 2D
                  </>
                ) : (
                  <>
                    <Box className="w-3.5 h-3.5" />
                    Vista 3D
                  </>
                )}
              </button>

              {gameState.status === 'active' && gameState.drawClaimAvailable.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const reason = gameState.drawClaimAvailable[0];
                    const ended = endGameByDraw(gameState, reason);
                    setGameState(ended);
                    chessAudio.play('game_end', vfxProfile.audioEnabled, vfxProfile.audioVolume);
                    setPoliteAnnouncement(`Tablas reclamadas por ${DRAW_REASON_LABEL_ES[reason]}.`);
                    void persistCurrentGame(ended, sanHistory, fenHistory, reviewReport);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-semibold bg-[#C9A25B]/20 text-[#E2BC72] border border-[#C9A25B]/45 hover:bg-[#C9A25B]/30 whitespace-nowrap"
                >
                  <Handshake className="w-3.5 h-3.5" />
                  Reclamar tablas
                </button>
              )}

              {gameState.status === 'active' && gameState.ply > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const ended = endGameByDraw(gameState, 'agreement');
                      setGameState(ended);
                      chessAudio.play('game_end', vfxProfile.audioEnabled, vfxProfile.audioVolume);
                      setPoliteAnnouncement('Partida finalizada en tablas por acuerdo.');
                      void persistCurrentGame(ended, sanHistory, fenHistory, reviewReport);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs text-[#D6D3CD] hover:bg-white/8 whitespace-nowrap"
                  >
                    <Handshake className="w-3.5 h-3.5" />
                    Tablas
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const resignSide =
                        opponentKind === 'bot' || opponentKind === 'coach'
                          ? playerColor
                          : gameState.turn;
                      const ended = endGameByResignation(gameState, resignSide);
                      setGameState(ended);
                      chessAudio.play('game_end', vfxProfile.audioEnabled, vfxProfile.audioVolume);
                      setPoliteAnnouncement('Partida finalizada por rendición.');
                      void persistCurrentGame(ended, sanHistory, fenHistory, reviewReport);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs text-[#FCA5A5] hover:bg-[#2A1818] whitespace-nowrap"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Rendirse
                  </button>
                </>
              )}

              <button
                type="button"
                aria-label="Ajustes de gráficos y accesibilidad"
                onClick={() => setShowSettingsModal(true)}
                className="p-1.5 rounded text-[#D6D3CD] hover:bg-white/8"
              >
                <Sliders className="w-4 h-4" />
              </button>

              <button
                type="button"
                aria-label="Acerca de y licencias"
                onClick={() => setShowAboutModal(true)}
                className="p-1.5 rounded text-[#D6D3CD] hover:bg-white/8"
              >
                <Info className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Contextual Workspace Sidebar */}
        <aside className="rounded-xl bg-[#181B22] border border-white/10 p-4 flex flex-col min-h-[460px] lg:h-[calc(100vh-5.5rem)] overflow-hidden">
          {activeSection === 'play' && (
            <div className="flex flex-col h-full gap-4">
              {/* Switch between Active Match Ledger & New Match / Bot Selector */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#F2EFE9]">
                    {showNewGameSetup ? 'Configurar Partida' : 'Planilla de Jugadas'}
                  </h2>
                  <p className="text-xs text-[#9BA3B4] mt-0.5">
                    {showNewGameSetup
                      ? 'Elige modalidad y arquetipo de bot'
                      : `${gameState.ply} plies · ${
                          gameState.status === 'ended'
                            ? 'Finalizada'
                            : `Turno de ${gameState.turn === 'w' ? 'Blancas' : 'Negras'}`
                        }`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewGameSetup((v) => !v)}
                  className="px-3 py-1.5 rounded-md text-xs font-medium bg-[#252A34] text-[#F2EFE9] hover:bg-[#313745] whitespace-nowrap shrink-0"
                >
                  {showNewGameSetup ? 'Ver planilla' : 'Cambiar rival'}
                </button>
              </div>

              {showNewGameSetup ? (
                <BotSelectorPanel
                  selectedBotId={selectedBotId}
                  opponentKind={opponentKind}
                  playerColor={playerColor}
                  onStartGame={(opts) => handleStartNewGame(opts)}
                />
              ) : (
                <>
                  {/* Outcome Summary Banner */}
                  {outcomeBannerText && (
                    <div className="p-3.5 rounded-lg bg-[#22201A] border border-[#C9A25B]/50 space-y-2.5">
                      <div className="text-sm font-semibold text-[#F2EFE9]">
                        {outcomeBannerText}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSection('review');
                            void handleStartReview();
                          }}
                          className="flex-1 py-2 px-3 rounded-md text-xs font-semibold bg-[#C9A25B] text-[#121419] hover:bg-[#D8B46E] whitespace-nowrap"
                        >
                          Revisar partida
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowNewGameSetup(true)}
                          className="py-2 px-3 rounded-md text-xs font-medium bg-[#262B36] text-[#F2EFE9] hover:bg-[#323846] whitespace-nowrap"
                        >
                          Revancha
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Algebraic SAN Move List */}
                  <div className="flex-1 min-h-0 overflow-y-auto rounded-lg bg-[#13161C] border border-white/8">
                    {moveRows.length === 0 ? (
                      <div className="p-4 text-xs text-[#9BA3B4] leading-relaxed space-y-3">
                        <p>
                          Realiza una jugada en el tablero (clic, arrastre o teclado con flechas +
                          Enter en vista 2D) para comenzar la partida.
                        </p>
                        <p>
                          Rival actual:{' '}
                          <span className="text-[#F2EFE9] font-medium">
                            {opponentKind === 'bot'
                              ? `${activeBot.displayName} (Elo ${activeBot.targetElo})`
                              : opponentKind === 'coach'
                                ? `Entrenador + ${activeBot.displayName}`
                                : opponentKind === 'local_2p'
                                  ? '2 Jugadores locales'
                                  : 'Tablero de análisis libre'}
                          </span>
                          .
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-white/5 text-xs font-mono tabular-nums">
                        {moveRows.map((row) => (
                          <div
                            key={row.num}
                            className="grid grid-cols-[44px_1fr_1fr] items-center px-2 py-1"
                          >
                            <span className="text-[#64748B] pl-1">{row.num}.</span>
                            {row.white && (
                              <button
                                type="button"
                                onClick={() => setViewPly(row.white!.ply)}
                                className={`flex items-center gap-1.5 px-2 py-1 rounded text-left ${
                                  viewPly === row.white.ply
                                    ? 'bg-[#C9A25B]/25 text-[#F2EFE9]'
                                    : 'text-[#E5DFD3] hover:bg-white/5'
                                }`}
                              >
                                {row.white.cls && (
                                  <ClassificationIcon code={row.white.cls} size={14} />
                                )}
                                <span>{row.white.san}</span>
                              </button>
                            )}
                            {row.black ? (
                              <button
                                type="button"
                                onClick={() => setViewPly(row.black!.ply)}
                                className={`flex items-center gap-1.5 px-2 py-1 rounded text-left ${
                                  viewPly === row.black.ply
                                    ? 'bg-[#C9A25B]/25 text-[#F2EFE9]'
                                    : 'text-[#D1D5DB] hover:bg-white/5'
                                }`}
                              >
                                {row.black.cls && (
                                  <ClassificationIcon code={row.black.cls} size={14} />
                                )}
                                <span>{row.black.san}</span>
                              </button>
                            ) : (
                              <span />
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quick bottom actions inside Play sidebar */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveSection('coach')}
                      className="py-2 px-3 rounded-md text-xs font-medium bg-[#222731] text-[#F2EFE9] border border-white/10 hover:bg-[#2B313E] whitespace-nowrap"
                    >
                      Pedir pista
                    </button>
                    <button
                      type="button"
                      disabled={gameState.ply === 0}
                      onClick={() => {
                        setActiveSection('review');
                        if (!reviewReport && !isReviewing) {
                          void handleStartReview();
                        }
                      }}
                      className="py-2 px-3 rounded-md text-xs font-medium bg-[#222731] text-[#F2EFE9] border border-white/10 hover:bg-[#2B313E] disabled:opacity-40 whitespace-nowrap"
                    >
                      Analizar partida
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {activeSection === 'coach' && (
            <CoachPanel
              blunderGuardEnabled={blunderGuardEnabled}
              showLiveArrows={showLiveArrows}
              currentHint={currentHint}
              livePvLines={livePvLines}
              isEvaluating={isEvaluating}
              canRequestHint={gameState.status === 'active'}
              onToggleBlunderGuard={setBlunderGuardEnabled}
              onToggleLiveArrows={setShowLiveArrows}
              onRequestHint={handleRequestHint}
              onClearHint={() => setCurrentHint(null)}
            />
          )}

          {activeSection === 'review' && (
            <ReviewPanel
              report={reviewReport}
              isAnalyzing={isReviewing}
              progress={reviewProgress}
              cancelledMessage={reviewCancelledMsg}
              totalMovesInGame={gameState.moveHistoryUci.length}
              activeReviewPly={viewPly > 0 ? viewPly : null}
              onStartReview={() => void handleStartReview()}
              onCancelReview={handleCancelReview}
              onSelectPly={(ply) => setViewPly(ply)}
            />
          )}

          {activeSection === 'pgn' && (
            <PgnFenPanel
              currentFen={displayedFen}
              currentPgn={currentPgnText}
              onLoadImportedPgn={handleLoadImportedPgn}
              onLoadFen={handleLoadCustomFen}
            />
          )}

          {activeSection === 'history' && (
            <HistoryPanel
              games={savedGames}
              currentGameId={gameState.id}
              onLoadGame={handleLoadSavedGame}
              onDeleteGame={(id) => {
                void deleteGameRecord(id).then(async () => {
                  setSavedGames(await listSavedGames());
                });
              }}
            />
          )}
        </aside>
      </main>

      {/* Modals */}
      {pendingPromotion && (
        <PromotionModal
          color={gameState.turn}
          onSelect={handleSelectPromotion}
          onCancel={() => setPendingPromotion(null)}
        />
      )}

      {blunderPending && (
        <BlunderGuardModal
          pending={blunderPending}
          onReconsider={() => {
            setBlunderPending(null);
            setSelectedSquare(null);
          }}
          onConfirmAnyway={() => {
            const moveToPlay = blunderPending.move;
            setBlunderPending(null);
            commitLegalMove(moveToPlay, gameState);
          }}
        />
      )}

      {showSettingsModal && (
        <VisualSettingsModal
          profile={vfxProfile}
          onUpdate={updateVfxProfile}
          onSimulateWebGlLoss={() => setSimulateLossToken((n) => n + 1)}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {showAboutModal && <AboutLicensesModal onClose={() => setShowAboutModal(false)} />}
    </div>
  );
}
