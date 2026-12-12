<p align="center">
  <a href="assets/youtube-tab-cruncher-wordmark-light.svg">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="assets/youtube-tab-cruncher-wordmark-dark.svg">
      <img src="assets/youtube-tab-cruncher-wordmark-light.svg" alt="YouTube Tab Cruncher" height="120">
    </picture>
  </a>
</p>

<h1 align="center">Turn Open YouTube Tabs into a Playlist in Chrome</h1>

<p align="center">
  <a href="https://github.com/simmeringc/youtube-tab-cruncher/actions/workflows/ci.yml"><img src="https://github.com/simmeringc/youtube-tab-cruncher/actions/workflows/ci.yml/badge.svg?branch=main" alt="Offline tests"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/Chrome-114%2B-4285F4.svg" alt="Chrome 114+">
  <img src="https://img.shields.io/badge/YouTube%20Data%20API-v3-FF0000.svg" alt="YouTube Data API v3">
</p>

Pick a destination playlist, hit **Go**, and the extension walks through each tab with a short countdown. It shows you the video, adds it to the playlist you picked and closes the tab. You only step in when a video needs a different playlist or doesn't belong. Everything else is added and closed automatically.

<p align="center">
  <a href="https://raw.githubusercontent.com/simmeringc/youtube-tab-cruncher/main/assets/screenshot.png">
    <img src="assets/screenshot.png" alt="The side panel reviewing a video with a countdown, an already-in-playlist banner and a history of processed videos">
  </a>
</p>

## Contents

