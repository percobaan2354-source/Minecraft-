import { WebSocketServer } from "ws";
import { randomUUID } from "crypto";

const wss = new WebSocketServer({ port: 8080 });
console.log("Server lirik jalan di port 8080");

wss.on("connection", (ws) => {
  console.log("Minecraft tersambung");
  let timers = [], lines = [], mulai = 0, sesi = 0;

  const kirim = (messagePurpose, body) => ws.send(JSON.stringify({
    header: { version: 1, requestId: randomUUID(), messageType: "commandRequest", messagePurpose },
    body,
  }));
  const cmd = (commandLine) => kirim("commandRequest", { version: 1, commandLine, origin: { type: "player" } });
  const info = (t) => cmd(`tellraw @s ${JSON.stringify({ rawtext: [{ text: t }] })}`);
  const stop = () => { timers.forEach(clearTimeout); timers = []; };

  // Jadwalkan tiap baris lirik sesuai waktunya
  const jadwal = () => {
    stop();
    const lewat = Date.now() - mulai;
    for (const l of lines) {
      if (l.ms >= lewat) timers.push(setTimeout(() => cmd(`title @s actionbar ${l.teks}`), l.ms - lewat));
    }
  };

  async function putar(judul) {
    const id = ++sesi;
    stop();
    info("Nyari lirik...");
    try {
      const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(judul)}`);
      const lagu = (await res.json()).find((x) => x.syncedLyrics);
      if (id !== sesi) return;
      if (!lagu) return info("Lirik bertimestamp nggak ketemu");
      lines = lagu.syncedLyrics.split("\n").map((s) => {
        const m = s.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/);
        return m && { ms: (Number(m[1]) * 60 + Number(m[2])) * 1000, teks: m[3].trim() };
      }).filter((l) => l && l.teks);
      info(`Ketemu: ${lagu.trackName} - ${lagu.artistName}. Siap-siap play saat MULAI`);
      ["3", "2", "1", "MULAI"].forEach((t, i) => timers.push(setTimeout(() => {
        cmd(`title @s actionbar ${t}`);
        if (t === "MULAI") { mulai = Date.now(); jadwal(); }
      }, 2000 + i * 1000)));
    } catch (e) {
      console.error(e);
      info("Gagal ambil lirik, coba lagi");
    }
  }

  ws.on("message", (raw) => {
    const d = JSON.parse(raw);
    if (d.header.eventName !== "PlayerMessage" || d.body.type !== "chat") return;
    const pesan = d.body.message.trim();
    if (pesan.startsWith("!lagu ")) putar(pesan.slice(6));
    else if (pesan === "!stop") { sesi++; stop(); info("Lirik dimatikan"); }
    else if ((pesan === "!maju" || pesan === "!mundur") && mulai) {
      mulai += pesan === "!maju" ? -1000 : 1000;
      jadwal();
      info("Timing digeser 1 detik");
    }
  });
  ws.on("close", () => { sesi++; stop(); });

  kirim("subscribe", { eventName: "PlayerMessage" });
});
