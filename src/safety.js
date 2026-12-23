// Link checking and file scanning.
const crypto = require("crypto");
const dns = require("dns/promises");
const { isPrivate } = require("./tools");

const BRANDS = {
    whatsapp: ["whatsapp.com", "whatsapp.net", "wa.me"], facebook: ["facebook.com", "fb.com"],
    instagram: ["instagram.com"], tiktok: ["tiktok.com"], paypal: ["paypal.com"],
    google: ["google.com", "google.com.ng"], apple: ["apple.com"], binance: ["binance.com"],
    opay: ["opayweb.com", "opaycheckout.com"], palmpay: ["palmpay.com"], moniepoint: ["moniepoint.com"],
    gtbank: ["gtbank.com"], kuda: ["kuda.com"], airtel: ["airtel.com", "airtel.com.ng"], mtn: ["mtn.com", "mtn.ng"]
};
const SHORT = ["bit.ly", "tinyurl.com", "t.co", "is.gd", "cutt.ly", "rb.gy", "shorturl.at"];

const timeout = () => AbortSignal.timeout(12000);

function rootDomain(host) {
    const parts = host.split(".");
    const size = parts.length > 2 && ["com", "co", "org", "net", "gov", "edu"].includes(parts.at(-2)) ? 3 : 2;
    return parts.slice(-size).join(".");
}

function parseLink(link) {
    const clean = String(link).trim().replace(/[)\].,!?]+$/, "");
    return new URL(/^https?:\/\//i.test(clean) ? clean : "https://" + clean);
}

// Warning signs that can be read from the address alone.
function inspect(url) {
    const signs = [];
    const host = url.hostname.toLowerCase();
    const root = rootDomain(host);
    const add = (points, text) => signs.push({ points, text });
    if (/^[\d.]+$/.test(host) || host.startsWith("[")) add(3, "Uses a raw IP address instead of a name");
    if (host.includes("xn--")) add(3, "Uses look-alike foreign characters");
    if (url.username) add(3, "Hides the real site behind an @ sign");
    if (url.protocol === "http:") add(1, "Not encrypted (http)");
    if (host.split(".").length > 4) add(1, "Unusually many subdomains");
    if (SHORT.includes(root)) add(1, "Shortened link hides the destination");
    if (/\.(xyz|top|click|tk|gq|ml|cf|zip|mov|icu)$/.test(host)) add(1, "Domain ending often used by scammers");
    const plain = host.replace(/0/g, "o").replace(/1/g, "l").replace(/-/g, "");
    for (const [brand, official] of Object.entries(BRANDS)) {
        const hit = brand.length <= 4 ? host.split(/[.-]/).includes(brand) : plain.includes(brand);
        if (hit && !official.includes(root)) {
            add(4, `Mentions "${brand}" but isn't its official site`);
            break;
        }
    }
    if (/(login|verify|bonus|claim|giveaway|airdrop|reward|free)/i.test(url.host + url.pathname)) {
        add(1, "Uses bait words like login, claim or free");
    }
    return signs;
}

// Follow redirects without ever visiting a private network address.
async function follow(url) {
    for (let hop = 0; hop < 5; hop++) {
        if (!["http:", "https:"].includes(url.protocol)) return { url, note: "Redirects to a non-web address" };
        try {
            const addresses = await dns.lookup(url.hostname.replace(/^\[|\]$/g, ""), { all: true });
            if (addresses.some(a => isPrivate(a.address))) return { url, note: "Points to a private network" };
            const response = await fetch(url, { redirect: "manual", signal: timeout() });
            await response.body?.cancel();
            const next = response.headers.get("location");
            if (response.status < 300 || response.status >= 400 || !next) return { url };
            url = new URL(next, url);
        } catch {
            return { url, note: "The site didn't respond" };
        }
    }
    return { url, note: "Redirects too many times" };
}

async function domainAge(host) {
    try {
        const response = await fetch("https://rdap.org/domain/" + encodeURIComponent(rootDomain(host)), { signal: timeout() });
        if (!response.ok) return null;
        const data = await response.json();
        const made = data.events?.find(e => e.eventAction === "registration")?.eventDate;
        return made ? Math.floor((Date.now() - Date.parse(made)) / 86400000) : null;
    } catch {
        return null;
    }
}

async function virusTotal(path, options = {}) {
    const response = await fetch("https://www.virustotal.com/api/v3/" + path, {
        ...options,
        headers: { "x-apikey": process.env.VIRUSTOTAL_API_KEY, ...options.headers },
        signal: AbortSignal.timeout(60000)
    });
    if (response.status === 404) return null;
    if (response.status === 429) throw new Error("Scan limit reached. Try again in a minute.");
    if (!response.ok) throw new Error(`VirusTotal returned ${response.status}.`);
    return (await response.json()).data;
}

