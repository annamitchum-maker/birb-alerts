// Runs on GitHub: opens the public profile in a normal logged-out browser and alerts the phone.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import webpush from 'web-push';
import { postTime, run } from './core.mjs';

const ACCOUNT = 'birbsatbrown';
const STATE_FILE = 'data/state.json';
const KEEP_PHOTOS = 20;

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const summary = [];
const log = (line) => {
  console.log(line);
  summary.push(line);
};

function commit(message) {
  git('add', '-A', 'data', 'photos');
  if (!git('status', '--porcelain', 'data', 'photos')) return;
  git('-c', 'user.name=birb-alerts', '-c', 'user.email=birb-alerts@users.noreply.github.com', 'commit', '-qm', message);
  git('push', '-q');
}

function makeSender() {
  if (!process.env.BIRB_PHONE) return null;
  let phone;
  try {
    phone = JSON.parse(process.env.BIRB_PHONE);
  } catch {
    throw new Error('The BIRB_PHONE secret is not a complete setup code. Copy it from the app again.');
  }
  return async (message) => {
    try {
      await webpush.sendNotification(phone.subscription, JSON.stringify(message), {
        vapidDetails: {
          subject: `https://github.com/${process.env.GITHUB_REPOSITORY}`,
          publicKey: phone.publicKey,
          privateKey: phone.privateKey,
        },
        urgency: 'high',
        TTL: 24 * 60 * 60,
      });
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        throw new Error('The phone is no longer registered. Set the app up again and update BIRB_PHONE.');
      }
      throw new Error(`The alert could not be sent (${error.statusCode || error.message}).`);
    }
  };
}

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1280, height: 1600 } });

  await run({
    state: JSON.parse(readFileSync(STATE_FILE, 'utf8')),
    now: Date.now(),
    test: process.env.SEND_TEST === 'true',
    send: makeSender(),
    log,

    async readPosts() {
      const response = await page.goto(`https://www.instagram.com/${ACCOUNT}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
      const links = `a[href^="/${ACCOUNT}/p/"], a[href^="/${ACCOUNT}/reel/"]`;
      try {
        await page.locator(links).locator('img').first().waitFor({ state: 'attached', timeout: 30000 });
      } catch {
        throw new Error(`no posts appeared (status ${response?.status()}, page ${new URL(page.url()).pathname})`);
      }
      await page.waitForTimeout(1500);
      const found = await page.locator(links).evaluateAll((nodes) =>
        nodes.map((a) => ({
          id: a.getAttribute('href').split('/')[3],
          src: a.querySelector('img')?.src || null,
        })));
      return [...new Map(found.map((p) => [p.id, p])).values()];
    },

    async getPhoto(src) {
      if (!src) return null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await page.request.get(src, { timeout: 20000 });
          if (response.ok() && response.headers()['content-type']?.startsWith('image/')) return await response.body();
        } catch {
          // Tried again below. The alert still goes out without a photo.
        }
      }
      log('The photo could not be downloaded.');
      return null;
    },

    async storePhoto(id, data) {
      writeFileSync(`photos/${id}.bin`, data);
      const old = readdirSync('photos')
        .filter((name) => name.endsWith('.bin') && name !== `${id}.bin`)
        .sort((a, b) => postTime(b.slice(0, -4)) - postTime(a.slice(0, -4)))
        .slice(KEEP_PHOTOS - 1);
      for (const name of old) rmSync(`photos/${name}`);
      commit('Add photo');
      // Uses the exact commit, so the photo is available before GitHub Pages rebuilds.
      return `https://raw.githubusercontent.com/${process.env.GITHUB_REPOSITORY}/${git('rev-parse', 'HEAD')}/photos/${id}.bin`;
    },

    async saveState(state) {
      writeFileSync(STATE_FILE, `${JSON.stringify(state, null, 2)}\n`);
      commit('Update checker state');
    },
  });
} finally {
  await browser.close();
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary.join('\n\n')}\n`);
}
