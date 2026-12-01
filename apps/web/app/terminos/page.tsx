import type { Metadata } from 'next';
import SiteHeader from '../../components/public/SiteHeader';
import SiteFooter from '../../components/public/SiteFooter';

export const metadata: Metadata = {
  title: 'Términos y Condiciones - Pro Futbol Antigua',
  description: 'Política de alquiler, reglamento interno y condiciones de reserva de Pro Futbol Antigua.',
};

export default function TerminosPage() {
  return (
    <div className="min-h-screen bg-white text-[#122447]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:text-navy focus:px-3 focus:py-2 rounded">Saltar al contenido</a>
      <SiteHeader />

      <main id="main" className="max-w-[820px] mx-auto px-6 py-16">
        <h1 className="text-3xl sm:text-4xl font-bold text-[#0a3d7d] mb-2">Términos y condiciones</h1>
        <p className="text-sm text-[#5b6b85] mb-10">
          Última actualización: estas condiciones están en revisión por el equipo de Pro Futbol Antigua y pueden
          actualizarse. Para dudas, escribinos por WhatsApp al 3706-3030.
        </p>

        <section className="mb-10">
          <h2 className="text-xl font-bold text-[#0a3d7d] mb-3">1. Política de alquiler de canchas</h2>
          <ul className="space-y-2 text-[15px] leading-relaxed text-[#2c3e5c] list-disc pl-5">
            <li>
              Al reservar en línea con pago anticipado, el horario queda retenido por <strong>15 minutos</strong>{' '}
              para completar el pago. Si el pago no se confirma en ese tiempo, el horario se libera automáticamente
              y queda disponible para otra persona.
            </li>
            <li>
              Al reservar con pago en sede, el horario queda retenido por <strong>30 minutos</strong>. Pasado ese
              tiempo sin confirmación, la reserva se libera de la misma forma.
            </li>
            <li>El precio mostrado al momento de reservar es el precio final por hora para la cancha elegida.</li>
            <li>
              Los cambios o cancelaciones de una reserva ya confirmada se gestionan directamente con el equipo de
              Pro Futbol Antigua por WhatsApp (3706-3030).
            </li>
          </ul>
        </section>

        <section className="mb-10">
          <h2 className="text-xl font-bold text-[#0a3d7d] mb-3">2. Reglamento interno</h2>
          <ul className="space-y-2 text-[15px] leading-relaxed text-[#2c3e5c] list-disc pl-5">
            <li>El uso de la cancha es exclusivo para el grupo que reservó, durante el horario contratado.</li>
            <li>
              Por tratarse de césped sintético, no se permite el uso de tacos de fútbol metálicos ni calzado que
              pueda dañar la superficie.
            </li>
            <li>Se debe respetar el aforo recomendado de cada cancha (10 jugadores en 5 vs 5, 14 en 7 vs 7).</li>
            <li>
              Se espera un trato respetuoso hacia el personal, otros usuarios y las instalaciones. Pro Futbol
              Antigua se reserva el derecho de suspender el uso de la cancha ante conductas que pongan en riesgo a
              otras personas o las instalaciones.
            </li>
            <li>
              El deporte implica riesgos de caídas, golpes u otras lesiones. Cada persona participa bajo su propia
              responsabilidad; en caso de accidente o malestar, el personal brinda primeros auxilios dentro de su
              capacitación y contacta servicios de emergencia si es necesario.
            </li>
          </ul>
        </section>

        <section className="mb-10">
          <h2 className="text-xl font-bold text-[#0a3d7d] mb-3">3. Fotografías y videos</h2>
          <p className="text-[15px] leading-relaxed text-[#2c3e5c]">
            Pro Futbol Antigua puede tomar fotografías o videos de las actividades para fines de promoción en redes
            sociales. Si preferís no aparecer en este tipo de contenido, avisanos antes de tu reserva o actividad
            por WhatsApp.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-[#0a3d7d] mb-3">4. Aceptación</h2>
          <p className="text-[15px] leading-relaxed text-[#2c3e5c]">
            Al marcar la casilla de aceptación antes de completar una reserva, confirmás que leíste y aceptás esta
            política de alquiler y el reglamento interno descritos arriba.
          </p>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
