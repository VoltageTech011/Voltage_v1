// Voltage Lord's WhatsApp controls: profile, privacy, statuses, group extras, calls, channels,
// auto reactions and picture generation.
const store = require("./store");
const files = require("./files");
const sites = require("./sites");
const style = require("./style");
const awake = require("./awake");

const NAMES = ["setpp", "setbio", "setname", "getpp", "check", "lastseen", "ppprivacy", "readreceipts",
    "poststatus", "statuses", "save", "channel", "anticall", "autoreact",
    "requests", "approve", "joingc", "linkinfo", "gcpp", "addmode", "hidetag", "imagine", "tourl", "device", "awake", "mystyle"];
const GROUP_ADMIN = new Set(["requests", "approve", "gcpp", "addmode", "hidetag"]);
const EVERYONE = new Set(["imagine", "device"]);

// WhatsApp message IDs have a different shape on each kind of device.
function deviceOf(id) {
    if (/^3A.{18}$/.test(id)) return "iPhone (iOS)";
    if (/^3E.{20}$/.test(id)) return "WhatsApp Web, or a bot";
    if (/^(.{21}|.{32})$/.test(id)) return "Android";
    if (/^(3F|.{18}$)/.test(id)) return "a computer (desktop app)";
    return null;
}

const bare = jid => String(jid || "").replace(/:\d+(?=@)/, "");
const digits = value => String(value || "").replace(/\D/g, "");
const phoneJid = id => /@s\.whatsapp\.net$/.test(id || "") ? bare(id) : null;
const DAY = 86400000;

// ---------- statuses ----------
// Kept in memory only: WhatsApp removes them after a day anyway.
let seen = [];
let listed = [];
const MEDIA = ["imageMessage", "videoMessage", "audioMessage"];
const inner = content => content?.ephemeralMessage?.message || content;
const words = content => content?.conversation || content?.extendedTextMessage?.text || content?.imageMessage?.caption || content?.videoMessage?.caption || "";

function noteStatus(message) {
    const content = inner(message.message);
    if (!content || message.key.fromMe) return;
    const removed = content.protocolMessage;
    // A status its owner deleted is forgotten here too.
    if (removed) {
        if (removed.key?.id) seen = seen.filter(s => s.id !== removed.key.id);
        return;
    }
    const type = [...MEDIA, "extendedTextMessage", "conversation"].find(t => content[t]);
    if (!type || content[type]?.viewOnce) return;
    const ids = [message.key.participant, message.key.participantAlt].filter(Boolean);
    const who = ids.map(phoneJid).find(Boolean);
    if (who) remember([who]);
    const at = Number(message.messageTimestamp || 0) * 1000 || Date.now();
    if (Date.now() - at > DAY) return;
    seen = [{ id: message.key.id, key: message.key, content, type, at, who: who || bare(ids[0]), name: message.pushName || "" }, ...seen.filter(s => s.id !== message.key.id)].slice(0, 200);
}

const fresh = () => (seen = seen.filter(s => Date.now() - s.at < DAY));
const label = s => s.name || (s.who?.endsWith("@s.whatsapp.net") ? "+" + s.who.split("@")[0] : "Someone");
const kind = s => ({ imageMessage: "photo", videoMessage: "video", audioMessage: "voice note" })[s.type] || "text";
const ago = at => { const m = Math.round((Date.now() - at) / 60000); return m < 60 ? `${m}m ago` : `${Math.round(m / 60)}h ago`; };
// The status a number in the last ".statuses" list stands for.
const numbered = value => /^\d{1,3}$/.test(value) ? fresh().find(s => s.id === listed[Number(value) - 1]) || null : null;

// People who may see what Voltage Lord posts: those whose numbers Voltage has come across.
let audience = null;
let saving = null;
async function remember(ids) {
    const jids = ids.map(phoneJid).filter(Boolean);
    if (!jids.length) return;
    try {
        audience ||= new Set(await store.getJson("statusaudience", []));
        const before = audience.size;
        for (const jid of jids) if (audience.size < 1500) audience.add(jid);
        if (audience.size !== before && !saving) {
            saving = setTimeout(() => { saving = null; store.setJson("statusaudience", [...audience]).catch(() => {}); }, 5000);
            saving.unref?.();
        }
    } catch (error) {
        console.error("[Voltage Status]", error.message);
    }
}

