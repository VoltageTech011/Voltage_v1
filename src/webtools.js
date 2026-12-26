// Website-style tools, used from the chat.
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const store = require("./store");
const sites = require("./sites");
const { readPage } = require("./tools");

const NAMES = ["pdf", "merge", "split", "compress", "qr", "fx", "wa", "cv", "short", "links", "page", "pages",
    "delpage", "monitor", "form", "forms", "fill", "results"];
const OWNER = new Set(["short", "links", "page", "pages", "delpage", "monitor", "form", "forms", "results"]);
const { update, base, webLink } = sites;

const newId = () => crypto.randomBytes(4).toString("hex").slice(0, 6);
const document = (buffer, fileName, mimetype = "application/pdf") => ({ document: buffer, fileName, mimetype });
const FOOT = "Powered by Thereal_VoltageLord";

/* ---------- multi-step chats: photo scanning, merging, CVs and forms ---------- */
const sessions = new Map(); // chat|person -> what we're collecting
const WAIT = 15 * 60000;
const session = key => {
    const s = sessions.get(key);
    if (s && s.until < Date.now()) { sessions.delete(key); return null; }
    return s || null;
};
function begin(key, data) {
    for (const k of sessions.keys()) session(k);
    if (sessions.size >= 40) throw new Error("I'm busy with other people right now. Try again shortly.");
    sessions.set(key, { ...data, until: Date.now() + WAIT });
}

const CV = [["name", "Your full name?"], ["title", "Job title or what you do?"], ["phone", "Phone number?"], ["email", "Email address?"],
    ["location", "City and country?"], ["summary", "Two or three sentences about you?"],
    ["experience", "Work experience? Separate jobs with ; (role, place, years)"], ["education", "Education? Separate with ;"],
    ["skills", "Your skills, separated by commas?"]];

async function collectFiles(s, items, size) {
    if (s.files.length >= (s.kind === "pdf" ? 30 : 10) || s.size + size > 40 * 1024 * 1024) {
        throw new Error("That's the most I can take in one go. Send done.");
    }
    s.files.push(items);
    s.size += size;
}

// A plain message while a session is open. Returns true when it was used.
async function incoming({ key, text, content, get, reply, send, alert, name }) {
    const s = session(key);
    if (!s) return false;
    const word = text.trim().toLowerCase();
    if (/^voltage\b/.test(word)) return false;
    if (word === "cancel") {
        sessions.delete(key);
        await reply("Cancelled.");
        return true;
    }
    s.until = Date.now() + WAIT;

    if (s.kind === "pdf" || s.kind === "merge") {
        if (word === "done") {
            sessions.delete(key);
            const pdfs = require("./pdfs");
            if (s.files.length < (s.kind === "merge" ? 2 : 1)) { await reply("Not enough files were sent, so I've closed it."); return true; }
            const out = s.kind === "pdf" ? await pdfs.fromImages(s.files) : await pdfs.merge(s.files);
            await send(document(out, s.kind === "pdf" ? "scan.pdf" : "merged.pdf"));
            return true;
        }
        const item = s.kind === "pdf" ? content.imageMessage : content.documentMessage;
        if (!item) return false;
        if (s.kind === "merge" && item.mimetype !== "application/pdf") return false;
        const got = await get();
        await collectFiles(s, got.file, got.file.length);
        if (s.files.length === 1 || s.files.length % 5 === 0) await reply(`Got ${s.files.length}. Send more, or *done*.`);
        return true;
    }

    if (!text) return false;
    if (s.kind === "cv") {
        const [field] = CV[s.step];
        if (word !== "skip") s.answers[field] = text.slice(0, 1200);
        if (field === "name" && !s.answers.name) { await reply("A CV needs a name. What is it?"); return true; }
        if (++s.step < CV.length) { await reply(`${CV[s.step][1]}`); return true; }
        sessions.delete(key);
        const out = await require("./pdfs").cv(s.answers);
        await send(document(out, `CV ${s.answers.name.replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 40) || "file"}.pdf`));
        return true;
    }

    s.answers.push(text.slice(0, 1000));
    if (s.answers.length < s.questions.length) {
        await reply(`${s.answers.length + 1}/${s.questions.length}: ${s.questions[s.answers.length]}`);
        return true;
    }
    sessions.delete(key);
    const saved = await update("forms", {}, forms => {
        const form = forms[s.form];
        if (!form) return null;
        if (form.entries.length >= 500) return null;
        form.entries.push({ who: s.who, name: name || "", at: new Date().toISOString(), answers: s.answers });
        return form;
    });
    await reply(saved ? "✅ Submitted. Thank you!" : "Sorry, that form is closed.");
    if (saved && (saved.entries.length <= 5 || saved.entries.length % 10 === 0)) {
        await alert(`📝 *${saved.title}* has ${saved.entries.length} response(s). .results ${s.form}`);
    }
    return true;
}

