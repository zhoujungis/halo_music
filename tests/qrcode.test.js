import test from "node:test";
import assert from "node:assert/strict";
import { encodeQrMatrix } from "../js/qrcode.js";

test("encodes https://music.zhoujun.dev into valid Version 2 QR matrix", () => {
  const matrix = encodeQrMatrix("https://music.zhoujun.dev");
  assert.equal(matrix.length, 25);
  for (const row of matrix) assert.equal(row.length, 25);

  // Check top-left, top-right, bottom-left 7x7 finder outer borders
  const checkFinder = (ox, oy) => {
    for (let dy = 0; dy < 7; dy += 1) {
      for (let dx = 0; dx < 7; dx += 1) {
        const edge = dx === 0 || dx === 6 || dy === 0 || dy === 6;
        const center = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
        assert.equal(matrix[oy + dy][ox + dx], edge || center);
      }
    }
  };
  checkFinder(0, 0);
  checkFinder(18, 0);
  checkFinder(0, 18);

  // Dark module at (8, 4 * 2 + 9) = (8, 17)
  assert.equal(matrix[17][8], true);
});
