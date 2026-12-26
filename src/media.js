// Video -> animated sticker, plus its audio as a separate sticker sound.
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const run = promisify(execFile);
let ffmpeg = "ffmpeg";
try { ffmpeg = require("ffmpeg-static") || "ffmpeg"; } catch {}

const exec = (args, timeout = 90000) => run(ffmpeg, ["-y", "-loglevel", "error", ...args], { timeout });
const LIMIT = 500 * 1024; // animated sticker size limit

async function videoSticker(video) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "voltage-"));
    const cleanup = () => fs.rm(dir, { recursive: true, force: true });
    try {
        const input = path.join(dir, "in.mp4");
        const output = path.join(dir, "out.webp");
        const sound = path.join(dir, "sound.ogg");
        await fs.writeFile(input, video);

        // Try the best quality first, then shrink until WhatsApp will accept it.
        let seconds;
        let webp;
        for (const [fps, quality, length] of [[12, 50, 8], [10, 30, 6], [8, 20, 5], [6, 10, 4]]) {
            seconds = length;
            await exec(["-t", String(length), "-i", input, "-vf",
                `fps=${fps},scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000`,
                "-c:v", "libwebp", "-quality", String(quality), "-loop", "0", "-an", output]);
            webp = await fs.readFile(output);
            if (webp.length <= LIMIT) break;
        }
        if (webp.length > LIMIT) throw new Error("That video is too detailed. Try a shorter clip.");

        let hasSound = true;
        try {
            await exec(["-t", String(seconds), "-i", input, "-vn", "-ac", "1", "-ar", "48000",
                "-c:a", "libopus", "-b:a", "32k", sound]);
        } catch {
            hasSound = false; // silent video
        }
        return { webp, sound: hasSound ? sound : null, cleanup };
    } catch (error) {
        await cleanup();
        if (error.cmd) throw new Error("I couldn't convert that video.");
        throw error;
    }
}

// Speech from the AI (WAV or raw 24 kHz PCM) to a WhatsApp voice note.
async function toVoice(audio) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "voltage-"));
    try {
        const input = path.join(dir, "in");
        const output = path.join(dir, "voice.ogg");
        await fs.writeFile(input, audio);
        const raw = audio.toString("ascii", 0, 4) === "RIFF" ? [] : ["-f", "s16le", "-ar", "24000", "-ac", "1"];
        await exec([...raw, "-i", input, "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k", output]);
        return await fs.readFile(output);
    } finally {
        await fs.rm(dir, { recursive: true, force: true });
    }
}

// The sound of a video or audio file as MP3.
async function toMp3(input) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "voltage-"));
    try {
        const source = path.join(dir, "in");
        const output = path.join(dir, "out.mp3");
        await fs.writeFile(source, input);
        try {
            await exec(["-i", source, "-vn", "-t", "900", "-b:a", "128k", output]);
        } catch {
            throw new Error("I couldn't find any sound in that.");
        }
        return await fs.readFile(output);
    } finally {
        await fs.rm(dir, { recursive: true, force: true });
    }
}

module.exports = { ffmpeg: exec, videoSticker, toVoice, toMp3 };
