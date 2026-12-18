import fs from "node:fs";
import { copyFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

export function createMedia(dataDir, bucket) {
  const temp = bucket ? tmpdir() : path.join(dataDir, "tmp");
  if (!bucket) {
    for (const folder of ["originals", "previews", "deliveries", "delivery-previews", "portfolio", "tmp"])
      fs.mkdirSync(path.join(dataDir, folder), { recursive: true });
  }
  const file = (key) => path.join(dataDir, key);
  return {
    temp,
    save(key, source) {
      return bucket ? bucket.put(key, source) : copyFile(source, file(key));
    },
    async generate(key, write) {
      if (!bucket) return write(file(key));
      const output = path.join(temp, randomUUID() + ".jpg");
      try {
        await write(output);
        await bucket.put(key, output);
      } finally {
        await unlink(output).catch(() => {});
      }
    },
    async remove(key) {
      try {
        if (bucket) await bucket.remove(key);
        else await unlink(file(key));
      } catch (error) {
        if (error.code !== "ENOENT") console.error("Error al limpiar archivo:", error.name);
      }
    },
    send(key, req, res, filename) {
      if (bucket) {
        if (filename) res.attachment(filename).type("jpeg");
        return bucket.send(key, req, res);
      }
      if (filename) return res.download(file(key), filename);
      return res.sendFile(file(key));
    },
    addToZip(zip, key, name) {
      if (!bucket) return zip.addFile(file(key), name, { compress: false });
      zip.addReadStreamLazy(name, { compress: false }, (callback) => {
        bucket.open(key).then((stream) => {
          if (zip.outputStream.destroyed) return stream.destroy();
          const abort = () => stream.destroy();
          zip.outputStream.once("close", abort);
          stream.once("close", () => zip.outputStream.off("close", abort));
          stream.on("error", (error) => zip.emit("error", error));
          callback(null, stream);
        }, callback);
      });
    },
  };
}
