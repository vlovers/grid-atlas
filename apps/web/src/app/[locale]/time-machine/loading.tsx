import { NoScriptTextLink } from "@/components/explorer/text-link";
import { getTranslations } from "next-intl/server";
import { kit } from "@/components/kit";
import tools from "@/components/kit/tools.module.css";

export default async function TimeMachineLoading() {
  const t = await getTranslations("UI");
  return <section className={kit.page} aria-busy="true" aria-live="polite"><header className={tools.top}><div><h1 className={kit.h1}>{t("timeMachineTitle")}</h1><p role="status" className={tools.lead}>{t("timeMachineLoading")}</p><NoScriptTextLink /></div></header></section>;
}
