import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { loginPageCheck, loginPlace, type LoginSummary } from "../../shared/logins.ts";
import type { VaultProvider } from "../vault/providers.ts";
import { dashlanePassword } from "./dashlane-item.ts";

const run = promisify(execFile);
const unavailable = "Could not read Dashlane. Check the service device key and try again.";

async function credentials(key: string, id?: string): Promise<unknown[]> {
  const home = await mkdtemp(join(tmpdir(), "omb-dcli-"));
  try {
    const args = ["/opt/dashlane/dist/index.cjs", "password", "-o", "json"];
    if (id) args.push("id=" + id);
    const { stdout } = await run(process.execPath, args, {
      windowsHide: true,
      env: { HOME: home, DASHLANE_SERVICE_DEVICE_KEYS: key }, timeout: 60000, maxBuffer: 16 * 1024 * 1024,
    });
    const rows: unknown = JSON.parse(stdout.trim().split("\n").at(-1) ?? "");
    if (!Array.isArray(rows)) throw new Error(unavailable);
    return rows;
  } catch { throw new Error(unavailable); }
  finally { await rm(home, { recursive: true, force: true }); }
}

export class DashlaneVault implements VaultProvider {
  readonly id = "dashlane";
  readonly label = "Dashlane";
  private entries: LoginSummary[] = [];
  private updated = 0;
  private generation = 0;
  private error?: string;
  private pending?: Promise<void>;

  private readonly key: () => string | null;
  private readonly save: (key: string | null) => void;
  private readonly fetchRows: typeof credentials;

  constructor(key: () => string | null, save: (key: string | null) => void, fetchRows = credentials) {
    this.key = key;
    this.save = save;
    this.fetchRows = fetchRows;
  }

  status() { return { connected: Boolean(this.key()), items: this.entries.length, error: this.error }; }
  list() { void this.fresh(); return this.entries; }
  items() { return this.entries.map(entry => ({ ...entry, kind: "login" as const })); }

  private async load(key: string, connect: boolean) {
    const generation = ++this.generation;
    const rows = await this.fetchRows(key);
    if (generation !== this.generation) throw new Error("Dashlane connection changed.");
    const entries: LoginSummary[] = [];
    for (const value of rows) {
      if (!value || typeof value !== "object") continue;
      const row = value as Record<string, unknown>;
      if (typeof row.id !== "string" || !row.id || typeof row.url !== "string" || !row.password) continue;
      const page = loginPageCheck(row.url);
      const username = row.login || row.email || "";
      if (!page.ok || typeof username !== "string") continue;
      entries.push({ ...loginPlace(page.pageHost, [page.pageHost], true), id: "dashlane:" + row.id,
        source: "dashlane", bots: "all", username, hasTotp: false, createdAt: 0 });
    }
    if (connect) this.save(key);
    this.entries = entries;
    this.updated = Date.now();
    this.error = undefined;
    return this.status();
  }

  connect(key: string) { return this.load(key, true); }
  async refresh() {
    const key = this.key();
    if (key) await this.load(key, false);
    return this.status();
  }
  async fresh() {
    if (!this.key() || Date.now() - this.updated < 60000) return;
    if (!this.pending) this.pending = this.refresh().then(() => {}, () => { this.error = unavailable; }).finally(() => { this.pending = undefined; });
    await this.pending;
  }
  disconnect() {
    this.save(null);
    this.generation++;
    this.entries = [];
    this.error = undefined;
    return this.status();
  }
  async read(itemId: string) {
    const login = this.entries.find(entry => entry.id === itemId);
    const key = this.key();
    if (!login || !key) return {};
    const id = itemId.slice("dashlane:".length);
    const rows = await this.fetchRows(key, id);
    if (this.key() !== key) return {};
    return { password: dashlanePassword(rows, { id, username: login.username, host: login.hosts[0]! }) ?? undefined };
  }
  markUsed(id: string) {
    const entry = this.entries.find(login => login.id === id);
    if (entry) entry.lastUsedAt = Date.now();
  }
}
