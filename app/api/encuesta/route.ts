import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

// Encuesta al terminar el recorrido guiado (components/recorrido/Encuesta.tsx).
// Una por cuenta: responder otra vez reemplaza la anterior.

const nota10 = z.number().int().min(1).max(10);
const escala5 = z.number().int().min(1).max(5);
const texto = z
  .string()
  .trim()
  .max(2000)
  .optional()
  .transform(t => (t ? t : null));

// null = "Aún no lo he usado" (solo en búsqueda, información, comparación y me gusta).
const Esquema = z
  .object({
    busquedaIA: nota10.nullable(),
    busquedaComentario: texto,
    informacion: escala5.nullable(),
    organizacion: escala5,
    organizacionComentario: texto,
    comparacion: escala5.nullable(),
    likesFacilidad: escala5.nullable(),
    likesPorQue: texto,
    rendimiento: nota10,
    diseno: nota10,
    comentarios: texto,
  })
  .refine(d => d.likesFacilidad === null || d.likesFacilidad > 2 || !!d.likesPorQue, {
    message: 'Cuéntanos por qué los me gusta fueron difíciles de entender.',
    path: ['likesPorQue'],
  });

/**
 * ¿Esta cuenta ya respondió, y hay que pedírsela? La encuesta es obligatoria (18-dic-2026) para
 * toda cuenta que no la haya respondido, salvo los administradores. Las cuentas de prueba
 * (`recorridoSiempre`) la vuelven a tener cada vez que inician sesión.
 */
export async function GET(request: NextRequest) {
  const auth = requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const [usuario, ya] = await Promise.all([
    prisma.user.findUnique({ where: { id: auth.userId }, select: { role: true, recorridoSiempre: true } }),
    prisma.encuestaRecorrido.findUnique({ where: { userId: auth.userId }, select: { id: true } }),
  ]);
  const obligatoria = !!usuario && usuario.role !== 'admin' && (!ya || usuario.recorridoSiempre);
  return NextResponse.json({ respondida: !!ya, obligatoria, deNuevo: !!usuario?.recorridoSiempre });
}

export async function POST(request: NextRequest) {
  const auth = requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const body = await request.json().catch(() => null);
  const r = Esquema.safeParse(body);
  if (!r.success) {
    return NextResponse.json({ error: r.error.issues[0]?.message ?? 'Respuestas incompletas' }, { status: 400 });
  }
  const dificil = r.data.likesFacilidad !== null && r.data.likesFacilidad <= 2;
  const datos = { ...r.data, likesPorQue: dificil ? r.data.likesPorQue : null };
  await prisma.encuestaRecorrido.upsert({
    where: { userId: auth.userId },
    create: { userId: auth.userId, ...datos },
    update: datos,
  });
  return NextResponse.json({ ok: true });
}
