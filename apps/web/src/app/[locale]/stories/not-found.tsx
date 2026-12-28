import { getLocale } from 'next-intl/server';
import { Go, kit } from '@/components/kit';
import tools from '@/components/kit/tools.module.css';
export default async function MissingStory() {
  const uk = await getLocale() !== 'en';
  return <section className={kit.page}><header className={tools.top}><div><h1 className={kit.h1}>{uk ? 'Історію не знайдено' : 'Story not found'}</h1><p style={{ marginTop: 18 }}><Go href="/stories">{uk ? 'Усі історії' : 'All stories'}</Go></p></div></header></section>;
}
