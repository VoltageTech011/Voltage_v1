// Ping: one message, edited twice, with a real measurement.
const classify = ms =>
    ms < 100 ? "EXCELLENT" : ms < 300 ? "FAST" : ms < 600 ? "MODERATE" : ms < 1000 ? "SLOW" : "VERY SLOW";

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

// send(content) sends to the chat; returns the sent message.
async function ping(sock, send, footer) {
    const acked = new Map();
    let wake = () => {};
    const onUpdate = updates => {
        for (const { key, update } of updates) {
            if (update?.status >= 2 && !acked.has(key.id)) acked.set(key.id, Date.now());
        }
        wake();
    };
    sock.ev?.on("messages.update", onUpdate);

    try {
        const start = Date.now();
        const first = await send({ text: "VOLTAGE NETWORK TEST\n\nInitializing connection...\n◌ Please wait." });
        const sentAt = Date.now();
        const id = first?.key?.id;

        if (sock.ev && !acked.has(id)) {
            await Promise.race([pause(2500), new Promise(resolve => {
                wake = () => acked.has(id) && resolve();
            })]);
        }

        const confirmed = acked.has(id);
        const latency = (confirmed ? acked.get(id) : sentAt) - start;
        const final = [
            "╭━━━〔 VOLTAGE PING 〕", "┃ STATUS: ONLINE", `┃ LATENCY: ${latency}ms`,
            `┃ RESPONSE: ${classify(latency)}`, "┃ CONNECTION: ACTIVE",
            `┃ MEASURED: ${confirmed ? "WhatsApp acknowledgement" : "send time"}`,
            "╰━━━━━━━━━━━━━━━━━━", "", footer
        ].join("\n");

        try {
            await send({ text: "VOLTAGE NETWORK TEST\n\nChecking response speed...\n◉ Measuring latency...", edit: first.key });
            await pause(700);
            await send({ text: final, edit: first.key });
        } catch (error) {
            console.error("[Voltage] Ping edit failed:", error.message);
            await send({ text: final });
        }
    } finally {
        sock.ev?.off("messages.update", onUpdate);
    }
}

module.exports = { ping, classify };
