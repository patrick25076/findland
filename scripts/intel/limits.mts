// Prints the rate limit OpenAI reports for the model in use (one tiny call). No key is printed.
//   pnpm dlx tsx --env-file-if-exists=.env.local scripts/intel/limits.mts [model]
const model = process.argv[2] ?? process.env.INTEL_MODEL ?? "gpt-6-luna";
const res = await fetch("https://api.openai.com/v1/responses", {
  method: "POST",
  headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
  body: JSON.stringify({ model, input: "Say ok.", max_output_tokens: 16, store: false }),
  signal: AbortSignal.timeout(30_000),
});
console.log(model, res.status);
for (const [k, v] of res.headers) if (k.startsWith("x-ratelimit")) console.log(` ${k}: ${v}`);
