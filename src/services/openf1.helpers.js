import { config } from '../config.js';
import { getDrivers, getRaceEvents, getSessions } from './openf1.service.js';

const seasonContextCache = new Map();
const driversCache = new Map();

const SESSION_ORDER = new Map([
  ['Practice 1', 1],
  ['Practice 2', 2],
  ['Practice 3', 3],
  ['Sprint Qualifying', 4],
  ['Sprint Shootout', 4],
  ['Qualifying', 5],
  ['Sprint', 6],
  ['Race', 7],
]);

function isFresh(entry) {
  return entry && Date.now() - entry.timestamp < config.cacheTtlMs;
}

function sortByDateAsc(left, right) {
  return new Date(left.date_start) - new Date(right.date_start);
}

function sortByDateDesc(left, right) {
  return new Date(right.date_start) - new Date(left.date_start);
}

function isRaceSession(session) {
  return session?.session_name === 'Race' || session?.session_type === 'Race';
}

function isSessionActive(session, now = new Date()) {
  return new Date(session.date_start) <= now && now < new Date(session.date_end);
}

function isSessionCompleted(session, now = new Date()) {
  return new Date(session.date_end) <= now;
}

function isSessionUpcoming(session, now = new Date()) {
  return new Date(session.date_start) > now;
}

function getSessionOrder(session) {
  return SESSION_ORDER.get(session.session_name) ?? 99;
}

function sortWeekendSessions(left, right) {
  const orderDiff = getSessionOrder(left) - getSessionOrder(right);
  return orderDiff !== 0 ? orderDiff : sortByDateAsc(left, right);
}

function normalizeSearchValue(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

export async function getSeasonContext() {
  const meetings = await getRaceEvents();
  const year = meetings[0]?.year ?? new Date().getFullYear();
  const cached = seasonContextCache.get(year);

  if (isFresh(cached)) {
    return cached.data;
  }

  const sessions = await getSessions({ year });
  const meetingKeys = new Set(meetings.map((meeting) => meeting.meeting_key));
  const filteredSessions = sessions
    .filter((session) => meetingKeys.has(session.meeting_key))
    .sort(sortByDateAsc);
  const meetingsByKey = new Map(meetings.map((meeting) => [meeting.meeting_key, meeting]));
  const data = {
    year,
    meetings,
    meetingsByKey,
    sessions: filteredSessions,
  };

  seasonContextCache.set(year, {
    data,
    timestamp: Date.now(),
  });

  return data;
}

export function getMeetingForSession(context, session) {
  if (!session) {
    return null;
  }

  return context.meetingsByKey.get(session.meeting_key) ?? null;
}

export function getActiveSession(sessions, now = new Date()) {
  return [...sessions].sort(sortByDateDesc).find((session) => isSessionActive(session, now)) ?? null;
}

export function getNextSession(sessions, now = new Date()) {
  return sessions.find((session) => isSessionUpcoming(session, now)) ?? null;
}

export function getLastCompletedSession(sessions, now = new Date()) {
  return [...sessions]
    .filter((session) => isSessionCompleted(session, now))
    .sort(sortByDateDesc)[0] ?? null;
}

export function getNextRaceSession(sessions, now = new Date()) {
  return sessions.find((session) => isRaceSession(session) && isSessionUpcoming(session, now)) ?? null;
}

export function getLastCompletedRaceSession(sessions, now = new Date()) {
  return [...sessions]
    .filter((session) => isRaceSession(session) && isSessionCompleted(session, now))
    .sort(sortByDateDesc)[0] ?? null;
}

export function getWeekendSessions(context, meetingKey) {
  return context.sessions
    .filter((session) => session.meeting_key === meetingKey)
    .sort(sortWeekendSessions);
}

export async function getWeekendContext() {
  const context = await getSeasonContext();
  const activeSession = getActiveSession(context.sessions);
  const nextSession = getNextSession(context.sessions);
  const fallbackSession = getLastCompletedSession(context.sessions);
  const focusSession = activeSession ?? nextSession ?? fallbackSession;

  if (!focusSession) {
    return {
      context,
      meeting: null,
      sessions: [],
      focusSession: null,
    };
  }

  return {
    context,
    meeting: getMeetingForSession(context, focusSession),
    sessions: getWeekendSessions(context, focusSession.meeting_key),
    focusSession,
  };
}

export async function getDriversIndex(sessionKey) {
  const cacheKey = String(sessionKey);
  const cached = driversCache.get(cacheKey);

  if (isFresh(cached)) {
    return cached.data;
  }

  const drivers = await getDrivers({ session_key: sessionKey });
  const byNumber = new Map(drivers.map((driver) => [driver.driver_number, driver]));
  const data = { drivers, byNumber };

  driversCache.set(cacheKey, {
    data,
    timestamp: Date.now(),
  });

  return data;
}

export function findDriverByQuery(drivers, query) {
  const trimmedQuery = String(query ?? '').trim();

  if (!trimmedQuery) {
    return null;
  }

  if (/^\d+$/.test(trimmedQuery)) {
    return drivers.find((driver) => String(driver.driver_number) === trimmedQuery) ?? null;
  }

  const normalizedQuery = normalizeSearchValue(trimmedQuery);
  const exactMatch = drivers.find((driver) => {
    const fields = [
      driver.full_name,
      driver.last_name,
      driver.first_name,
      driver.broadcast_name,
      driver.name_acronym,
    ];

    return fields.some((field) => normalizeSearchValue(field) === normalizedQuery);
  });

  if (exactMatch) {
    return exactMatch;
  }

  return (
    drivers.find((driver) => {
      const fields = [
        driver.full_name,
        driver.last_name,
        driver.first_name,
        driver.broadcast_name,
        driver.name_acronym,
      ];

      return fields.some((field) => normalizeSearchValue(field).includes(normalizedQuery));
    }) ?? null
  );
}

export { isRaceSession, isSessionActive, isSessionCompleted, isSessionUpcoming };
