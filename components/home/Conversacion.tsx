'use client';

// ============================================================================
// Conversación con la búsqueda (dic-2026): además de las preguntas de un toque
// (Afinador), el comprador ajusta con un mensaje ("que sea automática", "mejor
// más barata"). Cada mensaje se suma a la URL (?q=…&a=…&a=…) y la IA lee la
// conversación completa: lo más reciente manda y lo que no tocó sigue igual.
// Cada paso queda guardado (lib/busqueda-guardada): volver o quitar un mensaje
// es instantáneo y no gasta tokens.
// ============================================================================

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUp, MessageCircle, Sparkles, X } from 'lucide-react';
import { MAX_AJUSTES, MAX_LETRAS_AJUSTE, urlBusqueda } from '@/lib/busqueda-guardada';

const IDEAS = ['Que sea automática', 'Algo más barato', 'Que tenga 4x4', 'Que no sea eléctrico', 'Con más espacio'];

/** Los mensajes que ya mandó (se puede quitar cualquiera) y lo que entendió la IA. */
export function HiloConversacion({
  consulta,
  ajustes,
  entendido,
}: {
  consulta: string;
  ajustes: string[];
  entendido?: string;
}) {
  const router = useRouter();
  if (!ajustes.length) return null;
  return (
    <div className="mt-5 space-y-3">
      <ol className="flex flex-wrap gap-2" aria-label="Lo que le pediste a la IA después">
        {ajustes.map((a, i) => (
          <li
            key={`${i}-${a}`}
            className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-[18px] bg-[#efe4f7] py-1.5 pl-4 pr-1.5 text-[15px] text-tinta"
          >
            <span className="min-w-0 break-words">{a}</span>
            <button
              type="button"
              onClick={() => router.push(urlBusqueda(consulta, ajustes.filter((_, j) => j !== i)))}
              aria-label={`Quitar: ${a}`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-wise hover:bg-white/70"
            >
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ol>
      {entendido && (
        <p className="flex max-w-[60ch] gap-2 text-[15px] leading-snug text-tinta-2">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-wise" /> {entendido}
        </p>
      )}
    </div>
  );
}

/** Caja para ajustar la búsqueda con un mensaje. */
export function AjustarBusqueda({ consulta, ajustes }: { consulta: string; ajustes: string[] }) {
  const router = useRouter();
  const [texto, setTexto] = useState('');
  const lleno = ajustes.length >= MAX_AJUSTES;

  const enviar = (mensaje: string) => {
    const limpio = mensaje.trim().slice(0, MAX_LETRAS_AJUSTE);
    if (!limpio || lleno) return;
    setTexto('');
    router.push(urlBusqueda(consulta, [...ajustes, limpio]));
  };

  return (
    <div className="rounded-[28px] bg-blanco p-6 md:p-8" data-recorrido="ajustar">
      <p className="text-[22px] font-semibold tracking-[-0.03em] md:text-[26px]">¿Le cambiamos algo?</p>
      <p className="mt-1 text-[15px] text-tinta-2">
        Escríbelo como se lo dirías a un amigo. La IA ajusta la búsqueda sin olvidar lo que ya pediste.
      </p>
      {lleno ? (
        <p className="mt-4 text-[15px] text-tinta-2">Ya son muchos cambios: quita uno de arriba o empieza una búsqueda nueva.</p>
      ) : (
        <>
          <form
            onSubmit={e => {
              e.preventDefault();
              enviar(texto);
            }}
            className="mt-5 flex h-14 items-center rounded-full bg-tarjeta pl-5 pr-1.5 ring-1 ring-black/5 transition-shadow focus-within:ring-2 focus-within:ring-wise"
          >
            <MessageCircle className="h-5 w-5 shrink-0 text-wise" />
            <label htmlFor="ajustar-busqueda" className="sr-only">
              Ajusta la búsqueda con un mensaje
            </label>
            <input
              id="ajustar-busqueda"
              value={texto}
              onChange={e => setTexto(e.target.value)}
              maxLength={MAX_LETRAS_AJUSTE}
              placeholder="Ej.: que sea automática y de menos de 150 millones"
              className="h-full min-w-0 flex-1 bg-transparent px-3 text-[16px] text-tinta outline-none placeholder:text-tinta-2/70"
              autoComplete="off"
            />
            <button
              type="submit"
              aria-label="Ajustar la búsqueda"
              disabled={!texto.trim()}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-wise text-white transition-transform duration-300 hover:scale-105 active:scale-95 disabled:opacity-40 disabled:hover:scale-100"
            >
              <ArrowUp className="h-5 w-5" />
            </button>
          </form>
          <div className="mt-4 flex flex-wrap gap-2">
            {IDEAS.filter(i => !ajustes.some(a => a.toLowerCase() === i.toLowerCase())).map(i => (
              <button key={i} type="button" onClick={() => enviar(i)} className="pastilla h-10 px-4 text-[14px]">
                {i}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
