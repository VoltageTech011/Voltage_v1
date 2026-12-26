// Group management, moderation, automatic guards and user access.
const store = require("./store");
const contacts = require("./contacts");

const bare = jid => String(jid || "").replace(/:\d+(?=@)/, "");
const idsOf = m => [m?.id, m?.lid, m?.phoneNumber].filter(Boolean).map(bare);
const overlap = (a, b) => a.some(x => b.includes(x));
const tag = id => "@" + String(id).split("@")[0];
const groupKey = jid => "group:" + jid;
const settingsOf = jid => store.getJson(groupKey(jid), {});
const save = (jid, settings) => store.setJson(groupKey(jid), settings);
const LINK = /(https?:\/\/|chat\.whatsapp\.com\/|wa\.me\/|www\.)\S+/i;
const WARN_LIMIT = 3;

async function audit(jid, entry) {
    const log = await store.getJson("audit:" + jid, []);
    log.push({ at: new Date().toISOString().slice(0, 16).replace("T", " "), entry });
    await store.setJson("audit:" + jid, log.slice(-40));
}

const access = () => store.getJson("access", { blocked: [], trusted: [] });
const isIn = (list, ids) => list.some(person => overlap(person, ids.filter(Boolean).map(bare)));

// ---------- automatic guards ----------
const recent = new Map();
const traffic = new Map(); // group -> recent message times, for automatic slow mode

// A flood from several people turns slow mode on for five minutes.
async function autoSlow(ctx, settings, now, who) {
    const { sock, jid, send, botIsAdmin } = ctx;
    if (settings.autoslow === false || settings.slowmode || settings.autoSlowUntil > now) return;
    const log = [...(traffic.get(jid) || []).filter(x => now - x.at < 30000), { at: now, who }];
    traffic.set(jid, log);
    if (traffic.size > 500) traffic.clear();
    if (log.length < 25 || new Set(log.map(x => x.who)).size < 3 || !(await botIsAdmin())) return;
    traffic.delete(jid);
    settings.autoSlowUntil = now + 300000;
    await save(jid, settings);
    await audit(jid, "Auto slow mode on (flood)");
    await send(sock, jid, { text: "🐢 *Chat's moving too fast.*\nSlow mode for 5 minutes: one message every 10s, extras get deleted.\n_Admins: .autoslow off_" });
    setTimeout(() => send(sock, jid, { text: "Slow mode's off. Carry on. ✌️" }).catch(() => {}), 300000).unref?.();
}

// Deletes messages that break a group rule. Returns true if removed.
async function guard(ctx) {
    const { sock, jid, message, content, text, senderIds, send, loadGroup, findMember, botIsAdmin } = ctx;
    const settings = await settingsOf(jid);
    const now = Date.now();
    await autoSlow(ctx, settings, now, senderIds.find(Boolean));
    const slow = settings.slowmode || (settings.autoSlowUntil > now ? 10 : 0);
    const on = slow || ["antilink", "antispam", "antiflood", "autoclean"].some(k => settings[k]);
    if (!on) return false;

    const ids = senderIds.filter(Boolean).map(bare);
    const who = jid + ":" + ids[0];
    const log = (recent.get(who) || []).filter(x => now - x.at < 600000);
    const last = log.at(-1);
    log.push({ at: now, text });
    recent.set(who, log.slice(-20));
    if (recent.size > 2000) recent.clear();

    let reason = null;
    if (settings.antilink && LINK.test(text)) reason = "links aren't allowed";
    else if (settings.antispam && text && log.filter(x => x.text === text && now - x.at < 60000).length >= 4) reason = "repeated messages";
    else if (settings.antiflood && log.filter(x => now - x.at < 10000).length > 6) reason = "flooding";
    else if (slow && last && now - last.at < slow * 1000) reason = "slow mode";
    else if (settings.autoclean === "stickers" && content.stickerMessage) reason = "stickers are off";
    else if (settings.autoclean === "media" && (content.imageMessage || content.videoMessage || content.audioMessage || content.documentMessage)) reason = "media is off";
    if (!reason) return false;

    const member = findMember((await loadGroup()).participants, ids);
    if (member?.admin || isIn((await access()).trusted, ids) || !(await botIsAdmin())) return false;
    await send(sock, jid, { delete: message.key });
    await audit(jid, `Removed a message from ${tag(ids[0])}: ${reason}`);
    return true;
}

// ---------- commands ----------
const EVERYONE = ["rules", "staff", "quoted", "privacy", "permissions"];
const OWNER = ["block", "unblock", "blacklist", "whitelist", "leave"];
const ADMIN = [
    "add", "kick", "promote", "demote", "tagall", "groupopen", "groupclose", "mute", "unmute", "lock", "unlock",
    "groupname", "groupdesc", "invite", "revoke", "setrules", "poll", "warn", "warnings", "resetwarn",
    "ban", "unban", "audit", "antilink", "linkguard", "antispam", "antiflood", "slowmode", "autoclean",
    "welcome", "autowelcome", "goodbye"
];
const NAMES = [...EVERYONE, ...OWNER, ...ADMIN];

