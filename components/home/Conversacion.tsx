'use client';

// ============================================================================
// Conversación con la búsqueda (dic-2026): un solo lugar para hablar con la IA.
//
// Arriba van los mensajes en orden: lo que buscó, lo que respondió la IA, cada
// ajuste ("que sea automática") y su respuesta. Las preguntas de un toque
// (Afinador) salen como un mensaje más de la IA. Abajo, una sola caja de texto.
//
// Los ajustes viajan en la URL (?q=…&a=…&a=…) y la IA lee la conversación
// completa: lo más reciente manda y lo que no tocó sigue igual. Cada paso queda
// guardado (lib/busqueda-guardada): quitar un mensaje o volver es instantáneo y
// no gasta tokens; de ahí salen también las respuestas anteriores de la IA.
// ============================================================================

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUp, RotateCcw, Sparkles, X } from 'lucide-react';
import { AvisoIA } from '@/components/ui/AvisoIA';
import { leerBusquedaGuardada, MAX_AJUSTES, MAX_LETRAS_AJUSTE, urlBusqueda } from '@/lib/busqueda-guardada';
import { ajustesParaIA, esMensajeDeBoton } from '@/components/home/Afinador';

const IDEAS = ['Algo más barato', 'Que sea automática', 'Con más espacio', 'Que no sea eléctrico'];

/** Clave con la que se guarda cada paso de la conversación (la misma que usa la página). */
export const claveConversacion = (consulta: string, ajustes: string[]) => [consulta, ...ajustes].join(' · ');

/** Lo que dice la IA de unos resultados: su frase o, sin ella, el conteo. */
export function respuestaDe(resultados: any): string {
  if (resultados?.error) return 'Uy, algo falló mientras buscaba. Intenta otra vez en un momento.';
  if (!resultados || Array.isArray(resultados) || !(resultados.total_matches > 0)) {
    return 'No encontré carros con esa combinación. Dime qué cambiar o quita uno de tus mensajes.';
  }
  const n = resultados.total_matches;
  const conteo =
    resultados.query_type === 'OBJECTIVE_FEATURE'
      ? `${n === 1 ? 'Hay 1 que cumple' : `Hay ${n} que cumplen`}: abajo, del más barato al más caro.`
      : `Revisé ${n} ${n === 1 ? 'carro' : 'carros'}: abajo están los que mejor encajan.`;
  return resultados.entendido ? `${resultados.entendido} ${conteo}` : conteo;
}

function MensajeIA({ children, recorrido }: { children: ReactNode; recorrido?: string }) {
  return (
    <div className="flex items-start gap-2.5" data-recorrido={recorrido}>
      <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-wise text-white">
        <Sparkles className="h-4 w-4" />
      </span>
      <div className="min-w-0 max-w-[92%] rounded-[22px] rounded-tl-md bg-tarjeta px-4 py-3 text-[15.5px] leading-snug text-tinta md:max-w-[80%] md:text-[15px]">
        {children}
      </div>
    </div>
  );
}

