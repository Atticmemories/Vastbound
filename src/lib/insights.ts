import {
  MEDIA_STATUSES,
  MEDIA_TYPES,
  type MediaStatus,
  type MediaType,
  type NarrativeTone,
  type SessionEvent,
  type VastboundState,
  type WorldItem,
} from '../types/vastbound';
import { dateOnly, formatMinutes, splitList } from './core';

export const INSIGHT_WINDOWS = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: '365 days' },
  { days: 0, label: 'All time' },
] as const;

export interface PersonalAtlasReport {
  windowDays: number;
  category: MediaType | 'All';
  totalMinutes: number;
  previousMinutes: number | null;
  deltaPercent: number | null;
  sessionCount: number;
  avgSessionMinutes: number;
  activeDays: number;
  currentStreakDays: number;
  longestStreakDays: number;
  worldsTouched: number;
  completionRate: number;
  statusBreakdown: Array<{ status: MediaStatus; count: number; percent: number }>;
  decadeBreakdown: Array<{ decade: string; count: number; avgRating: number | null }>;
  timeOfDay: Array<{ slot: string; range: string; minutes: number; percent: number }>;
  topCreators: Array<{ creator: string; count: number; completed: number; avgRating: number | null }>;
  mediaCollectionMix: Array<{ type: MediaType; count: number; completed: number; minutes: number }>;
  weekdayMinutes: Array<{ day: string; minutes: number }>;
  timeByMedia: Array<{ type: MediaType; minutes: number; percent: number; worlds: number }>;
  topWorlds: Array<{ item: WorldItem; minutes: number; sessions: number }>;
  ratingHistogram: Array<{ bucket: string; count: number }>;
  genreTaste: Array<{ genre: string; count: number; avgRating: number | null; ratedCount: number }>;
  heatmapCells: Array<{ date: string; minutes: number; level: 0 | 1 | 2 | 3 | 4 }>;
  recentSessions: Array<SessionEvent & { item: WorldItem }>;
  annualRecaps: Array<{ year: number; collected: number; completed: number; minutes: number; topType: string }>;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function computePersonalAtlas(
  state: VastboundState,
  {
    category = 'All',
    days = 90,
    now = new Date(),
  }: { category?: MediaType | 'All'; days?: number; now?: Date } = {}
): PersonalAtlasReport {
  const filteredItems = category === 'All' ? state.items : state.items.filter((i) => i.type === category);
  const byId = new Map(filteredItems.map((i) => [i.id, i]));

  const allSessions = state.events.filter((e) => e.action === 'session' && byId.has(e.itemId));

  const todayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const dayMs = 86400000;

  const inWindow = (at: string, startOffsetDays: number, endOffsetDays: number): boolean => {
    const dStr = dateOnly(at);
    if (!dStr) return false;
    const [y, m, d] = dStr.split('-').map(Number);
    const ts = Date.UTC(y, m - 1, d);
    const diffDays = Math.floor((todayMs - ts) / dayMs);
    return diffDays >= startOffsetDays && diffDays < endOffsetDays;
  };

  const windowSessions = days === 0 ? allSessions : allSessions.filter((e) => inWindow(e.at, 0, days));
  const prevSessions = days === 0 ? null : allSessions.filter((e) => inWindow(e.at, days, days * 2));

  const totalMinutes = windowSessions.reduce((s, e) => s + (e.minutes || 0), 0);
  const previousMinutes = prevSessions ? prevSessions.reduce((s, e) => s + (e.minutes || 0), 0) : null;
  const deltaPercent =
    previousMinutes !== null && previousMinutes > 0
      ? Math.round(((totalMinutes - previousMinutes) / previousMinutes) * 100)
      : null;

  const avgSessionMinutes =
    windowSessions.length > 0 ? Math.round(totalMinutes / windowSessions.length) : 0;

  const activeDaySet = new Set(windowSessions.map((e) => dateOnly(e.at)).filter(Boolean));
  const worldsTouched = new Set(windowSessions.map((e) => e.itemId)).size;

  const completedCount = filteredItems.filter((i) => i.status === 'Completed').length;
  const completionRate =
    filteredItems.length > 0 ? Math.round((completedCount / filteredItems.length) * 100) : 0;

  // Status breakdown (Backloggd / Yamtrack style funnel)
  const statusBreakdown = MEDIA_STATUSES.map((status) => {
    const count = filteredItems.filter((i) => i.status === status).length;
    return {
      status,
      count,
      percent: filteredItems.length > 0 ? Math.round((count / filteredItems.length) * 100) : 0,
    };
  });

  // Release Decade Breakdown (Letterboxd / Yamtrack style)
  const decadeMap = new Map<number, { count: number; rSum: number; rCount: number }>();
  for (const item of filteredItems) {
    const yr = item.year || (item.releaseDate ? Number(item.releaseDate.slice(0, 4)) : null);
    if (!yr || yr < 1900 || yr > 2100) continue;
    const dec = Math.floor(yr / 10) * 10;
    const cur = decadeMap.get(dec) || { count: 0, rSum: 0, rCount: 0 };
    cur.count += 1;
    if (item.rating !== null) {
      cur.rSum += item.rating;
      cur.rCount += 1;
    }
    decadeMap.set(dec, cur);
  }
  const decadeBreakdown = Array.from(decadeMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([dec, v]) => ({
      decade: `${dec}s`,
      count: v.count,
      avgRating: v.rCount >= 1 ? Number((v.rSum / v.rCount).toFixed(1)) : null,
    }));

  // Time-of-day rhythm from explicit session timestamps
  const todBuckets = [
    { slot: 'Morning', range: '05:00–11:59', minutes: 0 },
    { slot: 'Afternoon', range: '12:00–16:59', minutes: 0 },
    { slot: 'Evening', range: '17:00–21:59', minutes: 0 },
    { slot: 'Late Night', range: '22:00–04:59', minutes: 0 },
  ];
  for (const e of windowSessions) {
    const dt = new Date(e.at);
    const hr = Number.isNaN(dt.getTime()) ? 20 : dt.getHours();
    const mins = e.minutes || 0;
    if (hr >= 5 && hr < 12) todBuckets[0].minutes += mins;
    else if (hr >= 12 && hr < 17) todBuckets[1].minutes += mins;
    else if (hr >= 17 && hr < 22) todBuckets[2].minutes += mins;
    else todBuckets[3].minutes += mins;
  }
  const timeOfDay = todBuckets.map((b) => ({
    ...b,
    percent: totalMinutes > 0 ? Math.round((b.minutes / totalMinutes) * 100) : 0,
  }));

  // Top Creators / Studios / Authors
  const creatorMap = new Map<string, { count: number; completed: number; rSum: number; rCount: number }>();
  for (const item of filteredItems) {
    const c = item.creator.trim();
    if (!c) continue;
    const cur = creatorMap.get(c) || { count: 0, completed: 0, rSum: 0, rCount: 0 };
    cur.count += 1;
    if (item.status === 'Completed') cur.completed += 1;
    if (item.rating !== null) {
      cur.rSum += item.rating;
      cur.rCount += 1;
    }
    creatorMap.set(c, cur);
  }
  const topCreators = Array.from(creatorMap.entries())
    .map(([creator, v]) => ({
      creator,
      count: v.count,
      completed: v.completed,
      avgRating: v.rCount > 0 ? Number((v.rSum / v.rCount).toFixed(1)) : null,
    }))
    .sort((a, b) => b.count - a.count || (b.avgRating || 0) - (a.avgRating || 0))
    .slice(0, 8);

  // Media Collection Mix (Worlds collected + completed + logged time)
  const minsByType = new Map<MediaType, number>();
  for (const e of windowSessions) {
    const t = byId.get(e.itemId)?.type;
    if (t) minsByType.set(t, (minsByType.get(t) || 0) + (e.minutes || 0));
  }
  const mediaCollectionMix = MEDIA_TYPES.map((type) => {
    const ofType = filteredItems.filter((i) => i.type === type);
    return {
      type,
      count: ofType.length,
      completed: ofType.filter((i) => i.status === 'Completed').length,
      minutes: minsByType.get(type) || 0,
    };
  })
    .filter((m) => m.count > 0 || m.minutes > 0)
    .sort((a, b) => b.count - a.count || b.minutes - a.minutes);

  // Compute streaks over all sessions in category
  const allDaySet = new Set(allSessions.map((e) => dateOnly(e.at)).filter(Boolean));
  let currentStreakDays = 0;
  for (let offset = 0; offset < 365; offset++) {
    const dt = new Date(todayMs - offset * dayMs).toISOString().slice(0, 10);
    if (allDaySet.has(dt)) currentStreakDays++;
    else if (offset === 0) continue;
    else break;
  }

  const sortedDays = Array.from(allDaySet).sort();
  let longestStreakDays = 0;
  let running = 0;
  let prevTs = 0;
  for (const dStr of sortedDays) {
    const [y, m, d] = dStr.split('-').map(Number);
    const ts = Date.UTC(y, m - 1, d);
    if (prevTs && ts - prevTs === dayMs) running++;
    else running = 1;
    if (running > longestStreakDays) longestStreakDays = running;
    prevTs = ts;
  }

  // Weekday cadence
  const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
  for (const e of windowSessions) {
    const dStr = dateOnly(e.at);
    if (!dStr) continue;
    const [y, m, d] = dStr.split('-').map(Number);
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    weekdayTotals[wd] += e.minutes || 0;
  }
  const weekdayMinutes = WEEKDAYS.map((day, idx) => ({ day, minutes: weekdayTotals[idx] }));

  // Time by media
  const mediaMap = new Map<MediaType, { minutes: number; worlds: Set<string> }>();
  for (const e of windowSessions) {
    const item = byId.get(e.itemId);
    if (!item) continue;
    const entry = mediaMap.get(item.type) || { minutes: 0, worlds: new Set<string>() };
    entry.minutes += e.minutes || 0;
    entry.worlds.add(item.id);
    mediaMap.set(item.type, entry);
  }
  const timeByMedia = Array.from(mediaMap.entries())
    .map(([type, v]) => ({
      type,
      minutes: v.minutes,
      percent: totalMinutes > 0 ? Math.round((v.minutes / totalMinutes) * 100) : 0,
      worlds: v.worlds.size,
    }))
    .sort((a, b) => b.minutes - a.minutes);

  // Top worlds by actual logged time
  const worldTimeMap = new Map<string, { minutes: number; sessions: number }>();
  for (const e of windowSessions) {
    const cur = worldTimeMap.get(e.itemId) || { minutes: 0, sessions: 0 };
    cur.minutes += e.minutes || 0;
    cur.sessions += 1;
    worldTimeMap.set(e.itemId, cur);
  }
  const topWorlds = Array.from(worldTimeMap.entries())
    .map(([id, v]) => ({ item: byId.get(id)!, minutes: v.minutes, sessions: v.sessions }))
    .filter((x) => Boolean(x.item))
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 8);

