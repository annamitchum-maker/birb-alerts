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

export const newest = (posts) => [...posts].sort((a, b) => postTime(b.id) - postTime(a.id))[0];

export const postMessage = (post, extra = {}) => ({
  type: 'post', id: post.id, time: postTime(post.id), url: post.src, ...extra,
});

// readPosts() -> [{id, src}]; an error with .offline set means this Mac has no connection
// send(message) -> pushes to the phone, or null if no phone is connected yet
// saveState(state) -> persists it
export async function check({ state, readPosts, send, saveState, now, log }) {
  let posts = [];
  let problem = 'no posts on the page';
  try {
    posts = await readPosts();
  } catch (error) {
    if (error.offline) return 'offline';
    problem = error.message;
  }

  state.lastTry = now;
  if (!posts.length) {
    state.failures = (state.failures || 0) + 1;
    log(`Check failed (${state.failures} in a row): ${problem}`);
    await saveState(state);
    if (state.failures >= FAILURES_BEFORE_ALERT && !state.down && send) {
      await send({ type: 'status', title: 'Birb alerts paused', body: "Your Mac can't see new posts right now." });
      state.down = true;
      await saveState(state);
    }
    return 'failed';
  }

  if (state.down && send) {
    await send({ type: 'status', title: 'Birb alerts are back', body: 'Your Mac can see posts again.' });
  }
  state.failures = 0;
  state.down = false;
  state.lastSuccess = now;

  const firstRun = !state.seen;
  state.seen ||= [];
  if (!firstRun && send) {
    for (const post of pickNew(posts, state.seen, now)) {
      await send(postMessage(post));
      log(`Alerted for ${post.id}.`);
      // Saved after each alert so a later failure can't repeat it.
      state.seen = [post.id, ...state.seen].slice(0, KEEP_SEEN);
      await saveState(state);
    }
  }

  const unseen = posts.map((p) => p.id).filter((id) => !state.seen.includes(id));
  state.seen = [...unseen, ...state.seen].slice(0, KEEP_SEEN);
  await saveState(state);
  return 'ok';
}
