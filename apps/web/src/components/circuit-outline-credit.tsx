/** One attribution for every circuit outline: author, his repository, the exact file, the licence and what Grid Atlas changed. */
export function CircuitOutlineCredit({ source, locale, annotated = false }: {
  /** the exact file in the pinned F1DB tree */ source: string; locale: 'uk' | 'en';
  /** corner markers or numbers are drawn over the outline */ annotated?: boolean;
}) {
  const uk = locale === 'uk', open = { target: '_blank', rel: 'noopener noreferrer' };
  return <span data-testid="circuit-outline-credit">{uk ? 'Контур: ' : 'Outline: '}<a href="https://github.com/julesr0y/f1-circuits-svg" {...open}>Jules Roy ↗</a>{' · '}
    <a href={source} {...open}>{uk ? 'файл у F1DB' : 'file in F1DB'} ↗</a>{' · '}
    <a href="https://creativecommons.org/licenses/by/4.0/" {...open}>CC BY 4.0 ↗</a>{' · '}
    {annotated ? (uk ? 'зміни Grid Atlas: інтерактивні маркери, нумерація, оформлення' : 'changes by Grid Atlas: interactive markers, numbering, styling')
      : (uk ? 'зміни Grid Atlas: оформлення' : 'changes by Grid Atlas: styling')}</span>;
}
