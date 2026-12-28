'use client';
import { useTranslations } from 'next-intl';
import { Failure } from '@/components/kit/failure';
export default function TimeMachineError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations('UI');
  return <Failure title={t('timeMachineTitle')} text={t('timeMachineUnavailable')} retry={t('retry')} reset={reset} />;
}
