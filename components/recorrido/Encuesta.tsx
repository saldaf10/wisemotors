'use client';

// ============================================================================
// Encuesta al terminar el recorrido guiado (nov-2026). OBLIGATORIA desde el 18-dic-2026.
//
// Sale SOLO al acabar el recorrido guiado (19-dic-2026, decisión del usuario: sin reloj de
// uso): al terminarlo, o al saltarlo después del paso 6 (Recorrido.tsx decide y llama a
// pedirEncuesta). Saltarlo antes NO la pide. Regla: la cuenta la debe, en este navegador el
// recorrido quedó 'hecho' y el motivo guardado es 'recorrido' o 'saltado-tarde'. Nunca a
// mitad del recorrido. Búsqueda, información, comparación y me gusta aceptan "Aún no lo he
// usado" (se guarda null y no entra a los promedios). Cuatro pantallas cortas: búsqueda con IA, la información y su
// orden, comparar y los me gusta, y lo general. Las notas son obligatorias; los
// comentarios, opcionales (salvo el "¿por qué?" cuando los me gusta fueron
// difíciles). Se guarda en /api/encuesta, una por cuenta.
// No se puede cerrar: ni "Ahora no", ni ×, ni tocando afuera. Quién la debe lo
// decide el servidor (GET /api/encuesta: cuenta sin respuesta y que no sea admin),
// no el navegador: así un "hecha" que dejó otra cuenta en el mismo celular no la tapa.
// ============================================================================

import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

const CLAVE = 'wm_encuesta'; // 'hecha' (versiones viejas también dejaban 'pendiente' / 'saltada': ya no importan)
/** Cuenta que la respondió en este navegador (las de prueba la vuelven a tener al iniciar sesión). */
export const CLAVE_HECHA_POR = 'wm_encuesta_hecha_por';
/** 'recorrido' (lo terminó) | 'saltado-tarde' (lo saltó después del paso 6). Otros valores viejos no cuentan. */
const CLAVE_MOTIVO = 'wm_encuesta_motivo';
type Motivo = 'recorrido' | 'saltado-tarde';
const CLAVE_RECORRIDO = 'wm_recorrido'; // lo escribe Recorrido.tsx: 'activo' | 'hecho'
const EVENTO = 'wm-encuesta';

/**
 * Avisa que el recorrido se acabó (Recorrido.tsx la llama después de dejarlo en 'hecho').
 * Si la cuenta ya la respondió, el componente no la muestra.
 */
export function pedirEncuesta(motivo: Motivo = 'recorrido') {
  try {
    localStorage.setItem(CLAVE_MOTIVO, motivo);
    // Un instante después: Recorrido la llama dentro de un setState y abrirla ahí mismo
    // actualizaba la encuesta en medio de otro render (aviso de React).
    setTimeout(() => window.dispatchEvent(new Event(EVENTO)), 0);
  } catch {}
}

function marcarHecha(userId: string) {
  try {
    localStorage.setItem(CLAVE, 'hecha');
    localStorage.setItem(CLAVE_HECHA_POR, userId);
  } catch {}
}

interface Respuestas {
  busquedaIA: number | null;
  busquedaComentario: string;
  informacion: number | null;
  organizacion: number | null;
  organizacionComentario: string;
  comparacion: number | null;
  likesFacilidad: number | null;
  likesPorQue: string;
  rendimiento: number | null;
  diseno: number | null;
  comentarios: string;
}

const VACIAS: Respuestas = {
  busquedaIA: null,
  busquedaComentario: '',
  informacion: null,
  organizacion: null,
  organizacionComentario: '',
  comparacion: null,
  likesFacilidad: null,
  likesPorQue: '',
  rendimiento: null,
  diseno: null,
  comentarios: '',
};

/** Valor de "Aún no lo he usado" mientras se responde (se envía como null). */
const NO_USADO = 0;
const TEXTO_NO_USADO = 'Aún no lo he usado';

function BotonNoUsado({ activo, onClick }: { activo: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={activo}
      onClick={onClick}
      className={`mt-2 rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors ${
        activo ? 'bg-tinta text-white' : 'bg-tinta/[0.05] text-tinta-2 hover:bg-tinta/10'
      }`}
    >
      {TEXTO_NO_USADO}
    </button>
  );
}

const CALIDAD = ['Muy mala', 'Mala', 'Normal', 'Buena', 'Excelente'];
const FACILIDAD = ['Muy difícil', 'Difícil', 'Normal', 'Fácil', 'Muy fácil'];

