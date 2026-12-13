import Link from 'next/link';
import styles from './page.module.css';
import Logo, { LogoMark } from '@/components/Logo/Logo';
import { IconCalendar, IconChart, IconTrophy, IconUsers } from '@/components/Icons/Icons';
import { diaDeMes, FAREWELL, NEXT_SEASON, SEASON } from '@/lib/season';


export default function Home() {
  return (
    <main className="animate-fade-in" style={{ padding: '0 2rem 2rem', maxWidth: '1200px', margin: '0 auto' }}>
      <header className={styles.topbar}>
        <Logo size={44} />
        <Link href="/login" className="btn-ghost">Iniciar sesión</Link>
      </header>

      <section className={styles.hero}>
        <div className={styles.heroText}>
          <span className="tag tag-gold"><IconTrophy /> {SEASON.short} · Finalizado</span>
          <h1 className={styles.heroTitle}>
            ¡Gracias por <span className={styles.heroAccent}>participar!</span>
          </h1>
          <p className={styles.heroLead}>
            Terminó el {SEASON.short} y {SEASON.champion} se quedó con la copa. Gracias a todos los que pronosticaron
            fecha a fecha, de la Fase de Grupos a la final. {FAREWELL.text}
          </p>
          {/* Primero el acceso de los que ya juegan; crear cuenta es el paso aparte. */}
          <div className={styles.heroCtas}>
            <Link href="/login" className="btn-primary" style={{ minHeight: 52, padding: '0 28px', fontSize: '1.15rem' }}>
              Ver cómo terminó
            </Link>
            <Link href="/login?mode=register" className="btn-ghost" style={{ minHeight: 52, padding: '0 22px', fontSize: '1.05rem' }}>
              Crear cuenta
            </Link>
          </div>
        </div>
        <div className={styles.heroArt} aria-hidden="true">
          <div className={styles.heroRing} />
          <LogoMark size={220} className={styles.heroMark} />
        </div>
      </section>

      <h2 className="section-title" style={{ marginBottom: '1rem' }}>Lo que viene en {NEXT_SEASON.year}</h2>
      <section className={styles.features}>
        <div className={`glass-panel ${styles.feature}`}>
          <span className={styles.featureIcon}><IconCalendar size={22} /></span>
          <h3>Apertura {NEXT_SEASON.year}</h3>
          <p>El fútbol argentino vuelve el fin de semana del {diaDeMes(NEXT_SEASON.tournaments[0].from)}. El Clausura {NEXT_SEASON.year} arranca el {diaDeMes(NEXT_SEASON.tournaments[1].from)}.</p>
        </div>
        <div className={`glass-panel ${styles.feature}`}>
          <span className={styles.featureIcon}><IconUsers size={22} /></span>
          <h3>Tu torneo, a tu medida</h3>
          <p>Torneos con tus amigos que vas a poder armar y editar vos, con tabla de playoffs, general y ganadores por fecha.</p>
        </div>
        <div className={`glass-panel ${styles.feature}`}>
          <span className={styles.featureIcon}><IconChart size={22} /></span>
          <h3>Más números</h3>
          <p>Resúmenes y estadísticas como los de este Clausura, para seguir quién la ve y quién no.</p>
        </div>
      </section>
    </main>
  );
}
