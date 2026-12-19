# WiseMotors — Contexto para Claude Code

> Handoff del 27-jul-2026. El plan estratégico completo está en `docs-plan-rediseno-2026.md`
> (léelo antes de decisiones de arquitectura). Este archivo es el estado operativo.

## Qué es esto

Marketplace de vehículos nuevos en Colombia (foco Medellín). Diferenciador: búsqueda en
lenguaje natural con IA para gente que NO sabe de carros. Modelo de negocio: leads a
WhatsApp (`WhatsAppLead`) para concesionarios. Stack: Next.js 14 App Router + TS +
Tailwind/Radix + Prisma 5 + PostgreSQL + Claude (Anthropic: Sonnet solo en la ingesta, Haiku en todo lo demás) + Cloudinary + Vercel.

**Contexto de mercado que debe permear todo:** en Colombia un Mercedes es lujo pleno y un
Corolla es casi gama alta. Los umbrales, comparaciones y puntajes se calibran contra lo
que SE VENDE EN COLOMBIA, nunca contra el catálogo mundial.

## Decisión de arquitectura en curso (giro 360)

Se está migrando de "vehículo = formulario de ~200 campos" (JSON string en
`Vehicle.specifications`) a "vehículo = conjunto de hechos con fuente y confianza":

- `AttributeDefinition` (153 filas seed) — registro de atributos: aplicabilidad por tren
  motriz (`appliesTo`), dirección (`higher/lower_better`), dimensión de cobertura, rangos
  físicos de validación, disponibilidad en CO. **Agregar un campo = insertar una fila.**
- `VehicleAttribute` — un hecho por fila: `valueNum/Text/Bool` + `confidence` +
  `sourceTier` (1 fabricante CO, 2 prensa, 3 comunidad) + `sourceUrl` + verificación humana.
  Índice `(attributeKey, valueNum)` → filtrar por spec en SQL.
- Cobertura por vehículo (`coverageGlobal`, `coverageByDimension`): distingue *faltante*
  de *no aplicable* (un EV sin cilindraje NO está incompleto). Regla de producto: ningún
  puntaje se muestra con cobertura de dimensión < 0.6 (`MIN_DIMENSION_COVERAGE`).
- `specifications` (JSON) queda como respaldo de solo lectura. NO borrarla aún.

Archivos clave nuevos:
- `lib/attributes/registry.ts` — el registro (keys = paths reales del JSON, ej. `combustion.maxTorque`)
- `lib/attributes/coverage.ts` — cálculo de cobertura
- `lib/comparison/cohorts.ts` — cohortes + percentiles winsorizados (ver abajo)
- `scripts/migrate-attributes.ts` — migración idempotente JSON→filas (dry-run por defecto, `--write` para aplicar)
- `scripts/seed-colombia.ts` — bandas de precio H2-2026 + percepción de 30 marcas CO

## Motor de comparación (el "problema del Bugatti")

Nunca comparar contra el catálogo completo. `lib/comparison/cohorts.ts`:
- Cohorte = (tipo carrocería × banda de precio vigente × fuelType), relajación progresiva
  si < 8 miembros (banda adyacente → trenes afines → segmentos afines → solo segmento).
  Cada relajación se registra y `descriptionEs` se muestra al usuario.
- Puntaje = percentil winsorizado p5/p95 dentro de la cohorte, invertido si
  `lower_better`. Muestra < 3 → no se puntúa. Probado: outlier de 1500HP mueve un p32 a p30.
- `PriceBand` con vigencia (`validTo: null` = activa). Recalibrar cada semestre con
  `seed-colombia.ts`, jamás editar en caliente ni hardcodear.
- `BrandPerception` (brand_perception_co): prestigio / confiabilidad / repuestos como ejes
  INDEPENDIENTES, curados a mano. Es criterio editorial, no fórmula.

## Estado (actualizado 28-jul-2026)

**Hecho el 27-jul:** bugs de búsqueda (`sanitizeWhereClause`, doors/seats 500,
case-sensitive, url trending, paginación), schema Prisma +4 modelos, registro,
cobertura, migración, seeds, motor de cohortes.

**Hecho el 28-jul:**
- **Fase 0 seguridad COMPLETA en código:** `lib/api-auth.ts` (`requireUser`/`requireAdmin`,
  rol releído de BD por petición) aplicado a leads (GET/PUT/DELETE + export), escrituras de
  vehicles/dealers/trending/upload. `/api/test/create-vehicle` eliminada. `JWT_SECRET` sin
  fallback (lanza si falta). Contraseña admin fuera del bundle (estaba en `useAdmin.ts` Y
  `AdminQuickAccess.tsx`); admin = `User.role`. `lib/admin-fetch.ts` inyecta el Bearer en
  las 14 llamadas del panel. `scripts/set-admin.js` otorga el rol. `.env.example` creado.
