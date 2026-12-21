// Per-asset cost accounting. Tripo bills in credits (1 credit = $0.01, per the
// published pricing page). Meshy reports credits, whose dollar value depends
// on the operator's plan. Keep the providers' credit units separate.
// gpt-image-2 is token-billed; the concept steps store the API's usage block
// and this prices it at the published per-1M-token rates.
import * as meshy from './meshy.mjs';
import * as tripo from './tripo.mjs';

export const TRIPO_CREDIT_USD = 0.01;
export const COST_TASK_TIMEOUT_MS = 5_000;
// gpt-image-2 pricing (July 2026): text input $5/1M, image input $8/1M,
// image output $30/1M tokens.
export const OPENAI_USD_PER_TOKEN = {
  textIn: 5 / 1e6,
  imageIn: 8 / 1e6,
  out: 30 / 1e6,
};

export function priceOpenAiUsage(usage) {
  if (!usage) return null;
  const textIn = usage.input_tokens_details?.text_tokens ?? 0;
  const imageIn = usage.input_tokens_details?.image_tokens ?? 0;
  const out = usage.output_tokens ?? 0;
  return +(
    textIn * OPENAI_USD_PER_TOKEN.textIn +
    imageIn * OPENAI_USD_PER_TOKEN.imageIn +
    out * OPENAI_USD_PER_TOKEN.out
  ).toFixed(4);
}

/** Itemized cost from provider task details and stored gpt-image-2 usage. */
export async function jobCost(jobState) {
  const items = [];
  const rows = [
    ...Object.entries(jobState.tasks ?? {}).map(([label, taskId]) => ({
      label,
      taskId,
      provider: jobState.taskProviders?.[label],
    })),
    ...(jobState.tasksSuperseded ?? []).map((t) => ({ ...t, superseded: true })),
  ];
  for (const { label, taskId, provider = 'tripo', superseded } of rows) {
    let credits = null;
    let status = 'unknown';
    try {
      if (provider === 'meshy') {
        const t = await meshy.getTask(taskId, { timeoutMs: COST_TASK_TIMEOUT_MS });
        credits = t.consumed_credits ?? null;
        status = t.status;
      } else if (provider === 'tripo') {
        const t = await tripo.getTask(taskId, { timeoutMs: COST_TASK_TIMEOUT_MS, maxRetries: 1 });
        credits = t.credits_consumed ?? 0;
        status = t.status;
      }
    } catch {
      // Task no longer queryable: leave unpriced rather than guessing.
    }
    items.push({
      kind: provider,
      label: superseded ? `${label} (superseded)` : label,
      taskId,
      credits,
      usd:
        provider === 'tripo' && credits !== null ? +(credits * TRIPO_CREDIT_USD).toFixed(3) : null,
      status,
    });
  }
  for (const [step, entry] of Object.entries(jobState.steps ?? {})) {
    const usage = entry?.result?.usage;
    if (usage) {
      items.push({ kind: 'openai', label: step, usd: priceOpenAiUsage(usage) });
    }
  }
  const creditsByProvider = {};
  for (const item of items) {
    if (item.credits === undefined) continue;
    creditsByProvider[item.kind] = (creditsByProvider[item.kind] ?? 0) + (item.credits ?? 0);
  }
  const totalCredits = creditsByProvider.tripo ?? 0;
  const totalUsd = +items.reduce((s, i) => s + (i.usd ?? 0), 0).toFixed(3);
  const unpriced = items.filter((i) =>
    i.kind === 'meshy' ? i.credits === null : i.usd === null,
  ).length;
  return { items, totalCredits, creditsByProvider, totalUsd, unpriced };
}
