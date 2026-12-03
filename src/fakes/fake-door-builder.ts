import type { Door } from "@/contracts/door";
import type { DoorBuilder } from "@/contracts/door-builder";
import { huskyFarm } from "@/fakes/husky-farm";

export class FakeDoorBuilder implements DoorBuilder {
  async build(): Promise<Door> {
    return structuredClone({ ...huskyFarm, status: "unclaimed" as const });
  }

  async find(): Promise<Door[]> {
    return [structuredClone(huskyFarm)];
  }
}