/* ---------- helpers ---------- */
const exec = async args => require("./media").ffmpeg(args, 240000);

async function compress(got) {
    if (got.type.startsWith("image/")) {
        const out = await require("sharp")(got.file).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
            .flatten({ background: "#ffffff" }).jpeg({ quality: 70, mozjpeg: true }).toBuffer();
        return { out, content: { image: out, caption: "" } };
    }
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "voltage-"));
    try {
        const input = path.join(dir, "in"), output = path.join(dir, "out.mp4");
        await fs.writeFile(input, got.file);
        try {
            await exec(["-i", input, "-t", "180", "-vf", "scale=w='min(640,iw)':h=-2", "-c:v", "libx264", "-preset", "veryfast",
                "-crf", "30", "-pix_fmt", "yuv420p", "-threads", "1", "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", output]);
        } catch {
            throw new Error("I couldn't shrink that video. Try a shorter one.");
        }
        const out = await fs.readFile(output);
        return { out, content: { video: out, caption: "" } };
    } finally {
        await fs.rm(dir, { recursive: true, force: true });
    }
}
const mb = n => n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.ceil(n / 1024) + " KB";

const CRYPTO = { btc: "bitcoin", eth: "ethereum", usdt: "tether", usdc: "usd-coin", bnb: "binancecoin", sol: "solana", xrp: "ripple", ton: "the-open-network", doge: "dogecoin", ada: "cardano", trx: "tron", ltc: "litecoin" };
const CURRENCY = { naira: "ngn", dollar: "usd", dollars: "usd", pound: "gbp", pounds: "gbp", euro: "eur", euros: "eur", cedi: "ghs", cedis: "ghs", bitcoin: "btc", ethereum: "eth" };
const getJson = async url => {
    const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error("The rate service is busy. Try again in a minute.");
    return response.json();
};

async function rates(query) {
    const match = /^\s*([\d,.]+)?\s*([a-z]{3,8})(?:\s+(?:to\s+|in\s+)?([a-z]{3,8}))?\s*$/i.exec(query);
    if (!match) return null;
    const amount = Number((match[1] || "1").replace(/,/g, ""));
    const code = c => CURRENCY[c.toLowerCase()] || c.toLowerCase();
    const from = code(match[2]), to = code(match[3] || (from === "ngn" ? "usd" : "ngn"));
    if (!Number.isFinite(amount)) return null;
    const coins = [from, to].filter(c => CRYPTO[c]);
    const [fiat, prices] = await Promise.all([
        getJson("https://open.er-api.com/v6/latest/USD"),
        coins.length ? getJson(`https://api.coingecko.com/api/v3/simple/price?ids=${coins.map(c => CRYPTO[c]).join(",")}&vs_currencies=usd`) : {}
    ]);
    const inUsd = c => CRYPTO[c] ? prices[CRYPTO[c]]?.usd : fiat.rates?.[c.toUpperCase()] ? 1 / fiat.rates[c.toUpperCase()] : null;
    if (!inUsd(from) || !inUsd(to)) return `I don't have a rate for ${from.toUpperCase()} or ${to.toUpperCase()}.`;
    const value = amount * inUsd(from) / inUsd(to);
    const show = n => n.toLocaleString("en-US", { maximumFractionDigits: n < 1 ? 8 : 2 });
    return `💱 *${show(amount)} ${from.toUpperCase()}* = *${show(value)} ${to.toUpperCase()}*\n_Market rate; banks and street rates differ._`;
}

