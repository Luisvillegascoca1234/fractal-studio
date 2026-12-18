import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import {
  S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand, ListObjectsV2Command,
} from "@aws-sdk/client-s3";

export function createBucket(env) {
  for (const key of ["ENDPOINT", "REGION", "BUCKET", "ACCESS_KEY_ID", "SECRET_ACCESS_KEY"]) {
    if (!env["S3_" + key]) throw new Error("Falta configurar S3_" + key);
  }
  const client = new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    credentials: {
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
  const object = (Key) => ({ Bucket: env.S3_BUCKET, Key });
  async function get(key, range) {
    return client.send(new GetObjectCommand({ ...object(key), Range: range }));
  }
  return {
    async checkAccess() {
      await client.send(new ListObjectsV2Command({ Bucket: env.S3_BUCKET, MaxKeys: 1 }));
    },
    async put(key, file) {
      const { size } = await stat(file);
      const stream = createReadStream(file);
      try {
        await client.send(new PutObjectCommand({
          ...object(key),
          Body: stream,
          ContentLength: size,
          ContentType: key.endsWith(".mp4") ? "video/mp4" : "image/jpeg",
        }));
      } finally {
        stream.destroy();
      }
    },
    remove: (key) => client.send(new DeleteObjectCommand(object(key))),
    async open(key) {
      return (await get(key)).Body;
    },
    async send(key, req, res) {
      const range = req.get("range");
      let result;
      try {
        result = await get(key, /^bytes=(?:\d+-\d*|-\d+)$/.test(range) ? range : undefined);
      } catch (error) {
        if (error.$metadata?.httpStatusCode === 416) return res.sendStatus(416);
        if (error.name === "NoSuchKey") return res.sendStatus(404);
        throw error;
      }
      res.set("Accept-Ranges", "bytes");
      if (result.ContentRange) res.status(206).set("Content-Range", result.ContentRange);
      if (result.ContentLength != null) res.set("Content-Length", String(result.ContentLength));
      if (req.method === "HEAD" || res.destroyed) {
        result.Body.destroy();
        return res.end();
      }
      await pipeline(result.Body, res);
    },
    close: () => client.destroy(),
  };
}
