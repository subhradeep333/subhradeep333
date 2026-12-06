#!/usr/bin/env node

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT_DIR, 'profile.config.json');
const OUTPUT_CONSTELLATION_PATH = path.join(ROOT_DIR, 'assets', '03-constellation-orbit.svg');
const OUTPUT_LAUNCH_PATH = path.join(ROOT_DIR, 'assets', '04-launch-sequence.svg');

const LANGUAGE_STYLES = {
  Java: { color: '#d9822b', glyph: 'J', heroIcon: 'java-cup' },
  Python: { color: '#4b8bbe', glyph: 'PY' },
  HTML: { color: '#e34c26', glyph: '<>' },
  JavaScript: { color: '#f1e05a', glyph: 'JS' },
  TypeScript: { color: '#3178c6', glyph: 'TS' },
  'C++': { color: '#f34b7d', glyph: 'C++' },
  C: { color: '#7c8ea6', glyph: 'C' },
  CSS: { color: '#a855f7', glyph: '{}' },
  'Jupyter Notebook': { color: '#da5b0b', glyph: 'NB' },
  Go: { color: '#00add8', glyph: 'GO' },
  Rust: { color: '#dea584', glyph: 'RS' },
  Shell: { color: '#89e051', glyph: 'SH' },
  Kotlin: { color: '#a97bff', glyph: 'KT' },
  Swift: { color: '#f05138', glyph: 'SW' },
  Dart: { color: '#00b4ab', glyph: 'DT' },
  Ruby: { color: '#cc342d', glyph: 'RB' },
  PHP: { color: '#777bb4', glyph: 'PHP' },
};

const NODE_SLOTS = [
  {
    id: 'hero',
    cx: 380,
    cy: 205,
    haloRadius: 50,
    orbitRadius: 44,
    coreRadius: 32,
    coreStrokeWidth: 2,
    orbitClass: 'spin-cw',
    orbitDash: '5, 6',
    orbitAlpha: 0.55,
    haloAnim: 'breathe0',
    haloDelay: '0s',
    labelY: 270,
    labelSize: 14,
    metaY: 287,
    maxLabelLen: 26,
    glyphSize: 16,
  },
  {
    id: 'sat-left',
    cx: 150,
    cy: 205,
    haloRadius: 36,
    orbitRadius: 30,
    coreRadius: 21,
    coreStrokeWidth: 1.5,
    orbitClass: 'spin-ccw',
    orbitDash: '4, 5',
    orbitAlpha: 0.5,
    haloAnim: 'breathe1',
    haloDelay: '1.5s',
    labelY: 252,
    labelSize: 12,
    metaY: 269,
    maxLabelLen: 20,
    glyphSize: 13,
  },
  {
    id: 'sat-top-right',
    cx: 660,
    cy: 150,
    haloRadius: 38,
    orbitRadius: 31,
    coreRadius: 22,
    coreStrokeWidth: 1.5,
    orbitClass: 'spin-cw',
    orbitDash: '4, 5',
    orbitAlpha: 0.55,
    haloAnim: 'breathe2',
    haloDelay: '3s',
    labelY: 198,
    labelSize: 13,
    metaY: 215,
    maxLabelLen: 22,
    glyphSize: 12,
  },
  {
    id: 'sat-bottom-right',
    cx: 600,
    cy: 290,
    haloRadius: 38,
    orbitRadius: 31,
    coreRadius: 22,
    coreStrokeWidth: 1.5,
    orbitClass: 'spin-ccw',
    orbitDash: '4, 5',
    orbitAlpha: 0.55,
    haloAnim: 'breathe3',
    haloDelay: '4.5s',
    labelY: 338,
    labelSize: 13,
    metaY: 354,
    maxLabelLen: 24,
    glyphSize: 11,
  },
];

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function truncateLabel(name, maxLen) {
  if (name.length <= maxLen) return name;
  return `${name.slice(0, maxLen - 3)}...`;
}

