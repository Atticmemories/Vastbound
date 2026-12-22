// Universal abbreviation-aware fuzzy search (acronym/initialism + alias + typo-tolerant ranking)

export const SEARCH_ALIASES: Record<string, string[]> = {
  // Games
  rdr: ['red dead redemption'],
  rdr1: ['red dead redemption'],
  rdr2: ['red dead redemption 2', 'red dead redemption ii'],
  gta: ['grand theft auto'],
  gta3: ['grand theft auto iii', 'grand theft auto 3'],
  gta4: ['grand theft auto iv', 'grand theft auto 4'],
  gta5: ['grand theft auto v', 'grand theft auto 5'],
  gtav: ['grand theft auto v', 'grand theft auto 5'],
  gtasa: ['grand theft auto san andreas'],
  gtavc: ['grand theft auto vice city'],
  tlou: ['the last of us'],
  tlou2: ['the last of us part ii'],
  tw3: ['the witcher 3', 'the witcher 3 wild hunt'],
  botw: ['breath of the wild', 'legend of zelda breath of the wild'],
  totk: ['tears of the kingdom', 'legend of zelda tears of the kingdom'],
  loz: ['legend of zelda'],
  oot: ['ocarina of time'],
  cp2077: ['cyberpunk 2077'],
  bg3: ["baldur's gate 3", 'baldurs gate 3'],
  er: ['elden ring'],
  ds: ['dark souls'],
  ds1: ['dark souls'],
  ds2: ['dark souls ii', 'dark souls 2'],
  ds3: ['dark souls iii', 'dark souls 3'],
  gow: ['god of war'],
  hk: ['hollow knight'],
  ff7: ['final fantasy vii', 'final fantasy 7'],
  ff10: ['final fantasy x'],
  ffx: ['final fantasy x'],
  ff14: ['final fantasy xiv'],
  ff16: ['final fantasy xvi'],
  mgs: ['metal gear solid'],
  re2: ['resident evil 2'],
  re4: ['resident evil 4'],
  re7: ['resident evil 7'],
  sh2: ['silent hill 2'],
  ac: ['assassin creed', 'assassins creed'],
  cod: ['call of duty'],
  bf: ['battlefield'],
  mc: ['minecraft'],
  ow: ['overwatch', 'outer wilds'],
  p5: ['persona 5'],
  p5r: ['persona 5 royal'],
  p4g: ['persona 4 golden'],
  p3r: ['persona 3 reload'],
  kh: ['kingdom hearts'],
  dmc: ['devil may cry'],
  nier: ['nier automata'],
  sekiro: ['sekiro shadows die twice'],
  skyrim: ['elder scrolls v skyrim'],
  tes5: ['elder scrolls v skyrim'],
  fnv: ['fallout new vegas'],
  fo4: ['fallout 4'],
  de: ['disco elysium'],
  cs2: ['counter-strike 2'],
  csgo: ['counter-strike'],
  lol: ['league of legends'],
  wow: ['world of warcraft'],

  // Movies & TV
  lotr: ['lord of the rings'],
  fotr: ['fellowship of the ring'],
  rotk: ['return of the king'],
  hp: ['harry potter'],
  sw: ['star wars'],
  esb: ['empire strikes back'],
  rots: ['revenge of the sith'],
  mcu: ['avengers', 'marvel'],
  tdk: ['the dark knight'],
  bb: ['breaking bad'],
  bcs: ['better call saul'],
  got: ['game of thrones'],
  hotd: ['house of the dragon'],
  st: ['stranger things'],
  td: ['true detective'],
  tbbt: ['the big bang theory'],
  himym: ['how i met your mother'],
  iasip: ['always sunny in philadelphia'],
  b99: ['brooklyn nine-nine'],
  twd: ['the walking dead'],
  atla: ['avatar the last airbender'],
  lok: ['legend of korra'],
  rm: ['rick and morty'],
  btas: ['batman the animated series'],
  tlr: ['the lord of the rings'],
  eeaa: ['everything everywhere all at once'],
  eeaao: ['everything everywhere all at once'],
  br2049: ['blade runner 2049'],
  br: ['blade runner'],
  mfs: ['modern family'],
  mr: ['mr robot'],
  sop: ['the sopranos'],
  tw: ['the wire'],

  // Anime & Manga
  aot: ['attack on titan', 'shingeki no kyojin'],
  snk: ['attack on titan', 'shingeki no kyojin'],
  fma: ['fullmetal alchemist'],
  fmab: ['fullmetal alchemist brotherhood'],
  jjk: ['jujutsu kaisen'],
  hxh: ['hunter x hunter'],
  mha: ['my hero academia', 'boku no hero academia'],
  bnha: ['my hero academia'],
  csm: ['chainsaw man'],
  dn: ['death note'],
  op: ['one piece'],
  opm: ['one punch man'],
  dbz: ['dragon ball z'],
  dbs: ['dragon ball super'],
  nge: ['neon genesis evangelion'],
  eva: ['evangelion'],
  cg: ['code geass'],
  sg: ['steins gate'],
  kny: ['demon slayer', 'kimetsu no yaiba'],
  tg: ['tokyo ghoul'],
  sl: ['solo leveling'],
  vs: ['vinland saga'],
  mp100: ['mob psycho 100'],
  cb: ['cowboy bebop'],
  sao: ['sword art online'],

  // Books
  asoiaf: ['a song of ice and fire'],
  wot: ['wheel of time'],
  kkc: ['kingkiller chronicle'],
  lotm: ['lord of the mysteries'],
  phm: ['project hail mary'],
  tkam: ['to kill a mockingbird'],
  hp1: ['harry potter and the philosopher'],
};