async function makePage(description) {
    const parts = description.split("|").map(s => s.trim()).filter(Boolean);
    if (parts.length > 1) {
        const links = [], text = [];
        for (const part of parts.slice(1)) {
            const url = !/\s/.test(part.split(/\s+/).at(-1)) && /\.[a-z]{2,}/i.test(part.split(/\s+/).at(-1)) ? webLink(part.split(/\s+/).at(-1)) : null;
            if (url) links.push({ label: part.split(/\s+/).slice(0, -1).join(" ") || new URL(url).hostname, url });
            else text.push(part);
        }
        return { title: parts[0].slice(0, 80), text: text.join("\n").slice(0, 2000), links: links.slice(0, 15) };
    }
    const answer = await require("./brains").ask("task", () =>
        'Write the words for a one-page website. Reply with JSON only: {"title":"","subtitle":"","text":""}. Use only facts given; never invent prices, dates, names or contacts. No login, password or payment requests.',
        description.slice(0, 1500));
    let data = null;
    try { data = JSON.parse(/\{[\s\S]*\}/.exec(answer)[0]); } catch {}
    if (!data?.title) return null;
    const links = (description.match(/https?:\/\/\S+/g) || []).map(webLink).filter(Boolean).slice(0, 15)
        .map(url => ({ label: new URL(url).hostname, url }));
    return { title: String(data.title).slice(0, 80), subtitle: String(data.subtitle || "").slice(0, 140), text: String(data.text || "").slice(0, 2000), links };
}

/* ---------- page monitor ---------- */
const fingerprint = text => crypto.createHash("sha1").update(text).digest("hex");

async function checkMonitors(notify) {
    const list = await store.getJson("monitors", []);
    const due = list.filter(m => Date.now() - (m.checked || 0) >= 30 * 60000).slice(0, 3);
    for (const item of due) {
        let text = null;
        try { text = await readPage(item.url); } catch (error) { console.error("[Voltage Monitor]", error.message); }
        const news = await update("monitors", [], saved => {
            const m = saved.find(x => x.id === item.id);
            if (!m) return null;
            m.checked = Date.now();
            if (text === null) return ++m.failed === 6 ? `⚠️ I can't open ${m.url} any more. Still trying.` : null;
            m.failed = 0;
            if (m.word) {
                const there = text.toLowerCase().includes(m.word);
                const appeared = there && !m.there;
                m.there = there;
                return appeared ? `🔔 *"${m.word}"* is now on ${m.url}` : null;
            }
            const mark = fingerprint(text);
            const changed = m.mark && m.mark !== mark;
            m.mark = mark;
            return changed ? `🔔 The page changed: ${m.url}` : null;
        });
        if (news) await notify(news);
    }
}

