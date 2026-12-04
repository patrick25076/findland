import { latestFrame, actMachines } from "@/act/drive";
import { getMeta, getShot, isOver, getRemote } from "@/act/run";

// A moving picture of a run: the newest frame the machine took, sent again and again as a multipart stream, so a plain
// image element shows the browser at several frames a second. Every frame was already checked on the machine: the card
// and the guest's contact details are hidden before a frame leaves it, and a frame that cannot be confirmed is a plain panel.
const BOUNDARY = "frame";
const MAX_MS = 285_000;

export function frameStream(resolveId: () => Promise<string | null>): Response {
  let stopped = false;
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const until = Date.now() + MAX_MS;
      const machines = actMachines();
      let last = "";
      let sentAny = false;
      const send = (data: Buffer) => {
        controller.enqueue(enc.encode(`--${BOUNDARY}\r\nContent-Type: image/jpeg\r\nContent-Length: ${data.length}\r\n\r\n`));
        controller.enqueue(new Uint8Array(data));
        controller.enqueue(enc.encode("\r\n"));
        sentAny = true;
      };
      try {
        while (!stopped && Date.now() < until) {
          const id = await resolveId();
          const meta = id ? await getMeta(id) : null;
          if (!meta) break;
          const over = meta.ended || isOver(meta, await getRemote(meta.id));
          const data = over ? await getShot(meta.id, "latest") : await latestFrame(meta, machines);
          if (data) {
            const mark = `${data.length}:${data[data.length >> 1]}:${data[data.length >> 2]}:${data[(data.length * 3) >> 2]}`;
            if (mark !== last) {
              send(data);
              last = mark;
            }
          }
          if (over) break;
          await new Promise((r) => setTimeout(r, data ? 100 : 250));
        }
      } catch {
        // The viewer went away or the machine did.
      } finally {
        if (!sentAny) {
          // Nothing to show yet: the page keeps its own placeholder.
        }
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
    cancel() {
      stopped = true;
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": `multipart/x-mixed-replace; boundary=${BOUNDARY}`,
      "cache-control": "no-store, no-transform",
      "x-robots-tag": "noindex",
      "referrer-policy": "no-referrer",
      "x-accel-buffering": "no",
    },
  });
}
