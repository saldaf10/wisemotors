// Búsquedas con IA ya hechas, guardadas para no volver a pedírselas a Claude (dic-2026).
// En el navegador: sessionStorage (al entrar a un carro y volver, los resultados salen al
// instante y no se gastan tokens). En el servidor: memoria de la instancia, para cuando
// varias personas buscan lo mismo (los botones "Para la familia", "Que gaste poco"…).

/** Conversación con la búsqueda: máximo de mensajes de ajuste, y de letras por mensaje. */
export const MAX_AJUSTES = 6;
export const MAX_LETRAS_AJUSTE = 200;

/** URL de una búsqueda con sus ajustes: /?q=…&a=…&a=… (cada ajuste, en orden). */
export function urlBusqueda(consulta: string, ajustes: string[] = []): string {
  const p = new URLSearchParams({ q: consulta });
  ajustes.forEach(a => p.append('a', a));
  return `/?${p.toString()}#resultados`;
}

/** Misma búsqueda aunque cambien mayúsculas, tildes o espacios. */
export function claveBusqueda(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

const PREFIJO = 'wm_busqueda:';
const VIGENCIA_NAVEGADOR_MS = 30 * 60_000; // media hora: el catálogo casi no cambia en ese rato
const MAXIMO_NAVEGADOR = 12;

export function leerBusquedaGuardada<T>(texto: string): T | null {
  try {
    const crudo = sessionStorage.getItem(PREFIJO + claveBusqueda(texto));
    if (!crudo) return null;
    const { t, datos } = JSON.parse(crudo) as { t: number; datos: T };
    if (Date.now() - t > VIGENCIA_NAVEGADOR_MS) return null;
    return datos;
  } catch {
    return null;
  }
}

export function guardarBusqueda(texto: string, datos: unknown): void {
  try {
    // Solo las más recientes: sessionStorage tiene poco espacio.
    const viejas = Object.keys(sessionStorage)
      .filter(k => k.startsWith(PREFIJO))
      .map(k => ({ k, t: Number(JSON.parse(sessionStorage.getItem(k) ?? '{}').t) || 0 }))
      .sort((a, b) => b.t - a.t);
    for (const { k } of viejas.slice(MAXIMO_NAVEGADOR - 1)) sessionStorage.removeItem(k);
    sessionStorage.setItem(PREFIJO + claveBusqueda(texto), JSON.stringify({ t: Date.now(), datos }));
  } catch {
    // Sin espacio o modo privado: no pasa nada, solo no se guarda.
  }
}

/** Guardado en memoria del servidor, con vigencia y tope de tamaño. */
export function memoriaServidor<T>(vigenciaMs: number, maximo: number) {
  const datos = new Map<string, { t: number; valor: T }>();
  return {
    leer(texto: string): T | null {
      const k = claveBusqueda(texto);
      const g = datos.get(k);
      if (!g) return null;
      if (Date.now() - g.t > vigenciaMs) {
        datos.delete(k);
        return null;
      }
      return g.valor;
    },
    guardar(texto: string, valor: T) {
      if (datos.size >= maximo) datos.delete(datos.keys().next().value as string); // sale la más vieja
      datos.set(claveBusqueda(texto), { t: Date.now(), valor });
    },
  };
}
