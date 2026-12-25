// Writes the pack name WhatsApp shows under a sticker.
function exif(pack, author) {
    const json = Buffer.from(JSON.stringify({
        "sticker-pack-id": "com.voltage.bot", "sticker-pack-name": pack, "sticker-pack-publisher": author, emojis: ["⚡"]
    }));
    const head = Buffer.from([0x49, 0x49, 0x2A, 0, 8, 0, 0, 0, 1, 0, 0x41, 0x57, 7, 0, 0, 0, 0, 0, 0x16, 0, 0, 0]);
    head.writeUInt32LE(json.length, 14);
    return Buffer.concat([head, json]);
}

function chunk(type, data) {
    const size = Buffer.alloc(4);
    size.writeUInt32LE(data.length);
    return Buffer.concat([Buffer.from(type), size, data, Buffer.alloc(data.length % 2)]);
}

function brand(webp, pack = "Voltage", author = "Thereal_VoltageLord") {
    if (webp.toString("ascii", 0, 4) !== "RIFF" || webp.toString("ascii", 8, 12) !== "WEBP") return webp;
    const chunks = [];
    for (let at = 12; at + 8 <= webp.length;) {
        const type = webp.toString("ascii", at, at + 4);
        const size = webp.readUInt32LE(at + 4);
        chunks.push([type, webp.subarray(at + 8, at + 8 + size)]);
        at += 8 + size + (size % 2);
    }
    const kept = chunks.filter(([type]) => type !== "EXIF");
    let header = kept.find(([type]) => type === "VP8X");
    if (!header) {
        const data = Buffer.alloc(10);
        data[0] = kept.some(([type]) => type === "VP8L" || type === "ALPH") ? 0x10 : 0;
        data.writeUIntLE(511, 4, 3); // stickers are 512x512
        data.writeUIntLE(511, 7, 3);
        header = ["VP8X", data];
        kept.unshift(header);
    } else {
        header[1] = Buffer.from(header[1]);
    }
    header[1][0] |= 0x08; // has EXIF
    const body = Buffer.concat([Buffer.from("WEBP"), ...kept.map(([t, d]) => chunk(t, d)), chunk("EXIF", exif(pack, author))]);
    const size = Buffer.alloc(4);
    size.writeUInt32LE(body.length);
    return Buffer.concat([Buffer.from("RIFF"), size, body]);
}

// White bold words on a dark square.
async function fromText(text) {
    const sharp = require("sharp");
    const safe = text.slice(0, 200).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const words = await sharp({ text: {
        text: `<span foreground="white">${safe}</span>`, font: "DejaVu Sans Bold",
        fontfile: require("path").join(__dirname, "../fonts/DejaVuSans-Bold.ttf"),
        width: 440, height: 440, align: "centre", rgba: true, wrap: "word"
    } }).png().toBuffer();
    const webp = await sharp({ create: { width: 512, height: 512, channels: 4, background: "#111111" } })
        .composite([{ input: words }]).webp().toBuffer();
    return brand(webp);
}

module.exports = { brand, fromText };
