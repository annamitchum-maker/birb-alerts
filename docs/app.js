const $ = (id) => document.getElementById(id);
const urls = new Map();
let wanted = location.hash.slice(1);

const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const isApple = /iPhone|iPad/.test(navigator.userAgent);

function toUrlBase64(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function show(screen, color) {
  for (const id of ['hello', 'connect', 'blanket', 'photos']) $(id).hidden = !screen.includes(id);
  document.querySelector('meta[name="theme-color"]').content = color;
  document.documentElement.style.background = document.body.style.background = color;
}

// Titles and buttons are pictures of stitching: [file name, what it says].
function setPicture(img, [name, alt]) {
  img.src = `art/${name}.webp`;
  img.alt = alt;
}

function showHello({ title, text, button, onTap, note = '' }) {
  $('yarn').toggleAttribute('hidden', Boolean(title));
  $('title').hidden = !title;
  if (title) setPicture($('title'), title);
  $('text').textContent = text;
  $('note').textContent = note;
  $('action').hidden = !button;
  $('action').disabled = false;
  $('action').onclick = onTap || null;
  if (button) setPicture($('action').firstElementChild, button);
  show(['hello'], '#a8d8f5');
}

const KEEP_PRIVATE = "Don't share it, it's only for you. Birbs show up here after the first alert.";

function showConnect(code) {
  // Leaves the "Copied" message alone when the screen is drawn again.
  if (!$('connect').hidden && $('code').value === code) return;
  $('code').value = code;
  $('hint').textContent = KEEP_PRIVATE;
  setPicture($('copy').firstElementChild, ['button-copy', 'Copy code']);
  $('copy').onclick = copyCode;
  show(['connect'], '#ffdb7d');
}

// Makes this phone's own keys, so the setup code is all the Mac needs.
async function turnOn() {
  $('action').disabled = true;
  try {
    if (await Notification.requestPermission() !== 'granted') {
      return showHello({
        title: ['title-off', 'Notifications are off'],
        text: 'Open the Settings app, tap Notifications, then Birbs, and allow them. Then come back here.',
        button: ['button-again', 'Try again'],
        onTap: turnOn,
      });
    }
    const registration = await navigator.serviceWorker.ready;
    await (await registration.pushManager.getSubscription())?.unsubscribe();
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const publicBytes = await crypto.subtle.exportKey('raw', pair.publicKey);
    const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicBytes });
    const { d: privateKey } = await crypto.subtle.exportKey('jwk', pair.privateKey);
    await writeJson('setup', { subscription: subscription.toJSON(), publicKey: toUrlBase64(publicBytes), privateKey });
    await render();
  } catch (error) {
    $('action').disabled = false;
    $('note').textContent = `That didn't work: ${error.message}`;
  }
}

async function copyCode() {
  try {
    await navigator.clipboard.writeText($('code').value);
    setPicture($('copy').firstElementChild, ['button-copied', 'Copied!']);
    $('hint').textContent = 'Now run the connect command on your Mac.';
  } catch {
    $('code').focus();
    $('code').select();
    $('hint').textContent = 'Copy the selected text yourself.';
  }
}

async function photoFigure(birb) {
  const figure = document.createElement('figure');
  figure.id = birb.id;
  try {
    if (!urls.has(birb.id)) urls.set(birb.id, URL.createObjectURL(await loadPhoto(birb)));
    const img = new Image();
    img.src = urls.get(birb.id);
    img.alt = `Birb posted ${new Date(birb.time).toLocaleString()}`;
    const framed = document.createElement('div');
    framed.className = 'framed';
    framed.append(img);
    figure.append(framed);
  } catch {
    const p = document.createElement('p');
    p.className = 'label';
    p.textContent = birb.url
      ? "A new birb was posted, but its photo didn't load. Check your connection and reopen the app."
      : "A new birb was posted, but its photo couldn't be fetched.";
    figure.append(p);
  }
  return figure;
}

