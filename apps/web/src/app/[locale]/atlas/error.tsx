'use client';
import { useLocale } from 'next-intl';
import { historyAtlasCopy } from '@/components/history-atlas/copy';
import { Failure } from '@/components/kit/failure';
export default function AtlasError({ reset }: { error: Error; reset: () => void }) {
  const t = historyAtlasCopy[useLocale() === 'en' ? 'en' : 'uk'];
  return <Failure title={t.title} text={`${t.unavailable} ${t.failure}`} retry={t.retry} reset={reset} />;
}
