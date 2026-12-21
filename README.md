# Birb alerts

Sends an iPhone alert when @birbsatbrown posts. Tapping it shows only the photo.

A Mac opens the public profile in a hidden, logged-out Chrome window every 3 minutes while it is
awake. When there is a new post, it alerts the home-screen app in `docs`, which GitHub Pages hosts.
The checker can't run on GitHub because Instagram blocks GitHub's servers.

- `docs/`: the home-screen app
- `checker/`: the part that runs on the Mac

## Connect an iPhone

1. Open https://annamitchum-maker.github.io/birb-alerts/ in Safari. Tap **Share > Add to Home Screen**.
2. Open Birbs from the new icon, tap **Turn on alerts**, then **Copy code**.
3. Get the code onto the Mac's clipboard and run this in Terminal:

   ~/Library/Application\ Support/BirbAlerts/connect

The setup code is private. Repeat these steps if the app is deleted or alerts stop working.

## On the Mac

Everything is in `~/Library/Application Support/BirbAlerts`. `birbs.log` lists alerts and problems.
To stop the checks and remove everything, run `uninstall` in that folder.

## Changing the app

Phones save the app's files so it opens quickly. After changing anything in `docs`, also change the
`LOOK` name at the top of `docs/sw.js`, or phones keep showing the old version.
