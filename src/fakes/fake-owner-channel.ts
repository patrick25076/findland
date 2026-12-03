import type { Booking } from "@/contracts/booking";
import type { Door } from "@/contracts/door";
import type { OwnerChannel } from "@/contracts/owner-channel";

export class FakeOwnerChannel implements OwnerChannel {
  sent: { doorId: string; bookingId: string; text: string }[] = [];

  async send(door: Door, booking: Booking): Promise<{ ref: string }> {
    const r = booking.request;
    const text = `A guest wants "${r.what}" for ${r.partySize} on ${r.when}. Can you take it?`;
    this.sent.push({ doorId: door.id, bookingId: booking.id, text });
    return { ref: `fake-send-${booking.id}` };
  }
}
