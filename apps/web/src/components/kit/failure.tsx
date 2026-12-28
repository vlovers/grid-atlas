'use client';
import kit from './kit.module.css';
import tools from './tools.module.css';

/** One quiet page for every outage: what happened, what was kept, and a way to try again. */
export function Failure({ title, text, retry, reset }: { title: string; text: string; retry: string; reset: () => void }) {
  return <section className={kit.page}><header className={tools.top}><div><h1 className={kit.h1}>{title}</h1><p role="alert" className={tools.lead}>{text}</p><button type="button" className={tools.go} style={{ marginTop: 26 }} onClick={reset}>{retry}</button></div></header></section>;
}
