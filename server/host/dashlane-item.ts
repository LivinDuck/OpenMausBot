import { loginPageCheck } from "../../shared/logins.ts";

export interface DashlaneLoginRef {
  id: string;
  host: string;
  username: string;
}

/** DCLI's id filter is a substring search. Bind the result to the exact item and
 * the host and username the owner approved, including after a vault edit. */
export function dashlanePassword(rows: unknown, approved: DashlaneLoginRef): string | null {
  if (!Array.isArray(rows) || !approved.id || !approved.host) return null;
  const matches = rows.filter(row => row && typeof row.id === "string" && row.id === approved.id);
  if (matches.length !== 1) return null;
  const [row] = matches;
  if (typeof row.url !== "string" || typeof row.password !== "string" || !row.password) return null;
  const page = loginPageCheck(row.url);
  const username = row.login || row.email || "";
  return page.ok && page.pageHost === approved.host && username === approved.username ? row.password : null;
}
