import { FakeAnswerReader } from "@/fakes/fake-answer-reader";
import { FakeDoorBuilder } from "@/fakes/fake-door-builder";
import { FakeOwnerChannel } from "@/fakes/fake-owner-channel";
import { FakeWallet } from "@/fakes/fake-wallet";
import type { Store } from "@/contracts/store";
import { sharedStore } from "@/store/shared";

// One shared set per server process, so MCP, owner pages and /live see the same data.
// The store is shared across Vercel instances (src/store); the other fakes still live per process.
type Fakes = {
  store: Store;
  wallet: FakeWallet;
  channel: FakeOwnerChannel;
  reader: FakeAnswerReader;
  doorBuilder: FakeDoorBuilder;
};

const g = globalThis as typeof globalThis & { __doorFakes?: Fakes };

export const fakes: Fakes = (g.__doorFakes ??= {
  store: sharedStore,
  wallet: new FakeWallet(),
  channel: new FakeOwnerChannel(),
  reader: new FakeAnswerReader(),
  doorBuilder: new FakeDoorBuilder(),
});
