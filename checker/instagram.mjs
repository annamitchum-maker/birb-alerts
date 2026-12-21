// Opens the public profile in a hidden, logged-out Chrome window and lists its posts.
import { chromium } from 'playwright-core';

const ACCOUNT = 'birbsatbrown';
const OFFLINE = /ERR_(INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|NETWORK_CHANGED|NETWORK_IO_SUSPENDED|ADDRESS_UNREACHABLE)/;

export async function readPosts() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1280, height: 1600 } });
    let response;
    try {
      response = await page.goto(`https://www.instagram.com/${ACCOUNT}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    } catch (error) {
      const short = new Error(error.message.split('\n')[0]);
      short.offline = OFFLINE.test(error.message);
      throw short;
    }
    const links = page.locator(`a[href^="/${ACCOUNT}/p/"], a[href^="/${ACCOUNT}/reel/"]`);
    try {
      await links.locator('img').first().waitFor({ state: 'attached', timeout: 30000 });
    } catch {
      throw new Error(`no posts appeared (status ${response?.status()}, page ${new URL(page.url()).pathname})`);
    }
    await page.waitForTimeout(1500);
    const found = await links.evaluateAll((nodes) =>
      nodes.map((a) => ({ id: a.getAttribute('href').split('/')[3], src: a.querySelector('img')?.src || null })));
    return [...new Map(found.map((p) => [p.id, p])).values()];
  } finally {
    await browser.close();
  }
}
