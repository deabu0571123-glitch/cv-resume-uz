// CV Builder Telegram Bot (Zero-dependency, Node.js 18+/24+)
// Ishga tushirish: node bot.js

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

function loadEnvFile(filename) {
    const filePath = path.join(__dirname, filename);
    if (!fs.existsSync(filePath)) return;
    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx === -1) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
        }
        if (!(key in process.env)) {
            process.env[key] = val;
        }
    }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const TOKEN = process.env.BOT_TOKEN;
const ADMIN_ID = process.env.ADMIN_ID || "";
const WEB_APP_URL = process.env.WEB_APP_URL || "https://deabu0571123-glitch.github.io/cv-resume-uz/";

if (!TOKEN) {
    console.error("❌ BOT_TOKEN muhit o'zgaruvchisi topilmadi! .env.local yoki Render Environment Variables ni tekshiring.");
    process.exit(1);
}

const API = `https://api.telegram.org/bot${TOKEN}`;

const sessions = new Map();

const STEPS = [
    { key: "fullName", ask: "1/10. 👤 <b>Ism va familiyangizni</b> kiriting:\n<i>(Masalan: Abubakr Mahmudov)</i>", required: true },
    { key: "title", ask: "2/10. 💼 <b>Kasbingiz yoki lavozimingizni</b> yozing:\n<i>(Masalan: Frontend Dasturchi / Dizayner / Menejer)</i>" },
    { key: "phone", ask: "3/10. 📞 <b>Telefon raqamingizni</b> kiriting:\n<i>(Masalan: +998 90 123 45 67)</i>" },
    { key: "email", ask: "4/10. ✉️ <b>Email manzilingizni</b> kiriting:\n<i>(Masalan: example@gmail.com)</i>" },
    { key: "address", ask: "5/10. 📍 <b>Yashash manzilingizni</b> kiriting:\n<i>(Masalan: Toshkent, O‘zbekiston)</i>" },
    { key: "about", ask: "6/10. 📝 <b>O‘zingiz haqingizda</b> qisqacha yozing:\n<i>(Tajribangiz va maqsadlaringiz haqida 2–3 gap)</i>" },
    { key: "experience", ask: "7/10. 🏢 <b>Ish tajribangizni</b> yozing:\n<i>(Kompaniya, lavozim va yillar. Bir nechta bo‘lsa yangi qatordan yozing)</i>" },
    { key: "education", ask: "8/10. 🎓 <b>Ta’limingiz</b> haqida yozing:\n<i>(O‘quv yurti, yo‘nalish va bitirgan yilingiz)</i>" },
    { key: "skills", ask: "9/10. 💡 <b>Ko‘nikmalaringizni</b> vergul bilan yozing:\n<i>(Masalan: JavaScript, Figma, Excel, Ingliz tili)</i>" },
    { key: "languages", ask: "10/10. 🌐 <b>Qaysi tillarni bilasiz?</b>\n<i>(Masalan: O‘zbek (Ona tili), Rus (Erkin), Ingliz (B2))</i>" }
];

const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

