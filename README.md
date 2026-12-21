# Birb alerts

Sends an iPhone alert when @birbsatbrown posts. Tapping it shows only the photo.

GitHub opens the public profile in a logged-out browser about every 5 minutes. When there is a
new post, it saves an encrypted copy of the photo here and sends the key to the phone.

## Setup

1. Create a **public** GitHub repository named `birb-alerts` and add these files to its `main` branch.
   Finder hides the `.github` folder, so on GitHub choose **Add file > Create new file**, name it
   `.github/workflows/birbs.yml`, and paste that file's contents.
2. **Actions > Check for birbs > Run workflow**, with the test box unticked. When it finishes, open the
   run and look for "Instagram showed 12 posts". If it says no posts appeared, Instagram is
   blocking GitHub's servers, so stop here.
3. **Settings > Pages**: deploy from branch `main`, folder `/docs`.
4. On the iPhone, open `https://YOUR-USERNAME.github.io/birb-alerts/` in Safari. Tap
   **Share > Add to Home Screen**, open Birbs from the new icon, and tap **Turn on alerts**.
5. Tap **Copy setup code**. On GitHub, go to **Settings > Secrets and variables > Actions >
   New repository secret**. Name it `BIRB_PHONE` and paste the code. Never put the code anywhere else.
6. Run the workflow again with the test box ticked. The newest birb should arrive on the phone.

## Good to know

- GitHub sometimes delays or skips scheduled checks when it is busy.
- After 6 failed checks in a row the phone gets a "Birb alerts paused" message.
- GitHub turns off schedules after 60 days without repository activity, such as over the summer.
  It emails first. Turn the schedule back on from the Actions tab.
- Deleting the app from the phone ends its alerts. Repeat steps 4 and 5 to restore them.
