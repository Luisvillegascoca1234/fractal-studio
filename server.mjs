import { createPortal } from "./lib/portal.mjs";
import { createBucket } from "./lib/bucket.mjs";
import sharp from "sharp";

const port = Number(process.env.PORT || 4173);
const railway = Boolean(process.env.RAILWAY_SERVICE_ID);
const domain = process.env.RAILWAY_PUBLIC_DOMAIN;
const volume = process.env.RAILWAY_VOLUME_MOUNT_PATH;
if (railway && (!domain || !volume))
  throw new Error("Configura el dominio de Railway y monta el volumen de datos.");
const origin = railway
  ? `https://${domain}`
  : process.env.PUBLIC_ORIGIN ?? `http://127.0.0.1:${port}`;
if (railway || process.env.PUBLIC_ORIGIN !== undefined) {
  const url = new URL(origin);
  if (url.protocol !== "https:" || url.origin !== origin)
    throw new Error("PUBLIC_ORIGIN debe ser una URL HTTPS sin ruta ni barra final.");
}
const bucket = railway ? createBucket(process.env) : undefined;
if (railway) {
  sharp.concurrency(1);
  sharp.cache(false);
  try {
    await bucket.checkAccess();
    console.log("Almacenamiento privado conectado.");
  } catch (error) {
    console.error("Error de conexión al almacenamiento privado:", error.name);
    process.exit(1);
  }
}
const { app, close } = createPortal({
  origin,
  dataDir: railway ? volume : undefined,
  bucket,
  setupHash: process.env.ADMIN_SETUP_HASH,
  railway,
});
const server = app.listen(port, railway ? "0.0.0.0" : "127.0.0.1", () =>
  console.log(`FractalX · Portal: ${origin}`),
);
server.on("error", (error) => {
  console.error(
    error.code === "EADDRINUSE"
      ? `El puerto ${port} ya está ocupado.`
      : error.message,
  );
  process.exitCode = 1;
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () =>
    server.close(() => {
      close();
      process.exit(0);
    }),
  );
