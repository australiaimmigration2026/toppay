import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { doc, getDoc } from 'firebase/firestore';
import { Platform } from 'react-native';

import { db } from '@/services/firebase';

const releaseRepoUrl = 'https://github.com/australiaimmigration2026/immigration';
const latestReleaseUrl = 'https://api.github.com/repos/australiaimmigration2026/immigration/releases/latest';

type GitHubReleaseAsset = {
  browser_download_url?: string;
  name?: string;
};

type GitHubRelease = {
  assets?: GitHubReleaseAsset[];
  body?: string;
  html_url?: string;
  name?: string;
  published_at?: string;
  tag_name?: string;
};

export type AppUpdate = {
  assetName?: string;
  currentVersion: string;
  downloadUrl: string;
  latestVersion: string;
  notes?: string;
  publishedAt?: string;
  releaseName: string;
  releaseUrl: string;
};

function getCurrentVersion() {
  return Application.nativeApplicationVersion || Constants.expoConfig?.version || '0.0.0';
}

function normalizeVersion(version?: string) {
  const normalized = version?.trim().replace(/^v/i, '').split(/[+-]/)[0] ?? '';
  const parts = normalized.match(/\d+/g);

  if (!parts?.length) {
    return '';
  }

  return parts.slice(0, 3).join('.');
}

function compareVersions(leftVersion: string, rightVersion: string) {
  const left = normalizeVersion(leftVersion).split('.').map((part) => Number(part || 0));
  const right = normalizeVersion(rightVersion).split('.').map((part) => Number(part || 0));
  const maxLength = Math.max(left.length, right.length, 3);

  for (let index = 0; index < maxLength; index += 1) {
    const leftPart = left[index] ?? 0;
    const rightPart = right[index] ?? 0;

    if (leftPart > rightPart) {
      return 1;
    }

    if (leftPart < rightPart) {
      return -1;
    }
  }

  return 0;
}

async function fetchLatestRelease(): Promise<GitHubRelease> {
  const response = await fetch(latestReleaseUrl, {
    headers: {
      Accept: 'application/vnd.github+json',
    },
  });

  if (response.ok) {
    return await response.json() as GitHubRelease;
  }

  console.warn(`GitHub Releases API returned HTTP ${response.status}; using the public releases feed.`);
  const feedResponse = await fetch(`${releaseRepoUrl}/releases.atom`);
  if (!feedResponse.ok) {
    throw new Error(`GitHub releases feed returned HTTP ${feedResponse.status}.`);
  }

  const feed = await feedResponse.text();
  const entry = feed.match(/<entry\b[^>]*>([\s\S]*?)<\/entry>/i)?.[1];
  const feedTag = entry?.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim();
  const latestVersion = normalizeVersion(feedTag);
  if (!entry || !feedTag || !latestVersion) {
    throw new Error('GitHub releases feed did not contain a valid latest release.');
  }

  const tagName = feedTag.startsWith('v') || feedTag.startsWith('V') ? feedTag : `v${latestVersion}`;
  const releaseUrl = `${releaseRepoUrl}/releases/tag/${encodeURIComponent(tagName)}`;
  const assetsResponse = await fetch(`${releaseRepoUrl}/releases/expanded_assets/${encodeURIComponent(tagName)}`);
  let apkAsset: GitHubReleaseAsset | undefined;

  if (assetsResponse.ok) {
    const assetsHtml = await assetsResponse.text();
    const apkHref = assetsHtml.match(/href=["']([^"']+\.apk(?:\?[^"']*)?)["']/i)?.[1];
    if (apkHref) {
      apkAsset = {
        name: apkHref.split('/').pop()?.split('?')[0],
        browser_download_url: new URL(apkHref, 'https://github.com').toString(),
      };
    }
  } else {
    console.warn(`GitHub release asset page returned HTTP ${assetsResponse.status}.`);
  }

  return {
    assets: apkAsset ? [apkAsset] : [],
    html_url: releaseUrl,
    name: feedTag,
    tag_name: tagName,
  };
}

export async function checkForAppUpdate(uid: string): Promise<AppUpdate | null> {
  if (Platform.OS !== 'android' || !uid) {
    return null;
  }

  const userSnapshot = await getDoc(doc(db, 'users', uid));
  if (userSnapshot.data()?.update !== true) {
    return null;
  }

  const currentVersion = getCurrentVersion();
  const release = await fetchLatestRelease();
  const latestVersion = normalizeVersion(release.tag_name || release.name);

  if (!latestVersion || compareVersions(currentVersion, latestVersion) >= 0) {
    return null;
  }

  const apkAsset = release.assets?.find((asset) => asset.name?.toLowerCase().endsWith('.apk'));
  const releaseUrl = release.html_url || `${releaseRepoUrl}/releases/latest`;
  const downloadUrl = apkAsset?.browser_download_url || releaseUrl;

  return {
    assetName: apkAsset?.name,
    currentVersion,
    downloadUrl,
    latestVersion,
    notes: release.body?.trim(),
    publishedAt: release.published_at,
    releaseName: release.name || release.tag_name || `v${latestVersion}`,
    releaseUrl,
  };
}