function MensajeTuyo({ texto, onQuitar }: { texto: string; onQuitar?: () => void }) {
  return (
    <div className="flex justify-end">
      <p className="flex min-w-0 max-w-[85%] items-start gap-1 rounded-[22px] rounded-tr-md bg-tinta py-2.5 pl-4 pr-2 text-[15.5px] leading-snug text-white md:max-w-[70%] md:text-[15px]">
        <span className="min-w-0 break-words py-0.5 pr-2">{texto}</span>
        {onQuitar && (
          <button
            type="button"
            onClick={onQuitar}
            aria-label={`Quitar: ${texto}`}
            className="-my-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </p>
    </div>
  );
}

export function PanelConversacion({
  consulta,
  ajustes,
  cargando,
  resultados,
  filtrado,
  afinador,
}: {
  consulta: string;
  ajustes: string[];
  cargando: boolean;
  resultados: any;
  /** Si el último mensaje fue de botones: cuántos quedaron con ese filtro (no se llamó a la IA). */
  filtrado?: { quedan: number; de: number };
  /** Las preguntas de un toque, como continuación de la última respuesta. */
  afinador?: ReactNode;
}) {
  const router = useRouter();
  const [texto, setTexto] = useState('');
  // Respuestas de la IA a los pasos anteriores: salen de lo guardado (sessionStorage, solo en el navegador).
  const [anteriores, setAnteriores] = useState<(string | null)[]>([]);
  const claveAjustes = JSON.stringify(ajustes);
  useEffect(() => {
    const lista: string[] = JSON.parse(claveAjustes);
    setAnteriores(
      lista.map((_, i) => {
        // Después de un mensaje de botones no hubo respuesta de la IA (solo se filtró).
        if (i > 0 && esMensajeDeBoton(lista[i - 1])) return null;
        const r = leerBusquedaGuardada<any>(claveConversacion(consulta, ajustesParaIA(lista.slice(0, i))));
        return r ? respuestaDe(r) : null;
      })
    );
  }, [consulta, claveAjustes]);

  const lleno = ajustes.length >= MAX_AJUSTES;
  const enviar = (mensaje: string) => {
    const limpio = mensaje.trim().slice(0, MAX_LETRAS_AJUSTE);
    if (!limpio || lleno || cargando) return;
    setTexto('');
    router.push(urlBusqueda(consulta, [...ajustes, limpio]));
  };
  const quitar = (i: number) => router.push(urlBusqueda(consulta, ajustes.filter((_, j) => j !== i)));
  const ideas = IDEAS.filter(i => !ajustes.some(a => a.toLowerCase() === i.toLowerCase())).slice(0, 3);
  // Los botones rápidos no se envían solos (18-dic-2026): se marcan varios, quedan escritos en la
  // caja y la persona los envía (y puede agregar algo) como un mensaje normal.
  const partes = texto.split(',').map(p => p.trim()).filter(Boolean);
  const marcada = (idea: string) => partes.some(p => p.toLowerCase() === idea.toLowerCase());
  const marcarIdea = (idea: string) =>
    setTexto(
      (marcada(idea) ? partes.filter(p => p.toLowerCase() !== idea.toLowerCase()) : [...partes, idea])
        .map((p, i) => (i === 0 ? p.charAt(0).toUpperCase() : p.charAt(0).toLowerCase()) + p.slice(1))
        .join(', ')
        .slice(0, MAX_LETRAS_AJUSTE)
    );
  const sinResultados = !cargando && resultados && !resultados.error && respuestaDe(resultados).startsWith('No encontré');

  return (
    <div className="mx-auto max-w-[860px] rounded-[32px] bg-blanco p-4 md:p-8">
      <div className="flex items-center justify-between gap-3 px-1">
        <p className="t-meta text-tinta-2">(Tu búsqueda)</p>
        <button
          type="button"
          onClick={() => {
            router.push('/');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] text-tinta-2 underline-offset-4 hover:text-tinta hover:underline"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Nueva búsqueda
        </button>
      </div>

      <div className="mt-5 space-y-4" aria-live="polite">
        <MensajeTuyo texto={consulta} />
        {ajustes.map((a, i) => (
          <div key={`${i}-${a}`} className="space-y-4">
            {anteriores[i] && <MensajeIA>{anteriores[i]}</MensajeIA>}
            <MensajeTuyo texto={a} onQuitar={() => quitar(i)} />
          </div>
        ))}
        {cargando ? (
          <MensajeIA>
            <span className="inline-flex items-center gap-2 text-tinta-2">
              Buscando entre los carros
              <span className="inline-flex gap-1" aria-hidden>
                {[0, 150, 300].map(d => (
                  <span key={d} className="h-1.5 w-1.5 animate-pulse rounded-full bg-wise" style={{ animationDelay: `${d}ms` }} />
                ))}
              </span>
            </span>
          </MensajeIA>
        ) : (
          resultados && (
            <MensajeIA recorrido={sinResultados ? 'sin-resultados' : undefined}>
              <p>
                {filtrado && !resultados.error
                  ? filtrado.quedan === 0
                    ? 'Con eso no queda ninguno. Quita ese mensaje con la ×.'
                    : `Listo: ${filtrado.quedan === 1 ? 'queda 1' : `quedan ${filtrado.quedan}`} de ${filtrado.de}.`
                  : respuestaDe(resultados)}
              </p>
              {!filtrado && !Array.isArray(resultados) && resultados.aviso && (
                <p className="mt-2 text-tinta-2">{resultados.aviso}</p>
              )}
              {resultados.error && (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-medium text-wise underline-offset-4 hover:underline"
                >
                  <RotateCcw className="h-4 w-4" /> Intentar de nuevo
                </button>
              )}
              {afinador && <div className="mt-4 border-t border-linea pt-4">{afinador}</div>}
            </MensajeIA>
          )
        )}
      </div>

      <form
        onSubmit={e => {
          e.preventDefault();
          enviar(texto);
        }}
        className="mt-6 flex h-14 items-center rounded-full bg-tarjeta pl-5 pr-1.5 ring-1 ring-black/5 transition-shadow focus-within:ring-2 focus-within:ring-wise"
      >
        <label htmlFor="ajustar-busqueda" className="sr-only">
          Escríbele a la IA para ajustar la búsqueda
        </label>
        <input
          id="ajustar-busqueda"
          value={texto}
          onChange={e => setTexto(e.target.value)}
          maxLength={MAX_LETRAS_AJUSTE}
          disabled={lleno}
          placeholder={lleno ? 'Ya son muchos cambios: empieza una búsqueda nueva' : 'Escríbele a la IA: más barato, automática, con 4x4…'}
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-tinta outline-none placeholder:text-tinta-2/70"
          autoComplete="off"
        />
        <button
          type="submit"
          aria-label="Enviar"
          disabled={!texto.trim() || lleno || cargando}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-wise text-white transition-transform duration-300 hover:scale-105 active:scale-95 disabled:opacity-40 disabled:hover:scale-100"
        >
          <ArrowUp className="h-5 w-5" />
        </button>
      </form>
      {!lleno && ideas.length > 0 && (
        // En celular, una sola fila que se desliza de lado (no tres renglones de botones).
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
          {ideas.map(i => (
            <button
              key={i}
              type="button"
              disabled={cargando}
              onClick={() => marcarIdea(i)}
              data-activa={marcada(i)}
              aria-pressed={marcada(i)}
              className="pastilla !h-10 shrink-0 whitespace-nowrap !px-4 text-[14px] disabled:opacity-50"
            >
              {i}
            </button>
          ))}
        </div>
      )}
      <AvisoIA className="mt-4 px-1" />
    </div>
  );
}
