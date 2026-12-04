import { connection } from "next/server";
import { getDemoPrice } from "@/keenable/monitor/demo-price";
import { requireStagePage } from "@/safety/stage-gate";
import { changePrice } from "./actions";

export const instant = false;

export default async function EditDemoPrice() {
  await connection();
  await requireStagePage("/demo-business/edit");
  const price = await getDemoPrice();
  return (
    <main style={{ maxWidth: 480, margin: "0 auto", padding: "48px 24px", fontFamily: "system-ui, sans-serif" }}>
      <h1 style={{ fontSize: 22 }}>Change the price on the demo page</h1>
      <p>
        Leak repair, call-out is now <strong>€{price}</strong> on <a href="/demo-business">/demo-business</a>.
      </p>
      <form action={changePrice} style={{ display: "flex", gap: 8 }}>
        <input name="price" type="number" min={1} max={9999} defaultValue={price + 10} style={{ padding: 8, width: 120 }} />
        <button type="submit" style={{ padding: "8px 16px" }}>Save price</button>
      </form>
    </main>
  );
}
