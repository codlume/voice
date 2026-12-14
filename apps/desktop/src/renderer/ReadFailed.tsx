import { CircleAlertIcon } from "lucide-react";

import { t, type PlainMessageKey } from "../shared/i18n/catalog.ts";
import { Button } from "./Button.tsx";
import { EmptyState } from "./EmptyState.tsx";
import { useLocale } from "./locale.tsx";

export function ReadFailed({
  messageKey,
  retry,
}: {
  messageKey: PlainMessageKey;
  retry: () => void;
}) {
  const locale = useLocale();
  return (
    <EmptyState icon={<CircleAlertIcon size={16} />} title={t(locale, messageKey)}>
      <Button variant="secondary" onClick={retry}>
        {t(locale, "shellTryAgain")}
      </Button>
    </EmptyState>
  );
}
