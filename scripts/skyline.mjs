import { writeFile } from 'node:fs/promises';

const today = new Date();
const months = Array.from({ length: 48 }, (_, i) =>
  new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 47 + i, 1))
);
const monthKey = date => date.toISOString().slice(0, 7);
const totals = new Map(months.map(date => [monthKey(date), 0]));

// GitHub limits each contributionsCollection to one year.
const years = [...new Set(months.map(month => month.getUTCFullYear()))];
const calendars = years.map(year => {
  const from = new Date(Math.max(months[0], Date.UTC(year, 0, 1)));
  const to = new Date(Math.min(today, Date.UTC(year, 11, 31, 23, 59, 59)));
  return `y${year}: contributionsCollection(from:"${from.toISOString()}", to:"${to.toISOString()}") {
    contributionCalendar { weeks { contributionDays { date contributionCount } } }
  }`;
});
const response = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: `query {
    user(login:"ShoiLyaung") {
      followers { totalCount }
      repositories(privacy:PUBLIC, ownerAffiliations:[OWNER]) { totalCount }
      ${calendars.join('\n')}
    }
  }` })
});
const { data, errors } = await response.json();
if (!response.ok || errors) throw Error(errors?.[0]?.message || response.statusText);
const user = data.user;

const days = [];
let contributions = 0, activeDays = 0, streak = 0, longest = 0;
for (const year of years) {
  for (const week of user[`y${year}`].contributionCalendar.weeks) {
    for (const { date, contributionCount: count } of week.contributionDays) {
      const month = date.slice(0, 7);
      if (!date.startsWith(String(year)) || !totals.has(month)) continue;
      days.push({ date, count });
      totals.set(month, totals.get(month) + count);
      contributions += count;
      if (count) activeDays++;
      streak = count ? streak + 1 : 0;
      longest = Math.max(longest, streak);
    }
  }
}

const values = [...totals.values()];
const peak = Math.max(1, ...values);
const label = date => date.toLocaleString('en-US', {
  month: 'short', year: 'numeric', timeZone: 'UTC'
}).toUpperCase();
const period = `${label(months[0])} — ${label(months.at(-1))}`;
const counters = [
  [contributions, 'CONTRIBUTIONS'], [activeDays, 'ACTIVE DAYS'], [longest, 'BEST STREAK · DAYS'],
  [user.repositories.totalCount, 'PUBLIC REPOS'], [user.followers.totalCount, 'FOLLOWERS']
];

// Each tower is one month. A square-root scale keeps quiet months visible.
function tower(n, i) {
  const x = 48 + 23 * i;
  const h = n ? 11 + Math.round(Math.sqrt(n / peak) * 130) : 0;
  const hot = n / peak > .25;
  const light = hot ? '#ff505a' : '#89d9f7';
  const antenna = h >= 55 ? `
    <path d="M7 -4V-17" stroke="${light}"/>
    <circle cx="7" cy="-17" r="2.6" class="beacon" fill="${light}"/>` : '';
  const building = n ? `
    <g transform="translate(0,-${h})">
      <rect width="14" height="${h}" fill="url(#${hot ? 'red' : 'blue'})"/>
      <rect width="14" height="${h}" fill="url(#windows)"/>
      <path d="M14 0l5-4v${h}l-5 4z" fill="${hot ? '#9a2f44' : '#244667'}"/>
      <path d="M0 0l5-4h14l-5 4z" fill="${light}"/>
      <path d="M0 0V${h}" stroke="${light}" opacity=".65"/>
      ${antenna}
    </g>` : '<path d="M0 0h19" stroke="#41516b" stroke-width="2"/>';
  const marker = i % 12 === 0 ? `
    <path d="M0 8v9" stroke="#ff4559" stroke-width="2"/>
    <text class="tick" x="0" y="41" font-size="17" fill="#aabbd3">${label(months[i])}</text>` : '';
  return `<g transform="translate(${x},336)"><title>${label(months[i])} · ${n}</title>${building}${marker}</g>`;
}

