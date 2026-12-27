/** Adresa souboru z public/data. Otisk obsahu v adrese dovolí prohlížeči nechat si mapu napořád a po změně hned stáhne novou. */
export const dataUrl = (slug: string, file: string): string => `/data/${slug}/${file}?v=${__DATA__[slug]}`;
