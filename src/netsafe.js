// Web requests for addresses people type: never into the server or a private network.
const dns = require("dns/promises");
const { isPrivate } = require("./tools");

async function visit(link, { method = "GET", limit = 200000 } = {}) {
    let url = new URL(/^https?:\/\//i.test(link) ? link : "https://" + link);
    const hops = [];
    const started = Date.now();
    for (let hop = 0; hop < 6; hop++) {
        if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only web links work.");
        const addresses = await dns.lookup(url.hostname.replace(/^\[|\]$/g, ""), { all: true }).catch(() => {
            throw new Error("I can't find that site.");
        });
        if (addresses.some(a => isPrivate(a.address))) throw new Error("That address is not allowed.");
        const response = await fetch(url, { method, redirect: "manual", signal: AbortSignal.timeout(15000), headers: { "User-Agent": "VoltageBot/1.0" } });
        hops.push({ url: url.href, status: response.status });
        const next = response.headers.get("location");
        if (response.status >= 300 && response.status < 400 && next) {
            await response.body?.cancel();
            url = new URL(next, url);
            continue;
        }
        const chunks = [];
        let size = 0;
        for await (const chunk of response.body || []) {
            chunks.push(chunk);
            size += chunk.length;
            if (size >= limit) break;
        }
        return { url, hops, status: response.status, headers: response.headers, ms: Date.now() - started, body: Buffer.concat(chunks).toString("utf8").slice(0, limit) };
    }
    throw new Error("Too many redirects.");
}

module.exports = { visit };
