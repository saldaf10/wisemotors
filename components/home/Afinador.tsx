"use client";

// ============================================================================
// Afinar con preguntas: cuando la búsqueda deja muchas opciones buenas, se le
// pregunta al comprador una cosa a la vez (presupuesto, motor, tipo, caja, qué
// le importa más) hasta que queden 1, 2 o 3.
//
// El orden de las preguntas lo escoge la IA según la búsqueda. Solo se pregunta
// lo que de verdad divide la lista actual, y cada opción dice cuántos carros hay.
//
// Desde el 18-dic-2026 (pedido del usuario) se pueden marcar VARIAS opciones y
// se envían como un mensaje de la conversación ("Tipo de carro: SUV o Pickup").
// Ese mensaje NO vuelve a llamar a la IA: los carros ya están ordenados y todo
// lo que se pregunta aquí es un dato, así que `respuestasDeMensajes` lo lee y
// filtra en la página (gratis e instantáneo). La IA solo se llama cuando la
// persona ESCRIBE algo, y entonces recibe también estos mensajes como contexto
// (`ajustesParaIA`). Quitar el mensaje con la × quita el filtro.
// ============================================================================

import { useState } from "react";
import { ArrowUp } from "lucide-react";
import type { VehiculoTarjeta } from "@/components/car/TarjetaCarro";
import { avisarRecorrido } from "@/components/recorrido/Recorrido";

type Prioridad =
  "comodidad" | "economia" | "seguridad" | "espacio" | "desempeno";
type Dimension =
  | "presupuesto"
  | "combustible"
  | "carroceria"
  | "caja"
  | "traccion"
  | "prioridad";

export type Carro = VehiculoTarjeta & {
  id: string;
  price: number;
  fuelType: string;
  type: string;
  matchPercentage?: number;
  reasons?: string[];
  afinar?: {
    precio: number;
    combustible: string;
    carroceria: string;
    caja: "Automática" | "Manual" | null;
    traccion?: "4 ruedas" | "2 ruedas" | null;
    prioridades: Record<Prioridad, number>;
  };
};

/** Respuesta por dimensión (una o varias opciones); `null` = "me da igual". */
export type Respuestas = Partial<Record<Dimension, string[] | null>>;

/** Cuántos resultados bastan para dejar de preguntar. */
const SUFICIENTES = 3;

const RANGOS: { clave: string; texto: string; min: number; max: number }[] = [
  { clave: "0-100", texto: "Menos de $100 M", min: 0, max: 100e6 },
  { clave: "100-120", texto: "$100 a $120 M", min: 100e6, max: 120e6 },
  { clave: "120-150", texto: "$120 a $150 M", min: 120e6, max: 150e6 },
  { clave: "150-200", texto: "$150 a $200 M", min: 150e6, max: 200e6 },
  { clave: "200-", texto: "Más de $200 M", min: 200e6, max: Infinity },
];

const PRIORIDADES: { clave: Prioridad; texto: string }[] = [
  { clave: "economia", texto: "Que gaste poco" },
  { clave: "comodidad", texto: "La comodidad" },
  { clave: "espacio", texto: "El espacio" },
  { clave: "seguridad", texto: "La seguridad" },
  { clave: "desempeno", texto: "Que tenga fuerza" },
];

const COMBUSTIBLE: Record<string, string> = {
  Gasolina: "A gasolina",
  Híbrido: "Híbrido",
  "Híbrido enchufable": "Híbrido enchufable",
  Eléctrico: "Eléctrico",
  Diesel: "Diésel",
  Diésel: "Diésel",
};

/** Cómo empieza el mensaje que se envía por cada pregunta (y cómo se reconoce después). */
const ETIQUETA: Record<Dimension, string> = {
  presupuesto: "Presupuesto",
  combustible: "Motor",
  carroceria: "Tipo de carro",
  caja: "Caja",
  traccion: "Tracción",
  prioridad: "Lo que más me importa",
};

const PREGUNTA: Record<Dimension, string> = {
  presupuesto: "¿Cuánto quieres gastar?",
  combustible: "¿Qué motor prefieres?",
  carroceria: "¿Qué tipo de carro?",
  caja: "¿Caja automática o manual?",
  traccion: "¿Necesitas tracción en las 4 ruedas (finca, trocha, lodo)?",
  prioridad: "¿Qué te importa más?",
};

function valor(c: Carro, d: Dimension): string | null {
  const a = c.afinar;
  switch (d) {
    case "presupuesto":
      return (
        RANGOS.find((r) => c.price >= r.min && c.price < r.max)?.clave ?? null
      );
    case "combustible":
      return a?.combustible ?? c.fuelType;
    case "carroceria":
      return a?.carroceria ?? c.type;
    case "caja":
      return a?.caja ?? null;
    case "traccion":
      return a?.traccion ?? null;
    default:
      return null;
  }
}