const STOP_WORDS = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'on', 'at', 'to', 'for', 'with', 'by', 'from']);

const ROMAN_MAP: Record<string, string> = {
  ii: '2',
  iii: '3',
  iv: '4',
  v: '5',
  vi: '6',
  vii: '7',
  viii: '8',
  ix: '9',
  x: '10',
};

export function normalizeSearchText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function extractInitialisms(title: string): string[] {
  const norm = normalizeSearchText(title);
  if (!norm) return [];
  const tokens = norm.split(' ').filter(Boolean);
  if (tokens.length === 0) return [];

  const withAll = tokens.map((t) => (ROMAN_MAP[t] ? ROMAN_MAP[t] : t[0])).join('');
  const withoutStops = tokens
    .filter((t, i) => i === 0 || !STOP_WORDS.has(t))
    .map((t) => (ROMAN_MAP[t] ? ROMAN_MAP[t] : t[0]))
    .join('');
  const rawFirst = tokens.map((t) => t[0]).join('');

  // Prefix-chunk initialisms (e.g. "Red Dead Redemption 2" -> "rdr", "rdr2")
  const variants = new Set<string>([withAll, withoutStops, rawFirst]);
  for (let len = 2; len < tokens.length; len++) {
    const sub = tokens.slice(0, len);
    variants.add(sub.map((t) => (ROMAN_MAP[t] ? ROMAN_MAP[t] : t[0])).join(''));
    variants.add(
      sub
        .filter((t, i) => i === 0 || !STOP_WORDS.has(t))
        .map((t) => (ROMAN_MAP[t] ? ROMAN_MAP[t] : t[0]))
        .join('')
    );
  }
  return Array.from(variants).filter((v) => v.length >= 2);
}

export function expandSearchQuery(rawQuery: string): { primary: string; alternates: string[]; isAliasHit: boolean } {
  const trimmed = rawQuery.trim();
  const compact = normalizeSearchText(trimmed).replace(/\s+/g, '');
  const aliasMatches = SEARCH_ALIASES[compact];
  if (aliasMatches && aliasMatches.length > 0) {
    return {
      primary: aliasMatches[0],
      alternates: [...aliasMatches.slice(1), trimmed],
      isAliasHit: true,
    };
  }
  return { primary: trimmed, alternates: [], isAliasHit: false };
}

function isSubsequence(needle: string, haystack: string): boolean {
  let i = 0;
  let j = 0;
  while (i < needle.length && j < haystack.length) {
    if (needle[i] === haystack[j]) i++;
    j++;
  }
  return i === needle.length;
}

function levenshteinBounded(a: string, b: string, maxDist = 2): number {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    let minRow = dp[0];
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
      if (dp[j] < minRow) minRow = dp[j];
    }
    if (minRow > maxDist) return maxDist + 1;
  }
  return dp[b.length];
}

export interface SearchableItem {
  title: string;
  creator?: string;
  studio?: string;
  cast?: string;
  genre?: string;
  language?: string;
  tags?: string;
  shelves?: string;
  note?: string;
  withWho?: string;
  platform?: string;
  trackingSource?: string;
  watchFormat?: string;
  description?: string;
}

/**
 * Returns a relevance score (> 0 means match, 0 means no match).
 * Higher scores rank exact titles, acronyms/initialisms ("rdr" -> "Red Dead Redemption"),
 * aliases, word prefixes, and typo-tolerant fuzzy matches above incidental substrings.
 */