// ---------- auto react ----------
const MOODS = [
    [/\b(lol|lmao|😂|🤣|haha|funny)/i, ["😂", "🤣"]], [/\b(love|miss you|❤)/i, ["❤️", "🥰"]],
    [/\b(thank|thanks|thx)\b/i, ["🙏", "🤝"]], [/\b(congrat|won|passed|happy birthday|hbd)/i, ["🎉", "🔥"]],
    [/\b(sad|sorry|hurt|sick|died|rip)\b/i, ["🫂", "🙏"]], [/\b(morning|afternoon|evening|night)\b/i, ["👋", "🤝"]],
    [/\?\s*$/, ["👀", "🤔"]]
];
const ANY = ["👍", "🔥", "⚡", "😎", "💯", "👌"];
const reacted = new Map();

async function autoreact({ sock, message, jid, text, isGroup, send }) {
    const mode = await store.get("autoreact");
    if (mode !== "on" && !(mode === "all")) return;
    if (isGroup && mode !== "all") return;
    if (Date.now() - (reacted.get(jid) || 0) < 8000) return;
    reacted.set(jid, Date.now());
    if (reacted.size > 500) reacted.delete(reacted.keys().next().value);
    const set = MOODS.find(([pattern]) => pattern.test(text))?.[1] || ANY;
    await send(sock, jid, { react: { text: set[Math.floor(Math.random() * set.length)], key: message.key } });
}

// ---------- calls ----------
const warned = new Map();
async function onCall(sock, calls, send) {
    for (const call of calls || []) {
        if (call.status !== "offer" || call.isGroup || await store.get("anticall") !== "on") continue;
        if (await require("./answer").willAnswer(sock)) continue;
        await sock.rejectCall(call.id, call.from);
        if (Date.now() - (warned.get(call.from) || 0) < 600000) continue;
        warned.set(call.from, Date.now());
        if (warned.size > 200) warned.delete(warned.keys().next().value);
        await send(sock, call.from, { text: "📵 Voltage Lord isn't taking WhatsApp calls right now. Please send a message." });
    }
}

// ---------- pictures ----------
const UNSAFE = /\b(nude|naked|nsfw|porn|sex(ual|y)?|topless|hentai|boobs?|penis|vagina|gore|beheading)\b/i;
const made = new Map();
let busy = 0;

async function paint(prompt) {
    const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env;
    if (account && token) {
        const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
            method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
            body: JSON.stringify({ prompt: prompt.slice(0, 2000), steps: 6 }), signal: AbortSignal.timeout(90000)
        });
        if (response.ok) {
            const image = (await response.json()).result?.image;
            if (image) return Buffer.from(image, "base64");
        }
        console.error("[Voltage Image] Cloudflare returned", response.status);
    }
    // No key needed. It is an older address, so it may stop working one day.
    const response = await fetch(`https://image.pollinations.ai/prompt/${encodeURIComponent(prompt.slice(0, 500))}?width=1024&height=1024&nologo=true&safe=true&seed=${Math.floor(Math.random() * 1e9)}`,
        { signal: AbortSignal.timeout(90000) });
    if (!response.ok || !String(response.headers.get("content-type")).startsWith("image/")) {
        throw new Error("The free picture service didn't answer. Try again in a minute.");
    }
    return Buffer.from(await response.arrayBuffer());
}

async function imagine(prompt, who, owner) {
    if (!prompt) throw new Error("Use .imagine a lion wearing a crown in Lagos traffic");
    if (UNSAFE.test(prompt)) throw new Error("I don't make that kind of picture.");
    const recent = (made.get(who) || []).filter(t => Date.now() - t < 3600000);
    if (!owner && recent.length >= 5) throw new Error("That's 5 pictures this hour. Try again later.");
    if (busy >= 2) throw new Error("I'm already drawing. Give me a moment.");
    made.set(who, [...recent, Date.now()]);
    if (made.size > 500) made.delete(made.keys().next().value);
    busy++;
    try {
        return await paint(prompt);
    } finally {
        busy--;
    }
}

// ---------- commands ----------
const PRIVACY = { everyone: "all", all: "all", contacts: "contacts", nobody: "none", none: "none" };
const inviteCode = (text, host) => new RegExp(host + "/([A-Za-z0-9_-]{8,})", "i").exec(text)?.[1] || null;

// The number typed, the person tagged, or the sender of the replied message.
function target(arg, context) {
    const tagged = context?.mentionedJid?.[0];
    if (tagged) return tagged;
    const number = digits(arg);
    if (number.length >= 8) return number + "@s.whatsapp.net";
    return context?.participant || null;
}

