import React, { useState } from 'react';
import { Check, Copy, Download, FileUp, ShieldAlert } from 'lucide-react';
import { importPgnStrict } from '../chess/pgn';
import { validateFen } from '../chess/rules';
import type { PgnImportResult } from '../chess/types';

interface PgnFenPanelProps {
  readonly currentFen: string;
  readonly currentPgn: string;
  readonly onLoadImportedPgn: (res: Extract<PgnImportResult, { ok: true }>) => void;
  readonly onLoadFen: (fen: string) => void;
}

const SAMPLE_PGNS = [
  {
    label: 'Apertura Italiana Clásica',
    pgn: `[Event "Ejemplo Clásico"]\n[White "Blancas"]\n[Black "Negras"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+ 7. Bd2 Bxd2+ 8. Nbxd2 d5 9. exd5 Nxd5 10. Qb3 Nce7 11. O-O O-O *`,
  },
  {
    label: 'Mate del Loco (BDD-05)',
    pgn: `[Event "Mate Rápido"]\n[White "Blancas"]\n[Black "Negras"]\n\n1. f3 e5 2. g4 Qh4# 0-1`,
  },
];

const SAMPLE_FENS = [
  {
    label: 'Enroque atacado (BDD-01)',
    fen: 'r3k2r/8/8/8/8/5r2/8/R3K2R w KQkq - 0 1',
  },
  {
    label: 'Coronación a7-a8 (BDD-03)',
    fen: '4k3/P7/8/8/8/8/8/4K3 w - - 0 1',
  },
  {
    label: 'Posición de Ahogado (BDD-06)',
    fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1',
  },
];

