import { Fragment, type ReactNode } from "react";

import { t, type MessageKey, type Placeholders } from "../shared/i18n/catalog.ts";
import type { en } from "../shared/i18n/en.ts";

type TextKey = { [K in MessageKey]: (typeof en)[K] extends string ? K : never }[MessageKey];

export function messageNodes<K extends TextKey>(
  locale: string | undefined,
  key: K,
  nodes: Readonly<Record<Placeholders<(typeof en)[K]>, ReactNode>>,
): ReactNode[] {
  const byName: Readonly<Record<string, ReactNode>> = nodes;
  const marks = Object.fromEntries(Object.keys(byName).map((name) => [name, `{${name}}`]));
  const text = (t as (locale: string | undefined, key: MessageKey, values: object) => string)(
    locale,
    key,
    marks,
  );
  return text
    .split(/\{(\w+)\}/u)
    .map((part, index) =>
      index % 2 === 1 ? <Fragment key={part}>{byName[part]}</Fragment> : part,
    );
}
