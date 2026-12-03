import type { ReactNode } from 'react';
import styles from './profile-hero.module.css';

export type HeroFigure = { label: string; value: ReactNode };

/**
 * Entity profile hero: portrait slot, name and lead, and a facts panel with large figures.
 * The portrait slot has one footprint with or without a licensed photograph, so a published image changes
 * the picture but never the layout. Theme changes only recolour it.
 */
export function ProfileHero({ title, kicker, chips, lead, actions, media, figures, facts, scope, testId = 'editorial-hero' }: {
  title: string; kicker: string; chips?: ReactNode; lead: ReactNode; actions?: ReactNode; media: ReactNode;
  figures: readonly HeroFigure[]; facts?: readonly HeroFigure[]; scope?: string; testId?: string;
}) {
  return <header className={styles.hero} data-testid={testId}>
    <div className={styles.media}>{media}</div>
    <div className={styles.copy}>
      <p className={styles.kicker}>{kicker}</p>
      <h1>{title}</h1>
      {chips && <div className={styles.chips}>{chips}</div>}
      <div className={styles.lead}>{lead}</div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
    <div className={styles.panel}>
      <dl className={styles.figures} data-testid="statistic-strip">
        {figures.map(figure => <div key={figure.label}><dt>{figure.label}</dt><dd>{figure.value}</dd></div>)}
      </dl>
      {facts && facts.length > 0 && <dl className={styles.facts}>
        {facts.map(fact => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}
      </dl>}
    </div>
    {scope && <p className={styles.scope}>{scope}</p>}
  </header>;
}

/** Portrait placeholder used until a licensed photograph is published for the subject. */
export function ProfilePortrait({ name, years, note }: { name: string; years: string; note: string }) {
  const initials = name.split(/\s+/).filter(Boolean).filter((_, index, all) => index === 0 || index === all.length - 1).map(part => part[0]).join('').toUpperCase();
  return <figure className={styles.portrait} data-editorial-media="archive-composition">
    <svg className={styles.stripes} viewBox="0 0 120 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <path d="M52 0h22L46 120H24zM86 0h22L80 120H58z" />
    </svg>
    <span className={styles.initials} aria-hidden="true">{initials}</span>
    <figcaption><strong>{years}</strong><span>{note}</span></figcaption>
  </figure>;
}
