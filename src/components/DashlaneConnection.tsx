import { useState } from "react";
import { api } from "@/state/store";
import { SETTINGS_INPUT } from "./SettingsPrimitives";
import { SettingsDialog } from "./settings/SettingsDialog";

export function DashlaneConnection({ status, reload }: {
  status: { connected: boolean; items: number; error?: string };
  reload(): Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const close = () => { setKey(""); setOpen(false); };
  const submit = async (action: "connect" | "refresh" | "disconnect") => {
    setBusy(true);
    setError("");
    try {
      await api("/api/logins/dashlane" + (action === "refresh" ? "/refresh" : ""), {
        method: action === "disconnect" ? "DELETE" : "POST",
        body: action === "disconnect" ? undefined : JSON.stringify(action === "connect" ? { key: key.trim() } : {}),
      });
      close();
      await reload();
    } catch { setError("Could not update Dashlane. Check your device key and connection."); }
    finally { setBusy(false); }
  };
  return <section className="flex flex-col gap-2 px-4 py-3">
    <div className="flex items-center gap-3"><span className="flex-1">Dashlane</span>
      {status.connected ? <><span>{status.items} logins</span>
        <button className="ui-button" disabled={busy} onClick={() => void submit("refresh")}>Refresh</button>
        <button className="ui-button" disabled={busy} onClick={() => void submit("disconnect")}>Disconnect</button></>
        : <button className="ui-button" onClick={() => setOpen(true)}>Connect</button>}
    </div>
    {!open && (error || status.error) && <p role="alert">{error || status.error}</p>}
    {open && <SettingsDialog title="Connect Dashlane" onClose={close} footer={<button className="ui-button ui-button-primary"
      disabled={busy || !key.trim()} onClick={() => void submit("connect")}>Connect</button>}>
      <p>Run <code>dcli devices register "OpenMausBot"</code> on your computer and paste the service device key here. Bots on this server can use the linked logins.</p>
      <label>Service device key<input className={SETTINGS_INPUT} type="password" autoComplete="off" value={key} onChange={event => setKey(event.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
    </SettingsDialog>}
  </section>;
}
