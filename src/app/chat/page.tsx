import { TonightStrip } from "@/tonight/strip";
import { ChatClient } from "./chat-client";

export const metadata = { title: "Findland chat" };

export default function ChatPage() {
  return (
    <div className="flex-1 bg-zinc-50 text-zinc-900">
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
        <header>
          <h1 className="text-2xl font-bold">Book a local business</h1>
          <p className="text-zinc-500">
            Claude uses the same five Findland tools as the connector. Every tool call shows up here as it happens.
          </p>
        </header>
        <TonightStrip tone="light" />
        <ChatClient />
      </main>
    </div>
  );
}
