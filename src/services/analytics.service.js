import { dataClient, unwrap } from './supabaseData.js';

export const ANALYSIS_WINDOW_DAYS = 365;

export const dayKey = (value) => new Date(value).toISOString().slice(0, 10);

export const shiftDays = (date, days) => {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
};

const countByDay = (items, field) => {
  const counts = new Map();
  items.forEach((item) => {
    if (!item[field]) return;
    const key = dayKey(item[field]);
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return counts;
};

export const dailySeries = (tasks) => {
  const today = new Date();
  const counts = countByDay(tasks, 'completed_at');
  return Array.from({ length: 7 }, (_, index) => {
    const date = shiftDays(today, index - 6);
    return {
      label: date.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
      completed: counts.get(dayKey(date)) || 0,
    };
  });
};

export const weeklySeries = (tasks) => {
  const today = new Date();
  return Array.from({ length: 4 }, (_, index) => {
    const end = shiftDays(today, (index - 3) * 7);
    const start = shiftDays(end, -6);
    const completed = tasks.filter((task) => {
      if (!task.completed_at) return false;
      const value = new Date(task.completed_at);
      return value >= start && value <= shiftDays(end, 1);
    }).length;
    return {
      label: start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
      completed,
    };
  });
};

export const monthlySeries = (tasks) => {
  const today = new Date();
  return Array.from({ length: 6 }, (_, index) => {
    const month = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - (5 - index), 1));
    const nextMonth = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1));
    const completed = tasks.filter((task) => {
      if (!task.completed_at) return false;
      const value = new Date(task.completed_at);
      return value >= month && value < nextMonth;
    }).length;
    return {
      label: month.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }),
      completed,
    };
  });
};

export const habitSeries = (completions) => {
  const counts = new Map();
  completions.forEach((item) => {
    counts.set(item.completed_on, (counts.get(item.completed_on) || 0) + 1);
  });
  const today = new Date();
  return Array.from({ length: 7 }, (_, index) => {
    const date = shiftDays(today, index - 6);
    return {
      label: date.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
      completed: counts.get(dayKey(date)) || 0,
    };
  });
};

export const currentStreak = (completions) => {
  const dates = new Set(completions.map((item) => item.completed_on));
  const cursor = new Date();
  if (!dates.has(dayKey(cursor))) cursor.setUTCDate(cursor.getUTCDate() - 1);

  let streak = 0;
  while (dates.has(dayKey(cursor))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
};

export const periodStart = (days) => {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return start;
};

export const buildRecap = (days, tasks, completions, sessions, badges) => {
  const startKey = dayKey(periodStart(days));
  const within = (value) => Boolean(value) && dayKey(value) >= startKey;
  const periodTasks = tasks.filter((task) => task.status === 'completed' && within(task.completed_at));
  const periodCompletions = completions.filter((item) => item.completed_on >= startKey);
  const periodSessions = sessions.filter((session) => within(session.ended_at));

  return {
    days,
    tasks: periodTasks.length,
    habits: periodCompletions.length,
    focusMinutes: periodSessions.reduce((total, session) => total + session.duration_minutes, 0),
    sessions: periodSessions.length,
    badges: badges.filter((badge) => within(badge.earned_at)).length,
  };
};

const countOf = (result, message) => {
  if (result.error) unwrap(result, message);
  return result.count ?? 0;
};

export const getAnalytics = async (token) => {
  const client = dataClient(token);
  const windowStart = periodStart(ANALYSIS_WINDOW_DAYS);
  const windowIso = windowStart.toISOString();
  const windowKey = dayKey(windowStart);

  const [completedCount, pendingCount, tasks, habits, completions, sessions, userBadges] = await Promise.all([
    client.from('tasks').select('id', { count: 'exact', head: true }).eq('status', 'completed'),
    client.from('tasks').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    client
      .from('tasks')
      .select('status, completed_at')
      .eq('status', 'completed')
      .gte('completed_at', windowIso),
    client.from('habits').select('id, frequency'),
    client.from('habit_completions').select('completed_on').gte('completed_on', windowKey),
    client.from('timer_sessions').select('duration_minutes, ended_at').gte('ended_at', windowIso),
    client.from('user_badges').select('earned_at').gte('earned_at', windowIso),
  ]);

  const taskRows = unwrap(tasks, 'Could not load task analytics');
  const habitRows = unwrap(habits, 'Could not load habit analytics');
  const completionRows = unwrap(completions, 'Could not load completion analytics');
  const sessionRows = unwrap(sessions, 'Could not load timer analytics');
  const badgeRows = unwrap(userBadges, 'Could not load achievement analytics');

  const sevenDaysAgo = dayKey(shiftDays(new Date(), -6));
  const recentCompletions = completionRows.filter((item) => item.completed_on >= sevenDaysAgo);
  const dailyHabits = habitRows.filter((habit) => habit.frequency === 'daily').length;
  const expected = dailyHabits * 7;

  return {
    completedTasks: countOf(completedCount, 'Could not count completed tasks'),
    pendingTasks: countOf(pendingCount, 'Could not count pending tasks'),
    habitCompletionRate: expected ? Math.min(100, Math.round((recentCompletions.length / expected) * 100)) : 0,
    currentStreak: currentStreak(completionRows),
    focusMinutes: sessionRows.reduce((total, session) => total + session.duration_minutes, 0),
    sessions: sessionRows.length,
    rangeDays: ANALYSIS_WINDOW_DAYS,
    recaps: {
      weekly: buildRecap(7, taskRows, completionRows, sessionRows, badgeRows),
      monthly: buildRecap(30, taskRows, completionRows, sessionRows, badgeRows),
      yearly: buildRecap(365, taskRows, completionRows, sessionRows, badgeRows),
    },
    daily: dailySeries(taskRows),
    weekly: weeklySeries(taskRows),
    monthly: monthlySeries(taskRows),
    habits: habitSeries(completionRows),
  };
};