function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((ch) => ch + ch).join('')
    : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(88, 166, 255, ${alpha})`;
  }
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getLanguageStyle(language, apiColor) {
  if (language && LANGUAGE_STYLES[language]) {
    return LANGUAGE_STYLES[language];
  }
  const fallbackGlyph = language
    ? language.replace(/[^a-zA-Z0-9+#]/g, '').slice(0, 2).toUpperCase() || '</>'
    : '</>';
  return {
    color: apiColor || '#58a6ff',
    glyph: fallbackGlyph,
  };
}

function formatMonthYear(isoDate) {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function buildGithubHeaders(token, extra = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'subhradeep333-constellation-sync',
    ...extra,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, options);
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} for ${url}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

async function fetchPinnedViaGraphQL(username, token) {
  const query = `
    query($login: String!) {
      user(login: $login) {
        pinnedItems(first: 6, types: REPOSITORY) {
          nodes {
            ... on Repository {
              name
              nameWithOwner
              description
              stargazerCount
              pushedAt
              isFork
              isArchived
              isPrivate
              primaryLanguage {
                name
                color
              }
            }
          }
        }
      }
    }
  `;

  const payload = await fetchJson('https://api.github.com/graphql', {
    method: 'POST',
    headers: buildGithubHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ query, variables: { login: username } }),
  });

  if (payload.errors?.length) {
    throw new Error(`GraphQL errors: ${JSON.stringify(payload.errors)}`);
  }

  const nodes = payload.data?.user?.pinnedItems?.nodes || [];
  return nodes
    .filter((repo) => repo && !repo.isPrivate && repo.name.toLowerCase() !== username.toLowerCase())
    .map((repo, index) => ({
      name: repo.name,
      fullName: repo.nameWithOwner,
      description: repo.description || 'Public work in motion.',
      language: repo.primaryLanguage?.name || 'Code',
      apiColor: repo.primaryLanguage?.color || null,
      stars: repo.stargazerCount ?? 0,
      pushedAt: repo.pushedAt || null,
      isPinned: true,
      pinOrder: index,
    }));
}

async function fetchPinnedViaProfileHtml(username, token) {
  const res = await fetch(`https://github.com/${encodeURIComponent(username)}`, {
    headers: { 'User-Agent': 'subhradeep333-constellation-sync' },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch profile HTML: HTTP ${res.status}`);
  }
  const html = await res.text();
  const itemMatches = html.match(/<li[^>]*pinned-item-list-item[\s\S]*?<\/li>/g) || [];
  const slugs = [];

  for (const item of itemMatches) {
    const hrefMatch = item.match(/href="\/([^/"]+\/[^/"]+)"/);
    if (hrefMatch && !slugs.includes(hrefMatch[1])) {
      slugs.push(hrefMatch[1]);
    }
  }

  const repos = [];
  for (const [index, slug] of slugs.slice(0, 6).entries()) {
    try {
      const repo = await fetchJson(`https://api.github.com/repos/${slug}`, {
        headers: buildGithubHeaders(token),
      });
      if (!repo.private && repo.name.toLowerCase() !== username.toLowerCase()) {
        repos.push({
          name: repo.name,
          fullName: repo.full_name,
          description: repo.description || 'Public work in motion.',
          language: repo.language || 'Code',
          apiColor: null,
          stars: repo.stargazers_count ?? 0,
          pushedAt: repo.pushed_at || null,
          isPinned: true,
          pinOrder: index,
        });
      }
    } catch (err) {
      console.warn(`Warning: failed to fetch pinned repo ${slug}: ${err.message}`);
    }
  }

  return repos;
}