  // Rating histogram (1–10)
  const buckets = new Map<number, number>();
  for (let r = 1; r <= 10; r++) buckets.set(r, 0);
  for (const item of filteredItems) {
    if (item.rating === null) continue;
    const rounded = Math.max(1, Math.min(10, Math.round(item.rating)));
    buckets.set(rounded, (buckets.get(rounded) || 0) + 1);
  }
  const ratingHistogram = Array.from(buckets.entries()).map(([k, count]) => ({
    bucket: String(k),
    count,
  }));

  // Genre taste observatory (min 2 rated titles required for average rating honesty)
  const genreMap = new Map<string, { count: number; ratingSum: number; ratedCount: number }>();
  for (const item of filteredItems) {
    for (const g of splitList(item.genre)) {
      const key = g.trim();
      const cur = genreMap.get(key) || { count: 0, ratingSum: 0, ratedCount: 0 };
      cur.count += 1;
      if (item.rating !== null) {
        cur.ratingSum += item.rating;
        cur.ratedCount += 1;
      }
      genreMap.set(key, cur);
    }
  }
  const genreTaste = Array.from(genreMap.entries())
    .map(([genre, v]) => ({
      genre,
      count: v.count,
      ratedCount: v.ratedCount,
      avgRating: v.ratedCount >= 2 ? Number((v.ratingSum / v.ratedCount).toFixed(1)) : null,
    }))
    .sort((a, b) => b.count - a.count || (b.avgRating || 0) - (a.avgRating || 0))
    .slice(0, 10);

