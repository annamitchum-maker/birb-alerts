const $ = (id) => document.getElementById(id);
const urls = new Map();
let wanted = location.hash.slice(1);

const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const isApple = /iPhone|iPad/.test(navigator.userAgent);

function toUrlBase64(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function showSetup({ title, text, button, onTap, code, note = '' }) {
  $('photos').hidden = true;
  $('setup').hidden = false;
  $('title').textContent = title;
  $('text').textContent = text;
  $('note').textContent = note;
  $('action').hidden = !button;
  $('action').textContent = button || '';
  $('action').disabled = false;
  $('action').onclick = onTap || null;
  $('code').hidden = !code;
  $('code').value = code || '';
}

// Makes this phone's own keys, so the setup code is all the Mac needs.
async function turnOn() {
  $('action').disabled = true;
  try {
    if (await Notification.requestPermission() !== 'granted') {
      return showSetup({
        title: 'Notifications are off',
        text: 'Open the Settings app, tap Notifications, then Birbs, and allow them. Then come back here.',
        button: 'Try again',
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
    $('note').textContent = 'Copied. Now run the connect command on your Mac.';
  } catch {
    $('code').focus();
    $('code').select();
    $('note').textContent = 'Copy the selected text yourself.';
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
    figure.append(img);
  } catch {
    const p = document.createElement('p');
    p.textContent = birb.url
      ? "A new birb was posted, but its photo didn't load. Check your connection and reopen the app."
      : "A new birb was posted, but its photo couldn't be fetched.";
    figure.append(p);
  }
  return figure;
}

let latestRender = 0;
async function render() {
  try {
    await draw();
  } catch (error) {
    showSetup({
      title: "Birbs couldn't start",
      text: 'Check your connection, then try again.',
      button: 'Try again',
      onTap: () => location.reload(),
      note: error.message,
    });
  }
}

async function draw() {
  const turn = ++latestRender;
  if (isApple && !installed()) {
    return showSetup({
      title: 'Put Birbs on your home screen',
      text: 'In Safari, tap Share, then Add to Home Screen. Open Birbs from the new icon to finish.',
    });
  }
  if (!('PushManager' in window) || !('serviceWorker' in navigator)) {
    return showSetup({ title: "Alerts aren't available here", text: 'This needs an iPhone on iOS 16.4 or later.' });
  }

  await navigator.serviceWorker.register('sw.js');
  const registration = await navigator.serviceWorker.ready;
  const setup = await readJson('setup', null);
  const subscription = await registration.pushManager.getSubscription();
  if (turn !== latestRender) return;
  if (!setup || !subscription || Notification.permission !== 'granted') {
    return showSetup({
      title: setup ? 'Alerts stopped working' : 'Get told when birbs drop',
      text: setup
        ? 'Turn them on again, then connect your Mac with the new setup code.'
        : 'You get an alert when @birbsatbrown posts. Tapping it shows the photo and nothing else.',
      button: 'Turn on alerts',
      onTap: turnOn,
    });
  }

  const birbs = await listBirbs();
  if (!birbs.length) {
    return showSetup({
      title: 'One last step',
      text: 'Copy this code to your Mac and run the connect command there. Keep the code private. Photos appear here after the first alert.',
      code: JSON.stringify(setup),
      button: 'Copy setup code',
      onTap: copyCode,
    });
  }

  const figures = await Promise.all(birbs.map(photoFigure));
  if (turn !== latestRender) return;
  $('photos').replaceChildren(...figures);
  $('setup').hidden = true;
  $('photos').hidden = false;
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
render();