async function fetchPublicRepos(username, token) {
  const repos = await fetchJson(
    `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&type=owner&sort=pushed`,
    { headers: buildGithubHeaders(token) },
  );

  return repos
    .filter(
      (repo) =>
        !repo.private &&
        !repo.fork &&
        !repo.archived &&
        repo.name.toLowerCase() !== username.toLowerCase(),
    )
    .map((repo) => ({
      name: repo.name,
      fullName: repo.full_name,
      description: repo.description || 'Public work in motion.',
      language: repo.language || 'Code',
      apiColor: null,
      stars: repo.stargazers_count ?? 0,
      pushedAt: repo.pushed_at || null,
      isPinned: false,
      pinOrder: Number.MAX_SAFE_INTEGER,
    }))
    .sort((a, b) => {
      if (b.stars !== a.stars) return b.stars - a.stars;
      return new Date(b.pushedAt || 0).getTime() - new Date(a.pushedAt || 0).getTime();
    });
}

async function selectConstellationRepos(username, token) {
  let pinnedRepos = [];

  if (token) {
    try {
      pinnedRepos = await fetchPinnedViaGraphQL(username, token);
    } catch (err) {
      console.warn(`GraphQL pinned fetch failed, trying profile HTML fallback: ${err.message}`);
    }
  }

  if (pinnedRepos.length === 0) {
    try {
      pinnedRepos = await fetchPinnedViaProfileHtml(username, token);
    } catch (err) {
      console.warn(`Profile HTML pinned fetch failed, using public repos only: ${err.message}`);
    }
  }

  const publicRepos = await fetchPublicRepos(username, token);
  const selected = [];
  const seen = new Set();

  for (const repo of [...pinnedRepos, ...publicRepos]) {
    const key = repo.fullName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    selected.push(repo);
    if (selected.length === 4) break;
  }

  if (selected.length === 0) {
    throw new Error(`No public repositories found for ${username}`);
  }

  // Promote the highest-starred repo among the 4 (tie-breaker: pinned order, then latest push) to the center hero slot.
  const heroCandidate = [...selected].sort((a, b) => {
    if (b.stars !== a.stars) return b.stars - a.stars;
    if (a.pinOrder !== b.pinOrder) return a.pinOrder - b.pinOrder;
    return new Date(b.pushedAt || 0).getTime() - new Date(a.pushedAt || 0).getTime();
  })[0];

  const satellites = selected.filter((repo) => repo.fullName !== heroCandidate.fullName);
  return [heroCandidate, ...satellites];
}

function renderNodeGlyph(slot, repo, style) {
  if (slot.id === 'hero' && style.heroIcon === 'java-cup') {
    return `
    <!-- Center Icon: Stylized Java Coffee Cup / Glyph -->
    <g transform="translate(${slot.cx - 13}, ${slot.cy - 13})">
      <path d="M4 17C9 17 17 17 20 17C21.5 17 22.5 16 22 14.5L20 8H4L2 14.5C1.5 16 2.5 17 4 17Z" fill="none" stroke="${style.color}" stroke-width="1.8" stroke-linejoin="round" />
      <path d="M20 10H23C24.5 10 25.5 11 25 12.5C24.5 14 23.5 15 21.5 15H20" fill="none" stroke="${style.color}" stroke-width="1.8" />
      <path d="M8 5C8 3 10 2 10 0" stroke="${style.color}" stroke-width="1.5" stroke-linecap="round" />
      <path d="M14 5C14 3 16 2 16 0" stroke="${style.color}" stroke-width="1.5" stroke-linecap="round" />
    </g>`;
  }

  const glyph = escapeXml(style.glyph);
  const textY = slot.cy + Math.round(slot.glyphSize * 0.38);
  return `
    <!-- Center Glyph: "${glyph}" -->
    <text x="${slot.cx}" y="${textY}" text-anchor="middle" class="mono" font-size="${slot.glyphSize}" font-weight="700" fill="${style.color}">${glyph}</text>`;
}