  // 168-day (24-week) heatmap cells
  const dailyMinutes = new Map<string, number>();
  for (const e of allSessions) {
    const dStr = dateOnly(e.at);
    if (dStr) dailyMinutes.set(dStr, (dailyMinutes.get(dStr) || 0) + (e.minutes || 0));
  }
  const heatmapCells: PersonalAtlasReport['heatmapCells'] = [];
  for (let i = 167; i >= 0; i--) {
    const dStr = new Date(todayMs - i * dayMs).toISOString().slice(0, 10);
    const mins = dailyMinutes.get(dStr) || 0;
    const level: 0 | 1 | 2 | 3 | 4 =
      mins === 0 ? 0 : mins < 45 ? 1 : mins < 90 ? 2 : mins < 150 ? 3 : 4;
    heatmapCells.push({ date: dStr, minutes: mins, level });
  }

  // Recent sessions list for Chronicle inspection/editing
  const recentSessions = [...allSessions]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 20)
    .map((e) => ({ ...e, item: byId.get(e.itemId)! }))
    .filter((e) => Boolean(e.item));

  // Annual recap across years present in library/sessions
  const years = new Set<number>();
  for (const i of filteredItems) {
    const y = Number(dateOnly(i.createdAt).slice(0, 4));
    if (y >= 2000) years.add(y);
  }
  for (const e of allSessions) {
    const y = Number(dateOnly(e.at).slice(0, 4));
    if (y >= 2000) years.add(y);
  }
  if (years.size === 0) years.add(now.getUTCFullYear());

  const annualRecaps = Array.from(years)
    .sort((a, b) => b - a)
    .map((year) => {
      const yStr = String(year);
      const yCollected = filteredItems.filter((i) => dateOnly(i.createdAt).startsWith(yStr)).length;
      const yCompleted = filteredItems.filter(
        (i) => i.status === 'Completed' && dateOnly(i.completedAt || i.updatedAt).startsWith(yStr)
      ).length;
      const ySessions = allSessions.filter((e) => dateOnly(e.at).startsWith(yStr));
      const yMinutes = ySessions.reduce((s, e) => s + (e.minutes || 0), 0);
      const typeCounts = new Map<string, number>();
      for (const s of ySessions) {
        const t = byId.get(s.itemId)?.type;
        if (t) typeCounts.set(t, (typeCounts.get(t) || 0) + (s.minutes || 0));
      }
      const topType =
        Array.from(typeCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
        MEDIA_TYPES.find((t) => filteredItems.some((i) => i.type === t)) ||
        '—';
      return { year, collected: yCollected, completed: yCompleted, minutes: yMinutes, topType };
    });

  return {
    windowDays: days,
    category,
    totalMinutes,
    previousMinutes,
    deltaPercent,
    sessionCount: windowSessions.length,
    avgSessionMinutes,
    activeDays: activeDaySet.size,
    currentStreakDays,
    longestStreakDays,
    worldsTouched,
    completionRate,
    statusBreakdown,
    decadeBreakdown,
    timeOfDay,
    topCreators,
    mediaCollectionMix,
    weekdayMinutes,
    timeByMedia,
    topWorlds,
    ratingHistogram,
    genreTaste,
    heatmapCells,
    recentSessions,
    annualRecaps,
  };
}

