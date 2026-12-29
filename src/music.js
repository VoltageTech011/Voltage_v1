// .play finds a song and sends the store's own 30-second preview with links to the full track.
// .tkdl saves a TikTok with its watermark, so the creator stays credited.
const NAMES = ["play", "tkdl"];
const MAX = 30 * 1024 * 1024; // the free server has 512MB in all

async function json(url) {
    const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error("That service didn't answer. Try again shortly.");
    return response.json();
}

async function file(url) {
    const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error("The download failed. Try again shortly.");
    if (Number(response.headers.get("content-length") || 0) > MAX) throw new Error("That one is too big to send.");
    const data = Buffer.from(await response.arrayBuffer());
    if (data.length > MAX) throw new Error("That one is too big to send.");
    return data;
}

async function play(query, { reply, sendFile }) {
    const words = query.replace(/\s+by\s+/i, " ").trim().slice(0, 100);
    const { results = [] } = await json(`https://itunes.apple.com/search?media=music&entity=song&limit=1&country=NG&term=${encodeURIComponent(words)}`);
    const song = results[0];
    const search = encodeURIComponent(song ? `${song.trackName} ${song.artistName}` : words);
    const links = `▶️ YouTube: https://www.youtube.com/results?search_query=${search}\n🟢 Spotify: https://open.spotify.com/search/${search}\n🟠 Audiomack: https://audiomack.com/search?q=${search}`;
    if (!song) return reply(`I couldn't match that exactly. Look here:\n${links}`);
    await reply(`🎵 *${song.trackName}*\n👤 ${song.artistName}${song.collectionName ? `\n💿 ${song.collectionName}` : ""}\n\n_30-second preview below. Full song:_\n${links}${song.trackViewUrl ? `\n🍎 Apple: ${song.trackViewUrl}` : ""}`);
    if (song.previewUrl) await sendFile({ audio: await file(song.previewUrl), mimetype: "audio/mp4" });
}

async function tiktok(text, { p, reply, sendFile }) {
    const link = /https?:\/\/(?:[\w-]+\.)?tiktok\.com\/[^\s]+/i.exec(text)?.[0];
    if (!link) return reply(`Use ${p}tkdl with a TikTok link, or reply to one.`);
    const { code, data } = await json(`https://www.tikwm.com/api/?url=${encodeURIComponent(link)}`);
    if (code !== 0 || !data) return reply("I couldn't get that one. It may be private or removed.");
    const full = path => path?.startsWith("/") ? "https://www.tikwm.com" + path : path;
    const caption = `${String(data.title || "").slice(0, 300)}\n— @${data.author?.unique_id || "unknown"} on TikTok`.trim();
    if (data.images?.length) {
        for (const [i, image] of data.images.slice(0, 10).entries()) await sendFile({ image: await file(full(image)), caption: i ? undefined : caption });
        return;
    }
    const video = full(data.wmplay || data.play);
    if (!video) return reply("There's no video in that link.");
    await sendFile({ video: await file(video), caption });
}

async function run(name, c) {
    if (name === "play") {
        const query = c.arg.trim() || c.quoted;
        return query ? play(query, c) : c.reply(`Use ${c.p}play turbulence by asake`);
    }
    return tiktok(c.arg || c.quoted || "", c);
}

module.exports = { NAMES, run };