function renderConstellationSvg(repos) {
  const nodes = repos.slice(0, NODE_SLOTS.length).map((repo, index) => {
    const slot = NODE_SLOTS[index];
    const style = getLanguageStyle(repo.language, repo.apiColor);
    const label = escapeXml(truncateLabel(repo.name, slot.maxLabelLen));
    const language = escapeXml(repo.language || 'Code');
    const metaFill = repo.stars > 0 ? style.color : '#8b9ec2';
    const orbitStroke = hexToRgba(style.color, slot.orbitAlpha);

    return {
      repo,
      slot,
      style,
      label,
      language,
      metaFill,
      orbitStroke,
      gradientId: `glow-node-${index}`,
    };
  });

  const gradientsMarkup = nodes
    .map(
      ({ gradientId, style }) => `    <radialGradient id="${gradientId}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${style.color}" stop-opacity="0.45" />
      <stop offset="60%" stop-color="${style.color}" stop-opacity="0.14" />
      <stop offset="100%" stop-color="${style.color}" stop-opacity="0" />
    </radialGradient>`,
    )
    .join('\n');

  const nodeMarkup = nodes
    .map(({ slot, repo, style, label, language, metaFill, orbitStroke, gradientId }, index) => `
  <!-- ==================== NODE 0${index + 1}: ${slot.id.toUpperCase()} (${language}) ==================== -->
  <g>
    <!-- Halo Radial Glow -->
    <circle cx="${slot.cx}" cy="${slot.cy}" r="${slot.haloRadius}" fill="url(#${gradientId})" class="halo-node halo-node-${index}" />

    <!-- Rotating Dashed Orbital Ring -->
    <g class="${slot.orbitClass}">
      <circle cx="${slot.cx}" cy="${slot.cy}" r="${slot.orbitRadius}" fill="none" stroke="${orbitStroke}" stroke-width="1.5" stroke-dasharray="${slot.orbitDash}" />
    </g>

    <!-- Core Circle -->
    <circle cx="${slot.cx}" cy="${slot.cy}" r="${slot.coreRadius}" fill="#0d1424" stroke="${style.color}" stroke-width="${slot.coreStrokeWidth}" />
${renderNodeGlyph(slot, repo, style)}

    <!-- Labels -->
    <text x="${slot.cx}" y="${slot.labelY}" text-anchor="middle" class="mono" font-size="${slot.labelSize}" font-weight="700" fill="#f1f5f9">${label}</text>
    <text x="${slot.cx}" y="${slot.metaY}" text-anchor="middle" class="mono" font-size="11" font-weight="500" fill="${metaFill}">${language} · ★ ${repo.stars}</text>
  </g>`)
    .join('\n');

  const pathsMarkup = [
    nodes.length > 1
      ? '    <path d="M 380 205 Q 265 170 150 205" fill="none" stroke="#5b73a3" stroke-width="1.5" class="pulse-path" opacity="0.5" />'
      : '',
    nodes.length > 2
      ? '    <path d="M 380 205 Q 520 135 660 150" fill="none" stroke="#5b73a3" stroke-width="1.5" class="pulse-path" opacity="0.5" />'
      : '',
    nodes.length > 3
      ? '    <path d="M 380 205 Q 490 280 600 290" fill="none" stroke="#5b73a3" stroke-width="1.5" class="pulse-path" opacity="0.5" />'
      : '',
    nodes.length > 3
      ? '    <path d="M 660 150 Q 685 220 600 290" fill="none" stroke="#2b3a55" stroke-width="1" stroke-dasharray="2, 6" opacity="0.35" />'
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 390" width="100%" height="100%">
  <defs>
    <style>
      @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&amp;display=swap');

      .bg-card { fill: #070b14; stroke: #1d2842; stroke-width: 1.5; rx: 16px; }
      .mono { font-family: 'JetBrains Mono', 'Fira Code', 'SF Mono', ui-monospace, monospace; }

      /* Orbital ring continuous rotation */
      .spin-cw {
        transform-box: fill-box;
        transform-origin: center;
        animation: rotateCW 6s linear infinite;
      }
      .spin-ccw {
        transform-box: fill-box;
        transform-origin: center;
        animation: rotateCCW 6s linear infinite;
      }

      @keyframes rotateCW {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      @keyframes rotateCCW {
        from { transform: rotate(0deg); }
        to { transform: rotate(-360deg); }
      }

      /* Constellation Signal Path Marching Ants */
      .pulse-path {
        stroke-dasharray: 4, 8;
        animation: pulseFlow 6s linear infinite;
      }
      @keyframes pulseFlow {
        from { stroke-dashoffset: 0; }
        to { stroke-dashoffset: -72; }
      }

      /* Halo breathing animation */
      .halo-node {
        transform-box: fill-box;
        transform-origin: center;
      }
      .halo-node-0 { animation: breatheHalo 6s ease-in-out 0s infinite; }
      .halo-node-1 { animation: breatheHalo 6s ease-in-out 1.5s infinite; }
      .halo-node-2 { animation: breatheHalo 6s ease-in-out 3s infinite; }
      .halo-node-3 { animation: breatheHalo 6s ease-in-out 4.5s infinite; }

      @keyframes breatheHalo {
        0%, 100% { opacity: 0.18; transform: scale(1); }
        50% { opacity: 0.34; transform: scale(1.06); }
      }
    </style>

    <!-- Radial Glow Gradients -->
${gradientsMarkup}
  </defs>

  <!-- Card Surface -->
  <rect width="840" height="390" class="bg-card" />

  <!-- Ambient Astronomical Grid / Orbit Guides -->
  <g opacity="0.15">
    <circle cx="380" cy="205" r="145" fill="none" stroke="#2b3a55" stroke-width="1" stroke-dasharray="3, 8" />
    <circle cx="380" cy="205" r="265" fill="none" stroke="#2b3a55" stroke-width="1" stroke-dasharray="2, 10" />
    <!-- Telemetry Crosshairs -->
    <path d="M 60 110 L 70 110 M 65 105 L 65 115" stroke="#5b73a3" stroke-width="1" />
    <path d="M 770 110 L 780 110 M 775 105 L 775 115" stroke="#5b73a3" stroke-width="1" />
    <path d="M 60 320 L 70 320 M 65 315 L 65 325" stroke="#5b73a3" stroke-width="1" />
    <path d="M 770 320 L 780 320 M 775 315 L 775 325" stroke="#5b73a3" stroke-width="1" />
  </g>

  <!-- Header Block -->
  <g>
    <text x="32" y="38" class="mono" font-size="11" font-weight="500" letter-spacing="0.16em" fill="#8b9ec2">PROJECT CONSTELLATION</text>
    <text x="32" y="66" class="mono" font-size="22" font-weight="600" letter-spacing="-0.01em" fill="#f1f5f9">A universe of work</text>
    <!-- Dashed Divider -->
    <line x1="32" y1="84" x2="808" y2="84" stroke="#1e2b45" stroke-width="1" stroke-dasharray="6, 12" />
  </g>

  <!-- Constellation Curved Paths (Hero: 380, 205) -->
  <g>
${pathsMarkup}
  </g>
${nodeMarkup}

  <!-- Footer Watermark -->
</svg>
`;
}

const LAUNCH_SLOTS = [
  { cx: 135, align: 'top', haloRadius: 40, orbitRadius: 32, coreRadius: 23, coreStrokeWidth: 2, orbitClass: 'spin-cw', ringClass: 'ring-node-1', orbitDash: '5, 5', orbitAlpha: 0.7, haloOpacity: 0.25, glyphSize: 14, glyphY: 217, tickY2: 178 },
  { cx: 325, align: 'bottom', haloRadius: 34, orbitRadius: 28, coreRadius: 20, coreStrokeWidth: 1.5, orbitClass: 'spin-ccw', ringClass: 'ring-node-2', orbitDash: '4, 4', orbitAlpha: 0.6, haloOpacity: 0.22, glyphSize: 13, glyphY: 216, tickY2: 252 },
  { cx: 515, align: 'top', haloRadius: 34, orbitRadius: 28, coreRadius: 20, coreStrokeWidth: 1.5, orbitClass: 'spin-cw', ringClass: 'ring-node-3', orbitDash: '4, 4', orbitAlpha: 0.65, haloOpacity: 0.22, glyphSize: 11, glyphY: 215, tickY2: 180 },
  { cx: 705, align: 'bottom', haloRadius: 34, orbitRadius: 28, coreRadius: 20, coreStrokeWidth: 1.5, orbitClass: 'spin-ccw', ringClass: 'ring-node-4', orbitDash: '4, 4', orbitAlpha: 0.65, haloOpacity: 0.22, glyphSize: 11, glyphY: 215, tickY2: 252 },
];

function renderLaunchSequenceSvg(repos) {
  const nodes = repos.slice(0, LAUNCH_SLOTS.length).map((repo, index) => {
    const slot = LAUNCH_SLOTS[index];
    const style = getLanguageStyle(repo.language, repo.apiColor);
    const num = String(index + 1).padStart(2, '0');
    const dateStr = formatMonthYear(repo.pushedAt) || 'Active';
    const label = escapeXml(truncateLabel(repo.name, 20));
    const desc = escapeXml(truncateLabel((repo.description || 'Public work in motion.').replace(/\s+/g, ' ').trim(), 26));
    const language = escapeXml(repo.language || 'Code');
    const orbitStroke = hexToRgba(style.color, slot.orbitAlpha);
    const glyph = escapeXml(style.glyph);

    return {
      repo,
      slot,
      style,
      num,
      dateStr,
      label,
      desc,
      language,
      orbitStroke,
      glyph,
      gradientId: `glow-launch-${index}`,
    };
  });

  const gradientsMarkup = nodes
    .map(
      ({ gradientId, style }, index) => `    <radialGradient id="${gradientId}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${style.color}" stop-opacity="${index === 0 ? '0.45' : '0.40'}" />
      <stop offset="60%" stop-color="${style.color}" stop-opacity="${index === 0 ? '0.15' : '0.12'}" />
      <stop offset="100%" stop-color="${style.color}" stop-opacity="0" />
    </radialGradient>`,
    )
    .join('\n');

  const nodesMarkup = nodes
    .map(({ slot, repo, style, num, dateStr, label, desc, language, orbitStroke, glyph, gradientId }, index) => {
      const nodeVisual = `    <g>
      <circle cx="${slot.cx}" cy="210" r="${slot.haloRadius}" fill="url(#${gradientId})" class="halo-node" opacity="${slot.haloOpacity}" />
      <g class="${slot.orbitClass} ${slot.ringClass}">
        <circle cx="${slot.cx}" cy="210" r="${slot.orbitRadius}" fill="none" stroke="${orbitStroke}" stroke-width="1.5" stroke-dasharray="${slot.orbitDash}" />
      </g>
      <circle cx="${slot.cx}" cy="210" r="${slot.coreRadius}" fill="#0d1424" stroke="${style.color}" stroke-width="${slot.coreStrokeWidth}" />
      <text x="${slot.cx}" y="${slot.glyphY}" text-anchor="middle" class="mono" font-size="${slot.glyphSize}" font-weight="700" fill="${style.color}">${glyph}</text>
    </g>`;

      if (slot.align === 'top') {
        return `
  <!-- ==================== NODE ${num} (${language}) ==================== -->
  <g>
    <g>
      <text x="${slot.cx}" y="98" text-anchor="middle" class="mono" font-size="10" font-weight="500" letter-spacing="0.05em" fill="#8b9ec2">${num} / ${escapeXml(dateStr)}</text>
      <text x="${slot.cx}" y="118" text-anchor="middle" class="mono" font-size="14" font-weight="700" fill="#f1f5f9">${label}</text>
      <text x="${slot.cx}" y="136" text-anchor="middle" class="mono" font-size="11" font-weight="400" fill="#8b9ec2">${desc}</text>
      <text x="${slot.cx}" y="154" text-anchor="middle" class="mono" font-size="11" font-weight="500" fill="${style.color}">${language} · ★ ${repo.stars}</text>
      <line x1="${slot.cx}" y1="163" x2="${slot.cx}" y2="${slot.tickY2}" stroke="${style.color}" stroke-width="1" stroke-dasharray="2, 2" opacity="0.5" />
    </g>
${nodeVisual}
  </g>`;
      }

      return `
  <!-- ==================== NODE ${num} (${language}) ==================== -->
  <g>
${nodeVisual}
    <g>
      <line x1="${slot.cx}" y1="240" x2="${slot.cx}" y2="${slot.tickY2}" stroke="${style.color}" stroke-width="1" stroke-dasharray="2, 2" opacity="0.5" />
      <text x="${slot.cx}" y="266" text-anchor="middle" class="mono" font-size="14" font-weight="700" fill="#f1f5f9">${label}</text>
      <text x="${slot.cx}" y="283" text-anchor="middle" class="mono" font-size="11" font-weight="400" fill="#8b9ec2">${desc}</text>
      <text x="${slot.cx}" y="300" text-anchor="middle" class="mono" font-size="11" font-weight="500" fill="${style.color}">${language} · ★ ${repo.stars}</text>
      <text x="${slot.cx}" y="320" text-anchor="middle" class="mono" font-size="10" font-weight="500" letter-spacing="0.05em" fill="#8b9ec2">${num} / ${escapeXml(dateStr)}</text>
    </g>
  </g>`;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 390" width="100%" height="100%">
  <defs>
    <style>
      @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&amp;display=swap');

      .bg-card { fill: #070b14; stroke: #1d2842; stroke-width: 1.5; rx: 16px; }
      .mono { font-family: 'JetBrains Mono', 'Fira Code', 'SF Mono', ui-monospace, monospace; }

      /* Orbital ring continuous rotation */
      .spin-cw {
        transform-box: fill-box;
        transform-origin: center;
        animation: rotateCW 6s linear infinite;
      }
      .spin-ccw {
        transform-box: fill-box;
        transform-origin: center;
        animation: rotateCCW 6s linear infinite;
      }

      @keyframes rotateCW {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      @keyframes rotateCCW {
        from { transform: rotate(0deg); }
        to { transform: rotate(-360deg); }
      }

      /* Launch Track Signal Flow */
      .launch-rail-progress {
        stroke-dasharray: 8, 8;
        animation: trackFlow 6s linear infinite;
      }
      @keyframes trackFlow {
        from { stroke-dashoffset: 0; }
        to { stroke-dashoffset: -64; }
      }

      /* Traveling light packet */
      .traveling-packet {
        animation: packetTravel 6s linear infinite;
      }
      @keyframes packetTravel {
        0% { transform: translateX(60px); opacity: 0; }
        5% { opacity: 1; }
        95% { opacity: 1; }
        100% { transform: translateX(780px); opacity: 0; }
      }

      /* Momentary ring brightening as packet passes */
      .ring-node-1 { animation: brightenNode1 6s linear infinite; }
      .ring-node-2 { animation: brightenNode2 6s linear infinite; }
      .ring-node-3 { animation: brightenNode3 6s linear infinite; }
      .ring-node-4 { animation: brightenNode4 6s linear infinite; }

      @keyframes brightenNode1 {
        0%, 6% { opacity: 0.55; stroke-width: 1.5; }
        10%, 14% { opacity: 1; stroke-width: 2.2; }
        18%, 100% { opacity: 0.55; stroke-width: 1.5; }
      }
      @keyframes brightenNode2 {
        0%, 32% { opacity: 0.55; stroke-width: 1.5; }
        36%, 40% { opacity: 1; stroke-width: 2.2; }
        44%, 100% { opacity: 0.55; stroke-width: 1.5; }
      }
      @keyframes brightenNode3 {
        0%, 58% { opacity: 0.55; stroke-width: 1.5; }
        62%, 66% { opacity: 1; stroke-width: 2.2; }
        70%, 100% { opacity: 0.55; stroke-width: 1.5; }
      }
      @keyframes brightenNode4 {
        0%, 84% { opacity: 0.55; stroke-width: 1.5; }
        88%, 92% { opacity: 1; stroke-width: 2.2; }
        96%, 100% { opacity: 0.55; stroke-width: 1.5; }
      }

      .halo-node {
        transform-box: fill-box;
        transform-origin: center;
      }
    </style>

    <!-- Radial Glow Gradients -->
${gradientsMarkup}

    <!-- Filter for traveling signal packet -->
    <filter id="packet-glow" x="-100%" y="-100%" width="300%" height="300%">
      <feGaussianBlur stdDeviation="3" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>

  <!-- Card Surface -->
  <rect width="840" height="390" class="bg-card" />

  <!-- Header Block -->
  <g>
    <text x="32" y="38" class="mono" font-size="11" font-weight="500" letter-spacing="0.16em" fill="#8b9ec2">PROJECT LAUNCH SEQUENCE</text>
    <text x="32" y="66" class="mono" font-size="22" font-weight="600" letter-spacing="-0.01em" fill="#f1f5f9">Where the work went next</text>
  </g>

  <!-- Timeline Track (y = 210) -->
  <g>
    <line x1="60" y1="210" x2="780" y2="210" stroke="rgba(255,255,255,0.08)" stroke-width="1.5" />
    <line x1="60" y1="210" x2="780" y2="210" stroke="#5b73a3" stroke-width="2" class="launch-rail-progress" opacity="0.6" />
  </g>
${nodesMarkup}

  <!-- ==================== TRAVELING LIGHT PACKET ==================== -->
  <g class="traveling-packet">
    <circle cx="0" cy="210" r="5" fill="#ffffff" filter="url(#packet-glow)" />
    <circle cx="0" cy="210" r="12" fill="#5b73a3" opacity="0.3" filter="url(#packet-glow)" />
  </g>

  <!-- Footer Block -->
  <g>
    <line x1="32" y1="348" x2="808" y2="348" stroke="#1e2b45" stroke-width="1" stroke-dasharray="1, 12" stroke-linecap="round" />
    <text x="32" y="370" class="mono" font-size="11" font-weight="400" letter-spacing="0.02em" fill="#8b9ec2">${nodes.length} featured repositories · follow the line from first signal to latest motion</text>
  </g>
</svg>
`;
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const configRaw = await fs.readFile(CONFIG_PATH, 'utf8');
  const config = JSON.parse(configRaw);

  const username = process.env.GITHUB_USERNAME || config.profile?.username || 'subhradeep333';
  const token = process.env.GITHUB_TOKEN || '';

  const repos = await selectConstellationRepos(username, token);
  const constellationSvg = renderConstellationSvg(repos);
  const launchSequenceSvg = renderLaunchSequenceSvg(repos);

  config.featuredRepositories = repos.map((repo, index) => ({
    index: String(index + 1).padStart(2, '0'),
    name: repo.name,
    description: repo.description,
    language: repo.language,
    languageColor: getLanguageStyle(repo.language, repo.apiColor).color,
    stars: repo.stars,
    date: formatMonthYear(repo.pushedAt),
    isHero: index === 0,
  }));

  console.log(
    'Synced constellation repositories:',
    repos.map((r, i) => `${i === 0 ? '[HERO]' : `[SAT-${i}]`} ${r.fullName} (${r.language}, ★ ${r.stars})`).join(' | '),
  );

  if (dryRun) {
    console.log('Dry run enabled; no files written.');
    return;
  }

  await fs.writeFile(OUTPUT_CONSTELLATION_PATH, constellationSvg, 'utf8');
  await fs.writeFile(OUTPUT_LAUNCH_PATH, launchSequenceSvg, 'utf8');
  await fs.writeFile(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  console.log(
    `Updated ${path.relative(ROOT_DIR, OUTPUT_CONSTELLATION_PATH)}, ${path.relative(ROOT_DIR, OUTPUT_LAUNCH_PATH)}, and ${path.relative(ROOT_DIR, CONFIG_PATH)}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
