// ============================================================================
// Orden "Más recomendados" del catálogo (lib/popularidad.ts). Sin BD.
//   npx tsx scripts/verify-popularidad.ts
// ============================================================================

import { ordenPorRecomendaciones, type FilaBusqueda } from '../lib/popularidad';

let fallas = 0;
function check(nombre: string, ok: boolean, detalle = '') {
  if (ok) console.log(`  ✓ ${nombre}`);
  else {
    fallas++;
    console.error(`  ✗ ${nombre}${detalle ? ` — ${detalle}` : ''}`);
  }
}

const umbral = { dias: 90, minBusquedas: 6, minPersonas: 3 };
let n = 0;
const fila = (sesion: string | null, mostrados: string[]): FilaBusqueda => ({ id: `b${n++}`, sesion, mostrados });

check('Sin búsquedas suficientes → null (catálogo por recientes)', ordenPorRecomendaciones([fila('a', ['x'])], umbral) === null);
check(
  'Muchas búsquedas de pocas personas → null',
  ordenPorRecomendaciones(Array.from({ length: 20 }, () => fila('a', ['x', 'y'])), umbral) === null
);

const filas = [
  fila('p1', ['A', 'B', 'C']),
  fila('p2', ['A', 'C', 'B']),
  fila('p3', ['B', 'A']),
  fila('p4', ['C']),
  fila('p4', ['C']), // la misma persona repitiendo no suma
  fila('p4', ['C']),
  fila(null, []), // sin resultados: no cuenta
];
const orden = ordenPorRecomendaciones(filas, umbral);
// A: 3+3+2 = 8 · B: 2+1+3 = 6 · C: 1+2+3 = 6 (p4 cuenta una vez)
check('Ordena por puntos de personas distintas', orden?.[0] === 'A', JSON.stringify(orden));
check('Repetir la búsqueda no infla un carro', orden?.indexOf('C') !== 0 && orden?.length === 3, JSON.stringify(orden));
check('Sin sesión, cada búsqueda es una persona', ordenPorRecomendaciones([...filas.slice(0, 3), fila(null, ['Z']), fila(null, ['Z']), fila(null, ['Z'])], umbral)?.length === 4);

if (fallas) {
  console.error(`\n${fallas} falla(s)`);
  process.exit(1);
}
console.log('\nTodo bien.');
