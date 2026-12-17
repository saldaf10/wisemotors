import { NextRequest, NextResponse } from 'next/server';
import { categorizeQuery, MAX_AJUSTES, MAX_LETRAS_AJUSTE } from '@/lib/ai/categorization';
import { processResults } from '@/lib/ai/results';
import { registrarBusqueda } from '@/lib/demanda-servidor';
import { verifyToken } from '@/lib/auth';
import { memoriaServidor } from '@/lib/busqueda-guardada';

// La misma búsqueda en los últimos 15 min (otra persona, otra pestaña) no vuelve a llamar a Claude.
const yaBuscadas = memoriaServidor<{
  intencion: Awaited<ReturnType<typeof categorizeQuery>>;
  resultados: Awaited<ReturnType<typeof processResults>>;
}>(15 * 60_000, 200);

export const runtime = 'nodejs';

function conCuenta(request: NextRequest) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return false;
  try {
    return !!verifyToken(token)?.userId;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  try {
    const { prompt, sesion, ajustes: crudos } = await request.json();
    
    if (!prompt || typeof prompt !== 'string') {
      return NextResponse.json({ error: 'Prompt inválido' }, { status: 400 });
    }
    // Conversación: mensajes con los que el comprador ajusta la búsqueda, en orden.
    const ajustes: string[] = (Array.isArray(crudos) ? crudos : [])
      .filter((a: unknown): a is string => typeof a === 'string' && a.trim().length > 0)
      .map((a: string) => a.trim().slice(0, MAX_LETRAS_AJUSTE))
      .slice(-MAX_AJUSTES);
    const clave = [prompt, ...ajustes].join(' · ');

    const guardada = yaBuscadas.leer(clave);
    // STEP 1: Categorize the query (subjective vs objective vs hybrid)
    const categorizedIntent = guardada?.intencion ?? (await categorizeQuery(prompt, ajustes));
    
    // DEBUG: Log what the AI categorized
    console.log(`[AI Recommendations] Query: "${clave}"`);
    console.log(`[AI Recommendations] Query type: ${categorizedIntent.query_type}`);
    console.log(`[AI Recommendations] Confidence: ${categorizedIntent.confidence}`);
    console.log(`[AI Recommendations] Objective filters:`, JSON.stringify(categorizedIntent.objective_filters, null, 2));
    console.log(`[AI Recommendations] Reasoning: ${categorizedIntent.reasoning}`);
    
    // STEP 2: Process results based on query type
    const processedResults = guardada?.resultados ?? (await processResults(categorizedIntent));
    if (!guardada) yaBuscadas.guardar(clave, { intencion: categorizedIntent, resultados: processedResults });
    
    // Demanda: se guarda qué quería la persona (agrupado por intención) para
    // los informes. Sin nombre ni IP; la ciudad es la que estima Vercel.
    const primeros = [...(processedResults.top_recommendations?.vehicles ?? []), ...(processedResults.all_matches?.vehicles ?? [])]
      .map((v: any) => v?.id)
      .filter(Boolean);
    const ciudad = request.headers.get('x-vercel-ip-city');
    await registrarBusqueda(clave, categorizedIntent, { total: processedResults.total_matches, mostrados: primeros }, {
      sesion: typeof sesion === 'string' && /^[a-z0-9-]{8,64}$/i.test(sesion) ? sesion : null,
      ciudad: ciudad ? decodeURIComponent(ciudad) : null,
      conCuenta: conCuenta(request),
    });

    // Ya no retornamos resultados vacíos, el sistema de fallback siempre devuelve algo
    // if (processedResults.total_matches === 0) {
    //   return NextResponse.json({ 
    //     prompt, 
    //     results: [],
    //     query_type: categorizedIntent.query_type,
    //     message: 'No se encontraron vehículos que coincidan con los criterios'
    //   });
    // }

    return NextResponse.json({ 
      prompt, 
      query_type: categorizedIntent.query_type,
      results: processedResults,
      // Metadata for debugging
      meta: {
        query_classification: categorizedIntent.query_type,
        confidence: categorizedIntent.confidence,
        processing_time_ms: processedResults.processing_time_ms,
        total_matches: processedResults.total_matches,
        reasoning: categorizedIntent.reasoning
      }
    });
    
  } catch (e) {
    console.error('Error interno:', e);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
