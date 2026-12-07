import type { UiText } from "../i18n/catalog.ts";

/** Fixture text for tests and the preview page. Shipped code gets `UiText` only from the catalog. */
export const fixtureText = (text: string) => text as UiText;
