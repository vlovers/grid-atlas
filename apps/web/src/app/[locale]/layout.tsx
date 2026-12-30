import type { Metadata } from 'next';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { Link } from '@/i18n/navigation';
import { siteOrigin } from '@/lib/seo';
import { StoryExperience } from '@/components/stories/experience';
import { SiteHeader } from '@/components/editorial/site-header';
import { ThemeScript } from '@/components/atlas/theme-script';
import styles from '@/components/atlas/shell.module.css';
import '../fonts.css';
import '../tokens.css';
import '../styles.css';

type Props = Readonly<{ children: React.ReactNode; params: Promise<{ locale: string }> }>;
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: 'UI' });
  return { robots: { index: Boolean(siteOrigin()), follow: true }, title: { default: t('metadataTitle'), template: '%s | GRID ATLAS' }, description: t('metadataDescription') };
}
export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const [t, messages] = await Promise.all([getTranslations({ locale, namespace: 'UI' }), getMessages({ locale })]);
  const preload = ['manrope-700-latin', 'inter-400-latin', ...(locale === 'uk' ? ['manrope-700-cyrillic', 'inter-400-cyrillic', 'inter-600-cyrillic'] : [])];
  // The theme script may set data-theme before React takes over, so the attribute on <html> is allowed to differ.
  return <html lang={locale} suppressHydrationWarning><head><ThemeScript />
    {preload.map(font => <link key={font} rel="preload" href={`/fonts/${font}.woff2`} as="font" type="font/woff2" crossOrigin="anonymous" />)}
  </head><body><NextIntlClientProvider locale={locale} messages={messages}>
    <a className="skip-link" href="#content">{t('skip')}</a>
    <SiteHeader locale={locale} />
    <main id="content" tabIndex={-1}>{children}</main>
    <StoryExperience locale={locale} />
    <footer className={styles.footer}><div><p>{t('footer')}. {t('dataCredit')}. <Link href="/sources">{t('sourceLink')}</Link></p><p>{locale === 'uk' ? 'Не пов’язано з Formula 1 чи FIA.' : 'Not associated with Formula 1 or the FIA.'}</p></div></footer>
  </NextIntlClientProvider></body></html>;
}
