# YouTube Tab Cruncher

A Chrome extension that turns a window full of YouTube tabs into a playlist. It walks through each tab, shows you the video, adds it to the playlist you picked and closes the tab. You keep the videos and lose the clutter.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Manifest V3](https://img.shields.io/badge/manifest-v3-4285F4.svg)
![Chrome 114+](https://img.shields.io/badge/Chrome-114%2B-4285F4.svg)

## The problem

You find an interesting YouTube channel. You open a handful of videos that look worth watching later. Maybe you do the same thing with a few more channels. Now you've got 40 tabs and Chrome is using half your memory on videos you haven't watched yet.

You could go through them one by one, add each to the right playlist and close the tab. But that takes forever, so the tabs sit there.

This extension turns open tabs into a playlist. Pick a destination, hit Go, and it walks through each tab with a short countdown. You watch them go by and only step in when something needs a different playlist or doesn't belong. Everything else gets added and closed automatically. You end up with a backlog you can come back to whenever, and your browser gets its memory back.

## How it works

1. **Scan.** Click the extension icon to open the side panel, pick a default playlist and click **Scan Tabs**. The extension reads the tabs in the current window and loads your playlists so it knows which videos you've already saved.
2. **Preview.** See how many YouTube videos and other tabs are in the window before anything happens. Click **Go** to start or **Cancel** to back out.
3. **Review.** The extension brings each tab to the front, in tab order, with a countdown. The video is paused so nothing plays. If the video is already in one of your playlists, a banner names the playlists.
4. **Act.** When the countdown ends, the video is added to your default playlist and the tab closes. If the playlist already has the video, it is skipped instead of added twice. You can also step in:
   - **Continue** adds the video now without waiting for the countdown.
   - **Skip** closes the tab without adding the video anywhere.
   - **Remove from all playlists & skip** removes the video from every playlist that holds it, then closes the tab.
   - **Pause** stops the countdown. While paused you can add the video to the default playlist, add it to a different playlist, skip it, remove it, or cancel the whole run.
5. **Done.** A results screen lists every video and what happened to it. Each video links back to YouTube, and you can add any of them to another playlist with one click.

A tab counts as a YouTube video when it is a `youtube.com/watch`, `/shorts/` or `/live/` page, or a `youtu.be` short link. When the review reaches any other tab (the YouTube home page, a channel page, another site), it stops. Deal with that tab however you like, then click **Resume** to jump to the next video, or **Finish & show results** to end the run. Tabs that aren't videos are never closed.

## Features

- Side panel that stays open while the tabs change
- Review countdown from 1 to 15 seconds, adjustable while a run is going
- Banner showing which of your playlists already contain the current video
- Videos a playlist already has are skipped, not added twice, even when the same video is open in two tabs
- Pauses each video as its tab comes to the front
- Preview of YouTube and other tab counts before anything is added or closed
- Per-playlist cache that only re-reads playlists whose item count changed
- Toast notifications for adds, removals, errors and already-saved skips
- Live quota bar with remaining API units and an estimate of adds left
- Stops cleanly with a countdown to the reset when the daily API quota runs out
- `Alt+P` shortcut to pause, changeable in `chrome://extensions/shortcuts`
- Remembers your last default playlist and review time
- Remove a video from all of your playlists in one click
- Add any processed video to another playlist from the history or results list

## Requirements

- Google Chrome 114 or later, signed in to the Google account that owns your playlists. The extension signs in through Chrome, so Chrome itself has to be signed in.
- A Google account with at least one YouTube playlist.
- A Google Cloud project with the YouTube Data API v3 enabled. It's free and needs no billing account.

The extension isn't on the Chrome Web Store. You load it from a folder on your computer, and it talks to Google with an OAuth client that you create in your own Cloud project.

## Setup

Setup goes back and forth between the Google Cloud console and Chrome once, because the OAuth client needs the extension's ID and Chrome only assigns that ID when you load the extension. This order works:

### Step 1: Create a Google Cloud project and enable the API

1. Open the [Google Cloud console](https://console.cloud.google.com/), open the project picker at the top and create a new project.
2. Go to **APIs & Services > Library**, search for **YouTube Data API v3**, open it and click **Enable**.

### Step 2: Set up the Google Auth Platform

1. Open the [Google Auth Platform](https://console.cloud.google.com/auth/overview) and click **Get started**.
2. **App information:** enter an app name and choose your email as the user support email. Google doesn't allow app names that could be confused with its own products, so a name like `Tab Cruncher` is safer than one that starts with "YouTube".
3. **Audience:** choose **External**.
4. **Contact information:** enter your email.
5. **Finish:** agree to the Google API Services User Data Policy and click **Create**.
6. Open **Audience**. Under **Test users**, click **Add users**, enter the Google account that Chrome is signed in to and save. Leave the publishing status on **Testing**.
7. Open **Data Access**, click **Add or remove scopes**, add `https://www.googleapis.com/auth/youtube` (it's listed under YouTube Data API v3, or paste it into the manual entry box), then click **Update** and **Save**.

### Step 3: Load the extension to get its ID

```bash
git clone https://github.com/simmeringc/youtube-tab-cruncher.git
cd youtube-tab-cruncher
./setup.sh
```

`setup.sh` creates `.env` from `.env.example` and writes `manifest.json`. The example client ID is enough for Chrome to load the extension.

1. Go to `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the `youtube-tab-cruncher` folder.
4. Copy the **ID** shown on the extension's card. It's 32 lowercase letters.

### Step 4: Create the OAuth client

1. Back in the Google Auth Platform, open **Clients** and click **Create client**.
2. For **Application type**, choose **Chrome Extension**.
3. Give it a name, paste the extension ID into **Item ID** and click **Create**.
4. Copy the **Client ID**. It looks like `123456789-abc123.apps.googleusercontent.com`. Chrome extension clients don't use a client secret.

### Step 5: Add the client ID

Open `.env` and replace the example value:

```bash
OAUTH_CLIENT_ID=123456789-abc123.apps.googleusercontent.com
```

Then regenerate the manifest:

```bash
./setup.sh
```

On `chrome://extensions`, click the reload button on the extension's card.

### Step 6: Sign in

1. Click the extension icon in the toolbar to open the side panel. Pin the extension from the puzzle-piece menu if you don't see the icon.
2. Click **Sign in with Google** and pick the test user account.
3. Google warns that the app hasn't been verified, because it's your own app in Testing. Continue past the warning and allow access to your YouTube account.
4. Choose a default playlist, set the review time and click **Scan Tabs**.

While the app stays in Testing, Google expires your consent 7 days after you grant it. When that happens, a request fails with a sign-in error or Chrome asks for access again. Approve it again, or click **Sign in with Google**, and you're set for another 7 days.

## Using it

**Setup screen**

| Control | What it does |
|---|---|
| Default playlist | Where videos go when the countdown ends. Remembered between sessions. |
| Review time | Seconds each video stays on screen before it's added, from 1 to 15. Default 3. |
| Scan Tabs | Reads the current window's tabs and your playlists, then shows the preview. |
| Cache | Shows how many playlists and videos are cached. **Clear cache** forces the next scan to re-read every playlist. |

**During a run**

| Control | When | What it does |
|---|---|---|
| `-` / `+` | Reviewing | Changes the review time and restarts the countdown for the current video. |
| Pause or `Alt+P` | Reviewing | Stops the countdown on the current video. |
| Continue | Reviewing | Adds the video to the default playlist now and closes the tab. |
| Skip | Reviewing or paused | Closes the tab without adding the video. |
| Remove from all playlists & skip | Reviewing or paused | Removes the video from every playlist that holds it, then closes the tab. |
| Add to default playlist | Paused | Adds the video to the default playlist and closes the tab. |
| Add to this playlist | Paused | Adds the video to the playlist picked in the drop-down and closes the tab. |
| Cancel run & start over | Paused | Discards the run after a confirmation and returns to setup. Already-added videos stay added. |
| Resume | Stopped | Jumps to the next YouTube video, leaving the other tabs open. |
| Finish & show results | Stopped | Ends the run and shows the results. |
| `+` next to a processed video | History and results | Adds that video to the playlist picked in **Re-add to**, or shows `dup` if that playlist already has it. |

When some playlists came from the cache, the preview says how many and offers **Force full refresh**, which re-reads every playlist before the run starts.

If a tab was discarded by Chrome to save memory, the extension reloads it and waits up to 10 seconds. A tab that doesn't load in time is logged as an error and the run moves on.

## API quota

The extension uses the YouTube Data API v3. Google gives every project 10,000 units a day for free, and the quota resets at midnight Pacific Time.

### Unit costs

| Operation | Units | When |
|---|---|---|
| List your playlists | 1 per page of 50 | Opening the panel and every scan |
| List a playlist's videos | 1 per page of 50 | Scanning a playlist that isn't cached or has changed |
| Add a video to a playlist | 50 | Every add |
| Remove a video from a playlist | 51 per playlist | Looking up the playlist item (1), then deleting it (50) |

That works out to about 200 adds a day. The cache keeps repeat scans cheap because unchanged playlists aren't re-read. Google charges at least 1 unit for a request that fails, so the extension counts a failed request as 1 unit.

### Monitoring

A quota bar at the bottom of the panel shows the extension's own count:

```
8,450 / 10,000 units remaining (~169 adds left)
```

The bar turns yellow at 70% used and red at 90%. It's an estimate kept in this Chrome profile, so it doesn't include requests from other apps in the same Cloud project. For Google's exact numbers, open **APIs & Services > YouTube Data API v3 > Quotas** in the [Cloud console](https://console.cloud.google.com/apis/api/youtube.googleapis.com/quotas).

When Google reports that the quota is used up, the run stops and the panel shows a countdown to the reset, with links to your quota usage and the quota docs.

### Getting more quota

YouTube quota increases go through Google's [YouTube API Services quota extension form](https://support.google.com/youtube/contact/yt_api_form). See [Quota costs](https://developers.google.com/youtube/data/determine_quota_cost) for the price of every API method.

## Configuration

| Setting | Where | Default |
|---|---|---|
| OAuth client ID | `.env`, then `./setup.sh` | Example value that loads but can't sign in |
| Default playlist | Setup screen | Your first playlist, then the last one you used |
| Review time | Setup screen or `-` / `+` during a run | 3 seconds |
| Pause shortcut | `chrome://extensions/shortcuts` | `Alt+P` |
| Playlist cache | Setup screen (**Clear cache**) or preview (**Force full refresh**) | Kept until cleared |

## Privacy

- The extension reads the URL and title of each tab in the window you scan. It only uses them to find YouTube videos and show what's being reviewed.
- Apart from Chrome's own Google sign-in, it talks to two places: the YouTube Data API (`www.googleapis.com`) with your own OAuth client, and `img.youtube.com` for video thumbnails. Nothing goes to any other server.
- Everything it keeps stays in Chrome's extension storage on your computer: the playlist cache (playlist IDs, titles, item counts and video IDs), your default playlist and review time, the quota count, and the current run's tab list and results.
- Sign-in is handled by Chrome's identity API. The extension never sees your password and keeps the access token in memory only.
- To remove everything, uninstall the extension. To revoke access, remove the app at [myaccount.google.com/connections](https://myaccount.google.com/connections).

Permissions it asks for:

| Permission | Why |
|---|---|
| `identity` | Sign in with your Google account through Chrome |
| `tabs` | Read tab URLs and titles, bring each tab to the front and close it |
| `scripting` and access to `youtube.com` | Inject the small script that pauses the video |
| `sidePanel` | Show the panel |
| `storage` | Keep the cache, settings and run state |
| `alarms` | Keep the run moving and time out tabs that don't load |

## Troubleshooting

**"Error: The user turned off browser signin"**
Chrome itself isn't signed in to a Google account. Sign in to Chrome (profile menu, top right), then click **Sign in with Google** again.

**"Google hasn't verified this app" when signing in**
Expected for your own app in Testing. Continue past it. You'll see it again each time Google asks for consent.

**Sign-in error after about a week**
Consent for an app in Testing expires after 7 days. Click **Sign in with Google** and approve again.

**"Access blocked" or an error that the app isn't available**
The account you're signing in with isn't on the test user list. Add it under **Google Auth Platform > Audience > Test users**.

**Sign-in fails right after setup**
Check that the client ID in `.env` matches the one in **Google Auth Platform > Clients**, that its Item ID matches the ID on `chrome://extensions`, and that you ran `./setup.sh` and reloaded the extension afterward.

**Extension ID changed**
An unpacked extension's ID depends on the folder it was loaded from. If you move or re-clone the folder, update the Item ID on your OAuth client to the new ID.

**Quota exceeded**
You've used the 10,000 daily units. The panel shows when the quota resets (midnight Pacific Time). Come back after the reset or request more quota.

**Videos keep playing after the tab switches**
The extension pauses the video and keeps re-pausing it for 5 seconds, but YouTube can still restart playback sometimes. A longer review time gives the page more time to settle.

**Watch Later isn't in the playlist list**
YouTube's API doesn't give apps access to Watch Later, so it can't be a destination. Use a regular playlist instead.

**A playlist's videos seem out of date**
The cache re-reads a playlist only when its item count changes. If videos were added and removed in equal numbers, the count stays the same. Click **Force full refresh** on the preview or **Clear cache** on the setup screen.

## Project structure

```
manifest.template.json     # MV3 manifest with a client ID placeholder
setup.sh                   # Creates .env if needed and writes manifest.json
.env.example               # Example OAuth client ID
background/
  service-worker.js        # Message router and Chrome event listeners
  state-machine.js         # Run state machine: tab iteration, adds, skips, removes
  youtube-api.js           # Sign-in, YouTube Data API calls, playlist cache, quota count
  tab-manager.js           # Tab queries and video ID parsing
content/
  pause-video.js           # Injected into YouTube tabs to pause playback
panel/
  panel.html               # Side panel markup
  panel.css                # Styles
  panel.js                 # Rendering and button handlers
assets/
  icon16.png               # Toolbar and extension icons
  icon32.png
  icon48.png
  icon128.png
  icon.svg                 # Vector source for the icon
  logo.png                 # README logo
```

`manifest.json` and `.env` are generated or personal and are ignored by git.

The service worker runs the state machine (`idle > loading > preview > starting > reviewing > paused or stopped > complete`). State lives in `chrome.storage.session`, so a run survives the service worker going to sleep, and updates reach the side panel over a `chrome.runtime.connect` port. A repeating alarm keeps the run moving if the worker restarts mid-countdown.

Playlists are cached one by one in `chrome.storage.local`. Each scan lists your playlists, compares each item count with the cache and re-reads only the playlists that changed. A playlist is cached only after all of its pages load. Quota errors and expired sign-ins stop the scan with a message instead of leaving partial data behind.

## License

[MIT](LICENSE) © 2026 Conner Simmering
