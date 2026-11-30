export const words = (text: string) => text.normalize("NFC").trim().split(/\s+/u);

export const matchKey = (text: string) => words(text).join(" ").toLowerCase();

export const samePhrase = (a: string, b: string) => matchKey(a) === matchKey(b);