const towers = values.map(tower).join('\n  ');
function skyline(mobile) {
  const height = mobile ? 744 : 402;
  const stats = mobile ? `
    <g fill="#edf2fc" font-size="78" font-weight="bold">
      <text x="48" y="191" fill="#ff4559">${contributions}</text>
      <text x="464" y="191">${activeDays}</text>
      <text x="858" y="191">${longest}d</text>
    </g>
    <g fill="#b8c8dd" font-size="37">
      <text x="48" y="249">CONTRIBUTIONS</text>
      <text x="464" y="249">ACTIVE DAYS</text>
      <text x="858" y="249">BEST STREAK</text>
      <text x="48" y="695">${user.repositories.totalCount} PUBLIC REPOS</text>
      <text x="1152" y="695" text-anchor="end">${user.followers.totalCount} FOLLOWERS</text>
    </g>` : counters.map(([n, key], i) => `
    <g transform="translate(${48 + i * 230},0)">
      <text y="106" fill="${i ? '#edf2fc' : '#ff4559'}" font-size="45" font-weight="bold">${n}</text>
      <text y="136" font-size="17" fill="#aabbd3" letter-spacing=".6">${key}</text>
    </g>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 ${height}" width="1200" height="${height}" role="img" aria-labelledby="title">
  <title id="title">${period} · ${counters.map(([value, key]) => value + ' ' + key).join(' · ')}</title>
  <defs>
    <linearGradient id="blue" x2="0" y2="1"><stop stop-color="#4a91b2"/><stop offset="1" stop-color="#142941"/></linearGradient>
    <linearGradient id="red" x2="0" y2="1"><stop stop-color="#ed495d"/><stop offset="1" stop-color="#381d34"/></linearGradient>
    <linearGradient id="sweep"><stop stop-color="#82d5ff" stop-opacity="0"/><stop offset="1" stop-color="#82d5ff" stop-opacity=".15"/></linearGradient>
    <pattern id="windows" width="6" height="7" patternUnits="userSpaceOnUse">
      <path d="M2 3h3" stroke="#07111f" stroke-width="3" opacity=".7"/>
    </pattern>
    <clipPath id="plot"><rect x="46" y="165" width="1108" height="173"/></clipPath>
  </defs>
  <style>
    text{font-family:ui-monospace,Consolas,'Liberation Mono',monospace}
    @media (prefers-reduced-motion:no-preference){
      .beacon{animation:blink 2.6s ease-in-out infinite alternate}
      .scan{animation:scan 11s linear infinite}
    }
    @keyframes blink{to{opacity:.26}}
    @keyframes scan{from{transform:translateX(0)}to{transform:translateX(1340px)}}
  </style>
  <rect width="1200" height="${height}" fill="#080e19"/>
  <path d="M0 1h1200M0 ${height-1}h1200" stroke="#25354a"/>
  <g transform="${mobile ? 'translate(-36 0) scale(1.85)' : 'scale(1)'}">
    <path d="M51 27h8l-8 19h-8zm14 0h8l-8 19h-8zm14 0h8l-8 19h-8z" fill="#ff3945"/>
    <text x="103" y="44" fill="#f0f5ff" font-size="22" font-weight="bold" letter-spacing="2">CONTRIBUTION SKYLINE</text>
  </g>
  <text x="1152" y="${mobile ? 80 : 44}" text-anchor="end" font-size="${mobile ? 35 : 18}" fill="#aabbd3" letter-spacing="1">${mobile ? period : 'MONTHLY  /  ' + period}</text>
  ${stats}
  ${mobile ? '<style>.tick{font-size:32px}</style>' : ''}
  <g transform="${mobile ? 'translate(0 104) scale(1 1.3)' : 'scale(1)'}">
  <path d="M48 166h1104M48 222h1104M48 279h1104" stroke="#22334a" stroke-dasharray="4 6"/>
  <path d="M48 337h1104" stroke="#4a5c77"/>
  ${towers}
  <g clip-path="url(#plot)">
    <g class="scan">
      <rect x="-160" y="165" width="155" height="172" fill="url(#sweep)"/>
      <path d="M-5 165v172" stroke="#99e1fc" opacity=".65"/>
    </g>
  </g>
  </g>
</svg>`;
}

await writeFile('assets/skyline.svg', skyline(false) + '\n');
await writeFile('assets/skyline-mobile.svg', skyline(true) + '\n');

// A second view of the same data, with one square per day.
const daily = days.slice(-365);
const offset = new Date(daily[0].date).getUTCDay();
const food = new Map();
let total = 0;
daily.forEach(({ date, count }, i) => {
  const x = Math.floor((i + offset) / 7);
  const y = (i + offset) % 7;
  if (count) food.set(`${x},${y}`, { x, y, date, count });
  total += count;
});

// Move through the weeks from left to right, collecting every active day.
const route = [];
let row = 3;
for (let x = -8; x < 62; x++) {
  route.push([x, row]);
  const targets = [...food.values()].filter(cell => cell.x === x).map(cell => cell.y);
  if (!targets.length && x % 5 === 3) targets.push(x % 2 ? 1 : 5);
  if (row > 3) targets.reverse();
  for (const target of targets) {
    while (target !== row) {
      row += Math.sign(target - row);
      route.push([x, row]);
    }
  }
}
const percent = i => (100 * i / route.length).toFixed(3);
const duration = route.length * 135;
const frames = route.map(([x, y], i) =>
  `${percent(i)}%{transform:translate(${x * 21}px,${y * 21}px)}`);
const cells = [...food.values()].map(({ x, y, date, count }) => {
  const hit = route.findIndex(([col, row]) => x === col && y === row);
  return `<rect x="${x * 21}" y="${y * 21}" width="17" height="17" rx="3" fill="${count > 2 ? '#ff4a57' : '#c52d4b'}" style="animation-delay:${(hit - route.length) * 135}ms"><title>${date} · ${count}</title></rect>`;
});
const snake = ['#244e6b', '#356787', '#4784a8', '#5da6c9', '#83d5f1', '#e5f9ff']
  .map((color, i) => `<rect width="17" height="17" rx="4" fill="${color}" style="animation-delay:${(5 - i) * 135}ms"/>`);
const grid = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="260" viewBox="0 0 1200 260" role="img" aria-labelledby="title">
  <title id="title">${total} contributions over 365 days through ${daily.at(-1).date}</title>
  <defs>
    <pattern id="squares" width="21" height="21" patternUnits="userSpaceOnUse">
      <rect width="17" height="17" rx="3" fill="#1a293f"/>
    </pattern>
    <clipPath id="grid"><rect width="1109" height="144"/></clipPath>
  </defs>
  <style>
    text{font:21px ui-monospace,Consolas,'Liberation Mono',monospace;letter-spacing:1px}
    .snake rect{transform:translateX(-200px)}
    @media (prefers-reduced-motion:no-preference){
      .snake rect{animation:walk ${duration}ms step-end infinite}
      .days rect{animation:light ${duration}ms linear infinite}
    }
    @keyframes walk{${frames.join('\n')}}
    @keyframes light{0%,7%{opacity:0}16%,99.9%{opacity:1}100%{opacity:0}}
  </style>
  <rect width="1200" height="260" fill="#080e19"/>
  <text x="45" y="47" fill="#94def8">${daily[0].date} — ${daily.at(-1).date}</text>
  <text x="1155" y="47" text-anchor="end" fill="#ecf1fb">${total} CONTRIBUTIONS</text>
  <g transform="translate(45 77)" clip-path="url(#grid)">
    <rect width="1109" height="144" fill="url(#squares)"/>
    <g class="days">${cells.join('\n')}</g>
    <g class="snake">${snake.join('\n')}</g>
  </g>
</svg>`;
await writeFile('assets/snake.svg', grid + '\n');
