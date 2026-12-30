import { getLocale } from "next-intl/server";
import { historyAtlasCopy } from "@/components/history-atlas/copy";
import { kit } from "@/components/kit";
import { NoScriptTextLink } from "@/components/explorer/text-link";
export default async function LoadingAtlas() {
  const locale = await getLocale();
  const t = historyAtlasCopy[locale === "en" ? "en" : "uk"];
  // Resolve the fallback as one fragment: do not stream another async segment
  // inside the loading boundary while the map itself is being revealed.
  const textLink = await NoScriptTextLink();
  return (
    <section className={kit.page} role="status">
      <h1 className={kit.h1}>{t.loading}</h1>
      {textLink}
    </section>
  );
}
