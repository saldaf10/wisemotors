import Link from 'next/link';
import { ArrowUpRight, Instagram } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { AvisoIA } from '@/components/ui/AvisoIA';
import { RepetirRecorrido } from '@/components/recorrido/Recorrido';

// ============================================================================
// Cierre en showroom: titular en dos tonos, enlaces, líneas de ticks y la
// marca gigante recortada contra el borde (referencias LaFerrari / Nexwash).
// ============================================================================

// En celular el pie se compacta (dic-2026): "Cuenta" se oculta (para entrar ya hay
// que tener cuenta) y el correo largo se muestra corto para que quepa en media pantalla.
const COLUMNAS: { titulo: string; soloEscritorio?: boolean; enlaces: { texto: string; corto?: string; href: string }[] }[] = [
  {
    titulo: 'Explorar',
    enlaces: [
      { texto: 'Catálogo', href: '/vehicles' },
      { texto: 'Comparar', href: '/compare' },
      { texto: 'Favoritos', href: '/favorites' },
    ],
  },
  {
    titulo: 'Cuenta',
    soloEscritorio: true,
    enlaces: [
      { texto: 'Ingresar', href: '/login' },
      { texto: 'Crear cuenta', href: '/register' },
    ],
  },
  {
    titulo: 'Contacto',
    enlaces: [
      { texto: '@wisemotors.co', href: 'https://instagram.com/wisemotors.co' },
      { texto: '+57 310 381 8615', corto: '310 381 8615', href: 'tel:+573103818615' },
      { texto: 'wisemotorsco@gmail.com', corto: 'Escríbenos', href: 'mailto:wisemotorsco@gmail.com' },
    ],
  },
];

export function Footer() {
  return (
    // Morado como la portada pero al revés (18-dic-2026): oscuro arriba, más claro abajo. Así el
    // pie no se confunde con la banda negra "Compáralos." que va justo antes en el inicio.
    <footer
      className="relative mt-16 overflow-hidden bg-showroom text-white md:mt-24"
      style={{ background: 'linear-gradient(170deg, #1a0727 0%, #2c0a42 50%, #43115e 100%)' }}
    >
      <div className="mx-auto max-w-[1440px] px-5 pt-14 md:px-8 md:pt-28">
        <div className="grid gap-10 md:grid-cols-12 md:gap-12">
          <div className="md:col-span-6">
            <h2 className="t-titulo text-[34px] md:text-[64px]">
              <span className="text-white/60">No tienes que saber de carros.</span>{' '}
              <span>Para eso estamos.</span>
            </h2>
            <Link href="/vehicles" className="cta-corte cta-corte--blanco mt-7 md:mt-10">
              Ver el catálogo <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 sm:gap-8 md:col-span-6 md:pt-3">
            {COLUMNAS.map(c => (
              <div key={c.titulo} className={c.soloEscritorio ? 'hidden sm:block' : undefined}>
                <p className="t-meta text-white/55">{c.titulo}</p>
                <ul className="mt-4 space-y-2.5 md:mt-5 md:space-y-3">
                  {c.enlaces.map(e => (
                    <li key={e.href}>
                      <Link
                        href={e.href}
                        className="group inline-flex items-center gap-1.5 text-[15px] text-white/75 transition-colors hover:text-white"
                      >
                        {e.corto ? (
                          <>
                            <span className="sm:hidden">{e.corto}</span>
                            <span className="hidden sm:inline">{e.texto}</span>
                          </>
                        ) : (
                          e.texto
                        )}
                        <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition-all duration-300 group-hover:translate-x-0.5 group-hover:opacity-100" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <AvisoIA claro className="mt-10 max-w-[640px] md:mt-14" />
        <RepetirRecorrido className="mt-3 text-[12.5px] text-white/55 underline-offset-4 hover:text-white hover:underline" />

        <div className="ticks mt-6 text-white md:mt-8" />

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-5 md:py-6">
          <Logo oscuro />
          <p className="t-meta order-last w-full text-white/55 md:order-none md:w-auto">(Medellín · Colombia) · © {new Date().getFullYear()} WiseMotors</p>
          <a
            href="https://instagram.com/wisemotors.co"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Instagram de WiseMotors"
            className="flecha !border-white/15 !bg-white/5 !text-white"
          >
            <Instagram className="h-4 w-4" />
          </a>
        </div>
      </div>

      {/* Marca gigante que se sale por abajo */}
      <p
        aria-hidden
        className="t-display pointer-events-none -mb-[0.2em] select-none whitespace-nowrap px-4 text-center text-[17vw] leading-[0.8] text-white/[0.06]"
      >
        WISEMOTORS
      </p>
    </footer>
  );
}