async function tg(method, body) {
    const res = await fetch(`${API}/${method}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    });
    return res.json();
}

async function sendDoc(chatId, content, filename, caption) {
    const fd = new FormData();
    fd.append("chat_id", String(chatId));
    fd.append("document", new Blob([content], { type: "text/html;charset=utf-8" }), filename);
    if (caption) {
        fd.append("caption", caption);
        fd.append("parse_mode", "HTML");
    }
    const res = await fetch(`${API}/sendDocument`, { method: "POST", body: fd });
    return res.json();
}

function stepKeyboard(stepIdx) {
    const row = [];
    if (!STEPS[stepIdx].required) {
        row.push({ text: "⏭ O‘tkazib yuborish", callback_data: "skip_step" });
    }
    row.push({ text: "❌ Bekor qilish", callback_data: "cancel_cv" });
    return { inline_keyboard: [row] };
}

function buildCVHtml(d) {
    const skillsHtml = d.skills
        ? `<ul class="chips">${d.skills.split(/,|;/).map(s => s.trim()).filter(Boolean).map(s => `<li>${esc(s)}</li>`).join("")}</ul>`
        : "";
    const qrData = encodeURIComponent(d.phone ? `tel:${d.phone}` : (d.email ? `mailto:${d.email}` : WEB_APP_URL));
    const sec = (title, body) => body ? `<section><h3>${title}</h3>${body}</section>` : "";

    return `<!DOCTYPE html>
<html lang="uz">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(d.fullName)} — CV</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#f4f5f7;font:14px/1.6 'Inter',system-ui,sans-serif;color:#1f2937;padding:24px}
  .cv{width:794px;max-width:100%;min-height:1123px;margin:0 auto;background:#fff;box-shadow:0 10px 35px rgba(0,0,0,.1);border-top:10px solid #14285a}
  header{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;padding:40px 48px 24px;border-bottom:1px solid #e5e7eb}
  h1{margin:0;font-size:32px;color:#111827}
  .ttl{font-size:16px;color:#14285a;font-weight:600;margin-top:4px}
  .ct{margin-top:12px;display:flex;flex-wrap:wrap;gap:8px 18px;font-size:13px;color:#4b5563}
  .qr{text-align:center;background:#fff;padding:6px;border:1px solid #e5e7eb;border-radius:8px}
  .qr img{width:64px;height:64px;display:block}
  .qr span{font-size:9px;font-weight:700;color:#6b7280;text-transform:uppercase}
  .body{padding:24px 48px 48px}
  section{margin-bottom:22px}
  h3{margin:0 0 10px;font-size:13px;text-transform:uppercase;letter-spacing:.1em;color:#14285a;border-bottom:2px solid #14285a;padding-bottom:4px}
  p{margin:0;white-space:pre-line}
  .chips{display:flex;flex-wrap:wrap;gap:6px;list-style:none;padding:0;margin:0}
  .chips li{background:#eef2ff;color:#1e3a8a;padding:4px 12px;border-radius:99px;font-size:13px;font-weight:600}
  .print-bar{text-align:center;margin-bottom:16px}
  .print-bar button{background:#14285a;color:#fff;border:0;padding:10px 20px;border-radius:8px;cursor:pointer;font:inherit;font-weight:600}
  @media print{body{background:#fff;padding:0}.cv{box-shadow:none;width:100%}.print-bar{display:none}}
</style>
</head>
<body>
<div class="print-bar"><button onclick="window.print()">🖨 PDF sifatida saqlash / Chop etish</button></div>
<div class="cv">
  <header>
    <div>
      <h1>${esc(d.fullName)}</h1>
      ${d.title ? `<div class="ttl">${esc(d.title)}</div>` : ""}
      <div class="ct">
        ${d.phone ? `<span>☎ ${esc(d.phone)}</span>` : ""}
        ${d.email ? `<span>✉ ${esc(d.email)}</span>` : ""}
        ${d.address ? `<span>⌖ ${esc(d.address)}</span>` : ""}
      </div>
    </div>
    <div class="qr"><img src="https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${qrData}&color=14285a" alt="QR"><span>Scan Me</span></div>
  </header>
  <div class="body">
    ${sec("Men haqimda", d.about ? `<p>${esc(d.about)}</p>` : "")}
    ${sec("Ish tajribasi", d.experience ? `<p>${esc(d.experience)}</p>` : "")}
    ${sec("Ta’lim", d.education ? `<p>${esc(d.education)}</p>` : "")}
    ${sec("Ko‘nikmalar", skillsHtml)}
    ${sec("Tillar", d.languages ? `<p>${esc(d.languages)}</p>` : "")}
  </div>
</div>
</body>
</html>`;
}

async function sendStartMenu(chatId) {
    sessions.delete(chatId);
    await tg("sendMessage", {
        chat_id: chatId,
        text: "👋 <b>Assalomu alaykum! CV Builder botiga xush kelibsiz.</b>\n\nBu yerda siz:\n1️⃣ Botga yozib bosqichma-bosqich <b>CV yaratishingiz</b>,\n2️⃣ Yoki <b>Sayt (Chrome/WebApp)</b> orqali 8 ta shablonda PDF tayyorlashingiz mumkin.",
        parse_mode: "HTML",
        reply_markup: {
            inline_keyboard: [
                [{ text: "📝 Botda yozib CV yaratish", callback_data: "start_cv" }],
                [{ text: "🌐 Saytda yaratish (8 ta shablon)", web_app: { url: WEB_APP_URL } }]
            ]
        }
    });
}

async function askStep(chatId) {
    const s = sessions.get(chatId);
    if (!s) return;
    if (s.step >= STEPS.length) {
        return finishCV(chatId);
    }
    await tg("sendMessage", {
        chat_id: chatId,
        text: STEPS[s.step].ask,
        parse_mode: "HTML",
        reply_markup: stepKeyboard(s.step)
    });
}

async function finishCV(chatId) {
    const s = sessions.get(chatId);
    if (!s) return;
    const d = s.data;
    sessions.delete(chatId);

    const html = buildCVHtml(d);
    const safeName = (d.fullName || "CV").replace(/[^a-zA-Z0-9_\-\u0400-\u04FF]+/g, "_") + "_CV.html";

    const summary =
        `✅ <b>CV TAYYOR!</b>\n\n` +
        `👤 <b>F.I.O:</b> ${esc(d.fullName)}\n` +
        (d.title ? `💼 <b>Kasb:</b> ${esc(d.title)}\n` : "") +
        (d.phone ? `📞 <b>Tel:</b> ${esc(d.phone)}\n` : "") +
        (d.email ? `✉️ <b>Email:</b> ${esc(d.email)}\n` : "") +
        (d.address ? `📍 <b>Manzil:</b> ${esc(d.address)}\n` : "") +
        (d.skills ? `💡 <b>Ko‘nikmalar:</b> ${esc(d.skills)}\n` : "") +
        `\n<i>Faylni ochib «PDF sifatida saqlash» tugmasini bosing.</i>`;

    await sendDoc(chatId, html, safeName, summary);

    await tg("sendMessage", {
        chat_id: chatId,
        text: "Yana yangi CV yaratish yoki saytda tahrirlash uchun tanlang:",
        reply_markup: {
            inline_keyboard: [
                [{ text: "📝 Yana CV yaratish", callback_data: "start_cv" }],
                [{ text: "🌐 Saytni ochish", web_app: { url: WEB_APP_URL } }]
            ]
        }
    });

    if (ADMIN_ID && String(chatId) !== ADMIN_ID) {
        await sendDoc(ADMIN_ID, html, safeName, `🤖 <b>Bot orqali yangi CV yaratildi</b> (User ID: <code>${chatId}</code>)\n👤 ${esc(d.fullName)}`);
    }
}

async function handleUpdate(u) {
    if (u.callback_query) {
        const cq = u.callback_query;
        const chatId = cq.message.chat.id;
        await tg("answerCallbackQuery", { callback_query_id: cq.id });

        if (cq.data === "start_cv") {
            sessions.set(chatId, { step: 0, data: {} });
            await askStep(chatId);
        } else if (cq.data === "skip_step") {
            const s = sessions.get(chatId);
            if (s) {
                s.step++;
                await askStep(chatId);
            }
        } else if (cq.data === "cancel_cv") {
            sessions.delete(chatId);
            await tg("sendMessage", { chat_id: chatId, text: "❌ CV yaratish bekor qilindi. Qaytadan boshlash uchun /start bosing." });
        }
        return;
    }

    const msg = u.message;
    if (!msg || !msg.text) return;
    const chatId = msg.chat.id;
    const text = msg.text.trim();

    if (text === "/start" || text === "/menu") {
        return sendStartMenu(chatId);
    }
    if (text === "/cancel") {
        sessions.delete(chatId);
        return tg("sendMessage", { chat_id: chatId, text: "❌ Bekor qilindi. Boshlash uchun /start bosing." });
    }
    if (text === "/cv") {
        sessions.set(chatId, { step: 0, data: {} });
        return askStep(chatId);
    }

    const s = sessions.get(chatId);
    if (!s) {
        return sendStartMenu(chatId);
    }

    if (text === "/skip" && !STEPS[s.step].required) {
        s.step++;
        return askStep(chatId);
    }

    s.data[STEPS[s.step].key] = text;
    s.step++;
    await askStep(chatId);
}

async function main() {
    while (true) {
        try {
            await tg("deleteWebhook", { drop_pending_updates: false });
            await tg("setMyCommands", {
                commands: [
                    { command: "start", description: "Bosh menyu" },
                    { command: "cv", description: "Botda yozib CV yaratish" },
                    { command: "cancel", description: "Bekor qilish" }
                ]
            });
            break;
        } catch (err) {
            console.error("Telegram API ulanishida xatolik (qayta urinilmoqda):", err.message);
            await new Promise(r => setTimeout(r, 4000));
        }
    }

    const port = process.env.PORT;
    if (port) {
        http.createServer((req, res) => {
            res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
            res.end("CV Builder Telegram Bot is running");
        }).listen(port, "0.0.0.0", () => {
            console.log(`🌐 HTTP healthcheck server ${port}-portda ishga tushdi`);
        });
    }

    console.log("🤖 CV Builder Telegram Bot ishga tushdi!");
    let offset = 0;
    while (true) {
        try {
            const res = await fetch(`${API}/getUpdates?offset=${offset}&timeout=25`);
            const data = await res.json();
            if (data.ok && Array.isArray(data.result)) {
                for (const upd of data.result) {
                    offset = upd.update_id + 1;
                    await handleUpdate(upd);
                }
            }
        } catch (err) {
            console.error("Polling xatoligi:", err.message);
            await new Promise(r => setTimeout(r, 3000));
        }
    }
}

main();
