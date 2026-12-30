import { AlertTriangle, BookOpen, Sliders, X } from 'lucide-react';
import type {
  BlunderGuardPending,
  Color,
  PromotionPiece,
  ThemeVfxProfile,
} from '../chess/types';
import { ChessPieceSvg } from './ChessPieceSvg';

interface PromotionModalProps {
  readonly color: Color;
  readonly onSelect: (piece: PromotionPiece) => void;
  readonly onCancel: () => void;
}

export function PromotionModal({ color, onSelect, onCancel }: PromotionModalProps) {
  const options: { piece: PromotionPiece; label: string }[] = [
    { piece: 'q', label: 'Dama' },
    { piece: 'r', label: 'Torre' },
    { piece: 'b', label: 'Alfil' },
    { piece: 'n', label: 'Caballo' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="promo-title"
    >
      <div className="w-full max-w-sm rounded-xl bg-[#1A1D24] border border-white/15 p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 id="promo-title" className="font-display text-base font-semibold text-[#F2EFE9]">
            Elegir pieza de coronación
          </h3>
          <button
            type="button"
            aria-label="Cancelar coronación"
            onClick={onCancel}
            className="p-1 rounded text-[#9BA3B4] hover:text-[#F2EFE9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-4 gap-2.5">
          {options.map((opt) => (
            <button
              key={opt.piece}
              type="button"
              onClick={() => onSelect(opt.piece)}
              className="flex flex-col items-center gap-1.5 p-3 rounded-lg bg-[#232833] border border-white/10 hover:border-[#C9A25B] hover:bg-[#2B313F] transition-colors"
            >
              <ChessPieceSvg type={opt.piece} color={color} size={42} />
              <span className="text-xs font-medium text-[#F2EFE9]">{opt.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

interface BlunderGuardModalProps {
  readonly pending: BlunderGuardPending;
  readonly onReconsider: () => void;
  readonly onConfirmAnyway: () => void;
}

export function BlunderGuardModal({
  pending,
  onReconsider,
  onConfirmAnyway,
}: BlunderGuardModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="blunder-guard-title"
    >
      <div className="w-full max-w-md rounded-xl bg-[#1A1D24] border border-[#DC2626]/50 p-5 shadow-2xl space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-[#2D1A1A] text-[#FCA5A5] shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 id="blunder-guard-title" className="font-display text-base font-semibold text-[#F2EFE9]">
              Aviso del Entrenador: Error Grave detectado
            </h3>
            <p className="text-xs text-[#D1D5DB] leading-relaxed">
              Tu jugada <span className="font-mono font-semibold text-[#F2EFE9]">{pending.move.san}</span>{' '}
              proyecta una pérdida estimada de{' '}
              <span className="font-mono font-semibold text-[#FCA5A5]">
                {(pending.epLoss * 100).toFixed(1)}% EP
              </span>
              . {pending.reasonText}
            </p>
          </div>
        </div>

        <div className="p-3 rounded-lg bg-[#14171D] border border-white/10 text-xs font-mono tabular-nums space-y-1">
          <div className="flex justify-between text-[#9BA3B4]">
            <span>Expectativa antes</span>
            <span className="text-[#F2EFE9]">{(pending.epBefore * 100).toFixed(1)}%</span>
          </div>
          <div className="flex justify-between text-[#9BA3B4]">
            <span>Expectativa tras {pending.move.san}</span>
            <span className="text-[#FCA5A5]">{(pending.epAfter * 100).toFixed(1)}%</span>
          </div>
          <div className="flex justify-between text-[#9BA3B4] pt-1 border-t border-white/10">
            <span>Alternativa sugerida</span>
            <span className="text-[#C9A25B]">{pending.bestMoveSan} ({pending.bestMoveUci})</span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onConfirmAnyway}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#252A34] text-[#D1D5DB] hover:bg-[#313745] whitespace-nowrap"
          >
            Confirmar de todos modos
          </button>
          <button
            type="button"
            onClick={onReconsider}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#C9A25B] text-[#121419] hover:bg-[#D8B46E] whitespace-nowrap"
          >
            Reconsiderar jugada
          </button>
        </div>
      </div>
    </div>
  );
}

interface VisualSettingsModalProps {
  readonly profile: ThemeVfxProfile;
  readonly onUpdate: (next: ThemeVfxProfile) => void;
  readonly onSimulateWebGlLoss: () => void;
  readonly onClose: () => void;
}

export function VisualSettingsModal({
  profile,
  onUpdate,
  onSimulateWebGlLoss,
  onClose,
}: VisualSettingsModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vfx-settings-title"
    >
      <div className="w-full max-w-md rounded-xl bg-[#1A1D24] border border-white/15 p-5 shadow-2xl space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#C9A25B]" />
            <h3 id="vfx-settings-title" className="font-display text-base font-semibold text-[#F2EFE9]">
              Gráficos, VFX y Accesibilidad
            </h3>
          </div>
          <button
            type="button"
            aria-label="Cerrar ajustes"
            onClick={onClose}
            className="p-1 rounded text-[#9BA3B4] hover:text-[#F2EFE9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4 text-xs">
          {/* Renderer Mode */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-[#F2EFE9]">Motor de tablero</div>
              <div className="text-[11px] text-[#9BA3B4]">WebGL2 3D PBR o respaldo 2D accesible</div>
            </div>
            <div className="inline-flex p-1 rounded-lg bg-[#121419] border border-white/10">
              <button
                type="button"
                onClick={() => onUpdate({ ...profile, rendererMode: 'webgl2' })}
                className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap ${
                  profile.rendererMode === 'webgl2'
                    ? 'bg-[#C9A25B] text-[#121419]'
                    : 'text-[#9BA3B4]'
                }`}
              >
                3D PBR
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ ...profile, rendererMode: 'canvas2d_fallback' })}
                className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap ${
                  profile.rendererMode === 'canvas2d_fallback'
                    ? 'bg-[#C9A25B] text-[#121419]'
                    : 'text-[#9BA3B4]'
                }`}
              >
                2D Accesible
              </button>
            </div>
          </div>

          {/* PBR Textures */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-[#F2EFE9]">Texturas procedurales PBR</div>
              <div className="text-[11px] text-[#9BA3B4]">Mármol pizarra, marfil Carrara y marco con latón</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={profile.usePbrTextures}
              onClick={() => onUpdate({ ...profile, usePbrTextures: !profile.usePbrTextures })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full ${
                profile.usePbrTextures ? 'bg-[#C9A25B]' : 'bg-[#2E3440]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-[#121419] transition-transform ${
                  profile.usePbrTextures ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Capture Particles */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-[#F2EFE9]">Partículas de captura</div>
              <div className="text-[11px] text-[#9BA3B4]">
                {profile.reducedMotionActive
                  ? 'Desactivadas automáticamente (0 partículas) por Reducir movimiento'
                  : 'Efecto físico breve al capturar piezas en 3D'}
              </div>
            </div>
            <select
              aria-label="Nivel de partículas de captura"
              disabled={profile.reducedMotionActive}
              value={profile.reducedMotionActive ? 'none' : profile.particlePreset}
              onChange={(e) => {
                const preset = e.target.value as ThemeVfxProfile['particlePreset'];
                onUpdate({
                  ...profile,
                  particlePreset: preset,
                  maxParticlesPerCapture: preset === 'none' ? 0 : preset === 'subtle' ? 12 : 24,
                });
              }}
              className="rounded-md bg-[#121419] border border-white/15 px-2.5 py-1.5 text-xs text-[#F2EFE9] disabled:opacity-45"
            >
              <option value="none">Desactivadas</option>
              <option value="subtle">Sutiles</option>
              <option value="standard">Estándar</option>
            </select>
          </div>

          {/* Reduced Motion */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-[#F2EFE9]">Reducir movimiento</div>
              <div className="text-[11px] text-[#9BA3B4]">
                0 partículas y transiciones instantáneas (NFR-08)
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={profile.reducedMotionActive}
              onClick={() => {
                const nextReduced = !profile.reducedMotionActive;
                onUpdate({
                  ...profile,
                  reducedMotionActive: nextReduced,
                  particlePreset: nextReduced ? 'none' : 'standard',
                  maxParticlesPerCapture: nextReduced ? 0 : 24,
                  cameraShakeEnabled: false,
                });
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full ${
                profile.reducedMotionActive ? 'bg-[#C9A25B]' : 'bg-[#2E3440]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-[#121419] transition-transform ${
                  profile.reducedMotionActive ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* High Contrast */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-[#F2EFE9]">Modo de alto contraste</div>
              <div className="text-[11px] text-[#9BA3B4]">Refuerza contraste WCAG AA/AAA en casillas y foco</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={profile.highContrastMode}
              onClick={() => onUpdate({ ...profile, highContrastMode: !profile.highContrastMode })}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full ${
                profile.highContrastMode ? 'bg-[#C9A25B]' : 'bg-[#2E3440]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-[#121419] transition-transform ${
                  profile.highContrastMode ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Audio */}
          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between gap-3">
              <div className="font-semibold text-[#F2EFE9]">Audio procedural (Web Audio)</div>
              <button
                type="button"
                role="switch"
                aria-checked={profile.audioEnabled}
                onClick={() => onUpdate({ ...profile, audioEnabled: !profile.audioEnabled })}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full ${
                  profile.audioEnabled ? 'bg-[#C9A25B]' : 'bg-[#2E3440]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-[#121419] transition-transform ${
                    profile.audioEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            {profile.audioEnabled && (
              <input
                type="range"
                aria-label="Volumen de efectos de sonido"
                min={0}
                max={1}
                step={0.05}
                value={profile.audioVolume}
                onChange={(e) => onUpdate({ ...profile, audioVolume: parseFloat(e.target.value) })}
                className="w-full accent-[#C9A25B]"
              />
            )}
          </div>

          {/* WebGL Resilience Verification (BDD-20) */}
          {profile.rendererMode === 'webgl2' && (
            <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-[#F2EFE9]">Prueba de resiliencia GPU</div>
                <div className="text-[11px] text-[#9BA3B4]">
                  Simula webglcontextlost y conmuta a 2D sin perder la partida
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSimulateWebGlLoss();
                  onClose();
                }}
                className="px-2.5 py-1.5 rounded bg-[#252A34] text-[#F2EFE9] border border-white/12 hover:bg-[#313745] whitespace-nowrap shrink-0"
              >
                Simular pérdida
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface AboutLicensesModalProps {
  readonly onClose: () => void;
}

export function AboutLicensesModal({ onClose }: AboutLicensesModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-licenses-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#1A1D24] border border-white/15 p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#C9A25B]" />
            <h3 id="about-licenses-title" className="font-display text-base font-semibold text-[#F2EFE9]">
              Acerca de MarChessApp y Licencias
            </h3>
          </div>
          <button
            type="button"
            aria-label="Cerrar información"
            onClick={onClose}
            className="p-1 rounded text-[#9BA3B4] hover:text-[#F2EFE9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs text-[#D1D5DB] leading-relaxed">
          <p>
            <strong className="text-[#F2EFE9]">Arquitectura 100% Offline-First:</strong> Todas las
            reglas, evaluaciones MultiPV, entrenador determinístico, revisión de 12 categorías,
            texturas procedurales PBR, audio Web Audio y persistencia en IndexedDB se ejecutan
            íntegramente en el dispositivo sin llamadas de red.
          </p>
          <p>
            <strong className="text-[#F2EFE9]">Motor de Análisis (Licencia Permisiva MIT):</strong>{' '}
            Siguiendo la mitigación recomendada para distribución sin conflictos GPLv3, esta
            compilación incorpora un motor de búsqueda alfa-beta MultiPV local de licencia permisiva
            ejecutado en Web Worker de 1 hilo, compatible sin cabeceras COOP/COEP.
          </p>
          <p>
            <strong className="text-[#F2EFE9]">Identidad de Bots y Activos Originales:</strong> Los
            12 perfiles de bots (Elo 400 a 3100) son arquetipos completamente ficticios
            (<span className="font-mono">licenseStatus: &quot;fictional&quot;</span>) con emblemas
            SVG propios e iconografía original para las 12 categorías de clasificación.
          </p>
          <p className="text-[11px] text-[#9BA3B4] pt-2 border-t border-white/10">
            Dependencias principales: React (MIT) · Vite (MIT) · Three.js (MIT) · Tailwind CSS (MIT)
            · Lucide Icons (ISC). Libro de aperturas ECO: líneas estándar de dominio público.
          </p>
        </div>
      </div>
    </div>
  );
}
