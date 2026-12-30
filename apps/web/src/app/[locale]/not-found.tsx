import { getLocale, getTranslations } from 'next-intl/server';
import { Go, kit } from '@/components/kit';
import tools from '@/components/kit/tools.module.css';
export default async function NotFound() {
  const locale = await getLocale(), t = await getTranslations('UI'), uk = locale === 'uk';
  return <section className={kit.page} data-testid="missing-entity"><header className={tools.top}><div><h1 className={kit.h1}>{t('notFoundTitle')}</h1><p className={tools.lead}>{t('notFoundBody')}</p>
    <form action={`/${locale}/search`} role="search" className={tools.picker} data-plain><label>{uk ? 'Пошук в архіві' : 'Search the archive'}<input type="search" name="q" maxLength={100} placeholder={uk ? 'Пілот, траса, рік' : 'Driver, circuit, year'} /></label><button type="submit" className={tools.go}>{t('search')}</button></form>
    <p style={{ marginTop: 22 }}><Go href="/">{t('home')}</Go></p></div></header></section>;
}
