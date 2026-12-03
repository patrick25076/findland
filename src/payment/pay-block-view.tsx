import type { PayBlock } from "@/contracts/pay-block";

const short = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

function Source({ url }: { url?: string }) {
  if (!url) return null;
  return (
    <>
      {" "}
      <a href={url} target="_blank" rel="noreferrer" className="text-sm text-blue-700 underline">
        source: {short(url)}
      </a>
    </>
  );
}

// One block on the confirm page and on the receipt: what the guest pays, how, and the cancellation sentence.
export function PayBlockView({ pay, compact = false }: { pay: PayBlock; compact?: boolean }) {
  const { whatToPay: what, howToPay: how } = pay;
  return (
    <section
      data-testid="pay-block"
      className={compact ? "rounded-lg bg-zinc-50 px-3 py-2 text-sm" : "rounded-2xl bg-white p-5 shadow-sm"}
    >
      <h2 className="text-sm font-semibold uppercase text-zinc-500">How the guest pays</h2>
      <dl className="mt-2 flex flex-col gap-2">
        <div>
          <dt className="text-zinc-500">What to pay</dt>
          <dd>
            {what.total !== undefined && <strong data-testid="pay-total">{what.text.split(":")[0]}. </strong>}
            {what.total !== undefined ? what.text.split(":").slice(1).join(":").trim() : what.text}
            <Source url={what.sourceUrl} />
          </dd>
        </div>
        <div>
          <dt className="text-zinc-500">How to pay</dt>
          <dd>
            {how.kind === "payment_link" && how.url ? (
              <>
                On the business&apos;s own payment page:{" "}
                <a href={how.url} target="_blank" rel="noreferrer" className="break-all text-blue-700 underline">
                  {short(how.url)}
                </a>
                . Findland does not process this payment.
              </>
            ) : (
              how.text
            )}
            {pay.paymentTerms && (
              <>
                {" "}
                The business&apos;s site says: &ldquo;{pay.paymentTerms.text}&rdquo;
                <Source url={pay.paymentTerms.sourceUrl} />
              </>
            )}
          </dd>
        </div>
        {pay.cancellation && (
          <div>
            <dt className="text-zinc-500">Cancellation</dt>
            <dd>
              &ldquo;{pay.cancellation.text}&rdquo;
              <Source url={pay.cancellation.sourceUrl} />
            </dd>
          </div>
        )}
      </dl>
      <p className="mt-2 text-sm text-zinc-500">{pay.paidTo}</p>
    </section>
  );
}
