import type { Door } from "@/contracts/door";

export interface DoorBuilder {
  build(nameOrSearch: string): Promise<Door>;
  find(search: string, max?: number): Promise<Door[]>;
}
