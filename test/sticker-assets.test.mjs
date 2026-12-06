import test from "node:test";
import assert from "node:assert/strict";
import { access } from "node:fs/promises";

const stickerFiles = [
  "sticker-happy-fly.jpg",
  "sticker-yay.jpg",
  "sticker-go.jpg",
  "sticker-like-you.jpg",
  "sticker-hmph.jpg",
  "sticker-no.jpg",
  "sticker-speechless.jpg",
  "sticker-sad.jpg"
];

test("新增的刘看山表情包资源全部存在", async () => {
  for (const file of stickerFiles) {
    await assert.doesNotReject(
      access(new URL(`../public/assets/${file}`, import.meta.url)),
      file
    );
  }
});
