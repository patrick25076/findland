"use client";

import { useState } from "react";
import type { AskAnswer } from "@/contracts/ask-answer";
import type { ChatEvent } from "./agent";

type Item =
  | { kind: "user"; text: string }
  | { kind: "assistant"; text: string }
  | { kind: "error"; text: string }
  | { kind: "tool"; id: string; name: string; input: unknown; output?: unknown; ms?: number; isError?: boolean; waitingFor?: string };

type Fact = { about: string; value: string; source: string };
type Business = { doorId: string; name: string; town: string; canBook: boolean; whyNot?: string; facts?: Fact[] };
type BookingOut = { bookingId?: string; status?: string; reason?: string; nextStep?: string; error?: string };
type AskOut = Partial<AskAnswer> & { error?: string };

const EXAMPLE = "Book a husky safari for 2 on Friday at 10";

const STATUS_COLOR: Record<string, string> = {
  confirmed: "bg-emerald-100 text-emerald-800",
  in_window: "bg-emerald-100 text-emerald-800",
  charged: "bg-emerald-100 text-emerald-800",
  declined: "bg-red-100 text-red-800",
  refused: "bg-red-100 text-red-800",
  cancelled: "bg-zinc-200 text-zinc-700",
};

function Facts({ facts }: { facts: Fact[] }) {
  return (
    <ul className="mt-1 space-y-0.5 text-sm">
      {facts.map((f, i) => (
        <li key={i}>
          <span className="text-zinc-500">{f.about}:</span> {f.value}{" "}
          <a href={f.source} target="_blank" rel="noreferrer" className="text-blue-700 underline">
            source
          </a>
        </li>
      ))}
    </ul>
  );
}

function ToolResult({ name, output }: { name: string; output: unknown }) {
  if (name === "find_businesses" || name === "get_door") {
    const list: Business[] =
      name === "find_businesses" ? ((output as { businesses?: Business[] }).businesses ?? []) : [output as Business];
    if (!list.length || !list[0]?.name) return <p className="text-sm text-zinc-500">No business found.</p>;
    return (
      <div className="space-y-2">
        {list.map((b) => (
          <div key={b.doorId} className="rounded-lg bg-zinc-50 p-2">
            <p className="font-semibold">
              {b.name}, {b.town}{" "}
              <span className={`ml-1 rounded px-1.5 py-0.5 text-xs ${b.canBook ? "bg-emerald-100 text-emerald-800" : "bg-zinc-200 text-zinc-700"}`}>
                {b.canBook ? "can book" : "facts only"}
              </span>
            </p>
            {b.whyNot && <p className="text-sm text-zinc-500">{b.whyNot}</p>}
            {b.facts && <Facts facts={b.facts} />}
          </div>
        ))}
      </div>
    );
  }
  if (name === "ask_business") {
    const a = output as AskOut;
    if (a.error) return <p className="text-sm text-red-700">{a.error}</p>;
    const link = (url: string) => (
      <a href={url} target="_blank" rel="noreferrer" className="text-blue-700 underline">
        source
      </a>
    );
    if (!a.stated) {
      return (
        <div className="text-sm">
          <p>Their website does not say. Read {a.pagesRead?.length ?? 0} of their pages just now.</p>
          {a.askThem?.map((c) => (
            <p key={c.way}>
              <span className="text-zinc-500">Ask them by {c.way}:</span> {c.value} {c.sourceUrl && link(c.sourceUrl)}
            </p>
          ))}
        </div>
      );
    }
    return (
      <div className="text-sm">
        <p>{a.answer}</p>
        <p className="text-zinc-500">
          Their page says: &quot;{a.quote}&quot; {a.sourceUrl && link(a.sourceUrl)}
          {a.cached ? " (read in the last 15 minutes)" : ""}
        </p>
      </div>
    );
  }
  const b = output as BookingOut;
  if (b.error && !b.status) return <p className="text-sm text-red-700">{b.error}</p>;
  return (
    <div className="text-sm">
      <p>
        Status{" "}
        <span className={`rounded px-1.5 py-0.5 font-semibold ${STATUS_COLOR[b.status ?? ""] ?? "bg-amber-100 text-amber-800"}`}>
          {b.status}
        </span>
        {b.reason && <span className="ml-2 text-zinc-600">{b.reason}</span>}
      </p>
      {b.bookingId && (
        <p className="mt-1">
          Owner&apos;s confirm page:{" "}
          <a href={`/r/${b.bookingId}`} target="_blank" rel="noreferrer" className="text-blue-700 underline">
            /r/{b.bookingId.slice(0, 8)}
          </a>
        </p>
      )}
    </div>
  );
}

