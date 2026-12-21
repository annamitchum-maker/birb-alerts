// Saves the setup code from the clipboard and sends the newest birb as a test.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { newest, postMessage } from './core.mjs';
import { readPosts } from './instagram.mjs';
import { makeSender, parseCode } from './phone.mjs';

const file = fileURLToPath(new URL('../phone.json', import.meta.url));
const code = parseCode(execFileSync('pbpaste', { encoding: 'utf8' }).trim());
if (!code) {
  console.log("The clipboard doesn't hold a complete setup code.");
  console.log('In Birbs on your iPhone, tap "Copy setup code", get it onto this Mac\'s clipboard, and run this again.');
  process.exit(1);
}
writeFileSync(file, JSON.stringify(code), { mode: 0o600 });
console.log('Setup code saved. Sending the newest birb to your iPhone...');
try {
  const message = postMessage(newest(await readPosts()), { test: true });
  const send = makeSender(file);
  // A push service can take a few seconds to recognize a phone that was only just set up.
  for (let attempt = 1; ; attempt++) {
    try {
      await send(message);
      break;
    } catch (error) {
      if (!error.gone || attempt === 10) throw error;
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
  console.log('Sent. It should appear on your iPhone in a few seconds.');
} catch (error) {
  console.log(`That didn't work: ${error.message}`);
  process.exit(1);
}
