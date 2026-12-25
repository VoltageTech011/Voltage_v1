// Text to a WhatsApp voice note.
const { generate, textOf } = require("./gemini");
const usage = require("./usage");
const media = require("./media");

async function speak(text) {
    if (!process.env.GEMINI_API_KEY) throw new Error("Voice needs the Gemini key.");
    const data = await generate({
        contents: [{ role: "user", parts: [{ text: text.slice(0, 700) }] }],
        generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { voice: process.env.VOLTAGE_VOICE || "Puck" } }
        }
    }, { models: ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"], timeout: 60000 });
    const audio = data.candidates?.[0]?.content?.parts?.find(x => x.inlineData || x.inline_data);
    const encoded = (audio?.inlineData || audio?.inline_data)?.data;
    if (!encoded) throw new Error("The voice didn't come out. Try again.");
    return media.toVoice(Buffer.from(encoded, "base64"));
}

// Voice note to text. Groq's Whisper goes first when there's a key, to save Gemini.
async function hear(audio, mimeType) {
    if (process.env.GROQ_API_KEY) {
        try {
            const form = new FormData();
            form.append("model", "whisper-large-v3-turbo");
            form.append("file", new Blob([audio], { type: mimeType }), "voice.ogg");
            const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
                method: "POST", headers: { Authorization: "Bearer " + process.env.GROQ_API_KEY }, body: form,
                signal: AbortSignal.timeout(30000)
            });
            usage.record("whisper-large-v3-turbo", response.status);
            if (response.ok) return String((await response.json()).text || "").trim();
        } catch (error) {
            console.error("[Voltage AI] Whisper:", error.message);
        }
    }
    if (!process.env.GEMINI_API_KEY) return "";
    return textOf(await generate({ contents: [{ role: "user", parts: [
        { inline_data: { mime_type: mimeType, data: audio.toString("base64") } },
        { text: "Transcribe this audio. Reply with the words only." }
    ] }] }, { timeout: 30000 }));
}

module.exports = { speak, hear };
