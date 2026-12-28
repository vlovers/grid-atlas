'use client';
import { useLocale } from 'next-intl';
import { Failure } from '@/components/kit/failure';
export default function StoriesError({ reset }: { error: Error; reset: () => void }) {
  const uk = useLocale() === 'uk';
  return <Failure title={uk ? 'Історії' : 'Stories'} text={uk ? 'Історії тимчасово недоступні. Не вдалося отримати дані архіву або редакційний матеріал. Спробуйте ще раз.' : 'Stories are temporarily unavailable. Archive records or editorial content could not be loaded. Please try again.'} retry={uk ? 'Повторити' : 'Try again'} reset={reset} />;
}
