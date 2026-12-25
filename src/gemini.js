// One door to Gemini. When a model hits its quota or is busy, the next one is tried.
const TEXT_MODELS = () => [...new Set([process.env.GEMINI_MODEL || "gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"])];
const resting = new Map();
const usage = require("./usage");

async function generate(body, { models = TEXT_MODELS(), timeout = 15000 } = {}) {
    const ready = models.filter(m => (resting.get(m) || 0) < Date.now());
    let status = 429;
    for (const model of ready) {
        let response;
        try {
            response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
                method: "POST",
                headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(timeout)
            });
        } catch (error) {
            // Too slow or unreachable: rest this model and try the next.
            console.error(`[Voltage AI] ${model}: ${error.message}`);
            resting.set(model, Date.now() + 60000);
            status = 504;
            continue;
        }
        usage.record(model, response.status);
        if (response.ok) return response.json();
        status = response.status;
        console.error(`[Voltage AI] ${model} returned ${status}.`);
        if (![404, 429, 500, 503].includes(status)) break;
        resting.set(model, Date.now() + (status === 429 ? 60000 : 5000));
    }
    const error = new Error(status === 429 ? "The free AI limit is reached. Try again in a minute." : `Gemini returned ${status}.`);
    error.status = status;
    throw error;
}

const textOf = data => data.candidates?.[0]?.content?.parts?.map(x => x.thought ? "" : x.text || "").join("").trim() || "";

module.exports = { generate, textOf };
