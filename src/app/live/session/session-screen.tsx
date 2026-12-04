"use client";

import { useCallback, useEffect, useState } from "react";
import "@/app/live/run/run.css";

type Session = { site: string | null; siteName: string | null; state: "none" | "running" | "stopped"; createdAt: string | null; autoStopsAfterHours: number; liveUrl: string | null };
type Site = { key: string; name: string; note: string };

const btn = { minHeight: 52, padding: "10px 24px", fontSize: 18, marginRight: 12, marginTop: 8 } as const;

export function SessionScreen() {
  const [session, setSession] = useState<Session | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [card, setCard] = useState<boolean | null>(null);
  const [share, setShare] = useState<{ sharing: boolean; url: string | null } | null>(null);
  useEffect(() => {
    void fetch("/api/act/share", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setShare(j))
      .catch(() => setShare(null));
  }, []);
  const doShare = async (action: "start" | "stop") => {
    const r = await fetch("/api/act/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
    if (r.ok) setShare(await r.json());
  };
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [address, setAddress] = useState("");

  // The state is set in the answer's callback, never before the request goes out.
  const load = useCallback(
    (live: boolean) =>
      fetch(`/api/act/session${live ? "?live=1" : ""}`, { cache: "no-store" })
        .then(async (res) => {
          if (res.status === 401) return setNote("Open /stage and enter the stage key first.");
          const j = (await res.json()) as { session: Session; sites: Site[]; card?: boolean | null };
          setCard(j.card ?? null);
          setSession((old) => ({ ...j.session, liveUrl: j.session.liveUrl ?? (j.session.state === "running" ? (old?.liveUrl ?? null) : null) }));
          setSites(j.sites);
        })
        .catch(() => setNote("No answer. Try again.")),
    [],
  );

  useEffect(() => {
    void load(true);
  }, [load]);

  const act = async (action: "start" | "open" | "stop" | "delete" | "card" | "card-delete", site?: string, typed?: string) => {
    setBusy(action);
    setNote("");
    try {
      const res = await fetch("/api/act/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, site, address: typed }) });
      const j = (await res.json()) as { session?: Session; error?: string; card?: boolean | null };
      if (!res.ok) setNote(j.error ?? "That did not work.");
      else if (action === "card" || action === "card-delete") setCard(j.card ?? null);
      else await load(action === "start" || action === "open");
    } catch {
      setNote("No answer. Try again.");
    } finally {
      setBusy("");
      setConfirmDelete(false);
    }
  };

  const running = session?.state === "running";
  const stopped = session?.state === "stopped";
  const site = sites[0];

  return (
    <main className="run">
      <p className="run-kicker">FindLand books for you · team only</p>
      <h1>Signed in browser</h1>
      <p className="run-what">
        {session === null ? "Reading…" : running ? `A browser for ${session.siteName} is open below.` : stopped ? "Saved and stopped. Costs nothing. Your sign in is kept on its disk." : "No browser yet."}
      </p>

      <section className="run-card" style={{ maxWidth: 980, marginBottom: 18 }}>
        <h2>What you do, step by step</h2>
        <ol style={{ paddingLeft: 26, margin: 0, listStyle: "decimal" }}>
          <li>Press &ldquo;Start the browser&rdquo;. A normal Chrome window opens below on {site?.name ?? "the site"}. Wait about 10 seconds.</li>
          <li>{site?.note ?? "Use a new account made for this."} Create the account or sign in <strong>yourself</strong>, in the window below, with your own keyboard. We never see or store your password. Nothing of ours reads or types in that window.</li>
          <li>If the site shows a check (&ldquo;are you a person&rdquo;), pass it yourself, once, like anyone would. If it refuses you again, stop. We do not try again and we do not work around it.</li>
          <li>A card: either you type it yourself on the site, when you book, or you press &ldquo;Card for tonight&rdquo; below and type it on that small page, which lives on this machine only. It is never sent to FindLand, a log, a picture or a model.</li>
          <li>When you are done, press &ldquo;Save and stop&rdquo;. The disk is saved and stays signed in as far as the site allows. &ldquo;Open it again&rdquo; brings it back.</li>
          <li><strong>To sign out for good:</strong> in the window press Sign out on the site, then press &ldquo;Sign out and delete&rdquo; here. That deletes the machine, its disk, the browser profile and every cookie. To remove the account itself, use the site&apos;s own account settings.</li>
        </ol>
        <p className="run-soft" style={{ marginTop: 10 }}>The window is a real Chrome on a boat cloud machine. It stops by itself after {session?.autoStopsAfterHours ?? 3} hours and the disk is saved.</p>
      </section>

      <p>
        {session?.state === "none" && site ? (
          <>
            <button type="button" className="run-replay" style={btn} disabled={busy !== ""} onClick={() => void act("start", site.key)}>
              {busy === "start" ? "Starting, about 15 seconds…" : `Start the browser on ${site.name}`}
            </button>
            <span style={{ display: "inline-block", marginTop: 8 }}>
              <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="or another address, for example booking.com" aria-label="Another address" style={{ minHeight: 52, padding: "0 14px", fontSize: 18, width: 340, marginRight: 8, background: "#0b0f17", color: "#f3f4f1", border: "1px solid #cbd2ce44", borderRadius: 12 }} />
              <button type="button" className="run-replay" style={btn} disabled={busy !== "" || !address.trim()} onClick={() => void act("start", "", address)}>
                Start on this address
              </button>
            </span>
          </>
        ) : null}
        {stopped ? (
          <button type="button" className="run-replay" style={btn} disabled={busy !== ""} onClick={() => void act("open")}>
            {busy === "open" ? "Opening, about 30 seconds…" : "Open it again"}
          </button>
        ) : null}
        {running ? (
          <>
            <button type="button" className="run-replay" style={btn} disabled={busy !== ""} onClick={() => void act("open")}>
              New window address
            </button>
            <button type="button" className="run-replay" style={btn} disabled={busy !== ""} onClick={() => void act("card")}>
              {busy === "card" ? "Opening…" : "Card for tonight"}
            </button>
            {card ? (
              <button type="button" className="run-replay" style={btn} disabled={busy !== ""} onClick={() => void act("card-delete")}>
                Delete the card
              </button>
            ) : null}
            <button type="button" className="run-replay" style={btn} disabled={busy !== ""} onClick={() => void act("stop")}>
              {busy === "stop" ? "Saving…" : "Save and stop"}
            </button>
          </>
        ) : null}
        {session && session.state !== "none" ? (
          confirmDelete ? (
            <button type="button" className="run-replay" style={{ ...btn, borderColor: "#ecd9a6", color: "#ecd9a6" }} disabled={busy !== ""} onClick={() => void act("delete")}>
              {busy === "delete" ? "Deleting…" : "Yes, delete the machine, the disk and the sign in"}
            </button>
          ) : (
            <button type="button" className="run-replay" style={btn} disabled={busy !== ""} onClick={() => setConfirmDelete(true)}>
              Sign out and delete
            </button>
          )
        ) : null}
      </p>
      {running ? <p className="run-soft">{card === null ? "" : card ? "A card is saved on the machine (its number is never shown)." : "No card is saved on the machine."}</p> : null}
      <p className="run-soft">
        {share?.sharing && share.url ? (
          <>
            <input readOnly value={share.url} aria-label="Share address" onFocus={(e) => e.currentTarget.select()} style={{ minHeight: 44, width: "min(560px, 90%)", padding: "0 12px", marginRight: 10, background: "#0b0f17", color: "#f3f4f1", border: "1px solid #cbd2ce44", borderRadius: 10 }} />
            <button type="button" className="run-replay" style={btn} onClick={() => void doShare("stop")}>
              Stop sharing
            </button>
          </>
        ) : (
          <button type="button" className="run-replay" style={btn} onClick={() => void doShare("start")}>
            Share this view for 10 minutes
          </button>
        )}
        <span style={{ display: "block", marginTop: 6 }}>The address shows the masked picture of the booking run and its steps, read only, to anyone who has it, for 10 minutes. It never shows this window.</span>
      </p>
      {note ? <p className="run-warn">{note}</p> : null}

      {running && session?.liveUrl ? (
        <div className="run-frame" style={{ marginTop: 12 }}>
          <iframe src={session.liveUrl} title="The signed in browser, live" allow="autoplay; fullscreen; clipboard-read; clipboard-write" />
        </div>
      ) : null}
    </main>
  );
}
