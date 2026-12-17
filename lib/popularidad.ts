// ============================================================================
// Orden "Más recomendados" del catálogo (dic-2026).
//
// Cada búsqueda con IA guarda los 3 carros que se le mostraron primero
// (`busquedas.mostrados`, lib/demanda-servidor.ts). Con eso el catálogo pone de
// primeros los que más salen recomendados. Mientras no haya búsquedas
// suficientes, el catálogo sigue por recientes (devuelve null).
//
// Cuenta PERSONAS, no búsquedas: alguien que busca lo mismo 20 veces (o el
// equipo probando) pesa como una persona. Por persona y carro vale su mejor
// puesto: 1.º = 3 puntos, 2.º = 2, 3.º = 1.
// ============================================================================

import { prisma } from '@/lib/prisma';

export const POPULARIDAD = {
  dias: 90, // solo búsquedas recientes: el gusto y el catálogo cambian
  minBusquedas: 50,
  minPersonas: 15,
};

export interface FilaBusqueda {
  id: string;
  sesion: string | null;
  mostrados: string[];
}

/** Ids del más al menos recomendado, o null si no hay búsquedas suficientes. Puro (sin base). */
export function ordenPorRecomendaciones(filas: FilaBusqueda[], umbral = POPULARIDAD): string[] | null {
  const conResultados = filas.filter(f => f.mostrados.length > 0);
  // Sin sesión (navegador sin id anónimo) cada búsqueda cuenta como una persona distinta.
  const persona = (f: FilaBusqueda) => f.sesion ?? `busqueda:${f.id}`;
  const personas = new Set(conResultados.map(persona));
  if (conResultados.length < umbral.minBusquedas || personas.size < umbral.minPersonas) return null;

  const mejor = new Map<string, number>(); // "persona|carro" → mejores puntos
  for (const f of conResultados) {
    f.mostrados.slice(0, 3).forEach((id, i) => {
      const k = `${persona(f)}|${id}`;
      mejor.set(k, Math.max(mejor.get(k) ?? 0, 3 - i));
    });
  }
  const puntos = new Map<string, number>();
  mejor.forEach((p, k) => {
    const id = k.slice(k.lastIndexOf('|') + 1);
    puntos.set(id, (puntos.get(id) ?? 0) + p);
  });
  return Array.from(puntos.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
}

/** Lee las búsquedas del periodo. Si la base falla, el catálogo sigue por recientes. */
export async function carrosMasRecomendados(): Promise<string[] | null> {
  try {
    const filas = await prisma.busqueda.findMany({
      where: { createdAt: { gte: new Date(Date.now() - POPULARIDAD.dias * 864e5) } },
      select: { id: true, sesion: true, mostrados: true },
    });
    return ordenPorRecomendaciones(filas);
  } catch (err) {
    console.error('No se pudo calcular el orden por recomendaciones:', err);
    return null;
  }
}
