// Making QR codes, and reading them out of photos.
const QRCode = require("qrcode-terminal/vendor/QRCode");
const LEVEL = require("qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel");

async function make(text) {
    const code = new QRCode(-1, LEVEL.M);
    // The library counts one byte per character, so hand it UTF-8 bytes.
    code.addData(Buffer.from(text, "utf8").toString("latin1"));
    code.make();
    const size = code.getModuleCount() + 8; // white border
    let squares = "";
    code.modules.forEach((row, r) => row.forEach((dark, c) => {
        if (dark) squares += `M${c + 4} ${r + 4}h1v1h-1z`;
    }));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size * 12}" height="${size * 12}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${squares}" fill="#000"/></svg>`;
    return require("sharp")(Buffer.from(svg)).png().toBuffer();
}

async function read(image) {
    const jsQR = require("jsqr");
    const sharp = require("sharp");
    for (const width of [1000, 600, 1600]) {
        const { data, info } = await sharp(image).rotate().resize(width, width, { fit: "inside", withoutEnlargement: true })
            .flatten({ background: "#ffffff" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        const found = jsQR(new Uint8ClampedArray(data), info.width, info.height);
        if (found?.data) return found.data;
    }
    return null;
}

// Logged at start-up so a broken install shows in the logs.
async function selfTest() {
    const ok = await read(await make("voltage")) === "voltage";
    console.log(`[Voltage] QR self-test ${ok ? "ok" : "failed"}.`);
}

module.exports = { make, read, selfTest };
