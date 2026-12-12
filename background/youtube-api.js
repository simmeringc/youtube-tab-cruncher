// ── Quota Tracking ──────────────────────────────
// YouTube API costs: list=1, insert=50, delete=50 per call.
// Google charges at least 1 unit even for a request that fails, so a failed
// call is counted as 1 unit and only a successful call is counted at full cost.
const DAILY_QUOTA = 10000;

function getPacificDateString() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
}

async function getQuotaUsage() {
  const { quotaUsage } = await chrome.storage.local.get('quotaUsage');
  const today = getPacificDateString();
  if (quotaUsage && quotaUsage.date === today) {
    return quotaUsage;
  }
  return { units: 0, date: today };
}

async function trackQuota(units) {
  const usage = await getQuotaUsage();
  usage.units += units;
  await chrome.storage.local.set({ quotaUsage: usage });
}

async function trackRequest(res, cost) {
  await trackQuota(res.ok ? cost : 1);
}

export async function getQuotaStats() {
  const usage = await getQuotaUsage();
  return {
    used: usage.units,
    limit: DAILY_QUOTA,
    remaining: Math.max(0, DAILY_QUOTA - usage.units),
    date: usage.date,
  };
}

// ── Auth ─────────────────────────────────────────

let cachedToken = null;

export async function getAuthToken(interactive = true) {
  if (cachedToken) return cachedToken;
  const token = await chrome.identity.getAuthToken({ interactive });
  cachedToken = token.token;
  return cachedToken;
}

async function fetchWithAuth(url, options = {}) {
  let token = await getAuthToken();
  let response = await fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...options.headers },
  });

  if (response.status === 401) {
    await chrome.identity.removeCachedAuthToken({ token });
    cachedToken = null;
    token = await getAuthToken();
    response = await fetch(url, {
      ...options,
      headers: { Authorization: `Bearer ${token}`, ...options.headers },
    });
  }

  return response;
}

export async function fetchPlaylists() {
  const playlists = [];
  let pageToken = '';

  do {
    const url = `https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&mine=true&maxResults=50${pageToken ? `&pageToken=${pageToken}` : ''}`;
    const res = await fetchWithAuth(url);
    await trackRequest(res, 1); // playlists.list = 1 unit
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      checkForQuotaError(res, err);
      const msg = err.error?.message || `HTTP ${res.status}`;
      throw new Error(`Failed to fetch playlists: ${msg}`);
    }
    const data = await res.json();
    for (const item of data.items || []) {
      playlists.push({
        id: item.id,
        title: item.snippet.title,
        itemCount: item.contentDetails?.itemCount ?? -1,
      });
    }
    pageToken = data.nextPageToken || '';
  } while (pageToken);

  return playlists;
}

export class QuotaExceededError extends Error {
  constructor(message) {
    super(message);
    this.name = 'QuotaExceededError';
  }
}

// Called after a request has failed. Throws for quota and expired sign-in so
// the caller stops instead of carrying on with incomplete data.
async function throwIfFatal(res, action) {
  const errBody = await res.json().catch(() => ({}));
  checkForQuotaError(res, errBody);
  if (res.status === 401) {
    throw new Error(`Google sign-in expired while ${action}. Sign in again.`);
  }
  return errBody;
}

function checkForQuotaError(res, errBody) {
  if (res.status === 403) {
    const reason = errBody?.error?.errors?.[0]?.reason;
    const msg = errBody?.error?.message || '';
    if (reason === 'quotaExceeded' || reason === 'rateLimitExceeded' ||
        reason === 'dailyLimitExceeded' || msg.toLowerCase().includes('quota') ||
        msg.toLowerCase().includes('limit exceeded')) {
      throw new QuotaExceededError('YouTube API daily quota exceeded.');
    }
  }
}