async function run(name, ctx) {
    const { sock, jid, arg, p, isGroup, owner, content, senderIds, reply, send, loadGroup, findMember, senderIsAdmin, botIsAdmin } = ctx;
    const info = content.extendedTextMessage?.contextInfo;

    if (name === "privacy") {
        return reply("*PRIVACY*\n• Commands are handled by the owner's bot on Render.\n• AI, photo, document and voice commands send that content to an AI service (Google Gemini, Groq, Mistral, OpenRouter or a gateway, whichever is set up).\n• Scans and link checks use VirusTotal.\n• Group settings, warnings, reminders, vault notes, saved contacts, birthdays and message counts are stored in the bot's database.\n• Recent group messages are held in memory so the owner can ask for a summary.\n• Don't send passwords or private documents.");
    }
    if (name === "permissions") {
        return reply(`*PERMISSIONS*\n\n*Everyone:* ${EVERYONE.join(", ")} and general commands\n\n*Group admins:* ${ADMIN.join(", ")}\n\n*Owner:* ${OWNER.join(", ")}, private, public, vault, setprefix\n\n_In private mode only the owner and trusted users are heard._`);
    }
    if (name === "quoted") {
        if (!info?.quotedMessage) return reply("Reply to a message with .quoted");
        const kind = Object.keys(info.quotedMessage)[0].replace(/Message$/, "");
        return reply(`*QUOTED MESSAGE*\nFrom: ${tag(bare(info.participant || jid))}\nType: ${kind}\nID: ${info.stanzaId}`);
    }

    if (OWNER.includes(name)) {
        if (!owner) return reply("Only the owner can use this.");
        if (name === "leave") {
            if (!isGroup) return reply("Use this in a group.");
            await send(sock, jid, { text: arg || "Aight, I'm out. Keep it easy. ✌️" });
            return sock.groupLeave(jid);
        }
        const data = await access();
        const show = list => list.map(x => "• " + tag(x.at(-1))).join("\n") || "Nobody.";
        if (name === "blacklist") return reply(`*BLOCKED*\n${show(data.blocked)}`);
        const words = arg.split(/\s+/);
        const remove = name === "unblock" || (name === "whitelist" && words[0] === "remove");
        if (name === "whitelist" && !["add", "remove"].includes(words[0])) {
            return reply(`*TRUSTED*\n${show(data.trusted)}\n\nUse ${p}whitelist add or remove, with a number, tag or reply`);
        }
        const blocking = name !== "whitelist";
        const named = arg.replace(/@\d+/g, "").replace(/^(add|remove)\b/i, "").trim();
        let number = named.replace(/\D/g, "");
        if (number.length === 11 && number.startsWith("0")) number = "234" + number.slice(1);
        let target = info?.mentionedJid?.[0] || (number.length >= 8 ? number + "@s.whatsapp.net" : null);
        if (!target && named && !/^(him|her|them|this( (person|guy|number))?)$/i.test(words)) {
            const found = (await contacts.all()).filter(x => x.name.toLowerCase() === named.toLowerCase());
            if (found.length !== 1) return reply(`I don't have one contact called "${named}". Tag them, reply to them or use the number.`);
            target = found[0].ids.find(id => id.endsWith("@s.whatsapp.net")) || found[0].ids[0];
        }
        target ||= isGroup ? info?.participant : jid;
        if (!target) return reply("Tag, reply to, or give the number of the person.");
        const member = isGroup ? findMember((await loadGroup()).participants, [target]) : null;
        const ids = member ? idsOf(member) : [bare(target)];
        if (overlap(ids, [sock.user?.id, sock.user?.lid].map(bare))) return reply("That's me.");
        const key = name === "whitelist" ? "trusted" : "blocked";
        data[key] = data[key].filter(x => !overlap(x, ids));
        if (!remove) data[key].push(ids);
        await store.setJson("access", data);
        if (!blocking) return reply(`${tag(ids.at(-1))} ${remove ? "removed from" : "added to"} the ${key} list.`);

        // Block on WhatsApp itself, so their messages stop reaching this number.
        let done = false;
        for (const id of [...ids].sort(a => a.endsWith("@s.whatsapp.net") ? -1 : 1)) {
            try {
                await sock.updateBlockStatus(id, remove ? "unblock" : "block");
                done = true;
                break;
            } catch (error) {
                console.error("[Voltage] Block failed:", error.message);
            }
        }
        const person = "+" + ids.find(x => x.endsWith("@s.whatsapp.net"))?.split("@")[0];
        const note = done
            ? `${remove ? "✅ Unblocked" : "🚫 Blocked"} ${person === "+undefined" ? "them" : person} on WhatsApp.`
            : `WhatsApp didn't accept the ${remove ? "unblock" : "block"}, but the bot ${remove ? "will answer them again" : "now ignores them"}. Do it from the chat menu too.`;
        // In their chat, keep the confirmation private.
        if (!isGroup && ids.includes(bare(jid))) return send(sock, bare(sock.user?.id), { text: note });
        return reply(note);
    }

    if (!isGroup) return reply("Use this in a group.");
    if (name === "rules") return reply((await settingsOf(jid)).rules || "No rules set yet.");
    if (name === "staff") {
        const admins = (await loadGroup()).participants.filter(m => m.admin).map(m => m.id);
        return send(sock, jid, { text: "*GROUP STAFF*\n" + admins.map(id => "• " + tag(id)).join("\n"), mentions: admins });
    }
    if (!(await senderIsAdmin())) return reply("Only group admins can use this.");

    const settings = await settingsOf(jid);
    const toggle = async key => {
        const value = arg.toLowerCase();
        if (!["on", "off"].includes(value)) return reply(`Use ${p}${name} on or off`);
        settings[key] = value === "on";
        await save(jid, settings);
        await audit(jid, `${key} turned ${value}`);
        return reply(`${key} is now ${value}.`);
    };
    if (["antilink", "linkguard", "antispam", "antiflood", "welcome"].includes(name)) return toggle(name);

    if (name === "slowmode") {
        const seconds = arg === "off" ? 0 : Number(arg);
        if (!Number.isInteger(seconds) || seconds < 0 || seconds > 600 || arg === "") return reply(`Use ${p}slowmode 30, or off`);
        settings.slowmode = seconds;
        await save(jid, settings);
        return reply(seconds ? `Slow mode: one message every ${seconds}s.` : "Slow mode is off.");
    }
    if (name === "autoclean") {
        if (!["stickers", "media", "off"].includes(arg)) return reply(`Use ${p}autoclean stickers, media or off`);
        settings.autoclean = arg === "off" ? null : arg;
        await save(jid, settings);
        return reply(`Auto clean: ${arg}.`);
    }
    if (name === "autowelcome" || name === "goodbye") {
        const key = name === "autowelcome" ? "welcomeNote" : "goodbyeNote";
        const flag = name === "autowelcome" ? "welcome" : "goodbye";
        if (!arg) return reply(`Use ${p}${name} on, off, or your own note. {user} and {group} are filled in.`);
        const value = arg.toLowerCase();
        settings[flag] = value !== "off";
        if (!["on", "off"].includes(value)) settings[key] = arg.slice(0, 500);
        await save(jid, settings);
        return reply(`${flag} message is ${settings[flag] ? "on" : "off"}.`);
    }
    if (name === "setrules") {
        if (!arg) return reply(`Use ${p}setrules followed by the rules`);
        settings.rules = arg.slice(0, 2000);
        await save(jid, settings);
        return reply("Rules saved.");
    }
    if (name === "poll") {
        const [question, ...values] = arg.split("|").map(x => x.trim()).filter(Boolean);
        if (values.length < 2 || values.length > 12) return reply(`Use ${p}poll Question | Option 1 | Option 2`);
        return send(sock, jid, { poll: { name: question, values: [...new Set(values)], selectableCount: 1 } });
    }
    if (name === "tagall") {
        const members = (await loadGroup()).participants.map(m => m.id);
        return send(sock, jid, { text: `${arg || "Attention everyone"}\n\n${members.map(tag).join(" ")}`, mentions: members });
    }
    if (name === "audit") {
        const log = await store.getJson("audit:" + jid, []);
        return reply(log.slice(-15).map(x => `${x.at} - ${x.entry}`).join("\n") || "Nothing logged yet.");
    }

    const target = info?.mentionedJid?.[0] || info?.participant;
    const members = (await loadGroup()).participants;
    const member = target ? findMember(members, [target]) : null;
    const ids = member ? idsOf(member) : target ? [bare(target)] : [];
    const protectedTarget = () => member?.admin || overlap(ids, [sock.user?.id, sock.user?.lid].filter(Boolean).map(bare));

    if (["warn", "warnings", "resetwarn"].includes(name)) {
        if (!target) return reply("Tag or reply to the person.");
        settings.warns ||= {};
        const key = ids[0];
        const list = settings.warns[key] || [];
        if (name === "warnings") return reply(list.map((w, i) => `${i + 1}. ${w}`).join("\n") || "No warnings.");
        if (name === "resetwarn") {
            delete settings.warns[key];
            await save(jid, settings);
            return reply("Warnings cleared.");
        }
        if (protectedTarget()) return reply("I won't warn an admin.");
        list.push(arg.replace(/@\d+/g, "").trim().slice(0, 100) || "No reason given");
        settings.warns[key] = list;
        await audit(jid, `Warned ${tag(target)} (${list.length}/${WARN_LIMIT})`);
        if (list.length >= WARN_LIMIT && (await botIsAdmin())) {
            await sock.groupParticipantsUpdate(jid, [target], "remove");
            delete settings.warns[key];
            await save(jid, settings);
            return reply(`${WARN_LIMIT} warnings. Removed.`);
        }
        await save(jid, settings);
        return reply(`Warning ${list.length}/${WARN_LIMIT}.`);
    }

    if (name === "unban") {
        const number = arg.replace(/\D/g, "");
        const wanted = target ? ids : number ? [number + "@s.whatsapp.net", number + "@lid"] : [];
        if (!wanted.length) return reply("Tag, reply to, or give the number.");
        const before = (settings.banned || []).length;
        settings.banned = (settings.banned || []).filter(x => !overlap(x, wanted));
        await save(jid, settings);
        return reply(before > settings.banned.length ? "Unbanned. They can be added again." : "They weren't banned.");
    }

    if (!(await botIsAdmin())) return reply("Make me a group admin first.");
    const done = async text => { await audit(jid, text); return reply("Done."); };

    if (["groupopen", "unmute", "groupclose", "mute", "lock", "unlock"].includes(name)) {
        const setting = { groupopen: "not_announcement", unmute: "not_announcement", groupclose: "announcement", mute: "announcement", lock: "locked", unlock: "unlocked" }[name];
        await sock.groupSettingUpdate(jid, setting);
        return done(`Group setting: ${name}`);
    }
    if (name === "groupname" || name === "groupdesc") {
        if (!arg) return reply(`Use ${p}${name} followed by the new text`);
        if (name === "groupname") await sock.groupUpdateSubject(jid, arg.slice(0, 100));
        else await sock.groupUpdateDescription(jid, arg.slice(0, 2000));
        return done(`Changed ${name}`);
    }
    if (name === "invite") return reply("https://chat.whatsapp.com/" + (await sock.groupInviteCode(jid)));
    if (name === "revoke") {
        await sock.groupRevokeInvite(jid);
        return done("Invite link revoked");
    }
    if (name === "add") {
        const number = arg.replace(/\D/g, "");
        if (!/^\d{8,15}$/.test(number)) return reply(`Use ${p}add 2348012345678`);
        if ((settings.banned || []).some(x => x.includes(number + "@s.whatsapp.net"))) return reply(`They're banned. Use ${p}unban first.`);
        const [added] = await sock.groupParticipantsUpdate(jid, [number + "@s.whatsapp.net"], "add");
        return reply(added?.status === "200" ? "Added." : "Couldn't add them. Their privacy settings may block it.");
    }

    if (!target) return reply("Tag or reply to the person.");
    if ((name === "ban" || name === "kick") && protectedTarget()) return reply("I won't remove an admin. Demote them first.");
    if (name === "ban") {
        settings.banned = [...(settings.banned || []).filter(x => !overlap(x, ids)), ids];
        await save(jid, settings);
    }
    const action = name === "kick" || name === "ban" ? "remove" : name;
    const [result] = await sock.groupParticipantsUpdate(jid, [target], action);
    if (result && result.status !== "200") return reply("WhatsApp refused that action.");
    return done(`${name} ${tag(target)}`);
}

