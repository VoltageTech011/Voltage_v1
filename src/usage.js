// Counts AI calls since the last restart, so you can see which brain is running dry.
const counts = new Map();

function record(model, status) {
    const entry = counts.get(model) || { ok: 0, limited: 0, failed: 0 };
    entry[status === 200 ? "ok" : status === 429 ? "limited" : "failed"]++;
    counts.set(model, entry);
}

const report = () => [...counts].map(([model, c]) =>
    `• *${model}*: ${c.ok} ok${c.limited ? `, ${c.limited} hit the limit` : ""}${c.failed ? `, ${c.failed} failed` : ""}`).join("\n");

module.exports = { record, report };