/** Aplica las respuestas: filtra por lo concreto (cualquiera de las opciones elegidas) y, si eligió prioridades, ordena y deja los mejores. */
export function aplicar(todos: Carro[], r: Respuestas): Carro[] {
  let lista = todos.filter((c) =>
    (
      [
        "presupuesto",
        "combustible",
        "carroceria",
        "caja",
        "traccion",
      ] as Dimension[]
    ).every((d) => !r[d]?.length || r[d]!.includes(valor(c, d) ?? "")),
  );
  const ps = (r.prioridad ?? []) as Prioridad[];
  if (ps.length) {
    const puntaje = (c: Carro) =>
      ps.reduce((s, p) => s + (c.afinar?.prioridades[p] ?? 50), 0) / ps.length;
    lista = [...lista]
      .map((c, i) => ({ c, i }))
      .sort((x, y) => puntaje(y.c) - puntaje(x.c) || x.i - y.i)
      .map((x) => x.c)
      .slice(0, SUFICIENTES);
  }
  return lista;
}

/** "a", "a o b", "a, b o c". */
function unir(partes: string[], conector: "o" | "y"): string {
  return partes.length < 2
    ? partes.join("")
    : `${partes.slice(0, -1).join(", ")} ${conector} ${partes[partes.length - 1]}`;
}

/** El mensaje que se envía a la conversación con lo que marcó. */
function mensajeDe(d: Dimension, claves: string[]): string {
  const textos = claves.map((v) => textoRespuesta(d, v));
  if (d === "prioridad")
    return `${ETIQUETA[d]}: ${unir(textos.map((t) => t.charAt(0).toLowerCase() + t.slice(1)), "y")}`;
  return `${ETIQUETA[d]}: ${unir(textos, "o")}`;
}

/** ¿El mensaje salió de los botones de una pregunta ("Presupuesto: …")? */
export function esMensajeDeBoton(m: string): boolean {
  const norm = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return (Object.values(ETIQUETA) as string[]).some((e) => norm(m).startsWith(norm(e) + ":"));
}

/**
 * Lo que se le manda a la IA: hasta el último mensaje ESCRITO. Los botones que vinieron
 * después filtran en la página sin llamar a la IA; los de antes van como contexto.
 */
export function ajustesParaIA(ajustes: string[]): string[] {
  let fin = ajustes.length;
  while (fin > 0 && esMensajeDeBoton(ajustes[fin - 1])) fin--;
  return ajustes.slice(0, fin);
}

/** Todas las opciones posibles de una pregunta (para reconocerlas en un mensaje). */
function clavesPosibles(d: Dimension, todos: Carro[]): string[] {
  if (d === "presupuesto") return RANGOS.map((r) => r.clave);
  if (d === "prioridad") return PRIORIDADES.map((p) => p.clave);
  const base =
    d === "combustible" ? Object.keys(COMBUSTIBLE) : d === "traccion" ? ["4 ruedas", "2 ruedas"] : [];
  return Array.from(new Set([...base, ...todos.map((c) => valor(c, d)).filter((v): v is string => !!v)]));
}

/**
 * Lee de los mensajes de la conversación las respuestas enviadas con los botones
 * ("Tipo de carro: SUV o Pickup"). Si hay dos mensajes de la misma pregunta, manda el último.
 */
export function respuestasDeMensajes(mensajes: string[], todos: Carro[]): Respuestas {
  const r: Respuestas = {};
  const norm = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  for (const m of mensajes) {
    const d = (Object.keys(ETIQUETA) as Dimension[]).find((k) => norm(m).startsWith(norm(ETIQUETA[k]) + ":"));
    if (!d) continue;
    let resto = norm(m.slice(ETIQUETA[d].length + 1));
    // Las más largas primero: "Híbrido enchufable" antes que "Híbrido".
    const posibles = clavesPosibles(d, todos)
      .map((v) => ({ v, t: norm(textoRespuesta(d, v)) }))
      .sort((a, b) => b.t.length - a.t.length);
    const claves: string[] = [];
    for (const { v, t } of posibles) {
      if (t && resto.includes(t)) {
        if (!claves.includes(v)) claves.push(v);
        resto = resto.replace(t, " ");
      }
    }
    if (claves.length) r[d] = claves;
  }
  return r;
}

interface Opcion {
  clave: string;
  texto: string;
  cuantos?: number;
}