- **Scoring determinístico (backlog #2) HECHO:** `lib/ai/deterministic.ts` — router de
  perfiles es-CO (regex+diccionario, 10 perfiles) × percentiles winsorizados sobre el set
  de candidatos (importa la matemática pura de `cohorts.ts`, sin BD). `results.ts` ordena
  antes del rerank; el LLM recibe `det_score` real y la instrucción de respetarlo; el
  fallback usa el score real (murió el fake 90-85-80). Tests: `scripts/verify-scoring.ts`
  (11 checks, npx tsx). Cuando `VehicleAttribute` tenga datos, cambiar la fuente, no la fórmula.
- **Sistema de movimiento (parte del #6):** tokens `--motion-*` + `--wise-glow` en
  `globals.css`, glow reactivo al cursor (`.card-glow`, rAF, solo opacity), cascada
  `card-enter` con stagger 40ms (prop `index` en `VehicleCard`, pasada desde las 4 grillas),
  `AnimatedNumber` (viewport + ease-out, usado en precio de la ficha),
  `prefers-reduced-motion` global.

**28-jul tarde — BD NUEVA + INGESTA CON IA (backlog #5) FUNCIONANDO:**
- La BD anterior se perdió; hay Neon nuevo (`ep-morning-snow-axszv58y`, us-east-2) ya
  configurado en `.env`/`.env.local` con `JWT_SECRET` generado. Schema aplicado, 156
  definiciones + bandas + percepción sembradas. Falta replicar env vars en Vercel.
- Cuenta admin: adminwise@wisemotors.co con contraseña temporal (la tiene el equipo
  del 28-jul) — CAMBIARLA. El rol vive en User.role.
- **Pipeline de ingesta** (`lib/ingest/`): identidad canónica → fuentes por tier
  (prensa CO con búsqueda WordPress + Wikipedia + dominios de fabricante en
  `sources.ts`) → fetch educado (robots.txt, cache, UA de navegador porque los WAF
  bloquean UAs "Bot" con 403) → extracción function-calling CONTRA EL REGISTRO con
  cita textual obligatoria → reconciliación por tier con conflictos >10% marcados →
  validación física → precio de fuente o ESTIMADO con razonamiento (decisión de
  producto 28-jul: estimar se permite, marcado + aprobación humana; nunca supera 0.6
  de confianza). UI en `/admin/ingest` (`IngestStudio.tsx`): aceptar/rechazar/editar
  campo por campo, ver fuente/cita/alternativas, publicar.
- Publicación (`/api/admin/ingest/publish`): crea Vehicle + VehicleAttribute
  (verifiedBy = revisor) + specifications JSON compatible + cobertura calculada.
  Rechaza duplicados exactos con 409.
- **Probado E2E por la UI real:** Corolla Cross 2025 ingestado (25 hechos, 5
  conflictos detectados — mezcla de versiones híbrida/gasolina —, precio $133M de
  Autos de Primera) → publicado → la búsqueda "una SUV para la familia que no gaste
  mucho" lo devuelve #1 con razones. Scoring determinístico + rerank funcionando.
- **Ingesta v2 (sep-2026):** las fuentes ya no se adivinan. `lib/ingest/buscar-fuentes.ts`:
  Claude con `web_search` busca la página oficial CO + prensa CO; solo se aceptan URLs que
  salieron en los resultados. Cada fuente se descarga directo y, si falla / es PDF / no trae
  datos, se lee con `web_fetch` de Anthropic (Haiku). Las fichas técnicas PDF oficiales se
  extraen como documento. Toda cita de página HTML se verifica contra el texto (si no
  aparece, el dato muere). Probado: Onix RS 33 datos, CX-30 36, Dolphin 41, ~50 s.
  La ruta de ingesta tiene `maxDuration: 300`.
  **Ingesta POR ETAPAS (5-oct-2026)** — una sola petición de 300 s no alcanzaba (una ficha
  PDF completa tarda 2-3 min en extraerse). `lib/ingest/pipeline.ts` expone las etapas y el
  panel (`IngestStudio.tsx`) las encadena contra `/api/admin/ingest` con `etapa`, cada una
  en su propia petición de hasta 300 s y mostrando el avance: `preparar` (identidad +
  fuentes) → `fuente` / `documento` (UNA por petición, todas en paralelo) + `fotos` en
  paralelo → `faltantes` (2.ª búsqueda de datos CLAVE; corre siempre) → `fuente` con
  `soloKeys` → `cerrar` (reconciliación + precio → borrador). `runIngestPipeline` encadena
  lo mismo en un proceso (scripts). Extracción: `timeoutMs` 270 s y SIN reintento (con el
  tope por defecto de 120 s + 1 reintento las fichas largas se cortaban y empezaban de
  cero: de ahí los 221 s). Medir etapas: `INGESTA_TIEMPOS=1` (`lib/ingest/tiempos.ts`).
  Probado: Blazer de 0 → 82 datos, faltan 2 de 37 clave. NO volver a meter todo en una
  petición. Año: una fuente vieja solo se descarta si es de OTRA generación. Versión no
  pedida: la de entrada que supone la IA es una pista (puede ser de otro mercado).
- **Fotos en la ingesta (sep-2026):** `lib/ingest/fotos.ts` saca imágenes del HTML de las fuentes
  ya leídas (oficial primero); si hay < 4, Haiku busca una página de fotos (1 búsqueda). Haiku
  clasifica con visión (primero `queSeVe`, luego ángulo/estudio/calidad; si es el modelo lo decide
  el código con `queSeVe`). Probado: Haiku NO distingue izquierda/derecha → nunca voltea solo; el
  revisor usa "Voltear". Se recomiendan lado (portada), 3/4 delantero, 3/4 trasero e interior y se
  procesan en Cloudinary (`procesarFotoCarro`: quitar fondo + recortar, PNG transparente — se ve
  blanco en el catálogo y no deja rectángulo en el hero oscuro). Sin `CLOUDINARY_*` quedan con
  fondo original y se avisa. Revisión en `RevisionFotos.tsx`; publicar crea `VehicleImage`
  (portada = type 'cover' + isThumbnail) y borra de Cloudinary las descartadas.
- **Plan concesionarios:** su carpeta de fotos y fichas técnicas entra como fuente tier 1 por
  delante de la web (fotos → mismas candidatas de `buscarFotos`; fichas PDF → `extractFromPage`),
  y Haiku/Sonnet completan solo lo que falte.

**28/29-sep-2026:**
- **Registro recuperado:** el de julio solo recorrió los bloques tipados del schema viejo y
  perdió ~80 de los 140 campos acordados (`campos_seleccionados.md`). Bloque `recuperados`
  en `registry.ts` (249 atributos): tracción (`drivetrain.traction`), potencia/torque de EV
  (`electric.maxPower/maxTorque`, no existían), llantas, frenos, ISOFIX, techo, pantalla…
  Enums con `opciones`: la ingesta normaliza (`normalizarOpcion`: "4WD"→"4x4") o descarta.
  La cobertura cuenta solo `coAvailability: 'common'`.
- **Campos clave** (`lib/attributes/clave.ts`, 41, por tren motriz): los que alimentan ficha,
  tarjetas, comparador e índices. La ingesta hace una 2.ª búsqueda dirigida
  (`buscarFuentesPara` + extracción limitada a esas keys) si faltan; la revisión los
  muestra (`DatosClave.tsx`) con entrada manual y "no existe" (`specifications.meta.sinDato`);
  publicar sin ellos pide confirmación. "No lo tiene" confirmado por una persona = dato.
- **Documentos del concesionario:** PDF o foto de la ficha en el formulario de subida
  (multipart, ≤4 MB por el límite de Vercel). Se leen primero como tier 1 y ganan empates.
- **Fotos: cinco vistas** (3/4 delantera=portada desde el 14-nov-2026, lateral, frontal, trasera, interior; la
  3/4 trasera se quitó el 12-nov-2026, las viejas se siguen mostrando). La 3/4 delantera es la imagen
  por defecto en toda la página (`fotoDe` y `vistasDe` la ponen primero aunque la portada guardada sea otra);
  el diagrama de medidas usa la lateral (`CarRender vista="lado"`) o el dibujo. Tarjetas del catálogo:
  flechas/deslizar entre vistas (`FotosTarjeta` en `TarjetaCarro.tsx`). Las del concesionario se suben por vista y se procesan al elegirlas; la IA
  solo busca las vacías (`cubiertos`). Revisión por vistas con "Usar como…".
- **Concesionario** al publicar ('¿Quién lo vende?') → `VehicleDealer`.
- **Cola "Por revisar"** (`lib/auditoria.ts`): hechos sin revisor / confianza < 0.7 / tier 3,
  precios estimados y datos clave faltantes. `escribirHechos()` escribe hecho +
  specifications + cobertura en una transacción (lo usan completar y complementar).
- **Complementar con IA** (detalle del carro en el admin): se pega un texto (p. ej. una
  investigación hecha con otra IA) → `lib/ingest/complementar.ts` lo reparte con citas
  verificadas CONTRA EL TEXTO → propuesta nuevo/igual/distinto → el revisor aplica (tier 2, 0.85).
  El precio no entra por aquí.
- **Índices WiseMotors** (`lib/indices/`): Altura (por ciudad), Palmas (se calcula pero NO se
  muestra en la ficha desde el 14-nov-2026), Hueco y Costo Real de
  Tenencia 5 años. Parámetros en `parametros_indices` con vigencia, sembrados en cada deploy
  desde `lib/indices/parametros.ts` (cambiar ahí el valor + fuente y desplegar). Un índice sin
  sus datos NO se muestra (nunca "nos falta" al comprador). Tests: `scripts/verify-indices.ts`.
- **Ficha:** sin sección de procedencia ni "Estimado" (decisión del usuario: verificar es
  trabajo del equipo, no del comprador). 3 similares (`lib/similares.ts`) con "Comparar con
  este" → `/compare?ids=a,b` (sin cuenta; el veredicto IA sí pide cuenta).
- **Carros DEMO:** `lib/db/vehiculos-demo.ts` los siembra UNA vez en el deploy (bandera
  `demo_cargado` en `estado_sistema`); `CARGAR_DEMO=no` los apaga.
- **Inicio:** solo los renders dibujados rotando, sin cifras (las fotos se pixelaban).

**3-oct-2026:**
- **Demanda (base de los informes para concesionarios y marcas):** cada búsqueda con IA se
  guarda en `busquedas` (`lib/demanda.ts` puro + `lib/demanda-servidor.ts`) con lo que la IA
  entendió y se agrupa por INTENCIÓN = necesidad (perfiles del router determinístico) ·
  carrocería · banda de presupuesto. Si la IA no saca carrocería/presupuesto, se leen del
  texto ("camioneta"→SUV salvo platón, "120 palos"). Sin nombre ni IP: sesión anónima con
  hash y ciudad aproximada de Vercel. Pestaña "Demanda" en el panel + CSV con SOLO
  agregados (nunca el texto libre: la gente escribe datos propios). Test: `verify-demanda.ts`.
- **Ficha:** sin "Ficha técnica completa". En su lugar, bloque para hablar con el
  concesionario. Botones verdes (`.pastilla--verde`, verde oscuro por contraste AA) =
  hablar con una persona: "Agendar prueba de manejo" (cabecera y abajo) y "Contactar al
  concesionario". Van directo al WhatsApp del concesionario si su teléfono es celular
  colombiano; si no, al de WiseMotors con el concesionario en el mensaje. El lead guarda
  `dealershipId` y `source` (`ficha_prueba` / `ficha_concesionario`).
- **Concesionarios con perfil tipo Google Maps:** `Dealer` tiene `mapsUrl`, `lat`, `lng`,
  `horario`. El admin pega el link de Google Maps y `/api/admin/ubicacion` lee las coordenadas
  (resuelve maps.app.goo.gl siguiendo redirecciones SOLO a dominios de Google:
  `lib/mapas-servidor.ts`). Mapa = Maps Embed API si hay `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY`,
  si no el embed clásico sin clave, SIN interacción (pointer-events: none). Regla de
  producto: nada saca a la persona de WiseMotors antes del lead (ni reseñas, ni llamar, ni
  fotos de Google); "Cómo llegar" solo aparece después de escribirle (perfil del concesionario).
  Distancia en línea recta calculada EN EL NAVEGADOR (`hooks/useMiUbicacion`, solo al tocar el
  botón; nunca llega al servidor). Páginas públicas `/concesionarios` y `/concesionarios/[id]`
  (sus carros + JSON-LD AutoDealer, en el sitemap). Test: `verify-mapas.ts`.
- **Un solo concesionario: Autolarte** (id `autolarte`, desde el 17-dic-2026; se borraron los dos
  "Concesionario de Prueba"). Vende los 44 carros. Teléfono = conmutador fijo (604 444 9545), así
  que los botones van al WhatsApp de WiseMotors con "Autolarte" en el mensaje. Falta link de Maps,
  horario y correo (se llenan en el admin). Carro nuevo sin concesionario marcado y un solo
  concesionario en la base → queda en ese (`concesionariosDelCarroNuevo` en `lib/concesionarios.ts`).
- **Contacto con varios concesionarios** (`components/concesionarios/Contacto.tsx`): si el carro
  lo vende uno (o ninguno), directo a WhatsApp; si son varios, `ListaContacto` (diálogo / hoja
  en el celular) ordenada por distancia con un botón verde por concesionario: puede escribirle
  a uno o a varios (un toque cada uno: el navegador bloquea abrir varios WhatsApp a la vez).
  `useContactar` abre WhatsApp DENTRO del toque (si no, el bloqueador de ventanas lo frena) y
  guarda el lead en paralelo, con concesionario y `source` (`ficha_*` / `perfil_*`).
- **Carros de un concesionario:** se eligen en su formulario (`FormConcesionario.tsx`:
  buscar, "Todos los Mazda") y se guardan en `VehicleDealer` (`lib/concesionarios.ts`
  `sincronizarCarros`). OJO: `Dealer.vehicles` ("DealerVehicles") es una relación VIEJA sin
  uso; conteos y borrado ya usan `vehicleDealers`.

**6-oct-2026 — Clases de vehículo (carro / pickup / van-camión):**
- Al subir se elige la clase (`IngestStudio`): limita las carrocerías que puede escoger la IA
  (`Van` y `Camión` son carrocerías nuevas; categoría nueva `Comercial`). La clase NO es una
  columna: sale de `Vehicle.type` con `claseDeTipo` (`lib/attributes/clase.ts`).
- Rangos físicos por clase: `RANGOS_POR_CLASE` en `registry.ts` (solo lo que cambia frente a
  un carro) + `rangoDe` / `fueraDeRango`. Los usan la reconciliación, la entrada a mano
  (`DatosClave`), la auditoría (`valorAuditado`) y Complementar. Nunca comparar contra
  `expectedMin/Max` directo.
- Campos nuevos: `weight.grossVehicleWeight` (PBV) y `cargoArea.length/width/height`.
- Datos clave por clase (`soloClases` / `noAplicaA` en `clave.ts`): pickup y van/camión piden
  carga útil, remolque, PBV y zona de carga; a van/camión no se le pide 0-100, prueba de choque, ISOFIX…
- Ficha: bloque "Para trabajar" en "Espacio y carga" para pickups y vans/camiones.
  Test: `scripts/verify-clase.ts`.

**8-oct-2026 — SUBIDA SIN IA (la IA gastaba demasiado por carro):**
- Se eliminó toda la subida con IA: búsqueda de fuentes, lectura de páginas/PDF, extracción,
  búsqueda y clasificación de fotos, verificación de precios, "Complementar con IA", IngestStudio
  y los scripts de carga masiva (están en el historial de git si algún día se necesitan).
- La subida ahora es la GUÍA (`/admin/ingest`, `components/admin/SubidaGuia.tsx`):
  `lib/subida/formato.ts` = la lista de campos en orden FIJO (no reordenar; un campo "por motor"
  se guarda en combustion/hybrid/phev/electric según el tren) y qué va para cada tren motriz +
  carrocería (`aplica`, `generarPlantilla`). `lib/subida/leer.ts` lee "Campo: valor" por NOMBRE
  (nunca por posición: un vacío no corre datos), tolera mayúsculas/tildes/tipeos
  (`lib/subida/texto.ts`, `opciones.ts` con sinónimos del oficio), convierte números en formato
  colombiano y valida rangos por clase. Lo que no entiende no se guarda: sale como error.
  Publica por el mismo `/api/admin/ingest/publish` (confianza 1, tier 1). Fotos: solo las que
  sube el equipo, procesadas en Cloudinary (`lib/ingest/fotos.ts`, sin IA).
  Guía para el equipo: `docs/formato-subida.md` y `docs/como-llenar-la-guia.md`. Test: `verify-subida.ts`.
- Datos ESTIMADOS (17-oct-2026): una "E"/"e" al final del valor en la guía ("9.1 E", "Sí E")
  = la marca no lo publica (video, revista o cálculo propio). `separarEstimado` en `leer.ts`
  (no aplica a marca/modelo; en el precio → priceEstimated). Se guarda en
  `VehicleAttribute.estimado` + espejo `specifications.meta.estimados` (`estimadosDe` /
  `fijarEstimado` en `lib/vehiculo-datos.ts`); escribirHechos sin `estimado` lo vuelve oficial,
  quitarHechos lo limpia, el editor tiene un botón "E" por campo (`estimados` en editar-vehiculo).
  La ficha y el comparador lo pintan con `components/ui/Estimado.tsx` (subrayado `--estimado`
  + pastilla "E", clases `.estimado`/`.marca-e` en globals.css) y `AvisoEstimados` explica que
  no es fuente oficial. Al mostrar un dato nuevo en la ficha, envolverlo en `<Estimado k=…>`.
  18-oct-2026: APAGADO en la página pública (`MOSTRAR_ESTIMADOS = false` en Estimado.tsx);
  los datos se siguen guardando y el panel los sigue mostrando.
- Prompt para la IA que llena la guía: `docs/prompt-ia-guia.md`, GENERADO por
  `scripts/generar-prompt-guia.ts` desde formato.ts + registro. Si cambia un campo, volver a
  correrlo. "Autonomía oficial (km)" = eléctrico: batería llena (`electric.electricRange`);
  enchufable: tanque + batería (`phev.totalRange`). "Autonomía solo eléctrica (km)" =
  `phev.electricRange` (campo `keys` por tren en CampoFormato).
- Trazabilidad (18-oct-2026): cada valor de la guía puede terminar en O (oficial), C (sitio
  confiable), X (calculado) o E (estimado) — O/C/X en mayúscula, E en cualquiera; nunca en
  marca/modelo. Debajo, `# Notas` con "Campo: fuente/razón/cálculo" (`separarOrigen`,
  `abreNotas` en leer.ts). Se guarda en `VehicleAttribute.origen` + `nota` (+ `sourceUrl` = 1.ª
  URL de la nota); notas sin campo → `specifications.meta.notasSubida`. Solo E se ve en la
  ficha (amarillo). La subida muestra letra y nota por dato y avisa si un X/E no trae nota.
- Aviso de IA (`components/ui/AvisoIA.tsx`): pie, ficha (junto a contactar), resultados de
  búsqueda y comparador.

## Backlog en orden (del plan, secciones 8-9)

1. **Fase 0 — SEGURIDAD (pospuesta por decisión del usuario, pero es LEGALMENTE urgente):**
   `GET /api/whatsapp-leads` es PÚBLICO (datos personales, Ley 1581); contraseña admin
   hardcodeada en `hooks/useAdmin.ts` (literal en el bundle del cliente); 14 de 15 rutas
   API sin auth server-side (el patrón correcto ya existe en `/api/favorites`);
   `JWT_SECRET` con fallback inseguro; `/api/upload` y `/api/test/create-vehicle` abiertos.
2. Scoring determinístico: `lib/ai/scoring.ts` devuelve `det_score: 0` — el ranking
   depende 100% del LLM. Sustituir por Σ(percentil_cohorte × peso_perfil × confianza)
   usando `scoreVehicleInCohort`. El LLM pasa a ser explicador (top 30 → razones), no ranking.
3. UI de comparación: barras divergentes contra la MEDIANA de la cohorte
   (`cohortMedian` ya viene en `AttributeScore`), estado "no comparable" de primera clase
   (nunca un guion ni un cero), advertencia si se comparan gamas distintas.
4. Índices Colombia (plan §4): Índice Altura (derrateo ~1%/100m atmosféricos, turbos casi
   inmunes, EVs inmunes — Bogotá 2640m = -26%), Índice Palmas, Índice Hueco, Costo Real
   de Tenencia 5 años (parámetros SIEMPRE en tabla con vigencia, verificar normativa).
5. Ingesta con IA (plan §5): identidad canónica → fuentes por tier → extracción con
   function calling CONTRA EL REGISTRO (el LLM no inventa campos) → reconciliación
   multi-fuente → validación física (`expectedMin/Max`) → publicar + cola de auditoría.
   Regla dura: precio COP y versiones solo de tier 1; NUNCA estimar un precio.
6. Rediseño visual (plan §7): tarjetas de catálogo con aspect-ratio fijo que muestran los
   3 atributos más relevantes A LA BÚSQUEDA del usuario (`cardEligible` en el registro);
   ficha = bento de empaquetado adaptativo (módulo sin datos NO existe, no deja hueco);
   View Transitions catálogo↔ficha; solo animar transform/opacity; dark editorial con
   morado `#881cb7` como luz, no como relleno.

## Acceso por invitación (desde 14-nov-2026; reemplazó la lista de espera)

- Sin la cookie `wm_acceso`, toda URL muestra `app/bienvenida` (rewrite, misma URL; fuera del
  inicio va con `X-Robots-Tag: noindex`) y toda API da 403 salvo `/api/auth/login`,
  `/api/auth/register` y `/api/salud`. La bienvenida (`components/bienvenida/Bienvenida.tsx`)
  tiene "Tengo una invitación" (código + nombre + correo + contraseña + autorización Ley 1581)
  y "Ya tengo cuenta". `?codigo=482913` llega con el código escrito; `?modo=ingresar`
  abre en ingresar. Al crear la cuenta: "1 de 100 invitaciones · Ya estás adentro, [nombre]." (TODAS dicen 1, sin importar el número real: decisión del usuario 18-dic-2026)
  → "Empezar el recorrido" (`iniciarRecorrido(true)`).
- Códigos (`lib/invitaciones.ts`, tabla `codigos_invitacion`): SOLO NÚMEROS, 6 cifras ("482 913";
  `formatearCodigo` en lib/invitaciones-formato.ts), un solo uso, canjeado en la
  MISMA transacción que crea la cuenta (si el código no sirve, no queda cuenta). Los primeros
  100 se siembran solos en el deploy si la tabla está vacía. El código del equipo
  (`CODIGO_ACCESO`, admin931 por defecto) sirve como invitación sin límite. Registrar e ingresar
  dejan la cookie (`darAcceso` en lib/acceso.ts): con el sitio cerrado solo existen cuentas con
  invitación. `/register` y `/login` del sitio redirigen a la bienvenida mientras esté cerrado.
- Panel → pestaña "Invitaciones": "Generar invitación" (nombre → aparta el primer código libre,
  `nota` = nombre, y dibuja la invitación PNG 1080×1350 en el navegador con
  `lib/invitacion-imagen.ts`: nombre, código, "1 de 100 invitaciones" (siempre 1); descargar, compartir en el
  celular o copiar enlace). Estados: libre / entregado (con nombre) / usado. Copiar enlace, CSV y
  "Más códigos". Los códigos viejos con letras sin usar se cambian por numéricos en el deploy.
- La página y el formulario de lista de espera se borraron; la tabla `lista_espera` y su CSV
  en el panel se conservan.

## Expectativa: sitio cerrado con lista de espera (6-oct → 14-nov-2026, YA NO SE USA)

- `middleware.ts` + `lib/acceso.ts`: mientras `SITIO_ABIERTO` no sea `1`, toda página
  muestra `app/espera` (rewrite, misma URL) y toda API responde 403, salvo
  `/api/espera*` y `/api/salud`. El equipo entra escribiendo el código en el campo del
  correo (`CODIGO_ACCESO`, por defecto `admin931`): deja la cookie `wm_acceso` (huella
  del código + `JWT_SECRET`, 90 días). Para lanzar: `SITIO_ABIERTO=1` en Vercel y redeploy.
- Las páginas del sitio viven en el grupo `app/(sitio)/` (menú y pie en su layout);
  `app/espera` queda fuera para mostrarse sola.
- Tabla `lista_espera` (nombre, correo, ciudad, autorización Ley 1581, código para
  invitar `?ref=`, `referidoPor`, `origen` = utm_source). Cada invitado adelanta 10
  puestos (`lib/lista-espera.ts`). CSV en el panel: botón "Lista de espera".
- Regla de la campaña: la página de espera no muestra ninguna función del producto.
- Con el sitio cerrado, tener CUENTA es obligatorio (12-nov-2026): el código lleva a
  `/register?next=/` y `components/auth/ExigirCuenta.tsx` (en `app/(sitio)/layout.tsx`) manda
  a crear cuenta (o a ingresar, si cerró sesión) desde cualquier página sin sesión; solo
  `/register` y `/login` quedan libres. Con `SITIO_ABIERTO=1` no aplica. Al volver al inicio
  arranca el recorrido guiado (`components/recorrido/Recorrido.tsx`, 12 pasos; se repite desde el pie).
  Recorrido (14-nov-2026): mensaje oscuro PEGADO a lo que señala (debajo si cabe, si no encima, con
  flecha; si no hay objetivo o no cabe, en la esquina), aro morado `.recorrido-brillo` (outline +
  onda), y al empezar un paso lleva la pantalla hasta el objetivo una vez (`llevarA`). Pasos que
  avanzan solos: `accion` (el Afinador llama `avisarRecorrido('afinador')` al responder → pasa a
  "Entra al panel dinámico", que señala `[data-recorrido="panel-dinamico"]`) y `alVer` (en la ficha,
  al llegar a `[data-recorrido="contacto"]` pasa a "Compáralo con sus parecidos", que lleva hasta
  `[data-recorrido="comparar-todos"]`). No se usa amarillo: es solo de versiones.
  Sentido común (14-nov-2026): los pasos que necesitan una acción (buscar, entrar a un carro,
  comparar los 4, ir al catálogo/Comparar, 2 me gusta) NO tienen "Siguiente": dicen qué hacer
  (`requiere`, `listo`). `alternos` cambian el mensaje si la búsqueda está cargando
  (`data-recorrido="cargando"`), no salió nada (`sin-resultados`), las respuestas dejaron la lista
  vacía (`sin-coincidencias`), no hay "mejor opción" (búsquedas objetivas) o en Comparar quedan
  menos de 2 me gusta. `saltarSi` salta pasos que no aplican (sin pregunta para afinar; carro sin
  similares → a "Ahora ve al catálogo"), tras mirar otra vez a los 1,2 s.
  Cuentas de prueba: `User.recorridoSiempre = true` (a mano en la base) → cada vez que inician
  sesión arranca el recorrido desde el paso 1 y la encuesta vuelve a quedar pendiente
  (`recorridoAlIngresar`). Hoy: "Miguel Olarte Prueba".
- Encuesta (14-nov-2026, `components/recorrido/Encuesta.tsx`), OBLIGATORIA desde el 18-dic-2026
  (decisión del usuario: a mucha gente no le salía). Sale SOLO al acabar el recorrido guiado (19-dic-2026,
  decisión del usuario: se quitó el reloj de uso): al tocar "Terminar", o al saltarlo ("Saltar" / ×) desde
  el paso 7 (`ENCUESTA_SI_SALTA_DESDE` = 6 en Recorrido.tsx); saltarlo antes NO la pide. Regla:
  la cuenta la debe, `wm_recorrido` = 'hecho' y `wm_encuesta_motivo` = 'recorrido' | 'saltado-tarde' en ese
  navegador. A mitad del recorrido nunca sale; quien lo deja a medias no la ve. Búsqueda, información,
  comparación y me gusta aceptan "Aún no lo he usado" (columna null; el panel no lo promedia y lo cuenta
  aparte). No se puede
  cerrar (sin ×, sin "Ahora no", tocar afuera no hace nada; antes un toque afuera la saltaba para
  siempre); solo se cierra tras enviarla o si la sesión venció. Quién la debe lo dice el servidor
  (`GET /api/encuesta` → `obligatoria`: cuenta sin respuesta y que no sea admin), no localStorage:
  un "hecha"/"saltada" de otra cuenta en el mismo navegador ya no la tapa, y quien tocó "Ahora no"
  antes la vuelve a ver. 4 pantallas: búsqueda IA 1-10 + comentario; información y
  organización (Muy mala…Excelente) + comentario; comparación + facilidad de los me gusta (si es
  difícil, "¿por qué?" obligatorio); rendimiento 1-10, diseño y funcionamiento 1-10, comentarios.
  `POST /api/encuesta` (exige cuenta, una por cuenta: upsert) → tabla `encuestas_recorrido`.
  Cuentas `recorridoSiempre`: la deben otra vez en cada inicio de sesión (`wm_encuesta_hecha_por`
  se borra al ingresar). Panel: pestaña "Encuesta"
  (promedios, reparto, comentarios, CSV en `/api/admin/encuestas?formato=csv`).

## Convenciones y trampas del repo

- `AddVehicleForm.tsx` (63KB) y `EditVehicleForm.tsx` (77KB) son los formularios de 200
  campos: van a morir con la ingesta IA; no invertir esfuerzo en ellos.
- Tres taxonomías incoherentes conviven: `lib/constants.ts` (inglés), schema Zod
  (español: `Gasolina`, `Sedán`...), `lib/types.ts`. **La canónica es la del schema Zod /
  BD** — el registro nuevo (`FT` en `lib/attributes/registry.ts`) ya la usa. Unificar hacia ella.
- `getMarketStats()` en `lib/ai/features.ts` trae TODO el catálogo por búsqueda, sin
  caché — cuello de botella conocido.
- Tests (npx tsx, sin BD ni API): `scripts/verify-scoring.ts`, `verify-indices.ts`, `verify-clave.ts`, `verify-clase.ts`, `verify-demanda.ts`, `verify-mapas.ts`, `verify-suspension.ts`, `verify-subida.ts`, `verify-popularidad.ts`.
- Registro sin redundancia (8-oct-2026): 253 → 214 campos (se quedaron potencia/peso, que solo se calcula, y frenado regenerativo; el equipo retiró 22 que no se van a llenar). Formato de subida sin IA en `docs/formato-subida.md` (166 líneas; 163 desde el 17-oct-2026, cuando la prueba de choque quedó solo en "Estrellas en prueba de choque" y se retiraron agencia, año y asistencias NCAP → 211 campos). Los retirados y a dónde pasó su dato están en el comentario "CAMPOS RETIRADOS" de `registry.ts`; `lib/db/fusionar-campos.ts` mueve los datos en cada deploy (idempotente, solo llena vacíos) y `scripts/fusionar-campos.ts` lo muestra a mano. La ficha/buscador/índices siguen leyendo los campos viejos como respaldo. Antes de agregar un campo: revisar que no exista ya otro con el mismo dato. En la base SOLO quedan los campos del registro: `lib/db/limpiar-campos.ts` (en cada deploy, después de partir-suspension y fusionar-campos) borra datos, definiciones y valores del JSON de cualquier campo retirado, con respaldo en `estado_sistema` (`respaldo_campos_retirados_<fecha>`). Retirar un campo del registro = se borra de la base en el siguiente deploy.
- Ficha, tarjeta de arriba (12-nov-2026): ya NO hay pestañas de categoría ni puntos sobre el
  carro (duplicaban las secciones y no cuadraban con fotos reales). Es una galería de las fotos
  por vista (`vistasDe` en `lib/vistas.ts`: 3/4 delantera, lateral, frontal, trasera, interior; la
  vista de la portada sale de su `alt`) + 4 datos clave. Sin fotos, el dibujo. La única
  navegación de categorías es `NavSecciones`. La foto `interior` acompaña el equipo en
  Tecnología. Similares: botón "Comparar los N a la vez" (`/compare?ids=`).
  Resultados de la búsqueda con IA: debajo del podio, botón negro "Comparar los 3 mejores"
  (`data-recorrido="comparar-top"`, `/compare?ids=` con el podio, o los 3 primeros si no hay podio).
- Ficha: "Hecho para Colombia" va de ÚLTIMA sección, después de "Su categoría" (14-nov-2026): Altura,
  Pico y placa, Hueco, Policías acostados y CRT.
  - Pico y placa (`lib/indices/pico-y-placa.ts`): SOLO sí o no por ciudad (decisión del usuario: nada de
    días ni horarios). Reglas por ciudad con fuente y fecha de verificación; las temporales llevan `hasta`
    y desaparecen al vencer. Pereira NO está (fuentes contradictorias en sep–nov 2026). Híbrido y
    enchufable = "hibrido"; los MHEV no tienen exención en Bogotá y el catálogo aún no los separa.
    Camiones y vans comerciales no lo muestran (reglas de carga distintas). Revisar las reglas cada semestre.
  - Policías acostados (`indiceResalto`): altura al piso + ángulo ventral (publicado o 2·atan(2h/L)) +
    ángulo de entrada si existe, contra un resalto de 10 cm y una rampa de parqueadero de 18 %
    (parámetros `resalto.*`).
- Ficha en celular (12-nov-2026): las grillas de sección son de 2 columnas; `Bloque` ocupa
  las dos salvo con `mitad` (torque+motor, tanque+ciudad/carretera, pasajeros+altura,
  protección+airbags: cada par con la misma condición para que nunca quede uno
  solo a media fila). Desempeño usa esa grilla hasta `lg`. Similares: siempre 3 en una fila
  con `TarjetaCarro compacta`. Ojo: `.pastilla` y `.flecha` están fuera de las capas de
  Tailwind y pisan utilidades como `h-9`/`px-2`/`hidden`; para cambiarlas hay que usar `!`.
- Comparar en celular (12-nov-2026): Radiografía de a dos tarjetas, "Pregunta por pregunta"
  con 3-4 carros en cuadrícula 2×2 (desde md, una fila por carro), prueba de ruta de a dos.
- Catálogo, filtros de escritorio (17-dic-2026): el panel es más alto que la pantalla. Tiene scroll
  propio (`.filtros-scroll`, `max-h` + `overflow-y-auto` + `overscroll-contain`: con el mouse encima
  se mueve solo él, pedido del usuario) Y acompaña a la página (`lateral` en Catalogo.tsx suma el
  scroll de la página a su `scrollTop` cuando ya está pegado arriba): bajando sobre los carros
  también se llega a las marcas. Solo scroll propio NO sirvió (la gente baja con el mouse sobre los
  carros). Su alto se mide en vivo hasta el borde de abajo de la pantalla (`medir`): con un alto fijo,
  arriba del todo las últimas marcas quedaban fuera de la vista. Al cambiar un filtro, si los
  resultados quedaron arriba, la página sube a ellos.
- Catálogo, orden (17-dic-2026): "Recientes" hasta que haya búsquedas suficientes; desde ahí
  "Más recomendados" por defecto (`lib/popularidad.ts`): cuenta los 3 carros que se le mostraron a
  cada persona en la búsqueda con IA (`busquedas.mostrados`), 3/2/1 puntos por puesto, una vez por
  persona y carro, últimos 90 días. Umbral: 50 búsquedas de 15 personas (`POPULARIDAD`). Mientras no
  se cumpla, la opción ni aparece. Test: `scripts/verify-popularidad.ts`.
- Fotos volteadas a mano (17-dic-2026): la 3/4 delantera de HB20, HB20S y Grand i10 miraba al otro
  lado; se volteó la PNG ya recortada, se enderezaron placa y logo y se subió como foto nueva a
  Cloudinary (sin volver a quitar el fondo). HB20 y HB20S son versiones (`familia` = "HB20").
- Catálogo en celular: de a dos con `TarjetaCarro compacta detallada` (año · combustible ·
  carrocería y los tres datos en lista, corazón sobre la foto); desde `xl` la compacta muestra la
  cabecera completa, así que en escritorio se ve igual. Series (`lib/palette.ts`): el 4.º color
  es amarillo (`#eab308`), antes magenta, que en el radar se confundía con el rojo.
- Versiones (12-nov-2026): `Vehicle.familia` (nullable). Misma marca + misma familia = versiones
  del mismo carro (`lib/versiones.ts`: `claveFamilia`, `etiquetaVersion` = modelo sin la familia,
  "Base" si es igual; `agruparVersiones`, `familiaEntre`). Catálogo: una tarjeta por familia con
  `ToggleVersiones` (en `TarjetaCarro`, ordenado por precio, cambia en el sitio sin navegar).
  Ficha: `vehicle.versiones` (getVehicle) → selector arriba; las hermanas no salen en similares.
  Todo lo de versiones es amarillo: color `version` en tailwind (`version`, `version-suave`,
  `version-oscuro`; texto encima en tinta). "Subir versión nueva": botón en `EditorVehiculo` →
  `/admin/ingest?base=<id>`; `GET /api/admin/vehicles/[id]/guia` escribe el carro como guía
  (`lib/subida/guia-de-vehiculo.ts`, con letras y notas) y `leerGuia(texto, identidadBase)` +
  `completarConBase` (`lib/subida/version.ts`) heredan lo que la guía nueva no trae (se puede
  quitar con la ×). `publishDraft({ baseId })` pone la familia (la de la base, o
  `familiaEntre(modeloBase, modeloNuevo)` y se la pone también a la base). En producción los
  modelos traen la versión en el nombre ("Seagull EV GL"): las familias se asignan a mano en el
  editor (no adivinar por la primera palabra: "Yuan Plus" y "Yuan Up" son carros distintos).
  Buscador: cada versión se ordena por separado (la IA ve `version_de` y la regla 9 del rerank:
  la versión que encaja arriba, las otras nunca seguidas); `ResultadosIA` agrupa DESPUÉS del
  Afinador (así una respuesta que saca una versión deja la otra) y muestra cada carro una vez,
  con `OtrasVersiones` (amarillo: "Te recomendamos la versión X" + comparar). Ficha y
  resultados: botón "Comparar las N versiones" (`/compare?ids=`).
  Likes: son de UNA versión (la activa del toggle). La tarjeta abre en la versión que ya le
  gusta (salvo que la persona mueva el toggle) y el toggle y el selector de la ficha marcan
  con corazón las versiones guardadas. A Comparar llegan las versiones que tengan like.
- Ficha (7-oct-2026): hay `chassis.frontBrakes` (Frenos delanteros) y se retiró `chassis.suspensionSetup` (Suspensión general) del registro. `lib/db/partir-suspension.ts` pasa ese texto viejo a Suspensión delantera/trasera (solo llena vacíos, hereda fuente/confianza) y corre solo en cada deploy de producción desde `preparar-bd.ts`; `scripts/partir-suspension.ts` lo muestra a mano (simulación por defecto, `--write` aplica).
- Git: push directo a `main` (sin ramas ni PRs), decisión del usuario.
- Prueba local sin tocar producción: Postgres en Docker (`wise-pg`, puerto 55432) + la
  configuración `wisemotors-local-db` de `.claude/launch.json` (puerto 3007).
- Docs viejos engañosos: `BUSQUEDA_OBJETIVA_CAMPOS.md` describe código que ya no existe.
- Base de datos: Neon conectado por la integración de Vercel con prefijo `WISE`:
  `WISE_DATABASE_URL` (pooler, app) y `WISE_DATABASE_URL_UNPOOLED` (directa, schema).
  `lib/db/url.ts` las lee sin importar mayúsculas. En cada deploy de PRODUCCIÓN,
  `scripts/preparar-bd.ts` corre `prisma db push` (nunca con pérdida de datos: si
  la hay, el deploy falla) y siembra los datos base de `lib/db/semillas.ts` si
  faltan. En preview no toca la base. Local: `npm run db:preparar`.
- Variables de base: `lib/db/url.ts` las busca por el FINAL del nombre (…DATABASE_URL,
  …POSTGRES_PRISMA_URL…), sirva el prefijo que sea. Diagnóstico sin secretos: `GET /api/salud`.
- Admin inicial: con `ADMIN_EMAIL` + `ADMIN_PASSWORD` (≥10) en Vercel, el deploy (o el primer
  login con exactamente esas credenciales) crea esa cuenta como admin. Si ya existía, SOLO el
  login con esas credenciales exactas la reclama (rol admin + esa contraseña). Nunca asciende cuentas existentes ni cambia contraseñas
  (el registro no verifica correos). Otros admins: `scripts/set-admin.js`.
- Deploy Vercel `iad1`, funciones `maxDuration: 30s`. Env vars: `WISE_DATABASE_URL`(+`_UNPOOLED`),
  `JWT_SECRET`, `ANTHROPIC_API_KEY` (+ `ANTHROPIC_WORKSPACE_ID` si la clave no es
  de un workspace), `CLOUDINARY_*`, `NEXT_PUBLIC_APP_URL`.
- **Modelos (decisión del equipo, costo): NUNCA Opus.** Sonnet (`claude-sonnet-5`) SOLO en la ingesta
  (extracción, búsqueda de fuentes, identidad, precio). Todo el resto del producto en Haiku
  (`claude-haiku-5-5` desde el 17-dic-2026; antes 4.5. Piensa antes de responder: `esfuerzo` 'low' en
  clasificar y ordenar la búsqueda, 'medium' en el veredicto, y `maxTokens` holgados porque el pensamiento cuenta): veredicto del comparador, leer páginas con web_fetch, datos DEMO.
  Toda la IA es Anthropic; OpenAI se eliminó del proyecto (sep-2026). Todo pasa por
  `MODELOS` en `lib/ai/claude.ts`. Ingesta: máx 4 fuentes, 25k caracteres por página, 3 búsquedas.
  No correr pruebas que gasten la clave de producción sin permiso del equipo.
- LLM: la ingesta (`lib/ingest/`) usa Claude vía `lib/ai/claude.ts` (`pedirJson` +
  esquema Zod, salida estructurada). La búsqueda también, en Haiku: `categorization.ts`
  clasifica (filtros vs. intención, cacheado 1 h). OBJETIVA ("con turbo") → TODOS los que
  cumplen, del más barato al más caro, sin podio ni rerank. SUBJETIVA/HÍBRIDA → `rerank.ts`
  ordena y explica los 30 mejores del orden determinístico y escoge el orden de las preguntas
  para afinar. Equipamiento se filtra contra el dato real (`lib/ai/filtros.ts`), nunca con
  `contains` sobre el JSON. "Camioneta" = SUV salvo que hable de platón/carga (regla en código).
  Afinar (`components/home/Afinador.tsx`): presupuesto / motor / tipo / caja / prioridad, una a
  la vez, solo si divide la lista, hasta que queden ≤3; filtra en el cliente, sin volver a la IA.
  Tracción, techo, cuero, ISOFIX, repuesto… se filtran contra el dato del registro; el
  afinador pregunta "¿tracción en las 4 ruedas?" si divide la lista.
  Sin clave o si Claude falla, el orden determinístico es el resultado.
  `features.ts` lee DATOS REALES en sus unidades (km/gal, mm, hp); faltante = NaN = mediana
  (nunca rellenar con valores inventados). La IA recibe cifras reales (`createCompactPayload`),
  no índices internos; `rerank.ts` descarta razones con jerga interna. Marca que no tenemos →
  `aviso` arriba de los resultados.
- Stakeholder que da feedback: Olarte. Público objetivo: compradores NO expertos —
  el copy nunca asume conocimiento técnico.
- **Celular (17-dic-2026):** en pantallas < 640 px el texto pequeño sube 1–1,5 px con una regla global
  al final de `globals.css` (las variantes sm:/md: no se tocan). Los campos de texto van a 16 px en
  celular (`text-[16px] md:text-[15px]`): con menos, el iPhone hace zoom al tocarlos y la página queda
  descuadrada. Fondos decorativos que se salen: recortar con `overflow-hidden`, no `overflow-clip`
  (iOS < 16 no lo conoce y encoge toda la página).
  Android (18-dic-2026): Chrome aleja toda la página ("como de computador") si algo se sale por el
  lado, aunque sean 2 px (pasa con la letra grande del sistema). Por eso `html` lleva `overflow-x: hidden`
  y, donde se entiende, `html, body { overflow-x: clip }`. Nunca `hidden` en body: rompe los `sticky`.
  Eso NO bastó: el socio siguió viéndolo en Comparar con el recorrido. Causa real: «Ver todos los datos,
  uno por uno» (`.pastilla` es nowrap) no cabía a 320 px con letra 1,3×. Ahora app/layout.tsx exporta
  `viewport` con `minimumScale: 1` (Chrome no aleja por debajo de 1; acercar sigue funcionando). Para
  revisar: medir a 320 px con todas las letras ×1,3 y buscar elementos con `right > ancho`; un botón
  `.pastilla` con texto largo lleva `!h-auto min-h-… max-w-full !whitespace-normal`.
  Hijo de rejilla con `min-width: 0` (regla base en `globals.css`): una rejilla sin columnas en
  celular (`grid md:grid-cols-2`) crecía con nombres largos y la página se movía de lado. El pie se
  compacta en celular (sin la columna "Cuenta", correo como "Escríbenos").
  Revisión completa en celular (17-dic-2026, 375 y 360 px sin desbordes): toda grilla de carros
  (inicio, "Otras opciones" de la búsqueda, perfil del concesionario, favoritos) va de a dos con
  `TarjetaCarro compacta detallada`, nunca de a una tarjeta grande. Hoja de filtros del catálogo con
  "Ver N carros" pegado abajo. `NavSecciones` de la ficha mide en cada scroll cuál sección pasó el
  35 % de la pantalla (con IntersectionObserver se quedaba en "Desempeño") y corre la barra para
  que la pestaña activa se vea. `BotonCercania` baja de renglón con textos largos. Si la búsqueda
  falla (servidor o base caídos), la conversación dice "algo falló" con "Intentar de nuevo", no
  "no encontré carros".
  Inicio en celular más liviano (17-dic-2026, pedido del usuario: "muy sobrecargado"; SOLO < md, en
  computador igual): 6,4 → 3,5 pantallas. Portada = titular + buscador + botones (sin carro rotando ni
  "Explorar catálogo"); "Cómo funciona" = los 3 pasos en lista, sin la demostración (tenía un buscador
  de mentira igual al real); "En el catálogo" con filtros en una fila que se desliza, 4 tarjetas y
  "Ver los N carros" abajo; "Frente a frente" con 3 datos y texto corto. El catálogo se ofrece 2 veces,
  no 4.
- **Búsqueda con IA guardada:** `lib/busqueda-guardada.ts`. En el navegador (sessionStorage, 30 min,
  12 búsquedas): al volver de un carro los resultados salen al instante sin llamar a Claude. En el
  servidor (memoria de la instancia, 15 min): la misma búsqueda de otra persona no vuelve a gastar
  tokens; la demanda se sigue registrando. Misma búsqueda = igual sin mayúsculas, tildes ni espacios.
- **Conversación con la búsqueda (dic-2026):** `components/home/Conversacion.tsx` (`PanelConversacion`).
  UN solo panel tipo chat (pedido del usuario: "un solo lugar de texto"): su búsqueda y sus mensajes a
  la derecha, las respuestas de la IA a la izquierda (las anteriores salen de lo guardado), las
  preguntas de un toque (`Afinador enConversacion`, estado `respuestas` en la página) como parte de la
  última respuesta, y abajo una sola caja de texto + 3 botones rápidos. Ya no hay buscador ni
  "sin resultados" aparte dentro de los resultados. Los mensajes viajan en la URL
  (`?q=…&a=…&a=…`, máx. 6 de 200 letras) y `categorizeQuery(inicial, ajustes)` lee la conversación
  entera (lo último manda). La IA devuelve `entendido` (una frase, siempre, también sin ajustes) y se muestra en la respuesta. Cada paso se
  guarda como búsqueda aparte (clave `q · a1 · a2`), así quitar un mensaje no gasta tokens.
- **Finca, vereda, trocha, campo, destapado (y "finquero", "campero", ganadería, hacienda, parcela):**
  terreno malo. El perfil `finca` pesa carrocería (`carroceria_campo_norm`: pickup > SUV > van > resto),
  altura, 4x4 (`traccion_norm`) y combustible (`combustible_campo_norm`: gasolina o diésel > híbrido >
  eléctrico); los eléctricos van al final salvo que pida eléctrico, y la IA lo dice con honestidad.
- **Contexto completo, nunca literal (18-dic-2026):** el USO (finca…) manda sobre las palabras sueltas.
  En `detectQueryProfile`, si hay un perfil de uso (`PERFILES_DE_USO`), los demás pesan la mitad; los
  prompts de clasificar y ordenar dicen lo mismo ("con fuerza finquero" = carro de finca, y fuerza =
  torque, perfil `fuerza`). Test en `verify-scoring.ts` (sección 5).
- **Preguntas de un toque = mensajes (18-dic-2026):** en el Afinador se marcan VARIAS opciones y se
  envían como un mensaje de la conversación con etiqueta fija ("Tipo de carro: SUV o Pickup",
  `ETIQUETA` en Afinador.tsx). Ese mensaje NO llama a la IA (decisión del usuario: precio, motor, tipo…
  son datos y los carros ya están ordenados): `respuestasDeMensajes` lo lee en la página y filtra, y la
  respuesta es "Listo: quedan N de M". `ajustesParaIA` corta los mensajes de botones del FINAL: la IA
  solo se llama cuando la persona escribe, y entonces recibe también los de botones como contexto
  (regla 6 de categorization). Quitar el mensaje con la × quita el filtro. "Me da igual" es estado
  local. Los botones rápidos de abajo tampoco se envían solos: se marcan y quedan en la caja.

