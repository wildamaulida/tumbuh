// Entry point Vercel: semua permintaan /api/* diteruskan ke aplikasi Express.
import app from "../server/app.js";

app.use((err, req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Terjadi kesalahan di server." });
});

export default app;
