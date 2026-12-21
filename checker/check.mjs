// One check. macOS runs this every 3 minutes while the Mac is awake.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { check } from './core.mjs';
import { readPosts } from './instagram.mjs';
import { makeSender } from './phone.mjs';

const RETRY_WHEN_BLOCKED = 15 * 60 * 1000;
const local = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));
const log = (line) => console.log(`${new Date().toLocaleString()}  ${line}`);

const file = local('state.json');
const state = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};

// Ask less often while Instagram isn't answering.
if (!(state.down && Date.now() - state.lastTry < RETRY_WHEN_BLOCKED)) {
  try {
    await check({
      state,
      readPosts,
      send: makeSender(local('phone.json')),
      now: Date.now(),
      log,
      saveState(next) {
        writeFileSync(`${file}.new`, JSON.stringify(next, null, 2));
        renameSync(`${file}.new`, file);
      },
    });
  } catch (error) {
    log(error.message);
    process.exitCode = 1;
  }
}
