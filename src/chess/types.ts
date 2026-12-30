export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';
export type Square = `${'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h'}${'1' | '2' | '3' | '4' | '5' | '6' | '7' | '8'}`;

export type DrawReason =
  | 'stalemate'
  | 'threefold_repetition'
  | 'fifty_move_rule'
  | 'insufficient_material'
  | 'agreement';

export type GameOutcome =
  | { readonly kind: 'checkmate'; readonly winner: Color }
  | { readonly kind: 'resignation'; readonly winner: Color }
  | { readonly kind: 'draw'; readonly reason: DrawReason };

export type CastlingRights = {
  readonly whiteKingSide: boolean;
  readonly whiteQueenSide: boolean;
  readonly blackKingSide: boolean;
  readonly blackQueenSide: boolean;
};

export interface LegalMove {
  readonly from: Square;
  readonly to: Square;
  readonly uci: string;
  readonly san: string;
  readonly piece: PieceType;
  readonly capturedPiece: PieceType | null;
  readonly promotion: PromotionPiece | null;
  readonly flags: readonly ('normal' | 'capture' | 'en_passant' | 'castle_k' | 'castle_q' | 'promotion')[];
}

export interface GameState {
  readonly id: string;
  readonly fen: string;
  readonly initialFen: string;
  readonly turn: Color;
  readonly ply: number;
  readonly halfMoveClock: number;
  readonly fullMoveNumber: number;
  readonly castling: CastlingRights;
  readonly enPassantTarget: Square | null;
  readonly inCheck: boolean;
  readonly status: 'idle' | 'active' | 'paused' | 'ended';
  readonly outcome: GameOutcome | null;
  readonly drawClaimAvailable: readonly DrawReason[];
  readonly moveHistoryUci: readonly string[];
  readonly legalMoves: readonly LegalMove[];
  readonly positionHashCounts: Readonly<Record<string, number>>;
}

export type EvalScore =
  | { readonly kind: 'cp'; readonly value: number }
  | { readonly kind: 'mate'; readonly value: number };

export interface PvLine {
  readonly rank: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  readonly score: EvalScore;
  readonly winPercent: number;
  readonly expectedPoints: number;
  readonly displayLabel: string;
  readonly depth: number;
  readonly nodes: number;
  readonly movesUci: readonly string[];
}

export interface EngineEvalRequest {
  readonly requestId: string;
  readonly fen: string;
  readonly movesUci: readonly string[];
  readonly multiPv: number;
  readonly maxDepth: number;
  readonly maxNodes: number;
  readonly maxTimeMs: number;
  readonly mode: 'live' | 'review' | 'bot_think';
}

export type EngineEvalResponse =
  | {
      readonly ok: true;
      readonly requestId: string;
      readonly fen: string;
      readonly elapsedMs: number;
      readonly threadsUsed: number;
      readonly lines: readonly PvLine[];
    }
  | {
      readonly ok: false;
      readonly requestId: string;
      readonly errorCode: 'WASM_NOT_READY' | 'CANCELLED' | 'TIMEOUT' | 'INVALID_FEN' | 'ENGINE_CRASH';
      readonly message: string;
      readonly recoverable: boolean;
    };

export type BotStyle =
  | 'aggressive'
  | 'positional'
  | 'chaotic'
  | 'gambiteer'
  | 'endgame'
  | 'archetype_creator'
  | 'engine_max';

export interface BotProfile {
  readonly id: string;
  readonly displayName: string;
  readonly description: string;
  readonly targetElo: number;
  readonly style: BotStyle;
  readonly licenseStatus: 'fictional' | 'licensed';
  readonly avatarAssetId: string;
  readonly bookId: string | null;
  readonly bookMaxPly: number;
  readonly multiPv: number;
  readonly softmaxTemp: number;
  readonly maxDepth: number;
  readonly maxNodes: number;
  readonly maxMoveTimeMs: number;
  readonly deliberateBlunderRate: number;
  readonly maxCpLossCap: number;
}

export type ClassificationCode =
  | 'forced'
  | 'mate'
  | 'book'
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'miss'
  | 'mistake'
  | 'blunder';

export type TacticalMotif =
  | 'hanging_piece'
  | 'fork'
  | 'pin'
  | 'skewer'
  | 'discovered_attack'
  | 'back_rank'
  | 'promotion_race'
  | 'king_safety'
  | 'control_center'
  | 'material_sacrifice'
  | 'missed_tactic';