export async function addVideoToPlaylist(playlistId, videoId) {
  const url = 'https://www.googleapis.com/youtube/v3/playlistItems?part=snippet';
  const body = {
    snippet: {
      playlistId,
      resourceId: { kind: 'youtube#video', videoId },
    },
  };

  await invalidatePlaylist(playlistId);
  const res = await fetchWithAuth(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  await trackRequest(res, 50); // playlistItems.insert = 50 units

  if (res.status === 409) {
    return { success: true, duplicate: true };
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    checkForQuotaError(res, err);
    if (res.status === 401) {
      throw new Error('Google sign-in expired while adding a video. Sign in again.');
    }
    throw new Error(err.error?.message || `API error ${res.status}`);
  }

  return { success: true, duplicate: false };
}

// Invalidate before writes, including writes whose response might be lost.
async function invalidatePlaylist(id) {
  const { playlistCache } = await chrome.storage.local.get('playlistCache');
  if (!playlistCache?.playlists?.[id]) return;
  delete playlistCache.playlists[id];
  await chrome.storage.local.set({ playlistCache });
}

export async function removeVideoFromPlaylist(videoId, playlistId) {
  await invalidatePlaylist(playlistId);
  const endpoint = 'https://www.googleapis.com/youtube/v3/playlistItems';
  const params = new URLSearchParams({ part: 'id', playlistId, videoId, maxResults: 50 });
  const ids = new Set();
  // Collect every copy before deleting so pagination doesn't shift.
  let page;
  do {
    const res = await fetchWithAuth(endpoint + '?' + params);
    await trackRequest(res, 1);
    if (!res.ok) {
      const body = await throwIfFatal(res, 'looking up a video');
      throw new Error(body.error?.message || 'Playlist lookup failed');
    }
    page = await res.json();
    if (!Array.isArray(page.items)) throw new Error('Incomplete playlist response');
    for (const item of page.items) {
      if (!item.id) throw new Error('Missing playlist item ID');
      ids.add(item.id);
    }
    if (page.nextPageToken) params.set('pageToken', page.nextPageToken);
  } while (page.nextPageToken);

  for (const id of ids) {
    const res = await fetchWithAuth(endpoint + '?id=' + encodeURIComponent(id), { method: 'DELETE' });
    await trackRequest(res, 50);
    if (!res.ok) {
      const body = await throwIfFatal(res, 'removing a video');
      throw new Error(body.error?.message || 'Playlist removal failed');
    }
  }
  return ids.size;
}

// No TTL: the cache lives until it is cleared or a full refresh is forced.

// Never let a partial scan drive duplicate checks or removal confirmation.
async function fetchPlaylistItems(playlistId) {
  const videoIds = [];
  let pageToken = '';
  do {
    const url = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${playlistId}&maxResults=50${pageToken ? `&pageToken=${pageToken}` : ''}`;
    const res = await fetchWithAuth(url);
    await trackRequest(res, 1); // playlistItems.list = 1 unit
    if (!res.ok) {
      await throwIfFatal(res, 'scanning your playlists');
      throw new Error('Could not scan every playlist. Try scanning again.');
    }
    const data = await res.json();
    for (const item of data.items || []) {
      const vid = item.snippet?.resourceId?.videoId;
      if (vid) videoIds.push(vid);
    }
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return videoIds;
}

export async function buildPlaylistMap(onProgress, forceRefresh = false) {
  // Load per-playlist cache
  const { playlistCache } = await chrome.storage.local.get('playlistCache');
  const cached = playlistCache?.playlists || {};
  const fullRefresh = forceRefresh;

  // Fetch current playlists with item counts
  const playlists = await fetchPlaylists();

  const newCache = {};
  const map = {};
  let reused = 0;
  let fetched = 0;

  for (let i = 0; i < playlists.length; i++) {
    const pl = playlists[i];
    const prev = cached[pl.id];

    // Reuse cache if item count matches and we're not forcing full refresh
    const canReuse = !fullRefresh && pl.itemCount >= 0 && prev && prev.itemCount === pl.itemCount;

    if (canReuse) {
      reused++;
      newCache[pl.id] = { ...prev, title: pl.title };
      if (onProgress) onProgress(i + 1, playlists.length, false, true);

      // Rebuild map from cached videoIds
      for (const vid of prev.videoIds) {
        if (!map[vid]) map[vid] = [];
        if (!map[vid].some(p => p.id === pl.id)) {
          map[vid].push({ id: pl.id, title: pl.title });
        }
      }
    } else {
      fetched++;
      if (onProgress) onProgress(i + 1, playlists.length, false, false);

      const videoIds = await fetchPlaylistItems(pl.id);
      newCache[pl.id] = { ...pl, videoIds };

      for (const vid of videoIds) {
        if (!map[vid]) map[vid] = [];
        if (!map[vid].some(p => p.id === pl.id)) {
          map[vid].push({ id: pl.id, title: pl.title });
        }
      }
    }
  }

  // Save updated cache
  await chrome.storage.local.set({
    playlistCache: { playlists: newCache, timestamp: Date.now() },
  });

  const titles = Object.fromEntries(playlists.map(pl => [pl.id, pl.title]));
  return { map, reused, fetched, titles };
}

export async function clearPlaylistMapCache() {
  await chrome.storage.local.remove('playlistCache');
}

export async function getCacheStats() {
  const { playlistCache } = await chrome.storage.local.get('playlistCache');
  if (!playlistCache) return { exists: false };

  const json = JSON.stringify(playlistCache);
  const sizeBytes = new Blob([json]).size;
  const playlistCount = Object.keys(playlistCache.playlists || {}).length;
  let videoCount = 0;
  for (const pl of Object.values(playlistCache.playlists || {})) {
    videoCount += pl.videoIds?.length || 0;
  }

  return {
    exists: true,
    sizeBytes,
    playlistCount,
    videoCount,
    timestamp: playlistCache.timestamp,
  };
}