const cell = value => {
    let s = String(value ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // never let a reply run as a spreadsheet formula
    return `"${s.replace(/"/g, '""')}"`;
};

/* ---------- commands ---------- */
async function run(name, { key, p, owner, isGroup, arg, reply, send, get, quoted, sender }) {
    if (OWNER.has(name) && !owner) return reply("Only the owner can use this.");

    if (name === "pdf" || name === "merge") {
        const pdfs = require("./pdfs");
        const type = name === "pdf" ? /^image\// : /^application\/pdf$/;
        const got = await get();
        if (name === "pdf" && got && type.test(got.type)) return send(document(await pdfs.fromImages([got.file]), "scan.pdf"));
        begin(key, { kind: name, files: [], size: 0 });
        if (got && type.test(got.type)) await collectFiles(session(key), got.file, got.file.length);
        return reply(`Send the ${name === "pdf" ? "photos" : "PDF files"} one after another, then send *done*. Send *cancel* to stop.`);
    }
    if (name === "split") {
        const got = await get();
        if (!got || got.type !== "application/pdf" || !arg) return reply(`Reply to a PDF with ${p}split 1-3,5`);
        return send(document(await require("./pdfs").split(got.file, arg), "pages.pdf"));
    }
    if (name === "compress") {
        const got = await get();
        if (!got || !/^(image|video)\//.test(got.type)) return reply(`Send or reply to a photo or video with ${p}compress`);
        const made = await compress(got);
        if (made.out.length >= got.file.length) return reply("It's already as small as I can make it.");
        return send({ ...made.content, caption: `${mb(got.file.length)} ➜ ${mb(made.out.length)}\n\n${FOOT}` });
    }
    if (name === "qr") {
        const qr = require("./qr");
        const words = arg || quoted;
        const got = !arg ? await get() : null;
        if (got && got.type.startsWith("image/")) {
            const found = await qr.read(got.file);
            return reply(found ? `📷 *QR says:*\n${found.slice(0, 1500)}\n\n_Check links before opening them._` : "I couldn't find a readable QR code there.");
        }
        if (!words) return reply(`Use ${p}qr text or link, or reply to a QR photo with ${p}qr`);
        if (Buffer.byteLength(words) > 800) return reply("That's too long for a QR code.");
        return send({ image: await qr.make(words), caption: FOOT });
    }
    if (name === "fx") return reply(await rates(arg) || `Use ${p}fx 100 usd ngn, or ${p}fx btc`);
    if (name === "wa") {
        const match = /^\+?([\d\s()-]{7,20})(.*)$/s.exec(arg);
        if (!match) return reply(`Use ${p}wa 2348012345678 Hello there`);
        let number = match[1].replace(/\D/g, "");
        if (/^0\d{10}$/.test(number)) number = "234" + number.slice(1);
        const link = `https://wa.me/${number}${match[2].trim() ? "?text=" + encodeURIComponent(match[2].trim().slice(0, 300)) : ""}`;
        return send({ image: await require("./qr").make(link), caption: `${link}\n\n${FOOT}` });
    }
    if (name === "cv") {
        if (isGroup) return reply("Message me privately to build a CV, so your details stay out of the group.");
        begin(key, { kind: "cv", step: 0, answers: {} });
        return reply(`Let's build your CV. Send *skip* to leave something out or *cancel* to stop.\n\n${CV[0][1]}`);
    }

    if (name === "short") {
        const url = webLink(arg.split(/\s+/)[0] || "");
        if (!url) return reply(`Use ${p}short https://example.com/long-link`);
        const id = await update("shortlinks", {}, links => {
            if (Object.keys(links).length >= 500) throw new Error("Your short link list is full.");
            const fresh = newId();
            links[fresh] = { url: url.slice(0, 2000), clicks: 0, at: Date.now() };
            return fresh;
        });
        return reply(`🔗 ${base()}/s/${id}`);
    }
    if (name === "links") {
        const list = Object.entries(await store.getJson("shortlinks", {})).slice(-15);
        return reply(list.map(([id, l]) => `• /s/${id}: ${l.clicks} click(s)\n  ${l.url.slice(0, 80)}`).join("\n") || "No short links yet.");
    }
    if (name === "page") {
        if (!arg) return reply(`Use ${p}page My Links | About me | TikTok tiktok.com/@name\nor just describe the page you want.`);
        const page = await makePage(arg);
        if (!page) return reply(`I couldn't write it just now. Try the manual way: ${p}page Title | text | Label link.com`);
        const id = await update("pages", {}, pages => {
            if (Object.keys(pages).length >= 100) throw new Error(`Too many pages. Remove one with ${p}delpage`);
            const fresh = newId();
            pages[fresh] = page;
            return fresh;
        });
        return reply(`🌐 *${page.title}* is live:\n${base()}/p/${id}\n\nRemove it with ${p}delpage ${id}`);
    }
    if (name === "pages") {
        const list = Object.entries(await store.getJson("pages", {}));
        return reply(list.map(([id, page]) => `• ${page.title}: ${base()}/p/${id}`).join("\n") || "No pages yet.");
    }
    if (name === "delpage") {
        const found = await update("pages", {}, pages => Object.hasOwn(pages, arg) && delete pages[arg]);
        return reply(found ? "Page removed." : `No page with that code. See ${p}pages`);
    }
    if (name === "monitor") {
        const [first = "", ...words] = arg.split(/\s+/);
        const list = await store.getJson("monitors", []);
        if (!first || first === "list") {
            return reply(list.map((m, i) => `${i + 1}. ${m.url}${m.word ? ` (word: ${m.word})` : ""}`).join("\n") ||
                `Nothing watched. ${p}monitor example.com/results\nAdd a word to be told only when it appears: ${p}monitor site.com admission`);
        }
        if (first === "stop") {
            const at = Number(words[0]) - 1;
            const gone = await update("monitors", [], saved => saved.splice(at >= 0 ? at : saved.length, 1)[0]);
            return reply(gone ? `Stopped watching ${gone.url}` : `Use ${p}monitor stop 1`);
        }
        const url = webLink(first);
        if (!url) return reply("That isn't a web address.");
        if (list.length >= 10) return reply(`I can watch 10 pages. Stop one with ${p}monitor stop 1`);
        const word = words.join(" ").toLowerCase().slice(0, 60);
        const text = await readPage(url);
        await update("monitors", [], saved => {
            saved.push({ id: newId(), url, word, there: word ? text.toLowerCase().includes(word) : false, mark: fingerprint(text), checked: Date.now(), failed: 0 });
        });
        return reply(`👀 Watching ${url} every 30 minutes.${word && text.toLowerCase().includes(word) ? `\nNote: "${word}" is already on it.` : ""}`);
    }
    if (name === "form") {
        const [title, ...questions] = arg.split("|").map(s => s.trim().slice(0, 200)).filter(Boolean);
        if (!questions.length) return reply(`Use ${p}form Party RSVP | Your name? | Are you coming? | How many people?`);
        if (questions.length > 15) return reply("Keep it to 15 questions.");
        const id = await update("forms", {}, forms => {
            if (Object.keys(forms).length >= 30) throw new Error(`Too many forms. Remove one with ${p}forms delete code`);
            const fresh = newId();
            forms[fresh] = { title, questions, entries: [] };
            return fresh;
        });
        return reply(`📝 *${title}* is ready.\nPeople message me this to answer it:\n*${p}fill ${id}*\n\nResponses: ${p}results ${id}`);
    }
    if (name === "forms") {
        const [action, id] = arg.split(/\s+/);
        if (action === "delete") {
            const found = await update("forms", {}, forms => Object.hasOwn(forms, id) && delete forms[id]);
            return reply(found ? "Form and its responses deleted." : "No form with that code.");
        }
        const list = Object.entries(await store.getJson("forms", {}));
        return reply(list.map(([code, f]) => `• ${code}: ${f.title} (${f.entries.length})`).join("\n") || "No forms yet.");
    }
    const forms = await store.getJson("forms", {});
    const code = arg.trim().toLowerCase();
    const form = Object.hasOwn(forms, code) ? forms[code] : null;
    if (name === "fill") {
        if (isGroup) return reply(`Message me privately with ${p}fill ${code || "code"}`);
        if (!form) return reply("No form with that code.");
        begin(key, { kind: "form", form: code, questions: form.questions, answers: [], who: String(sender).split("@")[0] });
        return reply(`📝 *${form.title}*\nSend *cancel* to stop.\n\n1/${form.questions.length}: ${form.questions[0]}`);
    }
    if (name === "results") {
        if (!form) return reply(`Use ${p}results code. See ${p}forms`);
        if (!form.entries.length) return reply("No responses yet.");
        const rows = [["Time", "Name", "Number", ...form.questions], ...form.entries.map(e => [e.at, e.name, e.who, ...e.answers])];
        const csv = "\ufeff" + rows.map(r => r.map(cell).join(",")).join("\r\n");
        // Responses are private, so the file only goes to your own chat.
        return send(document(Buffer.from(csv), `form ${code} results.csv`, "text/csv"), true);
    }
}

module.exports = { NAMES, run, incoming, session, checkMonitors, rates, sessions };
