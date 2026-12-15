import { randomUUID } from "node:crypto";
import { constants, copyFileSync, existsSync, unlinkSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import sharp from "sharp";

// Videos públicos de @fractal.bo al 15 de diciembre de 2026, con fecha en UTC.
const videos = [
  ["7718617804269800711", "Morenada Central Cocani", "2026-12-13 02:59:11"],
  ["7717891169870564616", "Pendeks Band", "2026-12-11 03:59:28"],
  ["7707468762919816466", "Morenito de la Central desde la cuna", "2026-11-13 01:55:13"],
  ["7652946472941456647", "Caporales ELFEC", "2026-06-19 03:40:53"],
  ["7652941384428555528", "Ñusta UNITEPC", "2026-06-19 03:21:08"],
  ["7647755732904955156", "Morenada · @camilalatina17", "2026-06-05 03:58:09"],
  ["7647749892882042132", "Tobas · Primera Promesa", "2026-06-05 03:35:30"],
  ["7573817791581670712", "La alegría del Primer Convite de Oruro", "2025-11-17 22:01:11"],
  ["7537893090955119877", "Tobas · Urkupiña 2025", "2025-08-13 02:35:00"],
  ["7534068875961306424", "Urkupiña 2025 · Agenda abierta", "2025-08-02 19:15:05"],
  ["7527132773786717445", "Morenada Central · Cholitas Jacha Uru", "2025-07-15 02:39:28"],
  ["7524552495004208389", "Morenada Central · Figuras Candela", "2025-07-08 03:46:40"],
  ["7523072721698164024", "Tobas Central de Oruro · 114 años", "2025-07-04 04:04:24"],
  ["7521897477172251909", "Morenada Central · Jacha Uru 2025", "2025-07-01 00:03:51"],
  ["7519270638419315974", "Tinkus Sayari · Primera Promesa II", "2025-06-23 22:10:22"],
  ["7518618497090407686", "Tinkus Sayari · Primera Promesa I", "2025-06-22 03:59:44"],
  ["7518185480895204664", "Caporales · Urkupiña 2025", "2025-06-20 23:59:24"],
  ["7518045664232705286", "Morenada · Urkupiña 2025", "2025-06-20 14:56:51"],
];

const dataDir = process.env.DATA_DIR || path.resolve(import.meta.dirname, "../data");
const database = path.join(dataDir, "fractalx.sqlite");
if (!existsSync(database)) throw new Error("Inicia el portal antes de importar los videos.");

const works = await Promise.all(videos.map(async ([id, title, created]) => {
  const source = path.join(import.meta.dirname, "fractal-bo", id + ".jpg");
  const { format, width, height } = await sharp(source).metadata();
  if (format !== "jpeg" || !width || !height) throw new Error(`Portada inválida para ${id}`);
  const url = `https://www.tiktok.com/@fractal.bo/video/${id}`;
  return { title, created, source, url, width, height };
}));

const db = new DatabaseSync(database);
const copied = [];
try {
  const exists = db.prepare("SELECT 1 FROM portfolio WHERE tiktok_url = ?");
  const insert = db.prepare(`
    INSERT INTO portfolio
      (id, title, category, cover_key, cover_width, cover_height, tiktok_url, published, created)
    VALUES (?, ?, 'video', ?, ?, ?, ?, 1, ?)
  `);
  db.exec("PRAGMA busy_timeout=5000; BEGIN IMMEDIATE");
  for (const work of works) {
    // Respeta también los trabajos retirados y los borradores del administrador.
    if (exists.get(work.url)) continue;
    const key = randomUUID() + ".jpg";
    const destination = path.join(dataDir, "portfolio", key);
    copyFileSync(work.source, destination, constants.COPYFILE_EXCL);
    copied.push(destination);
    insert.run(randomUUID(), work.title, key, work.width, work.height, work.url, work.created);
  }
  db.exec("COMMIT");
} catch (error) {
  if (db.isTransaction) db.exec("ROLLBACK");
  for (const file of copied) unlinkSync(file);
  throw error;
} finally {
  db.close();
}
console.log(`Videos nuevos de @fractal.bo publicados en el portafolio: ${copied.length}.`);
