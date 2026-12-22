const dns = require("dns/promises");
const net = require("net");

// Calculator without eval: + - * / % ^ and brackets.
function calculate(input) {
    const text = String(input).replace(/\s+/g, "");
    if (!text || text.length > 200) throw new Error("Send a short sum, e.g. .calc (5+3)*2");
    const tokens = text.match(/\d+(\.\d+)?|[-+*/%^()]/g) || [];
    if (tokens.join("") !== text) throw new Error("Only numbers and + - * / % ^ ( ) work.");
    let i = 0;
    const expression = () => {
        let v = term();
        while (tokens[i] === "+" || tokens[i] === "-") {
            v = tokens[i++] === "+" ? v + term() : v - term();
        }
        return v;
    };
    const term = () => {
        let v = unary();
        while (["*", "/", "%"].includes(tokens[i])) {
            const op = tokens[i++];
            const r = unary();
            v = op === "*" ? v * r : op === "/" ? v / r : v % r;
        }
        return v;
    };
    const unary = () => {
        if (tokens[i] === "-") { i++; return -unary(); }
        const base = atom();
        if (tokens[i] === "^") { i++; return base ** unary(); }
        return base;
    };
    const atom = () => {
        const t = tokens[i++];
        if (t === "(") {
            const v = expression();
            if (tokens[i++] !== ")") throw new Error("Missing bracket.");
            return v;
        }
        if (!/^\d/.test(t || "")) throw new Error("That sum is incomplete.");
        return Number(t);
    };
    const result = expression();
    if (i !== tokens.length || !Number.isFinite(result)) throw new Error("I can't calculate that.");
    return Number(result.toPrecision(12));
}

async function getJson(url) {
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error("The service is unavailable.");
    return response.json();
}

async function weather(place) {
    const geo = await getJson(
        "https://geocoding-api.open-meteo.com/v1/search?count=1&name=" + encodeURIComponent(place)
    );
    const spot = geo.results?.[0];
    if (!spot) throw new Error("Place not found.");
    const data = await getJson(
        `https://api.open-meteo.com/v1/forecast?latitude=${spot.latitude}&longitude=${spot.longitude}` +
        "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation"
    );
    const c = data.current;
    return `*${spot.name}, ${spot.country}*\nTemperature: ${c.temperature_2m}°C\n` +
        `Humidity: ${c.relative_humidity_2m}%\nWind: ${c.wind_speed_10m} km/h\nRain: ${c.precipitation} mm`;
}

// Block links that point back into the server or a private network.
function isPrivate(ip) {
    if (net.isIPv4(ip)) {
        const [a, b] = ip.split(".").map(Number);
        return a === 0 || a === 10 || a === 127 || a >= 224 ||
            (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
            (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
    }
    // Only ordinary global IPv6 addresses are allowed.
    return !/^[23]/.test(ip) || ip.startsWith("2002:");
}

async function readPage(link) {
    let url = new URL(/^https?:\/\//i.test(link) ? link : "https://" + link);
    for (let hop = 0; hop < 4; hop++) {
        if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only web links work.");
        const host = url.hostname.replace(/^\[|\]$/g, "");
        const addresses = await dns.lookup(host, { all: true });
        if (addresses.some(a => isPrivate(a.address))) throw new Error("That link is not allowed.");
        const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(15000) });
        const location = response.headers.get("location");
        if (response.status >= 300 && response.status < 400 && location) {
            url = new URL(location, url);
            continue;
        }
        if (!response.ok) throw new Error(`The page returned ${response.status}.`);
        if (!/text\//.test(response.headers.get("content-type") || "")) throw new Error("That isn't a text page.");
        const chunks = [];
        let size = 0;
        for await (const chunk of response.body) {
            chunks.push(chunk);
            size += chunk.length;
            if (size > 500000) break;
        }
        return Buffer.concat(chunks).toString("utf8")
            .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
            .replace(/<[^>]+>/g, " ")
            .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
            .replace(/\s+/g, " ").trim();
    }
    throw new Error("Too many redirects.");
}

module.exports = { calculate, weather, readPage, isPrivate };