export function scoreSmartMatch(rawQuery: string, item: SearchableItem): number {
  const qNorm = normalizeSearchText(rawQuery);
  if (!qNorm) return 1;
  const qCompact = qNorm.replace(/\s+/g, '');
  const titleNorm = normalizeSearchText(item.title);
  if (!titleNorm) return 0;

  let best = 0;

  // 1. Exact & prefix title match
  if (titleNorm === qNorm) best = Math.max(best, 1000);
  else if (titleNorm.startsWith(qNorm)) best = Math.max(best, 850);

  // 2. Alias expansion match (e.g. "rdr" -> "red dead redemption")
  const expanded = expandSearchQuery(rawQuery);
  if (expanded.isAliasHit) {
    const aliasTargets = [expanded.primary, ...expanded.alternates].map(normalizeSearchText);
    for (const alias of aliasTargets) {
      if (!alias || alias === qNorm) continue;
      if (titleNorm === alias) best = Math.max(best, 980);
      else if (titleNorm.startsWith(alias)) best = Math.max(best, 900);
      else if (titleNorm.includes(alias)) best = Math.max(best, 820);
    }
  }

  // 3. Universal initialism / acronym match on title words (e.g. "st" -> "Stranger Things", "atla" -> "Avatar: The Last Airbender")
  if (qCompact.length >= 2 && qCompact.length <= 8 && !qNorm.includes(' ')) {
    const initialisms = extractInitialisms(item.title);
    if (initialisms.includes(qCompact)) {
      best = Math.max(best, 790);
    } else if (initialisms.some((ini) => ini.startsWith(qCompact))) {
      best = Math.max(best, 640);
    }
  }

  // 4. Word-boundary prefix match in title (e.g. "red" -> "Red Dead Redemption")
  const titleWords = titleNorm.split(' ').filter(Boolean);
  const queryWords = qNorm.split(' ').filter(Boolean);
  if (queryWords.every((qw) => titleWords.some((tw) => tw.startsWith(qw)))) {
    best = Math.max(best, 580 + Math.min(80, queryWords.length * 25));
  } else if (titleNorm.includes(qNorm)) {
    best = Math.max(best, 440);
  }

  // 5. Fuzzy typo tolerance against individual title words (e.g. "redemtion" -> "redemption")
  if (best < 400 && qNorm.length >= 4) {
    const maxDist = qNorm.length >= 7 ? 2 : 1;
    if (queryWords.length === 1) {
      if (titleWords.some((tw) => tw.length >= 3 && levenshteinBounded(qNorm, tw, maxDist) <= maxDist)) {
        best = Math.max(best, 320);
      }
    } else if (
      queryWords.every((qw) =>
        titleWords.some((tw) => tw.startsWith(qw) || (qw.length >= 4 && levenshteinBounded(qw, tw, 1) <= 1))
      )
    ) {
      best = Math.max(best, 350);
    }
  }

  // 6. Ordered word-start / subsequence acronym match for short queries (e.g. "rdr" inside "Red Dead Redemption 2")
  if (best === 0 && qCompact.length >= 2 && qCompact.length <= 6 && !qNorm.includes(' ')) {
    const firstLetters = titleWords.map((w) => w[0]).join('');
    if (isSubsequence(qCompact, firstLetters)) {
      best = Math.max(best, 290);
    }
  }

  // 7. Secondary metadata fields (creator, studio, cast, genre, language, tags, shelves, platform, note)
  const metaHay = normalizeSearchText(
    [
      item.creator,
      item.studio,
      item.cast,
      item.genre,
      item.language,
      item.tags,
      item.shelves,
      item.note,
      item.withWho,
      item.platform,
      item.trackingSource,
      item.watchFormat,
      item.description,
    ]
      .filter(Boolean)
      .join(' ')
  );

  if (metaHay) {
    if (metaHay.includes(qNorm)) {
      best = Math.max(best, 220);
    } else if (queryWords.length > 1 && queryWords.every((qw) => metaHay.includes(qw))) {
      best = Math.max(best, 160);
    }
  }

  // Boost exact/alias matches slightly when query is short so "rdr" doesn't drown in random "order"/"murder"
  if (best === 440 && qCompact.length <= 4 && !titleWords.some((tw) => tw.startsWith(qCompact))) {
    // Substring strictly mid-word like "oRDeR" or "muRDeR" should sink well below acronyms/startsWith
    best = 90;
  }

  return best;
}
