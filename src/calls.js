// Real WhatsApp voice calls: ring someone, speak the message, hang up. Uses baileys-voip,
// which is new and optional, so anything missing is reported instead of breaking the bot.
const fs = require("fs/promises");
const os = require("os");
const path = require("path");

const managers = new WeakMap(); // one per connection, made on the first call
let busy = false;

const api = {
    load: () => {
        try { process.env.FFMPEG_PATH ||= require("ffmpeg-static"); } catch { /* use the one on PATH */ }
        return import("baileys-voip");
    },

    // One manager per connection, shared by calling and answering.
    manager(voip, sock) {
        if (!managers.has(sock)) {
            const manager = voip.createCallManager(sock);
            manager.on("error", e => console.error("[Voltage Call]", e.message));
            managers.set(sock, manager);
        }
        return managers.get(sock);
    },

    // Resolves to "spoken", "unanswered", "busy" or "unavailable".
    async ring(sock, jid, audio) {
        if (busy) return "busy";
        busy = true;
        const file = path.join(os.tmpdir(), `voltage-call-${Date.now()}.ogg`);
        let call = null;
        try {
            const voip = await api.load();
            await fs.writeFile(file, audio);
            call = await api.manager(voip, sock).place(jid);
            try {
                await voip.entersState(call, voip.CallStatus.Active, 45000);
            } catch {
                return "unanswered";
            }
            const player = voip.createAudioPlayer();
            call.subscribe(player);
            await new Promise(resolve => setTimeout(resolve, 1000)); // let them say hello
            player.play(voip.createAudioResource(file));
            await voip.entersState(player, voip.AudioPlayerStatus.Idle, 90000);
            await new Promise(resolve => setTimeout(resolve, 1500));
            return "spoken";
        } catch (error) {
            console.error("[Voltage Call]", error.message);
            return "unavailable";
        } finally {
            await call?.hangup().catch(() => {});
            await fs.rm(file, { force: true });
            busy = false;
        }
    }
};

module.exports = api;
