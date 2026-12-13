// Server lokal / produksi biasa: API + file hasil build (dist/).
import express from "express";
import path from "node:path";
import fs from "node:fs";
import app from "./app.js";

const PORT = Number(process.env.PORT || 3001);
const dist = path.resolve("dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, "index.html")));
}
app.use((err, req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Terjadi kesalahan di server." });
});

app.listen(PORT, () => console.log(`TUMBUH API berjalan di http://localhost:${PORT}`));
