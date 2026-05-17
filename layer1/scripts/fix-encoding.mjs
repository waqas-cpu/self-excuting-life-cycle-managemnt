import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(ts|tsx|sol|json|mjs)$/.test(e.name)) {
      const b = fs.readFileSync(p);
      let changed = false;
      const out = Buffer.from(b);
      for (let i = 0; i < out.length; i++) {
        const x = out[i];
        if (x === 0x9d || x === 0x97 || x === 0x96) {
          out[i] = 0x2d;
          changed = true;
        }
      }
      if (changed) fs.writeFileSync(p, out);
    }
  }
}

walk(root);