function ToolCard({ item }: { item: Extract<Item, { kind: "tool" }> }) {
  const done = item.output !== undefined;
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-3 shadow-sm" data-tool={item.name}>
      <p className="font-mono text-sm">
        <span className="font-semibold text-violet-700">{item.name}</span>
        <span className="text-zinc-500">({JSON.stringify(item.input)})</span>
        <span className="ml-2 text-xs text-zinc-400">{done ? `${item.ms} ms` : "running…"}</span>
      </p>
      {!done && item.waitingFor && (
        <p className="mt-1 text-sm text-amber-700">
          Waiting for the owner to answer.{" "}
          <a href={`/r/${item.waitingFor}`} target="_blank" rel="noreferrer" className="underline">
            Open the owner&apos;s phone page
          </a>
        </p>
      )}
      {done && (
        <div className="mt-2">
          <ToolResult name={item.name} output={item.output} />
          <details className="mt-1 text-xs text-zinc-500">
            <summary>raw result</summary>
            <pre className="overflow-x-auto whitespace-pre-wrap">{JSON.stringify(item.output, null, 2)}</pre>
          </details>
        </div>
      )}
    </div>
  );
}

export function ChatClient() {
  const [items, setItems] = useState<Item[]>([]);
  const [history, setHistory] = useState<unknown[]>([]);
  const [input, setInput] = useState(EXAMPLE);
  const [guestName, setGuestName] = useState("Anna");
  const [busy, setBusy] = useState(false);

  function apply(e: ChatEvent) {
    setItems((prev) => {
      const next = [...prev];
      if (e.type === "text") next.push({ kind: "assistant", text: e.text });
      if (e.type === "error") next.push({ kind: "error", text: e.text });
      if (e.type === "tool_call") next.push({ kind: "tool", id: e.id, name: e.name, input: e.input });
      if (e.type === "tool_result" || e.type === "waiting") {
        for (let i = next.length - 1; i >= 0; i--) {
          const it = next[i];
          if (it.kind !== "tool" || it.output !== undefined) continue;
          if (e.type === "tool_result" && it.id === e.id) next[i] = { ...it, output: e.output, ms: e.ms, isError: e.isError };
          if (e.type === "waiting") next[i] = { ...it, waitingFor: e.bookingId };
          break;
        }
      }
      return next;
    });
  }

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    setBusy(true);
    setInput("");
    setItems((p) => [...p, { kind: "user", text }]);
    const messages = [...history, { role: "user", content: text }];
    try {
      const res = await fetch("/chat/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ guestName, messages }),
      });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const e = JSON.parse(line) as ChatEvent;
          if (e.type === "history") setHistory(e.messages);
          else apply(e);
        }
      }
    } catch (err) {
      apply({ type: "error", text: `Could not reach the server (${String(err)}).` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3">
        {items.map((it, i) =>
          it.kind === "tool" ? (
            <ToolCard key={i} item={it} />
          ) : (
            <div
              key={i}
              className={
                it.kind === "user"
                  ? "self-end rounded-2xl bg-blue-600 px-4 py-2 text-white"
                  : it.kind === "error"
                    ? "rounded-2xl bg-red-50 px-4 py-2 text-red-800"
                    : "whitespace-pre-wrap rounded-2xl bg-white px-4 py-2 shadow-sm"
              }
            >
              {it.text}
            </div>
          ),
        )}
        {busy && <p className="text-sm text-zinc-500">Working…</p>}
      </div>
      <form
        className="sticky bottom-0 flex flex-col gap-2 bg-zinc-50 py-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <input
          aria-label="Your name"
          className="rounded-xl border border-zinc-300 bg-white px-3 py-2 sm:w-32"
          value={guestName}
          onChange={(e) => setGuestName(e.target.value)}
        />
        <input
          aria-label="Message"
          className="flex-1 rounded-xl border border-zinc-300 bg-white px-3 py-2"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={EXAMPLE}
        />
        <button disabled={busy} className="rounded-xl bg-blue-600 px-5 py-2 font-semibold text-white disabled:opacity-50">
          Send
        </button>
      </form>
    </div>
  );
}
