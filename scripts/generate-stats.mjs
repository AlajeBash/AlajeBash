import fs from 'node:fs/promises';
import path from 'node:path';

const USERNAME = process.env.GITHUB_USERNAME || 'AlajeBash';
const TOKEN = process.env.GITHUB_TOKEN || '';

const headers = {
  'User-Agent': 'AlajeBash-Profile-Generator',
  Accept: 'application/vnd.github+json',
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};

async function fetchJson(url) {
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status} for ${url}`);
  }
  return res.json();
}

const LANG_COLORS = {
  TypeScript: '#3178C6',
  JavaScript: '#F7DF1E',
  Python: '#3572A5',
  Dart: '#00B4AB',
  'C++': '#F34B7D',
  C: '#555555',
  'C#': '#178600',
  Java: '#B07219',
  HTML: '#E34C26',
  CSS: '#563D7C',
  Shell: '#89E051',
};

function escapeXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderCard({ theme, user, originalCount, totalStars, topLangs, updatedDate }) {
  const isDark = theme === 'dark';
  const palette = isDark
    ? {
        bg: '#0B1221',
        surface: '#111C31',
        border: '#1E293B',
        title: '#F8FAFC',
        text: '#CBD5E1',
        muted: '#94A3B8',
        accent: '#10B981',
        barTrack: '#1E293B',
      }
    : {
        bg: '#FFFFFF',
        surface: '#F8FAFC',
        border: '#CBD5E1',
        title: '#062046',
        text: '#334155',
        muted: '#64748B',
        accent: '#059669',
        barTrack: '#E2E8F0',
      };

  const statBoxes = [
    { label: 'Public Repos', value: String(user.public_repos) },
    { label: 'Original Projects', value: String(originalCount) },
    { label: 'Total Stars', value: String(totalStars) },
    { label: 'Followers', value: String(user.followers) },
  ];

  const boxWidth = 176;
  const boxGap = 14;
  const startX = 28;
  const statsMarkup = statBoxes
    .map((stat, i) => {
      const x = startX + i * (boxWidth + boxGap);
      return `
    <rect x="${x}" y="58" width="${boxWidth}" height="74" rx="10" fill="${palette.surface}" stroke="${palette.border}" stroke-width="1"/>
    <text x="${x + 16}" y="94" fill="${palette.title}" font-family="'Segoe UI', -apple-system, BlinkMacSystemFont, Inter, sans-serif" font-size="26" font-weight="800">${escapeXml(stat.value)}</text>
    <text x="${x + 16}" y="116" fill="${palette.muted}" font-family="'Segoe UI', -apple-system, BlinkMacSystemFont, Inter, sans-serif" font-size="12" font-weight="600">${escapeXml(stat.label)}</text>`;
    })
    .join('');

  // Stacked language bar
  const barX = 28;
  const barY = 172;
  const barW = 744;
  const barH = 12;
  const totalCount = topLangs.reduce((sum, l) => sum + l.count, 0) || 1;

  let cursorX = barX;
  const barSegments = topLangs
    .map((l, idx) => {
      const isLast = idx === topLangs.length - 1;
      const w = isLast ? Math.max(0, barX + barW - cursorX) : Math.round((l.count / totalCount) * barW);
      const color = LANG_COLORS[l.name] || palette.accent;
      const seg = `<rect x="${cursorX}" y="${barY}" width="${w}" height="${barH}" fill="${color}"/>`;
      cursorX += w;
      return seg;
    })
    .join('\n      ');

  const legendMarkup = topLangs
    .map((l, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const lx = 28 + col * 252;
      const ly = 212 + row * 24;
      const pct = Math.round((l.count / totalCount) * 100);
      const color = LANG_COLORS[l.name] || palette.accent;
      return `
    <circle cx="${lx + 5}" cy="${ly - 4}" r="4.5" fill="${color}"/>
    <text x="${lx + 16}" y="${ly}" fill="${palette.text}" font-family="'Segoe UI', -apple-system, BlinkMacSystemFont, Inter, sans-serif" font-size="12.5" font-weight="600">${escapeXml(l.name)} <tspan fill="${palette.muted}" font-weight="500">${pct}%</tspan></text>`;
    })
    .join('');

  return `<svg width="800" height="260" viewBox="0 0 800 260" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="GitHub Overview for ${escapeXml(USERNAME)}">
  <defs>
    <clipPath id="barClip-${theme}">
      <rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="6"/>
    </clipPath>
  </defs>
  <rect x="0.5" y="0.5" width="799" height="259" rx="14" fill="${palette.bg}" stroke="${palette.border}"/>
  <text x="28" y="36" fill="${palette.title}" font-family="'Segoe UI', -apple-system, BlinkMacSystemFont, Inter, sans-serif" font-size="16" font-weight="700">GitHub Snapshot</text>
  <text x="772" y="36" text-anchor="end" fill="${palette.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5">Auto-updated · ${escapeXml(updatedDate)}</text>
  ${statsMarkup}
  <text x="28" y="158" fill="${palette.muted}" font-family="'Segoe UI', -apple-system, BlinkMacSystemFont, Inter, sans-serif" font-size="12" font-weight="700" letter-spacing="0.4">TOP LANGUAGES (PUBLIC REPOS)</text>
  <rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="6" fill="${palette.barTrack}"/>
  <g clip-path="url(#barClip-${theme})">
      ${barSegments}
  </g>
  ${legendMarkup}
</svg>
`;
}

async function main() {
  const user = await fetchJson(`https://api.github.com/users/${USERNAME}`);
  const repos = await fetchJson(`https://api.github.com/users/${USERNAME}/repos?per_page=100&type=owner`);

  const originalRepos = repos.filter((r) => !r.fork);
  const totalStars = originalRepos.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);

  const langCounts = new Map();
  for (const r of originalRepos) {
    if (!r.language) continue;
    langCounts.set(r.language, (langCounts.get(r.language) || 0) + 1);
  }

  const topLangs = [...langCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const updatedDate = new Date().toISOString().slice(0, 10);
  const assetsDir = path.resolve(process.cwd(), 'assets');
  await fs.mkdir(assetsDir, { recursive: true });

  const darkSvg = renderCard({
    theme: 'dark',
    user,
    originalCount: originalRepos.length,
    totalStars,
    topLangs,
    updatedDate,
  });
  const lightSvg = renderCard({
    theme: 'light',
    user,
    originalCount: originalRepos.length,
    totalStars,
    topLangs,
    updatedDate,
  });

  await fs.writeFile(path.join(assetsDir, 'stats-dark.svg'), darkSvg, 'utf8');
  await fs.writeFile(path.join(assetsDir, 'stats-light.svg'), lightSvg, 'utf8');
  console.log(`Generated stats SVGs for ${USERNAME} (${originalRepos.length} original repos, ${totalStars} stars).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
