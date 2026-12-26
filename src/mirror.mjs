/**
 * Safe GitHub mirror URL prefix normalizer and release URL builder
 * for Windrise AGY Suite.
 */

const GITHUB_HOSTS = new Set([
  'github.com',
  'raw.githubusercontent.com',
  'objects.githubusercontent.com',
  'codeload.github.com',
  'release-assets.githubusercontent.com',
]);

const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const TAG_PATTERN = /^[A-Za-z0-9._+-]+$/;

/**
 * Validate and normalize an optional HTTP(S) GitHub mirror prefix so it either
 * returns '' (no mirror) or an http(s) URL ending with exactly one '/'.
 *
 * @param {string} [prefix]
 * @returns {string}
 */
export function normalizeMirrorPrefix(prefix) {
  if (prefix === undefined || prefix === null) {
    return '';
  }
  if (typeof prefix !== 'string') {
    throw new Error('Invalid mirror prefix: expected a string');
  }

  const trimmed = prefix.trim();
  if (trimmed === '') {
    return '';
  }

  if (/[\s\u0000-\u001f\u007f]/.test(trimmed)) {
    throw new Error('Invalid mirror prefix: whitespace and control characters are not allowed');
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid mirror prefix URL (must start with http:// or https://): ${trimmed}`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(
      `Invalid mirror prefix protocol "${parsed.protocol}": only http:// and https:// are supported`,
    );
  }

  if (!parsed.hostname) {
    throw new Error(`Invalid mirror prefix URL (missing host): ${trimmed}`);
  }

  if (parsed.username || parsed.password) {
    throw new Error('Invalid mirror prefix: embedded credentials are not allowed');
  }

  if (parsed.search || parsed.hash) {
    throw new Error('Invalid mirror prefix: query strings and fragments are not allowed');
  }

  const normalizedPath = parsed.pathname.replace(/\/+$/, '');
  return `${parsed.origin}${normalizedPath}/`;
}

/**
 * Prefix a GitHub URL with a validated mirror prefix without double-prefixing.
 * Non-GitHub URLs are returned unchanged.
 *
 * @param {string} url
 * @param {string} [mirrorPrefix]
 * @returns {string}
 */
export function rewriteGitHubUrl(url, mirrorPrefix = '') {
  if (typeof url !== 'string' || url.trim() === '') {
    throw new Error('URL must be a non-empty string');
  }

  const normalizedPrefix = normalizeMirrorPrefix(mirrorPrefix);
  if (!normalizedPrefix) {
    return url;
  }

  if (url.startsWith(normalizedPrefix)) {
    return url;
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }

  if (
    (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
    GITHUB_HOSTS.has(parsed.hostname.toLowerCase())
  ) {
    return `${normalizedPrefix}${url}`;
  }

  return url;
}

/**
 * Build the GitHub Releases download base URL for a repository and tag ('latest'
 * or a pinned tag such as 'v1.5.2'), optionally rewritten through a mirror prefix.
 *
 * @param {string} repo
 * @param {string} [tag='latest']
 * @param {string} [mirrorPrefix='']
 * @returns {string}
 */
export function buildReleaseBaseUrl(repo, tag = 'latest', mirrorPrefix = '') {
  if (typeof repo !== 'string' || !REPO_PATTERN.test(repo)) {
    throw new Error(`Invalid GitHub repo identifier: ${repo}`);
  }
  const [owner, name] = repo.split('/');
  if (owner === '.' || owner === '..' || name === '.' || name === '..') {
    throw new Error(`Invalid GitHub repo identifier: ${repo}`);
  }

  if (
    typeof tag !== 'string' ||
    tag === '' ||
    tag === '.' ||
    tag.includes('..') ||
    !TAG_PATTERN.test(tag)
  ) {
    throw new Error(`Invalid release tag: ${tag}`);
  }

  const baseUrl =
    tag === 'latest'
      ? `https://github.com/${repo}/releases/latest/download`
      : `https://github.com/${repo}/releases/download/${tag}`;

  return rewriteGitHubUrl(baseUrl, mirrorPrefix);
}