// Fills the screen with granny squares, crocheted outward from the photo.
function layBlanket() {
  const columns = Math.max(4, Math.round(innerWidth / 110));
  const size = innerWidth / columns;
  const rows = Math.ceil(innerHeight / size / 2) * 2 + 1;
  const top = (innerHeight - rows * size) / 2;
  const squares = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const square = document.createElement('i');
      const away = Math.hypot(c - (columns - 1) / 2, r - (rows - 1) / 2);
      square.style.cssText = `left:${c * size}px;top:${top + r * size}px;width:${size + 0.5}px;height:${size + 0.5}px;`
        + `background-position-y:${((c * 2 + r * 5 + (r % 3)) % 6) * 20}%;animation-delay:${(away * 0.14).toFixed(2)}s`;
      squares.push(square);
    }
  }
  $('blanket').replaceChildren(...squares);
}

let stopMaking;
function crochetBlanket() {
  clearTimeout(stopMaking);
  for (const id of ['blanket', 'photos']) {
    $(id).classList.remove('making');
    void $(id).offsetWidth; // Restarts the animation.
    $(id).classList.add('making');
  }
  stopMaking = setTimeout(() => ['blanket', 'photos'].forEach((id) => $(id).classList.remove('making')), 4500);
}

let latestRender = 0;
async function render() {
  try {
    await draw();
  } catch (error) {
    showHello({
      title: ['title-start', "Birbs couldn't start"],
      text: 'Check your connection, then try again.',
      button: ['button-again', 'Try again'],
      onTap: () => location.reload(),
      note: error.message,
    });
  }
}

async function draw() {
  const turn = ++latestRender;
  if (isApple && !installed()) {
    return showHello({
      text: 'Get a ping whenever @birbsatbrown hides a new one.',
      note: 'First, put Birbs on your home screen: in Safari, tap Share, then Add to Home Screen. Then open it from there.',
    });
  }
  if (!('PushManager' in window) || !('serviceWorker' in navigator)) {
    return showHello({ title: ['title-unavailable', "Alerts won't work here"], text: 'Birbs needs an iPhone on iOS 16.4 or later.' });
  }

  await navigator.serviceWorker.register('sw.js');
  const registration = await navigator.serviceWorker.ready;
  registration.active?.postMessage('save-art');
  const setup = await readJson('setup', null);
  const subscription = await registration.pushManager.getSubscription();
  if (turn !== latestRender) return;
  if (!setup || !subscription || Notification.permission !== 'granted') {
    return showHello({
      title: setup && ['title-stopped', 'Alerts stopped working'],
      text: setup
        ? 'Turn them on again, then connect your Mac with the new code.'
        : 'Get a ping whenever @birbsatbrown hides a new one.',
      button: ['button-on', 'Turn on alerts'],
      onTap: turnOn,
    });
  }

  const birbs = await listBirbs();
  if (!birbs.length) return showConnect(JSON.stringify(setup));

  const figures = await Promise.all(birbs.map(photoFigure));
  if (turn !== latestRender) return;
  $('photos').replaceChildren(...figures);
  const opening = $('photos').hidden || wanted;
  show(['blanket', 'photos'], '#fff1dc');
  if (opening) crochetBlanket();
  (figures.find((f) => f.id === wanted) || figures[0]).scrollIntoView();
  wanted = '';
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (event) => {
    wanted = event.data.show;
    render();
  });
}
addEventListener('hashchange', () => {
  wanted = location.hash.slice(1);
  render();
});
document.addEventListener('visibilitychange', async () => {
  // Skips the setup screens, so switching apps doesn't wipe a message there.
  if (!document.hidden && !$('photos').hidden) render();
  else if (!document.hidden && (await listBirbs()).length) render();
});
addEventListener('resize', layBlanket);
document.addEventListener('pointerdown', (event) => {
  const birb = event.target.closest('.birb');
  if (!birb) return;
  birb.classList.remove('boop');
  void birb.offsetWidth;
  birb.classList.add('boop');
});
document.addEventListener('animationend', (event) => event.target.classList.remove('boop'));
layBlanket();
render();
