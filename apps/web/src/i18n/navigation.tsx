import type { ComponentProps } from 'react';
import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';

const navigation = createNavigation(routing);
export const { redirect, usePathname, useRouter, getPathname } = navigation;

/**
 * Pages of the archive link to dozens of others and each is rendered on request. Asking for all of them while a reader
 * scrolls cost up to ninety requests a page and ran into the request limit of the proxy, so nothing is loaded before a press.
 */
export function Link({ prefetch = false, ...props }: ComponentProps<typeof navigation.Link>) {
  return <navigation.Link prefetch={prefetch} {...props} />;
}
