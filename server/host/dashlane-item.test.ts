import { describe, expect, it } from "vitest";
import { dashlanePassword } from "./dashlane-item.ts";

describe("Dashlane login selection", () => {
  const approved = { id: "item-1", host: "example.com", username: "owner" };
  const row = { ...approved, login: "owner", url: "https://example.com/login", password: "fixture" };

  it("selects the exact approved entry among same-site substring matches", () => {
    const other = { ...row, id: "item-10", password: "another" };
    expect(dashlanePassword([other, row], approved)).toBe("fixture");
    expect(dashlanePassword([other], approved)).toBeNull();
  });

  it("rejects ambiguous entries and changes to the approved host or account", () => {
    expect(dashlanePassword([row, row], approved)).toBeNull();
    expect(dashlanePassword([{ ...row, url: "https://different.example" }], approved)).toBeNull();
    expect(dashlanePassword([{ ...row, login: "another" }], approved)).toBeNull();
  });
});

it("lists metadata only and reads the selected login through the provider", async () => {
  const { DashlaneVault } = await import("./dashlane-vault.ts");
  const { linkedCandidates } = await import("../vault/providers.ts");
  let saved: string | null = null;
  const rows = ["personal", "work"].map(login => ({ id: login, login, url: "https://example.com", password: login + "-fixture" }));
  const provider = new DashlaneVault(() => saved, key => { saved = key; }, async () => rows);
  await provider.connect("fixture-device");
  expect(JSON.stringify(provider.items())).not.toContain("-fixture");
  expect(linkedCandidates(provider, "other.example", "bot")).toHaveLength(0);
  const candidates = linkedCandidates(provider, "example.com", "bot");
  const selected = candidates.find(candidate => candidate.username === "work")!;
  expect((await selected.secrets()).password).toBe("work-fixture");
  provider.disconnect();
  await expect(selected.secrets()).rejects.toThrow();
});