function Nota10({ valor, onCambio, etiqueta, noUsado = false }: { valor: number | null; onCambio: (n: number) => void; etiqueta: string; noUsado?: boolean }) {
  return (
    <div>
      <div className="grid grid-cols-10 gap-1" role="radiogroup" aria-label={etiqueta}>
        {Array.from({ length: 10 }, (_, i) => i + 1).map(n => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={valor === n}
            onClick={() => onCambio(n)}
            className={`cifra h-10 rounded-[10px] text-[14px] font-semibold transition-colors md:h-11 ${
              valor === n ? 'bg-wise text-white' : valor !== null && n < valor ? 'bg-wise/15 text-wise' : 'bg-tinta/[0.05] text-tinta hover:bg-tinta/10'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-tinta-2">
        <span>Muy mal</span>
        <span>Excelente</span>
      </div>
      {noUsado && <BotonNoUsado activo={valor === NO_USADO} onClick={() => onCambio(NO_USADO)} />}
    </div>
  );
}

function Escala5({ valor, onCambio, opciones, etiqueta, noUsado = false }: { valor: number | null; onCambio: (n: number) => void; opciones: string[]; etiqueta: string; noUsado?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={etiqueta}>
      {opciones.map((o, i) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={valor === i + 1}
          onClick={() => onCambio(i + 1)}
          className={`rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors ${
            valor === i + 1 ? 'bg-wise text-white' : 'bg-tinta/[0.05] text-tinta hover:bg-tinta/10'
          }`}
        >
          {o}
        </button>
      ))}
      {noUsado && (
        <span className="basis-full">
          <BotonNoUsado activo={valor === NO_USADO} onClick={() => onCambio(NO_USADO)} />
        </span>
      )}
    </div>
  );
}

function Pregunta({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <div className="mt-6 first:mt-0">
      <p className="text-[15px] font-semibold leading-snug tracking-[-0.01em]">{titulo}</p>
      {ayuda && <p className="mt-0.5 text-[13px] text-tinta-2">{ayuda}</p>}
      <div className="mt-3">{children}</div>
    </div>
  );
}

function Comentario({ valor, onCambio, placeholder, obligatorio = false }: { valor: string; onCambio: (t: string) => void; placeholder: string; obligatorio?: boolean }) {
  return (
    <textarea
      value={valor}
      onChange={e => onCambio(e.target.value)}
      placeholder={placeholder}
      maxLength={2000}
      rows={3}
      required={obligatorio}
      className="w-full resize-none rounded-[14px] border border-linea bg-blanco px-3.5 py-2.5 text-[16px] md:text-[14px] leading-relaxed outline-none transition-colors placeholder:text-tinta-2/70 focus:border-wise"
    />
  );
}

export function Encuesta() {
  const [abierta, setAbierta] = useState(false);
  const [paso, setPaso] = useState(0);
  const [r, setR] = useState<Respuestas>(VACIAS);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [gracias, setGracias] = useState(false);

  const [motivo, setMotivo] = useState<Motivo>('recorrido');
  const [sinSesion, setSinSesion] = useState(false);
  const { user } = useAuth();
  const userId = user?.id ?? null;
  /** La debe esta cuenta (lo dice el servidor). null = aún no se sabe o falló: no se muestra. */
  const [debe, setDebe] = useState<boolean | null>(null);

  useEffect(() => {
    setDebe(null);
    if (!userId) return;
    let vivo = true;
    const token = localStorage.getItem('token');
    fetch('/api/encuesta', { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!vivo || !d) return;
        // Las cuentas de prueba la deben otra vez en cada inicio de sesión, salvo que ya la hayan
        // respondido en esta (recorridoAlIngresar borra CLAVE_HECHA_POR al ingresar).
        const yaAqui = d.deNuevo && localStorage.getItem(CLAVE_HECHA_POR) === userId;
        setDebe(!!d.obligatoria && !yaAqui);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [userId]);

  const revisar = useCallback(() => {
    if (!debe) return;
    try {
      const m = localStorage.getItem(CLAVE_MOTIVO);
      if (localStorage.getItem(CLAVE_RECORRIDO) === 'hecho' && (m === 'recorrido' || m === 'saltado-tarde')) {
        setMotivo(m);
        setAbierta(true);
      }
    } catch {}
  }, [debe]);

  useEffect(() => {
    revisar();
    window.addEventListener(EVENTO, revisar);
    return () => window.removeEventListener(EVENTO, revisar);
  }, [revisar]);

  if (!abierta) return null;

  const poner = <K extends keyof Respuestas>(k: K, v: Respuestas[K]) => setR(x => ({ ...x, [k]: v }));
  const likesDificil = r.likesFacilidad !== null && r.likesFacilidad !== NO_USADO && r.likesFacilidad <= 2;

  const pasos = [
    {
      titulo: 'La búsqueda con IA',
      listo: r.busquedaIA !== null,
      contenido: (
        <>
          <Pregunta titulo="¿Cuánto le das a la búsqueda con IA?" ayuda="De 1 a 10.">
            <Nota10 valor={r.busquedaIA} onCambio={n => poner('busquedaIA', n)} etiqueta="Nota de la búsqueda con IA" noUsado />
          </Pregunta>
          <Pregunta titulo="¿Algo que quieras contarnos de la búsqueda?" ayuda="Opcional.">
            <Comentario valor={r.busquedaComentario} onCambio={t => poner('busquedaComentario', t)} placeholder="Qué te gustó, qué no te encontró…" />
          </Pregunta>
        </>
      ),
    },
    {
      titulo: 'La información',
      listo: r.informacion !== null && r.organizacion !== null,
      contenido: (
        <>
          <Pregunta titulo="¿Cómo te pareció la información de los carros?">
            <Escala5 valor={r.informacion} onCambio={n => poner('informacion', n)} opciones={CALIDAD} etiqueta="Información" noUsado />
          </Pregunta>
          <Pregunta titulo="¿Cómo te pareció la organización?" ayuda="El orden en que está todo y cómo se ve.">
            <Escala5 valor={r.organizacion} onCambio={n => poner('organizacion', n)} opciones={CALIDAD} etiqueta="Organización" />
          </Pregunta>
          <Pregunta titulo="¿Algún comentario sobre la información o el orden?" ayuda="Opcional.">
            <Comentario valor={r.organizacionComentario} onCambio={t => poner('organizacionComentario', t)} placeholder="Algo que no encontraste, algo que sobra…" />
          </Pregunta>
        </>
      ),
    },
    {
      titulo: 'Comparar y los me gusta',
      listo: r.comparacion !== null && r.likesFacilidad !== null && (!likesDificil || r.likesPorQue.trim().length > 0),
      contenido: (
        <>
          <Pregunta titulo="¿Cómo te pareció la comparación entre carros?">
            <Escala5 valor={r.comparacion} onCambio={n => poner('comparacion', n)} opciones={CALIDAD} etiqueta="Comparación" noUsado />
          </Pregunta>
          <Pregunta titulo="¿Qué tan fácil fue entender los me gusta?">
            <Escala5 valor={r.likesFacilidad} onCambio={n => poner('likesFacilidad', n)} opciones={FACILIDAD} etiqueta="Facilidad de los me gusta" noUsado />
          </Pregunta>
          {likesDificil && (
            <Pregunta titulo="¿Por qué fue difícil?">
              <Comentario valor={r.likesPorQue} onCambio={t => poner('likesPorQue', t)} placeholder="Cuéntanos qué te confundió" obligatorio />
            </Pregunta>
          )}
        </>
      ),
    },
    {
      titulo: 'En general',
      listo: r.rendimiento !== null && r.diseno !== null,
      contenido: (
        <>
          <Pregunta titulo="¿Cuánto le das a la página en rendimiento general?" ayuda="Qué tan rápida y estable se sintió, de 1 a 10.">
            <Nota10 valor={r.rendimiento} onCambio={n => poner('rendimiento', n)} etiqueta="Nota de rendimiento" />
          </Pregunta>
          <Pregunta titulo="¿Cuánto le das al diseño y al funcionamiento?" ayuda="De 1 a 10.">
            <Nota10 valor={r.diseno} onCambio={n => poner('diseno', n)} etiqueta="Nota de diseño y funcionamiento" />
          </Pregunta>
          <Pregunta titulo="Comentarios generales" ayuda="Opcional.">
            <Comentario valor={r.comentarios} onCambio={t => poner('comentarios', t)} placeholder="Lo que quieras decirnos" />
          </Pregunta>
        </>
      ),
    },
  ];
  const actual = pasos[paso];
  const ultimo = paso === pasos.length - 1;

  // Solo se cierra después de enviarla, o si la sesión venció (no hay cómo guardarla).
  const cerrar = () => setAbierta(false);

  async function enviar() {
    setEnviando(true);
    setError('');
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/encuesta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        // "Aún no lo he usado" viaja como null.
        body: JSON.stringify({
          ...r,
          busquedaIA: r.busquedaIA === NO_USADO ? null : r.busquedaIA,
          informacion: r.informacion === NO_USADO ? null : r.informacion,
          comparacion: r.comparacion === NO_USADO ? null : r.comparacion,
          likesFacilidad: r.likesFacilidad === NO_USADO ? null : r.likesFacilidad,
        }),
      });
      const d = await res.json().catch(() => null);
      if (res.status === 401) {
        setSinSesion(true);
        throw new Error('Tu sesión venció. Vuelve a ingresar para enviar la encuesta.');
      }
      if (!res.ok) throw new Error(d?.error ?? 'No se pudo enviar. Intenta otra vez.');
      if (userId) marcarHecha(userId);
      setDebe(false);
      setGracias(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar. Intenta otra vez.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-tinta/40 backdrop-blur-[2px] sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Encuesta"
        className="sube flex max-h-[92dvh] w-full max-w-[560px] flex-col rounded-t-[28px] bg-blanco shadow-[0_24px_60px_-20px_rgba(14,12,17,0.55)] sm:rounded-[28px]"
      >
        {gracias ? (
          <div className="p-6 text-center md:p-8">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-wise text-white">
              <Check className="h-6 w-6" />
            </span>
            <p className="mt-4 text-[22px] font-semibold tracking-[-0.03em]">¡Gracias!</p>
            <p className="mx-auto mt-2 max-w-[36ch] text-[14.5px] leading-relaxed text-tinta-2">
              Tus respuestas nos ayudan a mejorar WiseMotors antes de abrirlo a todo el mundo.
            </p>
            <button onClick={() => setAbierta(false)} className="pastilla pastilla--wise mt-6 h-11 px-6 text-[14px]">
              Seguir explorando
            </button>
          </div>
        ) : (
          <>
            <div className="shrink-0 px-5 pt-5 md:px-7 md:pt-7">
              <div className="flex items-start justify-between gap-3">
                <p className="t-meta text-wise">
                  Encuesta · {paso + 1} de {pasos.length}
                </p>
                {sinSesion && (
                  <button onClick={cerrar} aria-label="Cerrar la encuesta" className="-m-1 rounded-full p-1 text-tinta-2 hover:text-tinta">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              {paso === 0 && (
                <p className="mt-2 text-[14px] text-tinta-2">
                  {motivo === 'recorrido'
                    ? 'Terminaste el recorrido. Antes de seguir, cuéntanos qué te pareció: son 2 minutos.'
                    : 'Antes de seguir, cuéntanos qué te ha parecido WiseMotors: son 2 minutos. Si algo aún no lo has usado, puedes decirlo.'}
                </p>
              )}
              <p className="mt-2 text-[22px] font-semibold leading-tight tracking-[-0.03em]">{actual.titulo}</p>
              <div className="mt-3 flex gap-1" aria-hidden>
                {pasos.map((_, i) => (
                  <span key={i} className={`h-1 flex-1 rounded-full transition-colors ${i <= paso ? 'bg-wise' : 'bg-tinta/10'}`} />
                ))}
              </div>
            </div>
            <div key={paso} className="min-h-0 flex-1 overflow-y-auto px-5 py-5 md:px-7">
              {actual.contenido}
            </div>
            <div className="shrink-0 border-t border-linea px-5 py-4 md:px-7">
              {error && <p className="mb-3 rounded-xl bg-red-50 p-2.5 text-[13px] text-red-700">{error}</p>}
              <div className="flex items-center justify-between gap-3">
                {paso === 0 ? (
                  <span />
                ) : (
                  <button onClick={() => setPaso(p => p - 1)} className="text-[13px] text-tinta-2 hover:text-tinta">
                    Atrás
                  </button>
                )}
                <button
                  onClick={ultimo ? enviar : () => setPaso(p => p + 1)}
                  disabled={!actual.listo || enviando}
                  className="pastilla pastilla--wise h-11 px-6 text-[14px] disabled:opacity-40"
                >
                  {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : ultimo ? 'Enviar' : 'Siguiente'}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
