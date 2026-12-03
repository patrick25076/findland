import { FakeAnswerReader } from "@/fakes/fake-answer-reader";
import { FakeDoorBuilder } from "@/fakes/fake-door-builder";
import { FakeOwnerChannel } from "@/fakes/fake-owner-channel";
import { FakeStore } from "@/fakes/fake-store";
import { FakeWallet } from "@/fakes/fake-wallet";

// One shared set per server process, so MCP, owner pages and /live see the same data.
// Separate Vercel instances still do not share memory: the real Store must replace this before checkpoint 1.
type Fakes = {
  store: FakeStore;
  wallet: FakeWallet;
  channel: FakeOwnerChannel;
  reader: FakeAnswerReader;
  doorBuilder: FakeDoorBuilder;
};

const g = globalThis as typeof globalThis & { __doorFakes?: Fakes };

export const fakes: Fakes = (g.__doorFakes ??= {
  store: new FakeStore(),
  wallet: new FakeWallet(),
  channel: new FakeOwnerChannel(),
  reader: new FakeAnswerReader(),
  doorBuilder: new FakeDoorBuilder(),
});