// Joins and exits: ban enforcement, welcome and goodbye.
async function participants(sock, event, send) {
    if (!["add", "remove"].includes(event.action)) return;
    const settings = await settingsOf(event.id);
    const people = event.participants.map(x => (typeof x === "string" ? { id: x } : x));

    if (event.action === "add" && settings.banned?.length) {
        for (const person of [...people]) {
            if (settings.banned.some(x => overlap(x, idsOf(person)))) {
                await sock.groupParticipantsUpdate(event.id, [person.id], "remove");
                await audit(event.id, `Removed banned user ${tag(person.id)}`);
                people.splice(people.indexOf(person), 1);
            }
        }
    }
    const adding = event.action === "add";
    if (!people.length || !(adding ? settings.welcome : settings.goodbye)) return;

    const ids = people.map(x => x.id);
    const note = adding
        ? settings.welcomeNote || "Welcome {user} to {group}. Read the rules and enjoy."
        : settings.goodbyeNote || "{user} left. Anyway... ✌️";
    let group = "the group";
    if (note.includes("{group}")) group = (await sock.groupMetadata(event.id)).subject;
    await send(sock, event.id, {
        text: note.replaceAll("{user}", ids.map(tag).join(" ")).replaceAll("{group}", group),
        mentions: ids
    });
}

module.exports = { run, guard, participants, access, isIn, NAMES, OWNER, ADMIN };
