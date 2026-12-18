'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { HeroShowroom } from '@/components/home/HeroShowroom';
import { BandaComparar, ComoFunciona, Destacados } from '@/components/home/Secciones';
import type { VehiculoTarjeta } from '@/components/car/TarjetaCarro';
import { AIResultsLoader } from '@/components/vehicles/AIResultsLoader';
import { carrosDeResultados, ResultadosIA } from '@/components/home/ResultadosIA';
import { Afinador, ajustesParaIA, aplicar, esMensajeDeBoton, respuestasDeMensajes, type Respuestas } from '@/components/home/Afinador';
import { getAuthToken } from '@/lib/admin-fetch';
import { sesionAnonima } from '@/lib/sesion-anonima';
import { guardarBusqueda, leerBusquedaGuardada, MAX_AJUSTES, MAX_LETRAS_AJUSTE, urlBusqueda } from '@/lib/busqueda-guardada';
import { claveConversacion, PanelConversacion } from '@/components/home/Conversacion';

function Inicio() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const query = searchParams.get('q') || '';
  // Mensajes con los que ajustó la búsqueda, en orden (?a=…&a=…): ver Conversacion.tsx.
  const ajustesUrl = searchParams.getAll('a').map(a => a.trim()).filter(Boolean).slice(-MAX_AJUSTES);
  const claveAjustes = JSON.stringify(ajustesUrl);
  // Lo que va a la IA: los botones del final (precio, motor, tipo…) no la vuelven a llamar.
  const claveIA = JSON.stringify(ajustesParaIA(ajustesUrl));
  const [vehiculos, setVehiculos] = useState<VehiculoTarjeta[]>([]);
  const [total, setTotal] = useState(0);
  const [cargandoIA, setCargandoIA] = useState(false);
  const [resultados, setResultados] = useState<any[] | null>(null);
  // "Me da igual" a las preguntas de un toque (lo que sí escoge viaja como mensaje: ver abajo).
  const [respuestas, setRespuestas] = useState<Respuestas>({});

  useEffect(() => {
    fetch('/api/vehicles?limit=200')
      .then(r => r.json())
      .then(d => {
        setVehiculos(d.vehicles ?? []);
        setTotal(d.pagination?.total ?? d.vehicles?.length ?? 0);
      })
      .catch(() => setVehiculos([]));
  }, []);

  useEffect(() => {
    if (!query) {
      setResultados(null);
      return;
    }
    const ajustes: string[] = JSON.parse(claveIA);
    const clave = claveConversacion(query, ajustes);
    setRespuestas({});
    // Ya buscada en esta pestaña (p. ej. al volver de un carro): sale al instante y sin gastar tokens.
    const guardada = leerBusquedaGuardada<any>(clave);
    if (guardada) {
      setResultados(guardada);
      setCargandoIA(false);
      return;
    }
    setCargandoIA(true);
    setResultados(null);
    let vigente = true;
    const token = getAuthToken();
    fetch('/api/ai/recommendations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      // La sesión anónima cuenta personas únicas en la demanda (se guarda con hash).
      body: JSON.stringify({ prompt: query, ajustes, sesion: sesionAnonima() }),
    })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(d => {
        const datos = d.results || d;
        if (datos && !d.error) guardarBusqueda(clave, datos); // los errores no se guardan: se reintentan
        if (vigente) setResultados(datos);
      })
      // Un error no es "no hay carros": la conversación lo dice y ofrece reintentar.
      .catch(() => vigente && setResultados({ error: true } as any))
      .finally(() => vigente && setCargandoIA(false));
    requestAnimationFrame(() => document.getElementById('resultados')?.scrollIntoView({ behavior: 'smooth' }));
    return () => {
      vigente = false;
    };
  }, [query, claveIA]);

  const hayResultados =
    resultados && (Array.isArray(resultados) ? resultados.length > 0 : (resultados as any).total_matches > 0);
  const todos = useMemo(() => carrosDeResultados(resultados, vehiculos), [resultados, vehiculos]);
  // Lo que escogió con los botones viaja como mensaje ("Tipo de carro: SUV o Pickup") y se lee
  // aquí para filtrar, sin volver a la IA. Quitar el mensaje quita el filtro.
  const respondidas = useMemo<Respuestas>(
    () => ({ ...respuestasDeMensajes(JSON.parse(claveAjustes), todos), ...respuestas }),
    [claveAjustes, todos, respuestas]
  );
  const visibles = aplicar(todos, respondidas);
  const enviarMensaje = (mensaje: string) => {
    const ajustes: string[] = JSON.parse(claveAjustes);
    if (ajustes.length >= MAX_AJUSTES) return;
    // Sin saltar arriba: el filtro es instantáneo y la siguiente pregunta sale en el mismo sitio.
    router.push(urlBusqueda(query, [...ajustes, mensaje.slice(0, MAX_LETRAS_AJUSTE)]).replace('#resultados', ''), {
      scroll: false,
    });
  };
  // Si el último mensaje fue de botones, la respuesta es el conteo del filtro (no hubo IA).
  const ultimo = ajustesUrl[ajustesUrl.length - 1];
  const filtrado = ultimo && esMensajeDeBoton(ultimo) ? { quedan: visibles.length, de: todos.length } : undefined;

  return (
    <>
      <HeroShowroom consulta={query} />

      {query && (
        <section id="resultados" className="scroll-mt-24 border-b border-linea">
          <div className="mx-auto max-w-[1440px] px-5 py-12 md:px-8 md:py-16">
            {/* Un solo lugar para hablar con la IA: mensajes, respuestas, preguntas de un toque y la caja de texto. */}
            <PanelConversacion
              consulta={query}
              ajustes={ajustesUrl}
              cargando={cargandoIA}
              resultados={resultados}
              filtrado={filtrado}
              afinador={
                hayResultados ? (
                  <Afinador
                    todos={todos}
                    visibles={visibles}
                    orden={(resultados as any)?.preguntas ?? []}
                    respuestas={respondidas}
                    onCambio={r => setRespuestas(Object.fromEntries(Object.entries(r).filter(([, v]) => v === null)))}
                    onEnviar={ajustesUrl.length < MAX_AJUSTES ? enviarMensaje : undefined}
                  />
                ) : null
              }
            />
            <div className="mt-12">
              {cargandoIA && (
                <div data-recorrido="cargando">
                  <AIResultsLoader />
                </div>
              )}
              {!cargandoIA && hayResultados && (
                <ResultadosIA
                  key={`${query}${claveAjustes}`}
                  resultados={resultados}
                  consulta={query}
                  ajustes={ajustesUrl}
                  catalogo={vehiculos}
                  respuestas={respondidas}
                />
              )}
            </div>
          </div>
        </section>
      )}

      <ComoFunciona />
      <Destacados vehiculos={vehiculos} total={total} />
      <BandaComparar vehiculos={vehiculos} />
    </>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-showroom" />}>
      <Inicio />
    </Suspense>
  );
}