export interface MoveClassificationRecord {
  readonly ply: number;
  readonly color: Color;
  readonly moveUci: string;
  readonly moveSan: string;
  readonly fenBefore: string;
  readonly fenAfter: string;
  readonly numLegalMoves: number;
  readonly epBefore: number;
  readonly epBest: number;
  readonly epSecond: number | null;
  readonly epAfter: number;
  readonly epLoss: number;
  readonly cpLossClamped: number;
  readonly evalBefore: EvalScore;
  readonly evalAfter: EvalScore;
  readonly isMaterialSacrifice: boolean;
  readonly isMissedOpportunity: boolean;
  readonly classification: ClassificationCode;
  readonly moveAccuracy: number;
  readonly tacticalMotifs: readonly TacticalMotif[];
  readonly pvTopLines: readonly PvLine[];
}

export interface PlayerAccuracySummary {
  readonly color: Color;
  readonly accuracyPercent: number | null;
  readonly acpl: number;
  readonly estimatedPerformanceElo: number;
  readonly counts: Readonly<Record<ClassificationCode, number>>;
}

export interface ReviewReport {
  readonly gameId: string;
  readonly analyzedAtIso: string;
  readonly engineDepth: number;
  readonly multiPv: number;
  readonly totalPlies: number;
  readonly analysisDurationMs: number;
  readonly whiteSummary: PlayerAccuracySummary;
  readonly blackSummary: PlayerAccuracySummary;
  readonly moves: readonly MoveClassificationRecord[];
}

export interface CoachingHint {
  readonly hintId: string;
  readonly fen: string;
  readonly level: 1 | 2 | 3;
  readonly motif: TacticalMotif;
  readonly summaryText: string;
  readonly highlightSquares: readonly Square[];
  readonly recommendedMoveUci: string | null;
  readonly expectedLineUci: readonly string[];
  readonly expectedPointsGain: number;
}

export type PgnImportErrorCode =
  | 'EMPTY_INPUT'
  | 'SIZE_LIMIT_EXCEEDED'
  | 'MALFORMED_PGN'
  | 'UNSAFE_CONTENT_DETECTED'
  | 'INVALID_FEN'
  | 'ILLEGAL_MOVE_SEQUENCE'
  | 'MAX_PLY_EXCEEDED';

export type PgnImportResult =
  | {
      readonly ok: true;
      readonly headers: Readonly<Record<string, string>>;
      readonly initialFen: string;
      readonly movesUci: readonly string[];
      readonly movesSan: readonly string[];
      readonly byteLength: number;
    }
  | {
      readonly ok: false;
      readonly errorCode: PgnImportErrorCode;
      readonly message: string;
      readonly lineNumber: number | null;
      readonly columnNumber: number | null;
    };

export interface ThemeVfxProfile {
  readonly id: string;
  readonly label: string;
  readonly rendererMode: 'webgl2' | 'canvas2d_fallback';
  readonly usePbrTextures: boolean;
  readonly textureResolution: 512 | 1024;
  readonly particlePreset: 'none' | 'subtle' | 'standard';
  readonly maxParticlesPerCapture: number;
  readonly cameraShakeEnabled: boolean;
  readonly audioEnabled: boolean;
  readonly audioVolume: number;
  readonly reducedMotionActive: boolean;
  readonly highContrastMode: boolean;
}

export interface PieceOnBoard {
  readonly type: PieceType;
  readonly color: Color;
}

export type WorkspaceSection = 'play' | 'coach' | 'review' | 'pgn' | 'history';

export type PlayOpponentKind = 'bot' | 'coach' | 'local_2p' | 'analysis';

export interface BoardArrow {
  readonly from: Square;
  readonly to: Square;
  readonly color: string;
  readonly label?: string;
  readonly opacity?: number;
}

export interface SavedGameRecord {
  readonly id: string;
  readonly title: string;
  readonly createdAtIso: string;
  readonly updatedAtIso: string;
  readonly opponentKind: PlayOpponentKind;
  readonly botId: string | null;
  readonly playerColor: Color;
  readonly initialFen: string;
  readonly finalFen: string;
  readonly movesUci: readonly string[];
  readonly movesSan: readonly string[];
  readonly outcome: GameOutcome | null;
  readonly openingName: string | null;
  readonly reviewReport: ReviewReport | null;
}

export interface BlunderGuardPending {
  readonly move: LegalMove;
  readonly epLoss: number;
  readonly epBefore: number;
  readonly epAfter: number;
  readonly bestMoveUci: string;
  readonly bestMoveSan: string;
  readonly reasonText: string;
}