export function PgnFenPanel({
  currentFen,
  currentPgn,
  onLoadImportedPgn,
  onLoadFen,
}: PgnFenPanelProps) {
  const [pgnInput, setPgnInput] = useState('');
  const [fenInput, setFenInput] = useState(currentFen);
  const [pgnError, setPgnError] = useState<{ code: string; message: string; loc: string | null } | null>(null);
  const [fenError, setFenError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'fen' | 'pgn' | null>(null);

  const handleImportPgn = () => {
    setPgnError(null);
    setSuccessMsg(null);
    const res = importPgnStrict(pgnInput);
    if (!res.ok) {
      setPgnError({
        code: res.errorCode,
        message: res.message,
        loc:
          res.lineNumber !== null
            ? `Línea ${res.lineNumber}, columna ${res.columnNumber ?? 1}`
            : null,
      });
      return;
    }
    onLoadImportedPgn(res);
    setSuccessMsg(`PGN importado correctamente (${res.movesUci.length} medios movimientos).`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 204800) {
      setPgnError({
        code: 'SIZE_LIMIT_EXCEEDED',
        message: `El archivo "${file.name}" supera el límite de 204.800 bytes.`,
        loc: null,
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setPgnInput(text);
      const res = importPgnStrict(text);
      if (!res.ok) {
        setPgnError({
          code: res.errorCode,
          message: res.message,
          loc: res.lineNumber !== null ? `Línea ${res.lineNumber}` : null,
        });
      } else {
        setPgnError(null);
        onLoadImportedPgn(res);
        setSuccessMsg(`Archivo "${file.name}" cargado (${res.movesUci.length} plies).`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleLoadFen = () => {
    setFenError(null);
    setSuccessMsg(null);
    const res = validateFen(fenInput);
    if (!res.ok) {
      setFenError(res.error ?? 'INVALID_FEN: Cadena FEN no válida.');
      return;
    }
    onLoadFen(fenInput.trim());
    setSuccessMsg('Posición FEN cargada en el tablero.');
  };

  const copyText = async (text: string, field: 'fen' | 'pgn') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const downloadPgnFile = () => {
    const blob = new Blob([currentPgn], { type: 'application/x-chess-pgn;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `marchessapp-${new Date().toISOString().slice(0, 10)}.pgn`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-5 h-full overflow-y-auto pr-1">
      <div className="pb-3 border-b border-white/10">
        <h2 className="font-display text-lg font-semibold text-[#F2EFE9]">
          Importar y Exportar PGN / FEN
        </h2>
        <p className="text-xs text-[#9BA3B4] mt-0.5">
          Validación estricta local · Límite 200 KB · Protección contra contenido inseguro
        </p>
      </div>

      {successMsg && (
        <div
          role="status"
          aria-live="polite"
          className="p-3 rounded-lg bg-[#162920] border border-[#16A34A]/40 text-xs text-[#BBF7D0]"
        >
          {successMsg}
        </div>
      )}

      {/* Import PGN */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="pgn-textarea" className="text-xs font-semibold text-[#E5DFD3]">
            Importar PGN
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-[#C9A25B] hover:text-[#E2BC72] cursor-pointer">
            <FileUp className="w-3.5 h-3.5" />
            Cargar archivo .pgn
            <input type="file" accept=".pgn,.txt" className="hidden" onChange={handleFileUpload} />
          </label>
        </div>
        <textarea
          id="pgn-textarea"
          rows={5}
          value={pgnInput}
          onChange={(e) => setPgnInput(e.target.value)}
          placeholder='1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ...'
          className="w-full rounded-lg bg-[#14171D] border border-white/12 p-3 text-xs font-mono text-[#F2EFE9] placeholder:text-[#64748B] focus:border-[#C9A25B] focus:outline-none"
        />
        {pgnError && (
          <div
            role="alert"
            className="flex items-start gap-2 p-2.5 rounded-lg bg-[#2A1818] border border-[#DC2626]/45 text-xs text-[#FCA5A5]"
          >
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-mono font-semibold">{pgnError.code}</div>
              <div>{pgnError.message}</div>
              {pgnError.loc && <div className="text-[11px] opacity-80 mt-0.5">{pgnError.loc}</div>}
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleImportPgn}
            className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[#C9A25B] text-[#121419] hover:bg-[#D8B46E] whitespace-nowrap"
          >
            Validar e importar PGN
          </button>
          {SAMPLE_PGNS.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => {
                setPgnInput(sample.pgn);
                setPgnError(null);
              }}
              className="px-2.5 py-1.5 rounded-md text-xs bg-[#1E222B] text-[#D6D3CD] border border-white/10 hover:bg-[#272C37] whitespace-nowrap"
            >
              {sample.label}
            </button>
          ))}
        </div>
      </div>

      {/* Load Custom FEN */}
      <div className="space-y-2.5 pt-3 border-t border-white/10">
        <label htmlFor="fen-input" className="text-xs font-semibold text-[#E5DFD3] block">
          Cargar posición FEN
        </label>
        <div className="flex gap-2">
          <input
            id="fen-input"
            type="text"
            value={fenInput}
            onChange={(e) => setFenInput(e.target.value)}
            className="flex-1 min-w-0 rounded-lg bg-[#14171D] border border-white/12 px-3 py-2 text-xs font-mono text-[#F2EFE9] focus:border-[#C9A25B] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleLoadFen}
            className="px-3 py-2 rounded-md text-xs font-semibold bg-[#252A34] text-[#F2EFE9] border border-white/12 hover:bg-[#313745] whitespace-nowrap shrink-0"
          >
            Cargar FEN
          </button>
        </div>
        {fenError && (
          <div role="alert" className="p-2.5 rounded-lg bg-[#2A1818] border border-[#DC2626]/45 text-xs text-[#FCA5A5]">
            <span className="font-mono font-semibold">INVALID_FEN: </span>
            {fenError}
          </div>
        )}
        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_FENS.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => {
                setFenInput(s.fen);
                setFenError(null);
                onLoadFen(s.fen);
                setSuccessMsg(`Posición cargada: ${s.label}`);
              }}
              className="px-2.5 py-1 rounded text-[11px] bg-[#1A1E26] text-[#CBD5E1] border border-white/10 hover:bg-[#252B36] whitespace-nowrap"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Export Current Game */}
      <div className="space-y-2.5 pt-3 border-t border-white/10">
        <h3 className="text-xs font-semibold text-[#E5DFD3]">Exportar partida actual</h3>
        <div className="p-2.5 rounded-lg bg-[#14171D] border border-white/10 space-y-2">
          <div className="text-[11px] text-[#9BA3B4]">FEN actual</div>
          <div className="text-[11px] font-mono text-[#E5DFD3] break-all">{currentFen}</div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => copyText(currentFen, 'fen')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs bg-[#222731] text-[#F2EFE9] hover:bg-[#2D3340] whitespace-nowrap"
            >
              {copiedField === 'fen' ? <Check className="w-3.5 h-3.5 text-[#4ADE80]" /> : <Copy className="w-3.5 h-3.5" />}
              Copiar FEN
            </button>
            <button
              type="button"
              onClick={() => copyText(currentPgn, 'pgn')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs bg-[#222731] text-[#F2EFE9] hover:bg-[#2D3340] whitespace-nowrap"
            >
              {copiedField === 'pgn' ? <Check className="w-3.5 h-3.5 text-[#4ADE80]" /> : <Copy className="w-3.5 h-3.5" />}
              Copiar PGN
            </button>
            <button
              type="button"
              onClick={downloadPgnFile}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs bg-[#222731] text-[#F2EFE9] hover:bg-[#2D3340] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar .pgn
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
