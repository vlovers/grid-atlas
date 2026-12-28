'use client';
import { useTranslations } from 'next-intl';
import { Failure } from '@/components/kit/failure';
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations('UI');
  return <Failure title={t('errorTitle')} text={t('errorBody')} retry={t('retry')} reset={reset} />;
}
