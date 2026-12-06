/**
 * The secret that lets this browser finish a Wrapped later. It lives only here and in the
 * person's own reminder emails; the server keeps just a hash.
 */
const KEY = "mw26:owner:";

export function saveOwnerToken(slug: string, token: string): void {
  try {
    localStorage.setItem(KEY + slug, token);
  } catch {
    // Private mode: the reminder email still carries the token
  }
}

export function ownerTokenFor(slug: string | undefined): string | null {
  if (!slug) return null;
  try {
    return localStorage.getItem(KEY + slug);
  } catch {
    return null;
  }
}

const EMAIL_KEY = "mw26:email";

/** So someone asking for a second reminder doesn't retype their address */
export function rememberedEmail(): string {
  try {
    return localStorage.getItem(EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
}

export function rememberEmail(email: string): void {
  try {
    localStorage.setItem(EMAIL_KEY, email);
  } catch {}
}
