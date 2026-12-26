// Making and editing PDFs.
const { PDFDocument, StandardFonts, rgb } = require("pdf-lib");

async function fromImages(images) {
    const sharp = require("sharp");
    const doc = await PDFDocument.create();
    for (const image of images) {
        const jpeg = await sharp(image).rotate().resize(1800, 1800, { fit: "inside", withoutEnlargement: true })
            .flatten({ background: "#ffffff" }).jpeg({ quality: 82 }).toBuffer();
        const picture = await doc.embedJpg(jpeg);
        // A4, turned to match the photo.
        const size = picture.width > picture.height ? [841.89, 595.28] : [595.28, 841.89];
        const page = doc.addPage(size);
        const scale = Math.min((size[0] - 24) / picture.width, (size[1] - 24) / picture.height);
        const width = picture.width * scale, height = picture.height * scale;
        page.drawImage(picture, { x: (size[0] - width) / 2, y: (size[1] - height) / 2, width, height });
    }
    return Buffer.from(await doc.save());
}

const open = async file => {
    try {
        return await PDFDocument.load(file);
    } catch {
        throw new Error("I couldn't open that PDF. It may be damaged or password protected.");
    }
};

async function merge(files) {
    const out = await PDFDocument.create();
    for (const file of files) {
        const source = await open(file);
        for (const page of await out.copyPages(source, source.getPageIndices())) out.addPage(page);
    }
    return Buffer.from(await out.save());
}

// "1-3,5" -> [0,1,2,4], limited to pages that exist.
function pageList(text, total) {
    const wanted = [];
    for (const part of String(text).split(",")) {
        const match = /^\s*(\d{1,4})\s*(?:-\s*(\d{1,4}))?\s*$/.exec(part);
        if (!match) return null;
        const from = Number(match[1]), to = Number(match[2] || match[1]);
        if (from < 1 || to < from || to > total) return null;
        for (let n = from; n <= to && wanted.length < 500; n++) wanted.push(n - 1);
    }
    return wanted.length ? wanted : null;
}

async function split(file, ranges) {
    const source = await open(file);
    const total = source.getPageCount();
    const wanted = pageList(ranges, total);
    if (!wanted) throw new Error(`Give page numbers from 1 to ${total}, like 1-3,5`);
    const out = await PDFDocument.create();
    for (const page of await out.copyPages(source, wanted)) out.addPage(page);
    return Buffer.from(await out.save());
}

// The built-in PDF fonts only know Western characters.
const safe = text => String(text || "").replace(/₦/g, "NGN ").replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-").replace(/•/g, "-").replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "");

async function cv(data) {
    const doc = await PDFDocument.create();
    const normal = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const accent = rgb(0.1, 0.2, 0.45), ink = rgb(0.12, 0.12, 0.12);
    let page = doc.addPage([595.28, 841.89]);
    let y = 790;
    const line = (text, font, size, color) => {
        if (y < 60) { page = doc.addPage([595.28, 841.89]); y = 790; }
        page.drawText(text, { x: 50, y, size, font, color });
        y -= size * 1.45;
    };
    const paragraph = (text, font = normal, size = 11, color = ink) => {
        for (const row of safe(text).split("\n")) {
            let current = "";
            for (let word of row.split(/\s+/).filter(Boolean)) {
                while (font.widthOfTextAtSize(word, size) > 495) word = word.slice(0, -1);
                const next = current ? `${current} ${word}` : word;
                if (font.widthOfTextAtSize(next, size) > 495) { line(current, font, size, color); current = word; }
                else current = next;
            }
            if (current) line(current, font, size, color);
        }
    };
    paragraph(data.name, bold, 24, accent);
    if (data.title) paragraph(data.title, normal, 13);
    paragraph([data.phone, data.email, data.location].filter(Boolean).join("  |  "), normal, 10);
    for (const [heading, body, bullets] of [["PROFILE", data.summary], ["EXPERIENCE", data.experience, true],
        ["EDUCATION", data.education, true], ["SKILLS", data.skills]]) {
        if (!body) continue;
        y -= 12;
        paragraph(heading, bold, 12, accent);
        page.drawLine({ start: { x: 50, y: y + 8 }, end: { x: 545, y: y + 8 }, thickness: 0.8, color: accent });
        y -= 8;
        paragraph(bullets ? body.split(/\n|;/).map(s => s.trim()).filter(Boolean).map(s => "- " + s).join("\n") : body);
    }
    return Buffer.from(await doc.save());
}

module.exports = { fromImages, merge, split, pageList, cv };