function opciones(d: Dimension, lista: Carro[]): Opcion[] {
  if (d === "prioridad")
    return PRIORIDADES.map((p) => ({ clave: p.clave, texto: p.texto }));
  const conteo = new Map<string, number>();
  for (const c of lista) {
    const v = valor(c, d);
    if (v) conteo.set(v, (conteo.get(v) ?? 0) + 1);
  }
  const texto = (v: string) =>
    d === "presupuesto"
      ? RANGOS.find((r) => r.clave === v)!.texto
      : d === "combustible"
        ? (COMBUSTIBLE[v] ?? v)
        : v;
  const orden =
    d === "presupuesto"
      ? RANGOS.map((r) => r.clave)
      : Array.from(conteo.keys()).sort();
  return orden
    .filter((v) => conteo.has(v))
    .map((v) => ({ clave: v, texto: texto(v), cuantos: conteo.get(v) }));
}

function textoRespuesta(d: Dimension, v: string): string {
  if (d === "presupuesto") return RANGOS.find((r) => r.clave === v)?.texto ?? v;
  if (d === "prioridad")
    return PRIORIDADES.find((p) => p.clave === v)?.texto ?? v;
  if (d === "combustible") return COMBUSTIBLE[v] ?? v;
  return v;
}

export function Afinador({
  todos,
  visibles,
  orden,
  respuestas,
  onCambio,
  onEnviar,
}: {
  todos: Carro[];
  visibles: Carro[];
  orden: Dimension[];
  /** Lo ya respondido: con mensajes (filtra) o con "Me da igual" (null). */
  respuestas: Respuestas;
  /** Guarda un "Me da igual" (no se manda a la IA). */
  onCambio: (r: Respuestas) => void;
  /** Envía lo marcado como un mensaje normal de la conversación. Sin esto no se pregunta. */
  onEnviar?: (mensaje: string) => void;
  /** Ya no se usa: el afinador siempre va dentro de la conversación. */
  enConversacion?: boolean;
}) {
  const [elegidas, setElegidas] = useState<string[]>([]);
  // La siguiente pregunta: la primera sin responder que de verdad divide lo que queda.
  const siguiente =
    onEnviar && visibles.length > SUFICIENTES
      ? orden.find(
          (d) =>
            !(d in respuestas) &&
            (d === "prioridad" || opciones(d, visibles).length >= 2),
        )
      : undefined;
  // Las marcadas son de UNA pregunta: si cambia la pregunta, se empieza de cero.
  const [deLaPregunta, setDeLaPregunta] = useState(siguiente);
  if (deLaPregunta !== siguiente) {
    setDeLaPregunta(siguiente);
    setElegidas([]);
  }

  // Sin pregunta que hacer no se muestra nada (si no quedó ninguno, lo dice ResultadosIA).
  if (!siguiente) return null;

  const marcar = (clave: string) =>
    setElegidas((e) => (e.includes(clave) ? e.filter((x) => x !== clave) : [...e, clave]));
  const enviar = () => {
    if (!elegidas.length) return;
    // Mismo orden en que aparecen los botones, no en el que se tocaron.
    const enOrden = opciones(siguiente, visibles).map((o) => o.clave).filter((c) => elegidas.includes(c));
    onEnviar!(mensajeDe(siguiente, enOrden));
    // El recorrido guiado avanza solo cuando la persona afina (Recorrido.tsx, paso "Ajusta tu presupuesto").
    avisarRecorrido("afinador");
  };

  return (
    <div data-recorrido="afinador">
      <div key={siguiente} className="sube">
        <p className="text-[19px] font-semibold tracking-[-0.02em] md:text-[22px]">
          {PREGUNTA[siguiente]}
        </p>
        <p className="mt-1 text-[13.5px] text-tinta-2">Puedes marcar varias.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {opciones(siguiente, visibles).map((o) => (
            <button
              key={o.clave}
              type="button"
              data-opcion
              data-activa={elegidas.includes(o.clave)}
              aria-pressed={elegidas.includes(o.clave)}
              onClick={() => marcar(o.clave)}
              className="pastilla h-11 px-5"
            >
              {o.texto}
              {o.cuantos != null && (
                <span className={`cifra text-[12px] ${elegidas.includes(o.clave) ? "text-white/70" : "text-tinta-2"}`}>
                  {o.cuantos}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={enviar}
            disabled={!elegidas.length}
            className="pastilla pastilla--wise h-11 px-5 disabled:opacity-40"
          >
            Enviar <ArrowUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onCambio({ ...respuestas, [siguiente]: null })}
            className="h-11 rounded-full px-4 text-[14px] text-tinta-2 hover:text-tinta"
          >
            Me da igual
          </button>
        </div>
      </div>
    </div>
  );
}
