'use client';

// ============================================================================
// Bienvenida por invitación (nov-2026). Mientras el sitio está cerrado, es lo
// primero (y lo único) que ve quien entra a wisemotors.co sin acceso.
//
// Dos caminos: "Tengo una invitación" (crear cuenta con el código) y "Ya tengo
// cuenta" (ingresar). Al crear la cuenta hay un momento de bienvenida (sin género: "Ya estás adentro, Laura.")
// —"1 de 100 invitaciones"— y de ahí arranca el recorrido guiado. Un enlace
// con ?codigo=482913 llega con el código ya escrito. Los códigos son de 6
// números (se muestran "482 913"); el del equipo, con letras, también entra.
// ============================================================================

import { useEffect, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2, Search, Scale, CalendarCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { CarRender } from '@/components/car/CarRender';
import { Logo, LogoMarca } from '@/components/brand/Logo';
import { iniciarRecorrido, recorridoAlIngresar } from '@/components/recorrido/Recorrido';
import { destinoSeguro } from '@/lib/destino';
import { formatearCodigo } from '@/lib/invitaciones-formato';

/** Mientras escribe: solo números, en dos grupos de 3. Si escribe letras, es el código del equipo y se deja tal cual. */
function escribirCodigo(v: string): string {
  if (/[a-z]/i.test(v)) return v.slice(0, 20);
  const d = v.replace(/\D/g, '').slice(0, 6);
  return d.length > 3 ? `${d.slice(0, 3)} ${d.slice(3)}` : d;
}

const CORREO_DATOS = 'hola@wisemotors.co';

// Los mismos carros dibujados del inicio, rotando detrás.
const VITRINA = [
  { id: 'b-suv', brand: 'Exhibicion', model: 'suv familiar', type: 'SUV', fuelType: 'Híbrido' },
  { id: 'b-sedan', brand: 'Exhibicion', model: 'sedan ejecutivo', type: 'Sedán', fuelType: 'Gasolina' },
  { id: 'b-hatch', brand: 'Exhibicion', model: 'hatch urbano', type: 'Hatchback', fuelType: 'Eléctrico' },
  { id: 'b-pickup', brand: 'Exhibicion', model: 'pickup finca', type: 'Pickup', fuelType: 'Diesel' },
];

type Modo = 'crear' | 'ingresar';
interface Bienvenido {
  nombre: string;
  invitacion: number | null;
  de: number | null;
}

const campo =
  'h-12 w-full rounded-2xl border border-white/15 bg-white/[0.06] px-4 text-[16px] text-white md:text-[15px] placeholder:text-white/40 outline-none transition focus:border-wise-lila/70 focus:bg-white/[0.09]';

/** A dónde ir después de ingresar: ?next=, o la página que pidió (la URL se conserva), o el inicio. */
function destinoAlIngresar(): string {
  const q = new URLSearchParams(window.location.search);
  const next = q.get('next');
  if (next) return destinoSeguro(next);
  const ruta = window.location.pathname;
  if (ruta === '/bienvenida') return '/';
  q.delete('modo');
  q.delete('codigo');
  const resto = q.toString();
  return destinoSeguro(ruta + (resto ? `?${resto}` : ''));
}

function Ceremonia({ b }: { b: Bienvenido }) {
  const empezar = () => {
    iniciarRecorrido(true);
    window.location.href = '/';
  };
  // Todas dicen "1 de 100 invitaciones", sin importar el número real (pedido del usuario,
  // 18-dic-2026): que cada persona sienta que la suya es única, no la 37.
  const numero = b.invitacion !== null ? '1' : null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-showroom px-5 text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="bienvenida-halo absolute left-1/2 top-1/2 h-[80vmax] w-[80vmax] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(136,28,183,0.45),transparent)]" />
      </div>
      <div className="relative w-full max-w-[560px] text-center">
        <div className="sube mx-auto w-[88px]" style={{ '--d': '0ms' } as React.CSSProperties}>
          <LogoMarca className="h-auto w-full" tono="blanco" />
        </div>
        <p className="sube mt-8 font-mono text-[11px] uppercase tracking-[0.22em] text-wise-lila" style={{ '--d': '250ms' } as React.CSSProperties}>
          {numero ? `${numero} de ${b.de ?? 100} invitaciones` : 'Equipo WiseMotors'}
        </p>
        <h1 className="t-titulo mt-4 text-[44px] leading-[0.95] md:text-[68px]">
          {`Ya estás adentro${b.nombre ? `, ${b.nombre}` : ''}.`.split(' ').map((palabra, i) => (
            <span key={i} className="letra-sube mr-[0.25em] inline-block">
              <span style={{ '--i': i * 2 + 4 } as React.CSSProperties}>{palabra}</span>
            </span>
          ))}
        </h1>
        <p className="sube mx-auto mt-6 max-w-[42ch] text-[16px] leading-relaxed text-white/65" style={{ '--d': '700ms' } as React.CSSProperties}>
          {numero
            ? 'Eres de las primeras personas en entrar a WiseMotors. Te mostramos en un minuto cómo encontrar tu carro, y al final nos cuentas qué te pareció.'
            : 'Te mostramos en un minuto cómo encontrar tu carro.'}
        </p>
        <button
          onClick={empezar}
          className="sube pastilla pastilla--wise mx-auto mt-9 h-[52px] px-7 text-[16px]"
          style={{ '--d': '950ms' } as React.CSSProperties}
          autoFocus
        >
          Empezar el recorrido <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function Bienvenida() {
  const { login } = useAuth();
  const [modo, setModo] = useState<Modo>('crear');
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [autoriza, setAutoriza] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [bienvenido, setBienvenido] = useState<Bienvenido | null>(null);
  const [carro, setCarro] = useState(0);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('modo') === 'ingresar') setModo('ingresar');
    const c = q.get('codigo');
    if (c) setCodigo(escribirCodigo(formatearCodigo(c)));
    const t = setInterval(() => {
      if (!document.hidden) setCarro(x => (x + 1) % VITRINA.length);
    }, 5000);
    return () => clearInterval(t);
  }, []);

  const cambiarModo = (m: Modo) => {
    setModo(m);
    setError('');
  };

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!codigo.trim()) return setError('Escribe tu código de invitación.');
    if (nombre.trim().length < 2) return setError('Escribe tu nombre.');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Escribe un correo válido.');
    if (clave.length < 6) return setError('La contraseña necesita al menos 6 caracteres.');
    if (!autoriza) return setError('Necesitamos tu autorización para guardar tus datos.');
    setEnviando(true);
    try {
      const r = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: nombre.trim(),
          email: email.trim().toLowerCase(),
          password: clave,
          confirmPassword: clave,
          codigoInvitacion: codigo.trim(),
          autoriza: true,
        }),
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) throw new Error(d?.error ?? 'No pudimos crear tu cuenta. Intenta de nuevo.');
      login(d.user, d.token);
      setBienvenido({ nombre: nombre.trim().split(/\s+/)[0], invitacion: d.invitacion ?? null, de: d.invitaciones ?? null });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos crear tu cuenta. Intenta de nuevo.');
    } finally {
      setEnviando(false);
    }
  }

  async function ingresar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!email.trim() || !clave) return setError('Escribe tu correo y tu contraseña.');
    setEnviando(true);
    try {
      const r = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailOrUsername: email.trim(), password: clave }),
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) throw new Error(r.status === 401 ? 'El correo o la contraseña no coinciden.' : d?.error ?? 'No pudimos ingresar.');
      login(d.user, d.token);
      // Las cuentas de prueba arrancan el recorrido cada vez: van al inicio.
      window.location.href = recorridoAlIngresar(d.user) ? '/' : destinoAlIngresar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos ingresar.');
      setEnviando(false);
    }
  }

  if (bienvenido) return <Ceremonia b={bienvenido} />;

  const ojo = (
    <button
      type="button"
      onClick={() => setVerClave(v => !v)}
      className="absolute right-3 top-1/2 -translate-y-1/2 text-white/45 hover:text-white"
      aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
    >
      {verClave ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
    </button>
  );

  return (
    <div className="relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-showroom text-white">
      {/* Luz morada y la W casi invisible de fondo */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -right-[18vw] top-1/2 w-[95vw] max-w-[1100px] -translate-y-1/2 opacity-[0.06] md:-right-[8vw] md:w-[70vw]">
          <LogoMarca className="h-auto w-full" tono="blanco" />
        </div>
        <div className="absolute left-[30%] top-[40%] h-[70vh] w-[80vw] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(136,28,183,0.35),transparent)] blur-2xl" />
      </div>

      <header className="mx-auto flex w-full max-w-[1200px] items-center justify-between px-4 pt-6 md:px-8 md:pt-8">
        <Logo oscuro />
        <span className="rounded-full border border-wise-lila/30 bg-wise/15 whitespace-nowrap px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-wise-lila md:px-3 md:text-[10.5px] md:tracking-[0.16em]">
          Solo con invitación
        </span>
      </header>

      <main className="mx-auto grid w-full max-w-[1200px] flex-1 items-center gap-10 px-4 py-10 md:grid-cols-12 md:gap-12 md:px-8 md:py-16">
        <div className="md:col-span-7">
          <p className="font-mono text-[12.5px] uppercase tracking-[0.16em] text-wise-lila md:text-[11px]">Acceso anticipado · 100 personas</p>
          <h1 className="t-titulo mt-5 text-[46px] sm:text-[56px] md:text-[72px]">
            Te guardamos <span className="text-wise-lila">un puesto.</span>
          </h1>
          <p className="mt-6 max-w-[520px] text-[18px] leading-relaxed md:text-[17px] text-white/65">
            WiseMotors te ayuda a escoger carro sin saber de carros: nos cuentas cómo vives y te decimos cuál. Antes de abrirlo a todo
            el mundo, queremos que tú lo pruebes.
          </p>
          <ul className="mt-7 grid max-w-[520px] gap-3 text-[16px] text-white/75 md:text-[14.5px] sm:grid-cols-3 sm:gap-3">
            {[
              { icono: Search, texto: 'Busca con tus palabras' },
              { icono: Scale, texto: 'Compara frente a frente' },
              { icono: CalendarCheck, texto: 'Agenda la prueba de ruta' },
            ].map(({ icono: Icono, texto }) => (
              <li key={texto} className="flex items-center gap-2.5 sm:flex-col sm:items-start">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-wise-lila md:h-8 md:w-8">
                  <Icono className="h-[18px] w-[18px] md:h-4 md:w-4" />
                </span>
                {texto}
              </li>
            ))}
          </ul>
          {/* Los carros dibujados del inicio, de a uno */}
          <div className="relative mt-8 hidden h-[150px] max-w-[460px] md:block" aria-hidden>
            <div key={VITRINA[carro].id} className="carro-entra absolute inset-0">
              <CarRender car={VITRINA[carro]} abajo className="h-full w-full" />
            </div>
          </div>
        </div>

        <div className="md:col-span-5">
          <div className="rounded-[28px] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl md:p-7">
            <div className="grid grid-cols-2 gap-1 rounded-full bg-white/[0.06] p-1" role="tablist">
              {(
                [
                  ['crear', 'Tengo una invitación'],
                  ['ingresar', 'Ya tengo cuenta'],
                ] as [Modo, string][]
              ).map(([m, t]) => (
                <button
                  key={m}
                  role="tab"
                  aria-selected={modo === m}
                  onClick={() => cambiarModo(m)}
                  className={`h-11 whitespace-nowrap rounded-full text-[13.5px] font-medium transition-colors md:h-10 ${modo === m ? 'bg-white text-tinta' : 'text-white/60 hover:text-white'}`}
                >
                  {t}
                </button>
              ))}
            </div>

            {modo === 'crear' ? (
              <form onSubmit={crear} noValidate className="mt-6">
                {/* El código, como un boleto */}
                <label className="boleto block rounded-[20px] border border-dashed border-wise-lila/45 bg-wise/[0.12] px-4 pb-4 pt-4 text-center">
                  <span className="font-mono text-[12px] uppercase tracking-[0.18em] text-wise-lila md:text-[10.5px]">Tu código de invitación</span>
                  <input
                    value={codigo}
                    onChange={e => setCodigo(escribirCodigo(e.target.value))}
                    placeholder="000 000"
                    inputMode="numeric"
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    className="mt-2 w-full bg-transparent pl-[0.2em] text-center font-mono text-[36px] font-medium tracking-[0.2em] text-white outline-none placeholder:text-white/25 md:text-[32px]"
                  />
                </label>

                <div className="mt-4 space-y-3">
                  <input className={campo} placeholder="Tu nombre" autoComplete="given-name" value={nombre} onChange={e => setNombre(e.target.value)} aria-label="Nombre" />
                  <input
                    className={campo}
                    type="email"
                    inputMode="email"
                    placeholder="Tu correo"
                    autoComplete="email"
                    autoCapitalize="none"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    aria-label="Correo"
                  />
                  <div className="relative">
                    <input
                      className={`${campo} pr-11`}
                      type={verClave ? 'text' : 'password'}
                      placeholder="Crea una contraseña (mínimo 6)"
                      autoComplete="new-password"
                      value={clave}
                      onChange={e => setClave(e.target.value)}
                      aria-label="Contraseña"
                    />
                    {ojo}
                  </div>
                </div>

                <label className="mt-4 flex cursor-pointer gap-3 text-[14px] leading-snug text-white/60 md:text-[12.5px]">
                  <input type="checkbox" className="mt-0.5 h-5 w-5 md:h-4 md:w-4 shrink-0 accent-[#881cb7]" checked={autoriza} onChange={e => setAutoriza(e.target.checked)} />
                  <span>
                    Autorizo a WiseMotors a guardar mis datos para darme acceso y contarme novedades (Ley 1581 de 2012). Puedo pedir que los
                    borren escribiendo a {CORREO_DATOS}.
                  </span>
                </label>

                {error && (
                  <p role="alert" className="mt-4 text-[14px] text-rose-300 md:text-[13px]">
                    {error}
                  </p>
                )}

                <button type="submit" disabled={enviando} className="pastilla pastilla--wise mt-5 h-14 w-full justify-center text-[17px] md:h-12 md:text-[15px] disabled:opacity-70">
                  {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Entrar a WiseMotors <ArrowRight className="h-4 w-4" /></>}
                </button>
                <p className="mt-3 text-center text-[14px] text-white/45 md:text-[12.5px]">¿No tienes código? Pídeselo a quien te habló de WiseMotors.</p>
              </form>
            ) : (
              <form onSubmit={ingresar} noValidate className="mt-6 space-y-3">
                <input
                  className={campo}
                  placeholder="Tu correo"
                  inputMode="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  aria-label="Correo"
                />
                <div className="relative">
                  <input
                    className={`${campo} pr-11`}
                    type={verClave ? 'text' : 'password'}
                    placeholder="Tu contraseña"
                    autoComplete="current-password"
                    value={clave}
                    onChange={e => setClave(e.target.value)}
                    aria-label="Contraseña"
                  />
                  {ojo}
                </div>
                {error && (
                  <p role="alert" className="pt-1 text-[14px] text-rose-300 md:text-[13px]">
                    {error}
                  </p>
                )}
                <button type="submit" disabled={enviando} className="pastilla pastilla--wise mt-2 h-14 w-full justify-center text-[17px] md:h-12 md:text-[15px] disabled:opacity-70">
                  {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Ingresar <ArrowRight className="h-4 w-4" /></>}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-[1200px] px-4 pb-6 font-mono text-[11px] text-white/35 md:px-8">
        © {new Date().getFullYear()} WiseMotors · Medellín, Colombia
      </footer>
    </div>
  );
}
