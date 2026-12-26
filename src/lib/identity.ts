// How usernames, emails and ID numbers look.
export const SRM_DOMAIN = (process.env.SRM_EMAIL_DOMAIN ?? "srmist.edu.in").toLowerCase();

/** ab1234 -> ab1234@srmist.edu.in */
export const srmEmail = (username: string) => `${username.trim().toLowerCase()}@${SRM_DOMAIN}`;

export function usernameProblem(u: string) {
  return /^[a-z][a-z0-9._-]{1,39}$/.test(u) ? null : "Use your SRM username, the part before @" + SRM_DOMAIN + ".";
}

/** The SRM username in an email, or null when the email is not an SRM address. */
export function srmUsernameOf(email: string) {
  const [name, domain] = email.trim().toLowerCase().split("@");
  return domain === SRM_DOMAIN && name && !usernameProblem(name) ? name : null;
}

export function emailProblem(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? null : "Enter a full email address.";
}

export const normaliseRegNo = (r: string) => r.trim().toUpperCase();
export function regNoProblem(regNo: string, prefix: string | null) {
  if (!/^RA\d{13}$/.test(regNo)) return "A register number looks like RA2411030050042: RA and 13 digits.";
  if (prefix && !regNo.startsWith(prefix)) return `Register numbers in this batch start with ${prefix}. Check the number or the batch.`;
  return null;
}

export const normaliseFetId = (f: string) => f.trim().toUpperCase();
export const fetIdProblem = (f: string) => (/^FET\d{1,6}$/.test(f) ? null : "A FET ID looks like FET123.");