async function run(name, c) {
    const { sock, jid, p, owner, isGroup, arg, reply, send, toSelf, context, quoted } = c;
    if (!owner && !EVERYONE.has(name) && !(GROUP_ADMIN.has(name) && isGroup && await c.senderIsAdmin())) {
        return reply(GROUP_ADMIN.has(name) ? "That's for group admins." : "Only the owner can use that.");
    }
    if (GROUP_ADMIN.has(name)) {
        if (!isGroup) return reply("Use that in a group.");
        if (name !== "hidetag" && !await c.botIsAdmin()) return reply("Make me an admin first.");
    }
    const me = bare(sock.user?.id);
    const lower = arg.trim().toLowerCase();

    switch (name) {
        case "setpp": case "gcpp": {
            const got = await c.get();
            if (!got || !got.type.startsWith("image/")) return reply(`Reply to a photo with ${p}${name}`);
            await sock.updateProfilePicture(name === "setpp" ? me : jid, got.file);
            return reply(name === "setpp" ? "Profile photo updated ✅" : "Group photo updated ✅");
        }
        case "setbio": {
            if (!arg) return reply(`Use ${p}setbio building things ⚡`);
            await sock.updateProfileStatus(arg.slice(0, 139));
            return reply("Bio updated ✅");
        }
        case "setname": {
            if (!arg) return reply(`Use ${p}setname Voltage Lord`);
            await sock.updateProfileName(arg.slice(0, 25));
            return reply("Name updated ✅");
        }
        case "getpp": {
            const who = target(arg, context) || (isGroup ? jid : bare(jid));
            let url;
            try { url = await sock.profilePictureUrl(who, "image"); } catch {}
            if (!url) return reply("No photo there, or it's hidden from you.");
            const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
            if (!response.ok) return reply("I couldn't download that photo.");
            return send({ image: Buffer.from(await response.arrayBuffer()), caption: c.footer });
        }
        case "check": {
            const number = digits(arg);
            if (number.length < 8) return reply(`Use ${p}check 2348012345678 (with country code)`);
            const [found] = await sock.onWhatsApp(number) || [];
            return reply(found?.exists ? `✅ +${number} is on WhatsApp.\nhttps://wa.me/${number}` : `❌ +${number} isn't on WhatsApp.`);
        }
        case "lastseen": case "ppprivacy": {
            const value = PRIVACY[lower];
            if (!value) return reply(`Use ${p}${name} everyone, contacts or nobody`);
            await (name === "lastseen" ? sock.updateLastSeenPrivacy(value) : sock.updateProfilePicturePrivacy(value));
            return reply(`${name === "lastseen" ? "Last seen" : "Profile photo"} now shows to: *${lower}*`);
        }
        case "readreceipts": {
            if (!["on", "off"].includes(lower)) return reply(`Use ${p}readreceipts on or off`);
            await sock.updateReadReceiptsPrivacy(lower === "on" ? "all" : "none");
            return reply(`Blue ticks are *${lower}*.`);
        }
        case "poststatus": {
            const got = await c.get();
            const text = arg || (got ? words(got.source) : quoted);
            let content;
            if (got?.type.startsWith("image/")) content = { image: got.file, caption: text };
            else if (got?.type.startsWith("video/")) content = { video: got.file, caption: text };
            else if (got?.type.startsWith("audio/")) content = { audio: got.file, mimetype: got.type, ptt: true };
            else if (got) return reply("Status takes text, a photo, a video or audio.");
            else if (text) content = { text: text.slice(0, 700) };
            else return reply(`Use ${p}poststatus your words, or reply to a photo or video`);
            audience ||= new Set(await store.getJson("statusaudience", []));
            const list = [...new Set([...audience, me])];
            const style = content.text ? { backgroundColor: "#111111", font: 1 } : {};
            await send(content, { to: "status@broadcast", raw: true, options: { statusJidList: list, broadcast: true, ...style } });
            return reply(`📤 Posted to your status for up to ${list.length - 1} people I know.${list.length < 3 ? "\nThe list grows as people message you or post statuses. They only see it if they've saved your number." : ""}`);
        }
        case "statuses": {
            const list = fresh().slice(0, 25);
            listed = list.map(s => s.id);
            if (!list.length) return toSelf({ text: "No statuses seen since I last restarted. You can also reply to any status with .save" });
            await toSelf({ text: `👀 *Statuses*\n${list.map((s, i) => `${i + 1}. *${label(s)}* · ${kind(s)} · ${ago(s.at)}${words(s.content) ? `\n    _${words(s.content).slice(0, 60)}_` : ""}`).join("\n")}\n\n${p}save 1 · ${p}save Daniel · ${p}sticker 1` });
            return c.ownChat ? undefined : reply("Sent to your own chat.");
        }
        case "save": {
            const replied = context?.remoteJid === "status@broadcast" && c.quotedMessage;
            let items = [];
            if (replied) items = [{ content: inner(c.quotedMessage), key: c.key, name: "", who: context.participant }];
            else if (numbered(lower)) items = [numbered(lower)];
            else if (lower) items = fresh().filter(s => label(s).toLowerCase().includes(lower) || (digits(lower).length >= 7 && digits(s.who).endsWith(digits(lower).replace(/^0/, "")))).slice(0, 10);
            if (!items.length) return reply(`Reply to a status with ${p}save, or send ${p}statuses and then ${p}save 2`);
            let done = 0;
            for (const item of items) {
                const type = MEDIA.find(t => item.content?.[t]);
                const from = `Status from ${label(item)}`;
                try {
                    if (!type) await toSelf({ text: `${from}:\n${words(item.content)}` });
                    else {
                        const file = await c.download(item.key, item.content);
                        const caption = [from, words(item.content)].filter(Boolean).join("\n") + "\n\n" + c.footer;
                        await toSelf(type === "imageMessage" ? { image: file, caption } : type === "videoMessage" ? { video: file, caption }
                            : { audio: file, mimetype: item.content.audioMessage.mimetype || "audio/ogg; codecs=opus", ptt: true });
                    }
                    done++;
                } catch (error) {
                    console.error("[Voltage Status]", error.message);
                }
            }
            if (!done) return reply("I couldn't download that status. It may have expired.");
            // Saying nothing in the other person's chat.
            return c.ownChat || replied ? undefined : reply(`Saved ${done} to your own chat.`);
        }
        case "channel": {
            const [action = "", ...rest] = arg.trim().split(/\s+/);
            const value = arg.trim().slice(action.length).trim();
            if (action === "create") {
                const [title, description] = value.split("|").map(x => x.trim());
                if (!title) return reply(`Use ${p}channel create Voltage Updates | what it's about`);
                const meta = await sock.newsletterCreate(title.slice(0, 80), (description || "").slice(0, 500));
                return reply(`📣 Channel *${title}* created.${meta?.invite ? `\nhttps://whatsapp.com/channel/${meta.invite}` : ""}`);
            }
            const code = inviteCode(value, "whatsapp\\.com/channel");
            if (["follow", "unfollow", "info", "post"].includes(action) && code) {
                const meta = await sock.newsletterMetadata("invite", code);
                if (!meta?.id) return reply("I couldn't find that channel.");
                if (action === "follow") await sock.newsletterFollow(meta.id);
                if (action === "unfollow") await sock.newsletterUnfollow(meta.id);
                if (action === "post") {
                    const body = value.replace(/\S*whatsapp\.com\/channel\/\S+/i, "").trim() || quoted;
                    if (!body) return reply(`Use ${p}channel post <channel link> your words`);
                    await send({ text: body }, { to: meta.id, raw: true });
                    return reply("Posted to the channel ✅");
                }
                return reply(`📣 *${meta.name || "Channel"}*${meta.subscribers ? `\n${meta.subscribers} follower(s)` : ""}${action === "info" ? `\n${String(meta.description || "").slice(0, 500)}` : `\n${action === "follow" ? "Followed ✅" : "Unfollowed ✅"}`}`);
            }
            return reply(`📣 *CHANNELS*\n${p}channel create Name | about\n${p}channel follow <link>\n${p}channel unfollow <link>\n${p}channel info <link>\n${p}channel post <your channel link> words`);
        }
        case "anticall": {
            if (!["on", "off"].includes(lower)) return reply(`Anticall is *${await store.get("anticall") === "on" ? "on" : "off"}*. Use ${p}anticall on or off`);
            await store.set("anticall", lower);
            return reply(lower === "on" ? "📵 Anticall on. I'll reject calls and ask for a message." : "📞 Anticall off.");
        }
        case "autoreact": {
            if (!["on", "off", "all"].includes(lower)) return reply(`Autoreact is *${await store.get("autoreact") || "off"}*.\n${p}autoreact on (private chats)\n${p}autoreact all (groups too)\n${p}autoreact off`);
            await store.set("autoreact", lower);
            return reply(lower === "off" ? "Autoreact off." : `⚡ Autoreact on in ${lower === "all" ? "all chats" : "private chats"}.`);
        }
        case "requests": case "approve": {
            const waiting = await sock.groupRequestParticipantsList(jid) || [];
            if (!waiting.length) return reply("Nobody is waiting to join.");
            const show = x => "+" + (x.phone_number || x.jid).split("@")[0];
            if (name === "requests") return reply(`🚪 *Waiting to join (${waiting.length})*\n${waiting.slice(0, 40).map(show).join("\n")}\n\n${p}approve all · ${p}approve <number> · ${p}approve reject all`);
            const action = /^reject\b/.test(lower) ? "reject" : "approve";
            const who = lower.replace(/^reject\s*/, "");
            const picked = who === "all" ? waiting.slice(0, 50)
                : digits(who).length >= 7 ? waiting.filter(x => digits((x.phone_number || x.jid).split("@")[0]).endsWith(digits(who).replace(/^0/, ""))) : [];
            if (!picked.length) return reply(`Use ${p}approve all, ${p}approve <number> or ${p}approve reject all`);
            await sock.groupRequestParticipantsUpdate(jid, picked.map(x => x.jid), action);
            return reply(`${action === "approve" ? "Approved" : "Rejected"} ${picked.length} ✅`);
        }
        case "joingc": {
            const code = inviteCode(`${arg} ${quoted}`, "chat\\.whatsapp\\.com");
            if (!code) return reply(`Use ${p}joingc https://chat.whatsapp.com/...`);
            const joined = await sock.groupAcceptInvite(code);
            return reply(joined ? "Joined ✅" : "Request sent. An admin has to approve it.");
        }
        case "linkinfo": {
            const code = inviteCode(`${arg} ${quoted}`, "chat\\.whatsapp\\.com");
            if (!code) return reply(`Use ${p}linkinfo https://chat.whatsapp.com/...`);
            const g = await sock.groupGetInviteInfo(code);
            return reply(`👥 *${g.subject}*\nMembers: ${g.size ?? g.participants?.length ?? "?"}\n${g.creation ? `Created: ${new Date(g.creation * 1000).toISOString().slice(0, 10)}\n` : ""}${g.desc ? `\n${String(g.desc).slice(0, 600)}` : ""}`);
        }
        case "addmode": {
            if (!["admins", "all"].includes(lower)) return reply(`Use ${p}addmode admins or ${p}addmode all`);
            await sock.groupMemberAddMode(jid, lower === "all" ? "all_member_add" : "admin_add");
            return reply(lower === "all" ? "Everyone can add members now." : "Only admins can add members now.");
        }
        case "hidetag": {
            const text = arg || quoted;
            if (!text) return reply(`Use ${p}hidetag meeting at 8, or reply to a message`);
            const { participants } = await c.loadGroup();
            return send({ text, mentions: participants.map(x => x.id) });
        }
        case "mystyle":
            return reply(await style.command(arg));
        case "awake": {
            if (!["day", "always", "off"].includes(lower)) {
                return reply(`Stay-awake is *${await store.get("awake") || "day"}*.\n${p}awake day (6am to midnight)\n${p}awake always (nearly all your free hours)\n${p}awake off`);
            }
            await store.set("awake", lower);
            await awake.tick().catch(() => {});
            return reply(lower === "always" ? "⚠️ Awake all day and night. That's almost all 750 free hours a month, shared with your tracker, so Render may suspend both near month end."
                : lower === "day" ? "Awake from 6am to midnight." : "I'll sleep when it's quiet. Reminders may be late.");
        }
        case "tourl": {
            const [action = "", id] = arg.trim().split(/\s+/);
            if (action === "list") {
                const all = await files.list();
                return reply(all.length ? `🔗 *Your links*\n${all.slice(-15).reverse().map(f => `${f.id} · ${Math.ceil(f.size / 1024)} KB\n${sites.base()}${f.path}`).join("\n")}\n\n${p}tourl del <id> removes one.` : "No links yet.");
            }
            if (action === "del") return reply(await files.remove(id) ? "Link removed." : `No such link. See ${p}tourl list`);
            const got = await c.get() || await c.sticker();
            if (!got) return reply(`Send or reply to a photo with ${p}tourl`);
            const saved = await files.save(got.file, got.type);
            return reply(`🔗 ${sites.base()}${saved.path}\n\nAnyone with this link can open it. Remove it with ${p}tourl del ${saved.id}`);
        }
        case "device": {
            const theirs = context?.stanzaId;
            const found = deviceOf(theirs || c.key.id);
            const whose = theirs ? "That message was sent from" : "You sent this from";
            return reply(found ? `📱 ${whose} *${found}*.\n_A good guess from the message ID, not a certainty._` : "I couldn't tell which device that came from.");
        }
        case "imagine": {
            const prompt = arg || quoted;
            const file = await imagine(prompt, c.who, owner);
            return send({ image: file, caption: `🎨 ${prompt.slice(0, 200)}\n\n${c.footer}` });
        }
    }
}

module.exports = { deviceOf, NAMES, GROUP_ADMIN, run, noteStatus, numbered, remember, autoreact, onCall, imagine };
