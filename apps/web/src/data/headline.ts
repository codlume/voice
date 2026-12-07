export type Headline = readonly { readonly text: string; readonly italic?: true }[];

export const plain = (headline: Headline) => headline.map((segment) => segment.text).join("");
