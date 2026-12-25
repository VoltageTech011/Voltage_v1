// Different providers for different jobs, so one free limit doesn't stop everything.
const gemini = require("./gemini");
const usage = require("./usage");

const OPENAI_STYLE = {
    groq: { url: "https://api.groq.com/openai/v1/chat/completions", key: "GROQ_API_KEY", model: () => process.env.GROQ_MODEL || "llama-3.3-70b-versatile" },
    mistral: { url: "https://api.mistral.ai/v1/chat/completions", key: "MISTRAL_API_KEY", model: () => process.env.MISTRAL_MODEL || "mistral-small-latest" },
    openrouter: { url: "https://openrouter.ai/api/v1/chat/completions", key: "OPENROUTER_API_KEY", model: () => process.env.OPENROUTER_MODEL || "openrouter/free" }
};
const ORDER = {
    chat: ["groq", "gemini", "openrouter", "mistral"],
    task: ["mistral", "gemini", "groq", "openrouter"]
};
const resting = new Map();

const ready = name => name === "gemini" ? Boolean(process.env.GEMINI_API_KEY) : Boolean(process.env[OPENAI_STYLE[name].key]);
const available = () => ["gemini", ...Object.keys(OPENAI_STYLE)].filter(ready);

async function call(name, system, user) {
    if (name === "gemini") {
        return gemini.textOf(await gemini.generate({
            system_instruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts: [{ text: user }] }]
        }));
    }
    const provider = OPENAI_STYLE[name];
    const model = provider.model();
    const response = await fetch(provider.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + process.env[provider.key] },
        body: JSON.stringify({ model, messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: 900 }),
        signal: AbortSignal.timeout(15000)
    });
    usage.record(model, response.status);
    if (!response.ok) {
        resting.set(name, Date.now() + (response.status === 429 ? 60000 : 10000));
        throw new Error(`${name} returned ${response.status}.`);
    }
    return (await response.json()).choices?.[0]?.message?.content?.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}

// `system` is a function of the provider, so smaller free tiers can get a shorter prompt.
// Returns null when none of them answered.
async function ask(job, system, user) {
    for (const name of ORDER[job]) {
        if (!ready(name) || (resting.get(name) || 0) > Date.now()) continue;
        try {
            const answer = await call(name, system(name), user);
            if (answer) return answer;
        } catch (error) {
            console.error("[Voltage AI]", name, error.message);
        }
    }
    return null;
}

module.exports = { ask, available };
