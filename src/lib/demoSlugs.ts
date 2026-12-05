export const SAMPLE_SLUGS = ["demo-2026", "maya-2026"];

export const isDemoSlugClient = (slug?: string) => Boolean(slug && SAMPLE_SLUGS.includes(slug));
