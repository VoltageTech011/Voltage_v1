// Text to a WhatsApp voice note.
const { generate } = require("./gemini");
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

module.exports = { speak };
