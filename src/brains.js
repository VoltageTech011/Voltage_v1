// Different providers for different jobs, so one free limit doesn't stop everything.
const gemini = require("./gemini");
const usage = require("./usage");

const OPENAI_STYLE = {
    groq: { url: "https://api.groq.com/openai/v1/chat/completions", key: "GROQ_API_KEY", model: () => process.env.GROQ_MODEL || "openai/gpt-oss-120b", spare: "openai/gpt-oss-20b" },
    mistral: { url: "https://api.mistral.ai/v1/chat/completions", key: "MISTRAL_API_KEY", model: () => process.env.MISTRAL_MODEL || "mistral-small-latest" },
    openrouter: { url: "https://openrouter.ai/api/v1/chat/completions", key: "OPENROUTER_API_KEY", model: () => process.env.OPENROUTER_MODEL || "openrouter/free" }
};
const ORDER = {
    chat: ["gemini", "groq", "openrouter", "mistral"],
    task: ["mistral", "gemini", "groq", "openrouter"],
    make: ["gemini", "groq", "openrouter", "mistral"]
};
const resting = new Map();

const ready = name => name === "gemini" ? Boolean(process.env.GEMINI_API_KEY) : Boolean(process.env[OPENAI_STYLE[name].key]);
const available = () => ["gemini", ...Object.keys(OPENAI_STYLE)].filter(ready);

// Writing whole files needs more room and more patience than a chat reply.
async function call(name, system, user, long) {
    if (name === "gemini") {
        return gemini.textOf(await gemini.generate({
            system_instruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts: [{ text: user }] }]
        }, long ? { timeout: 60000 } : undefined));
    }
    const provider = OPENAI_STYLE[name];
    let status;
    // A retired or rate-limited model hands over to the provider's spare.
    for (const model of [provider.model(), provider.spare].filter(Boolean)) {
        const response = await fetch(provider.url, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: "Bearer " + process.env[provider.key] },
            body: JSON.stringify({
                model, messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: long ? 6000 : 2500,
                ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "medium" } : {})
            }),
            signal: AbortSignal.timeout(long ? 60000 : 15000)
        });
        usage.record(model, response.status);
        if (response.ok) {
            return (await response.json()).choices?.[0]?.message?.content?.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
        }
        status = response.status;
        if (![404, 429, 503].includes(status)) break;
    }
    resting.set(name, Date.now() + (status === 429 ? 60000 : 10000));
    throw new Error(`returned ${status}.`);
}

// `system` is a function of the provider, so smaller free tiers can get a shorter prompt.
// Returns null when none of them answered.
async function ask(job, system, user) {
    for (const name of ORDER[job]) {
        if (!ready(name) || (resting.get(name) || 0) > Date.now()) continue;
        try {
            const answer = await call(name, system(name), user, job === "make");
            if (answer) return answer;
        } catch (error) {
            console.error("[Voltage AI]", name, error.message);
        }
    }
    return null;
}

module.exports = { ask, available };