export function atlasHeadline(report: PersonalAtlasReport, tone: NarrativeTone): string {
  const windowLabel = report.windowDays === 0 ? 'across all time' : `over the last ${report.windowDays} days`;
  if (report.totalMinutes === 0) {
    return `No sessions logged ${windowLabel} yet. Hours appear here only from sessions you explicitly record.`;
  }
  const timeText = formatMinutes(report.totalMinutes);
  if (tone === 'minimal' || tone === 'off') {
    return `${timeText} logged across ${report.worldsTouched} worlds (${report.sessionCount} sessions) ${windowLabel}.`;
  }
  if (tone === 'playful') {
    return `You’ve spent ${timeText} exploring ${report.worldsTouched} worlds ${windowLabel}—averaging ${report.avgSessionMinutes}m per session across ${report.activeDays} active days.`;
  }
  return `You’ve spent ${timeText} with ${report.worldsTouched} ${report.worldsTouched === 1 ? 'world' : 'worlds'} ${windowLabel}, across ${report.sessionCount} recorded sessions.`;
}

export function exportAtlasCsv(report: PersonalAtlasReport): string {
  const safe = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[\t\r\n ]*[=+@]/.test(s) || /^[\t\r\n ]*-[^0-9]/.test(s)) s = `'${s}`;
    return `"${s.replaceAll('"', '""')}"`;
  };
  const lines = [
    ['Metric', 'Value'].map(safe).join(','),
    ['Window Days', report.windowDays === 0 ? 'All time' : report.windowDays].map(safe).join(','),
    ['Category', report.category].map(safe).join(','),
    ['Logged Minutes', report.totalMinutes].map(safe).join(','),
    ['Sessions', report.sessionCount].map(safe).join(','),
    ['Average Session Minutes', report.avgSessionMinutes].map(safe).join(','),
    ['Active Days', report.activeDays].map(safe).join(','),
    ['Worlds Touched', report.worldsTouched].map(safe).join(','),
    ['Completion Rate %', `${report.completionRate}%`].map(safe).join(','),
    '',
    ['Media Type', 'Logged Minutes', 'Share %'].map(safe).join(','),
    ...report.timeByMedia.map((m) => [m.type, m.minutes, `${m.percent}%`].map(safe).join(',')),
    '',
    ['Decade', 'Titles', 'Avg Rating'].map(safe).join(','),
    ...report.decadeBreakdown.map((d) => [d.decade, d.count, d.avgRating ?? ''].map(safe).join(',')),
    '',
    ['Top Worlds', 'Type', 'Logged Minutes', 'Sessions'].map(safe).join(','),
    ...report.topWorlds.map((w) => [w.item.title, w.item.type, w.minutes, w.sessions].map(safe).join(',')),
  ];
  return lines.join('\r\n');
}
