// Decides what is new and what to send. No network or disk access here, so it is easy to test.
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const INSTAGRAM_EPOCH = 1314220021721;
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const KEEP_SEEN = 200;
export const FAILURES_BEFORE_ALERT = 6;

// An Instagram post ID contains the time it was created.
export function postTime(id) {
  let n = 0n;
  for (const c of id) n = n * 64n + BigInt(ALPHABET.indexOf(c));
  return Number(n >> 23n) + INSTAGRAM_EPOCH;
}

// Oldest first. The age limit stops an old post from alerting when it moves back onto the
// page, for example because it was pinned or a newer post was deleted.
export function pickNew(posts, seen, now) {
  return posts
    .filter((p) => !seen.includes(p.id) && now - postTime(p.id) < MAX_AGE)
    .sort((a, b) => postTime(a.id) - postTime(b.id));
}

const base64 = (bytes) => btoa(String.fromCharCode(...bytes));

// The repository is public, so photos are stored encrypted. The key only goes to the phone.
export async function encryptPhoto(bytes) {
  const rawKey = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['encrypt']);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  const data = new Uint8Array(12 + sealed.length);
  data.set(iv);
  data.set(sealed, 12);
  return { key: base64(rawKey), data };
}

// readPosts() -> [{id, src}]          getPhoto(src) -> bytes, or null if it can't be fetched
// storePhoto(id, data) -> public URL  send(message) -> pushes to the phone (null = not set up)
// saveState(state) -> persists it
export async function run({ state, readPosts, getPhoto, storePhoto, send, saveState, now, test, log }) {
  async function sendPost(post, extra = {}) {
    const message = { type: 'post', id: post.id, time: postTime(post.id), ...extra };
    const bytes = await getPhoto(post.src);
    if (bytes) {
      const { key, data } = await encryptPhoto(bytes);
      message.url = await storePhoto(post.id, data);
      message.key = key;
    }
    await send(message);
  }

  let posts = [];
  try {
    posts = await readPosts();
  } catch (error) {
    log(`Could not read the page: ${error.message}`);
  }

  if (!posts.length) {
    if (test) throw new Error('Instagram did not show any posts to this server.');
    if (state.down) return 'still down';
    state.failures = (state.failures || 0) + 1;
    if (state.failures >= FAILURES_BEFORE_ALERT && send) {
      await send({ type: 'status', title: 'Birb alerts paused', body: "The checker can't see new posts right now." });
      state.down = true;
    }
    await saveState(state);
    return 'failed';
  }
  log(`Instagram showed ${posts.length} posts.`);

  if (test) {
    if (!send) throw new Error('The BIRB_PHONE secret is missing, so there is no phone to alert.');
    const newest = [...posts].sort((a, b) => postTime(b.id) - postTime(a.id))[0];
    await sendPost(newest, { test: true });
    log('Sent a test alert.');
  }

  let changed = false;
  if (state.failures || state.down) {
    if (state.down && send) {
      await send({ type: 'status', title: 'Birb alerts are back', body: 'The checker can see posts again.' });
    }
    state.failures = 0;
    state.down = false;
    changed = true;
  }

  const firstRun = !state.seen;
  state.seen ||= [];
  if (!firstRun && send) {
    for (const post of pickNew(posts, state.seen, now)) {
      await sendPost(post);
      log(`Alerted for ${post.id}.`);
      // Saved after each alert so a later failure can't repeat it.
      state.seen = [post.id, ...state.seen].slice(0, KEEP_SEEN);
      await saveState(state);
    }
  }

  const unseen = posts.map((p) => p.id).filter((id) => !state.seen.includes(id));
  if (unseen.length) {
    state.seen = [...unseen, ...state.seen].slice(0, KEEP_SEEN);
    changed = true;
  }
  if (changed) await saveState(state);
  return 'ok';
}
