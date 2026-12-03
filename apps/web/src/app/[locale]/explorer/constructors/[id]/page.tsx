import type { Metadata } from "next";
import {
  SeasonExplorer,
  type ExplorerPageProps,
} from "@/components/explorer/season-explorer";
export const dynamic = "force-dynamic";
export default async function Page(props: ExplorerPageProps) {
  return <SeasonExplorer {...props} kind="constructor" />;
}

/** Interactive slices of an entity already indexed at its canonical profile; never index each year/selection variant. */
export const generateMetadata = (): Metadata => ({ robots: { index: false, follow: true } });
