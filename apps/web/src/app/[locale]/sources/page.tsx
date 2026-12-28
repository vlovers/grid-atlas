import { getLocale, getTranslations } from 'next-intl/server';
import { Go, Section, kit } from '@/components/kit';
import { OutlineCredit } from '@/components/kit/outline';
import tools from '@/components/kit/tools.module.css';
import { publishedMedia } from '@/components/media/library';
import { plural } from '@/content/names';
import { getData } from '@/lib/api';
import { localizedMetadata } from '@/i18n/metadata';
import styles from './sources.module.css';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => localizedMetadata('sourcesTitle');
type Source = { slug: string; homepage_url: string; attribution: string; release_tag: string; artifact_name: string; sha256: string };
const version = (tag: string) => tag.split(/\D+/).filter(Boolean).map(Number).reduce((n, part) => n * 1000 + part, 0);

export default async function Sources() {
  const t = await getTranslations('UI'), locale = await getLocale() as 'uk' | 'en', uk = locale === 'uk';
  const sources = (await getData<Source>('/api/sources')).sort((a, b) => a.slug.localeCompare(b.slug) || version(b.release_tag) - version(a.release_tag)), photos = publishedMedia().length;
  return <div className={kit.page}>
    <header className={tools.top}><div><h1 className={kit.h1}>{t('sourcesTitle')}</h1><p className={tools.lead}>{t('sourcesLead')}</p></div></header>
    <Section id="source-data" title={uk ? 'Результати й статистика' : 'Results and statistics'}>
      {sources.length ? <div className={styles.releases}>{sources.map(source => <article key={`${source.slug}-${source.release_tag}-${source.artifact_name}`}>
        <h3><a href={source.homepage_url} target="_blank" rel="noopener noreferrer">{source.slug.toUpperCase()} {source.release_tag}</a></h3>
        <p>{source.attribution}</p><p>{t('artifact', { name: source.artifact_name })}</p><p className={kit.caption}>SHA-256: <code>{source.sha256}</code></p></article>)}</div> : <p>{t('noSources')}</p>}
      <p className={styles.text}>{t.rich('sourceLicense', { license: chunks => <a className={kit.link} href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">{chunks}</a> })}</p>
    </Section>
    <Section id="source-parts" title={uk ? 'Тексти, схеми, фотографії' : 'Texts, drawings, photographs'}>
      <div className={styles.parts}>
        <article><h3>{uk ? 'Історичні тексти' : 'Historical texts'}</h3><p>{uk ? 'Історії гонок, сезонів, трас і команд написано й перевірено за джерелами за участю ШІ. Джерела кожного розділу названо поруч із текстом або наприкінці сторінки.' : 'The stories of races, seasons, circuits and teams were written and checked against sources with AI assistance. The sources of each part stand beside the text or at the end of the page.'}</p></article>
        <article><h3>{uk ? 'Контури трас' : 'Circuit outlines'}</h3><p>{uk ? 'Малюнки показують форму кожної історичної конфігурації, але не є інженерними картами.' : 'The drawings show the shape of every historical layout. They are not engineering maps.'}</p><p className={kit.caption}><OutlineCredit layouts={['silverstone-8', 'monaco-1', 'spa-francorchamps-1']} locale={locale} annotated /></p></article>
        <article><h3>{uk ? 'Карта світу' : 'World map'}</h3><p>{uk ? 'Суходіл накреслено за відкритими даними ' : 'The land is drawn from the public domain data of '}<a className={kit.link} href="https://www.naturalearthdata.com/" target="_blank" rel="noopener noreferrer">Natural Earth</a>.</p></article>
        <article id="source-photos"><h3>{uk ? 'Фотографії' : 'Photographs'}</h3><p>{uk ? 'Знімок з’являється на сайті лише після того, як людина перевірить, хто або що на ньому, його джерело й право на використання.' : 'A picture appears on the site only after a person has checked who or what it shows, its source and the right to use it.'} {photos ? (uk ? `Зараз опубліковано ${plural(photos, locale, ['фотографію', 'фотографії', 'фотографій'], ['', ''])}.` : `${plural(photos, locale, ['', '', ''], ['photograph is', 'photographs are'])} published now.`) : (uk ? 'Поки що жоден знімок цієї перевірки не пройшов.' : 'No picture has passed this check yet.')}</p>{photos > 0 && <Go href="/media">{uk ? 'Фотоархів з авторами й ліцензіями' : 'The photo archive with authors and licences'}</Go>}</article>
      </div>
    </Section>
    <Section id="source-reading" title={t('readingArchive')}><div className={styles.reading}><p>{t('sourceLimitations')}</p><p>{t('sourceIdentities')}</p></div></Section>
  </div>;
}