async function blacklisted(url) {
    if (!process.env.SAFE_BROWSING_API_KEY) return null;
    try {
        const response = await fetch("https://safebrowsing.googleapis.com/v4/threatMatches:find?key=" + process.env.SAFE_BROWSING_API_KEY, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                client: { clientId: "voltage", clientVersion: "1.0" },
                threatInfo: {
                    threatTypes: ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE"],
                    platformTypes: ["ANY_PLATFORM"], threatEntryTypes: ["URL"],
                    threatEntries: [{ url: url.href }]
                }
            }),
            signal: timeout()
        });
        return response.ok ? Boolean((await response.json()).matches?.length) : null;
    } catch {
        return null;
    }
}

// quick = group auto-check, which saves the VirusTotal quota.
async function analyseLink(link, quick) {
    const first = parseLink(link);
    const { url: last, note } = await follow(first);
    const signs = inspect(first);
    if (last.hostname !== first.hostname) {
        for (const sign of inspect(last)) if (!signs.some(s => s.text === sign.text)) signs.push(sign);
    }
    if (note) signs.push({ points: note.includes("private") ? 3 : 1, text: note });
    const age = await domainAge(last.hostname);
    if (age !== null && age < 90) signs.push({ points: 3, text: `Domain is only ${age} day(s) old` });
    if (await blacklisted(last)) signs.push({ points: 10, text: "Listed by Google Safe Browsing" });
    if (!quick && process.env.VIRUSTOTAL_API_KEY) {
        try {
            const report = await virusTotal("urls/" + Buffer.from(last.href).toString("base64url"));
            const stats = report?.attributes?.last_analysis_stats;
            const bad = stats ? stats.malicious + stats.suspicious : 0;
            if (bad) signs.push({ points: bad >= 3 ? 10 : 3, text: `${bad} security engine(s) flag it` });
        } catch (error) {
            console.error("[Voltage Safety]", error.message);
        }
    }
    const score = signs.reduce((sum, s) => sum + s.points, 0);
    return { level: score >= 4 ? "HIGH" : score >= 2 ? "MEDIUM" : "LOW", signs, final: last.hostname, age };
}

async function checkLink(link) {
    const r = await analyseLink(link);
    const icon = { HIGH: "🔴", MEDIUM: "🟠", LOW: "🟢" }[r.level];
    return `*🛡️ LINK CHECK*\n${icon} *Risk: ${r.level}*\n*Goes to:* ${r.final}` +
        (r.age === null ? "" : `\n*Domain age:* ${r.age} days`) + "\n\n" +
        (r.signs.map(s => "• " + s.text).join("\n") || "• No warning signs found") +
        "\n\n_Low risk doesn't guarantee it's safe. Never type a PIN or OTP from a link._";
}

async function scanFile(buffer, fileName, upload) {
    if (!process.env.VIRUSTOTAL_API_KEY) return "File scanning isn't set up yet.";
    const hash = crypto.createHash("sha256").update(buffer).digest("hex");
    let stats = (await virusTotal("files/" + hash))?.attributes?.last_analysis_stats;
    if (!stats) {
        if (!upload) {
            return "VirusTotal has never seen this file. That doesn't mean it's safe.\n\n" +
                "To scan it, reply to it with *.scan upload*. This shares the file with security companies, so never upload private documents.";
        }
        const form = new FormData();
        form.append("file", new Blob([buffer]), fileName);
        const sent = await virusTotal("files", { method: "POST", body: form });
        for (let i = 0; i < 6 && sent; i++) {
            await new Promise(resolve => setTimeout(resolve, 20000));
            const result = (await virusTotal("analyses/" + sent.id))?.attributes;
            if (result?.status === "completed") {
                stats = result.stats;
                break;
            }
        }
        if (!stats) return "Still scanning. Send *.scan* on the file again in a few minutes.";
    }
    const bad = stats.malicious + stats.suspicious;
    const total = bad + stats.harmless + stats.undetected;
    return `*🛡️ FILE SCAN*\n*File:* ${fileName}\n${bad ? "🔴" : "🟢"} *${bad} of ${total} engines flagged it*\n\n` +
        (bad ? "_Don't open it._" : "_Nothing detected, but no scanner catches everything._");
}

module.exports = { analyseLink, checkLink, scanFile, inspect, parseLink };