1. [How it works](#how-it-works)
2. [Features](#features)
3. [Requirements](#requirements)
4. [Getting started](#getting-started)
5. [Usage](#usage)
6. [API quota](#api-quota)
7. [Privacy](#privacy)
8. [Troubleshooting](#troubleshooting)
9. [Project structure](#project-structure)

## How it works

1. **Scan:** Click the extension icon to open the side panel, pick a default playlist and click **Scan Tabs**. The extension reads the tabs in the current window and loads your playlists.
2. **Preview:** See how many YouTube videos and other tabs the window holds. Click **Go** to start or **Cancel** to back out.
3. **Review:** Each tab comes to the front in tab order, paused, with a countdown. A banner names any playlists that already hold the video.
4. **Act:** When the countdown ends, the video is added to your default playlist and the tab closes. If the playlist already has the video, it is skipped instead of added twice. You can step in at any point:
   - **Continue:** adds the video now without waiting.
   - **Skip:** closes the tab without adding the video.
   - **Remove from all playlists** pauses the countdown and shows the video and playlists for confirmation.
   - **Pause:** stops the countdown so you can add the video to the default playlist or a different one, skip it, remove it or cancel the run.
5. **Done:** Results show the number of tabs added, skipped, removed and failed, including zero counts. Each links back to YouTube, and you can add any of them to another playlist with one click.

A tab counts as a video when it is a `youtube.com/watch`, `/shorts/` or `/live/` page, or a `youtu.be` short link. When the review reaches any other tab, such as the YouTube home page or another site, it stops and leaves that tab open. Deal with it, then click **Resume** to jump to the next video or **Finish & show results** to end the run.

```mermaid
stateDiagram-v2
    [*] --> Setup
    Setup --> Scanning
    Scanning --> Preview
    Scanning --> Setup: Scan failed
    Preview --> Setup: Cancel
    Preview --> Next: Go
    Next --> Reviewing: Video
    Next --> Stopped: Other tab
    Stopped --> Next: Resume
    Stopped --> Results: Finish
    Reviewing --> Next: Added or skipped
    Reviewing --> Paused: Pause, choose playlist, remove or add failed
    Paused --> Confirm: Remove from all playlists
    Confirm --> Paused: Cancel or removal failed
    Confirm --> Next: Removal finished
    Paused --> Next: Added or skipped
    Paused --> Setup: Cancel run
    Next --> Results: No tabs left
    Reviewing --> Results: Quota reached
    Paused --> Results: Quota reached
    Confirm --> Results: Quota reached
    Results --> Setup: Start Over
```

## Features

- **Side panel:** The controls stay open while the tabs change.
- **Review countdown:** From 1 to 15 seconds, adjustable while a run is going.
- **Already-saved check:** A banner shows which of your playlists hold the current video, and videos a playlist already has are skipped, even when the same video is open in two tabs.
- **Autoplay stopped:** Each video is paused as its tab comes forward.
- **Preview:** Counts of YouTube and other tabs before anything is added or closed.
- **Playlist cache:** Scans reuse unchanged playlists and refresh playlists touched by an add or removal.
- **Quota bar:** Remaining API units and an estimate of adds left, with a clean stop and a countdown to the reset when the daily quota runs out.
- **Shortcuts** let you pause, continue, skip or focus the playlist picker from the panel.
- **Remove everywhere:** Check the playlists found by the scan before removing every copy of a video.
- **Re-add:** Add any processed video to another playlist from the history or results list.
- **Memory:** Your last default playlist and review time are remembered.

## Requirements

- Google Chrome 114 or later, signed in to the Google account that owns your playlists. The extension signs in through Chrome.
- At least one YouTube playlist on that account.
- A Google Cloud project with the YouTube Data API v3 enabled. It's free and needs no billing account.

The extension isn't on the Chrome Web Store. You load it from a folder on your computer and it talks to Google with an OAuth client you create in your own Cloud project.

## Getting started

The OAuth client needs the extension's ID, and Chrome only assigns that ID when you load the extension. This order works:

### Step 1: Create a Google Cloud project and enable the API

1. Open the [Google Cloud console](https://console.cloud.google.com/) and create a new project from the project picker.
2. Go to **APIs & Services > Library**, search for **YouTube Data API v3**, open it and click **Enable**.

### Step 2: Set up the Google Auth Platform

1. Open the [Google Auth Platform](https://console.cloud.google.com/auth/overview) and click **Get started**.
2. **App information:** enter an app name and choose your email as the user support email. Google rejects app names that could be confused with its own products, so a name like `Tab Cruncher` is safer than one that starts with "YouTube".
3. **Audience:** choose **External**.
4. **Contact information:** enter your email.
5. **Finish:** agree to the Google API Services User Data Policy and click **Create**.
6. Open **Audience**. Under **Test users**, click **Add users**, enter the Google account Chrome is signed in to and save. Leave the publishing status on **Testing**.
7. Open **Data Access**, click **Add or remove scopes**, add `https://www.googleapis.com/auth/youtube` (listed under YouTube Data API v3, or paste it into the manual entry box), then click **Update** and **Save**.

### Step 3: Load the extension to get its ID

```bash
git clone https://github.com/simmeringc/youtube-tab-cruncher.git
cd youtube-tab-cruncher
./setup.sh
```

`setup.sh` creates `.env` from `.env.example` and writes `manifest.json`. The example client ID is enough for Chrome to load the extension.

1. Go to `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and select the `youtube-tab-cruncher` folder.
3. Copy the **ID** on the extension's card. It's 32 lowercase letters.

### Step 4: Create the OAuth client

1. In the Google Auth Platform, open **Clients** and click **Create client**.
2. For **Application type**, choose **Chrome Extension**.
3. Name it, paste the extension ID into **Item ID** and click **Create**.
4. Copy the **Client ID**. It looks like `123456789-abc123.apps.googleusercontent.com`. Chrome extension clients have no client secret.

### Step 5: Add the client ID

Put your client ID in `.env` and regenerate the manifest, then click the reload button on the extension's card at `chrome://extensions`:

```bash
echo "OAUTH_CLIENT_ID=123456789-abc123.apps.googleusercontent.com" > .env
./setup.sh
```

### Step 6: Sign in

1. Click the extension icon to open the side panel. Pin the extension from the puzzle-piece menu if you don't see it.
2. Click **Sign in with Google** and pick the test user account.
3. Google warns that the app isn't verified, because it's your own app in Testing. Continue past the warning and allow access to your YouTube account.
4. Choose a default playlist, set the review time and click **Scan Tabs**.

While the app is in Testing, Google expires your consent 7 days after you grant it. When that happens, requests fail with a sign-in error or Chrome asks for access again. Click **Sign in with Google** and approve to get another 7 days.

## Usage

### Setup screen

| Control | What it does |
|---|---|
| Default playlist | Where videos go when the countdown ends. Remembered between sessions. |
| Review time | Seconds each video stays on screen before it's added, from 1 to 15. Default 3. |
| Scan Tabs | Reads the current window's tabs and your playlists, then shows the preview. |
| Cache | Shows how many playlists and videos are cached. **Clear cache** makes the next scan re-read every playlist. |

When some playlists came from the cache, the preview says how many and offers **Force full refresh**, which re-reads every playlist before the run starts.

### During a run

With focus in the side panel, press `P` to pause, `C` to add to the default playlist now, `S` to skip or `L` to pause and focus the playlist picker. Single-letter shortcuts stay off in fields, menus and dialogs. Use the arrow keys to pick a playlist, then Tab to **Add to this playlist** and press Enter. The existing Chrome shortcut `Alt+P` also pauses and can be changed at `chrome://extensions/shortcuts`.

| Control | When | What it does |
|---|---|---|
| `-` / `+` | Reviewing | Changes the review time and restarts the countdown for this video. |
| Pause or `Alt+P` | Reviewing | Stops the countdown. |
| Continue | Reviewing | Adds the video to the default playlist now and closes the tab. |
| Skip | Reviewing or paused | Closes the tab without adding the video. |
| Remove from all playlists | Reviewing or paused | Pauses first. Check the title, video ID and playlist names. **Remove and close tab** confirms. **Keep paused** or Esc leaves the tab open. |
| Add to default playlist | Paused | Adds the video to the default playlist and closes the tab. |
| Add to this playlist | Paused | Adds the video to the playlist picked in the drop-down and closes the tab. |
| Cancel run & start over | Paused | Discards the run after a confirmation. Videos already added stay added. |
| Resume | Stopped | Jumps to the next YouTube video and leaves the other tabs open. |
| Finish & show results | Stopped | Ends the run and shows the results. |
| `+` next to a processed video | History and results | Adds that video to the playlist picked in **Re-add to**, or shows `dup` if it's already there. |

If an add or removal fails, the tab stays open. Try the action again or skip. A removal retry checks only the remaining playlists. A successful retry replaces the failed row, so each tab counts once. An already absent video counts as skipped. If quota runs out, the run ends with a failed row. Scan again after the reset.

If Chrome discarded a tab to save memory, the extension reloads it and waits up to 10 seconds. A tab that doesn't load in time is logged as an error and the run moves on.

## API quota

The extension uses the YouTube Data API v3. Google gives each project 10,000 units a day for free, reset at midnight Pacific Time.

| Operation | Units | When |
|---|---|---|
| List your playlists | 1 per page of 50 | Opening the panel and every scan |
| List a playlist's videos | 1 per page of 50 | Scanning a playlist that isn't cached or has changed |
| Add a video to a playlist | 50 | Every add |
| Remove a video from a playlist | 1 per lookup page, 50 per copy | Finding matching items, then deleting each copy |

That works out to about 200 adds a day. Google charges at least 1 unit for a request that fails, so a failed request counts as 1 unit.

The bar at the bottom of the panel shows the extension's own count, for example `8,450 / 10,000 units remaining (~169 adds left)`. It turns yellow at 70% used and red at 90%. It's an estimate kept in this Chrome profile, so it leaves out other apps in the same Cloud project. For Google's exact numbers, open **APIs & Services > YouTube Data API v3 > Quotas** in the [Cloud console](https://console.cloud.google.com/apis/api/youtube.googleapis.com/quotas).

When Google reports the quota used up, the run stops and the panel shows a countdown to the reset with links to your usage and the quota docs. To get more, use Google's [quota extension form](https://support.google.com/youtube/contact/yt_api_form). See [Quota costs](https://developers.google.com/youtube/data/determine_quota_cost) for every method's price.

## Privacy

- **Tabs:** The extension reads the URL and title of each tab in the window you scan, only to find YouTube videos and show what's being reviewed.
- **Network:** Apart from Chrome's own Google sign-in, it talks to two places: the YouTube Data API (`www.googleapis.com`) with your own OAuth client, and `img.youtube.com` for thumbnails.
- **Storage:** Everything stays in Chrome's extension storage on your computer: the playlist cache (IDs, titles, item counts, video IDs), your default playlist and review time, the quota count, and the current run's tab list and results.
- **Sign-in:** Chrome's identity API handles it. The extension never sees your password and keeps the access token in memory only.
- **Removal:** Uninstall the extension to delete its data. To revoke access, remove the app at [myaccount.google.com/connections](https://myaccount.google.com/connections).

| Permission | Why |
|---|---|
| `identity` | Sign in with your Google account through Chrome |
| `tabs` | Read tab URLs and titles, bring each tab forward and close it |
| `scripting` and access to `youtube.com` | Inject the small script that pauses the video |
| `sidePanel` | Show the panel |
| `storage` | Keep the cache, settings and run state |
| `alarms` | Keep the run moving and time out tabs that don't load |

## Troubleshooting

- **Browser sign-in is off:** The panel says "The user turned off browser signin" when Chrome itself isn't signed in to a Google account. Sign in to Chrome from the profile menu, then try again.
- **App not verified:** Google shows this for your own app in Testing. Continue past it. It appears whenever Google asks for consent.
- **Sign-in fails after about a week:** Consent in Testing expires after 7 days. Click **Sign in with Google** and approve again.
- **Access blocked:** The account isn't on the test user list. Add it under **Google Auth Platform > Audience > Test users**.
- **Sign-in fails right after setup:** Check that the client ID in `.env` matches **Google Auth Platform > Clients**, that its Item ID matches the ID on `chrome://extensions`, and that you ran `./setup.sh` and reloaded the extension.
- **Extension ID changed:** An unpacked extension's ID depends on its folder. If you move or re-clone the folder, update the Item ID on your OAuth client.
- **A video failed to add:** The run pauses and leaves that tab open, with the error in the history row's tooltip. Add the video to a playlist or skip it to carry on. A dropped connection or an expired sign-in stops adds this way.
- **Quota exceeded:** You've used the 10,000 daily units. The panel shows when they reset. Come back then or request more.
- **Videos keep playing:** The extension re-pauses each video for 5 seconds, but YouTube can restart playback. A longer review time gives the page time to settle.
- **No Watch Later in the list:** YouTube's API doesn't give apps access to it, so use a regular playlist.
- **Playlist looks out of date:** Changes outside the extension can leave a cached playlist out of date. If videos were added and removed in equal numbers, click **Force full refresh** on the preview or **Clear cache** on the setup screen.

## Project structure

Run `node --test tests/*.test.mjs` with Node.js 24. The tests use fake Chrome storage, tabs, timers and API responses. They need no browser, credentials or package install. GitHub Actions runs the same tests and checks panel syntax.

```
.github/workflows/ci.yml # Offline checks on pushes and pull requests
tests/review.test.mjs # Review and playlist regression tests
manifest.template.json # MV3 manifest with a client ID placeholder
setup.sh # Creates .env if needed and writes manifest.json
.env.example # Example OAuth client ID
background/
  service-worker.js # Message router and Chrome event listeners
  state-machine.js # Run state machine: tab iteration, adds, skips, removes
  youtube-api.js # YouTube Data API calls, playlist cache, quota count
  tab-manager.js # Tab queries and video ID parsing
content/
  pause-video.js # Injected into YouTube tabs to pause playback
panel/
  panel.html # Side panel markup
  panel.css # Styles
  panel.js # Rendering and button handlers
assets/
  icon.svg # Vector source for the icons
  icon16.png # Extension icons (16, 32, 48 and 128 px)
  icon32.png
  icon48.png
  icon128.png
  logo.png # README logo
  screenshot.png # README screenshot
```

`manifest.json` and `.env` are generated or personal and ignored by git.

The service worker manages the [review flow](#how-it-works). State lives in `chrome.storage.session`, so a run survives the worker going to sleep, and updates reach the panel over a `chrome.runtime.connect` port. A repeating alarm keeps the run moving if the worker restarts mid-countdown.

Playlists are cached one by one in `chrome.storage.local`. A scan checks item counts and reloads changed or uncached playlists. Adds and removals invalidate the affected cache entries. A playlist is cached only after all its pages load, and quota errors or expired sign-ins stop the scan with a message instead of leaving partial data behind.
