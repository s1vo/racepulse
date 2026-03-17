import axios from 'axios';
import { config } from '../config.js';

export const OPENF1_LATEST = 'latest';

export const OPENF1_ENDPOINTS = Object.freeze({
  meetings: 'meetings',
  sessions: 'sessions',
  sessionResult: 'session_result',
  startingGrid: 'starting_grid',
  drivers: 'drivers',
  laps: 'laps',
  stints: 'stints',
  pit: 'pit',
  position: 'position',
  intervals: 'intervals',
  overtakes: 'overtakes',
  carData: 'car_data',
  location: 'location',
  raceControl: 'race_control',
  weather: 'weather',
  teamRadio: 'team_radio',
  championshipDrivers: 'championship_drivers',
  championshipTeams: 'championship_teams',
});

const FILTER_OPERATORS = new Set(['>=', '<=', '>', '<']);
const SUPPORTED_ENDPOINTS = new Set(Object.values(OPENF1_ENDPOINTS));
const meetingsCache = new Map();

const http = axios.create({
  baseURL: config.openF1BaseUrl,
  timeout: 10_000,
  paramsSerializer: {
    serialize: serializeParams,
  },
});

function serializeParams(params = {}) {
  const parts = [];

  for (const [key, value] of Object.entries(params)) {
    appendQueryParam(parts, key, value);
  }

  return parts.join('&');
}

function appendQueryParam(parts, key, value) {
  if (value === undefined || value === null) {
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      appendQueryParam(parts, key, item);
    }
    return;
  }

  const normalizedValue = value instanceof Date ? value.toISOString() : String(value);
  const filterOperator = [...FILTER_OPERATORS].find((operator) => key.endsWith(operator));

  if (filterOperator) {
    const field = key.slice(0, -filterOperator.length);
    parts.push(
      `${encodeURIComponent(field)}${filterOperator}${encodeURIComponent(normalizedValue)}`,
    );
    return;
  }

  parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(normalizedValue)}`);
}

function normalizeEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.trim().length === 0) {
    throw new Error('OpenF1 endpoint must be a non-empty string');
  }

  const trimmedEndpoint = endpoint.trim().replace(/^\//, '');
  const normalizedEndpoint = OPENF1_ENDPOINTS[trimmedEndpoint] || trimmedEndpoint;

  if (!SUPPORTED_ENDPOINTS.has(normalizedEndpoint)) {
    throw new Error(`Unsupported OpenF1 endpoint: ${endpoint}`);
  }

  return normalizedEndpoint;
}

function toOpenF1Error(endpoint, error) {
  if (error.response) {
    return new Error(
      `OpenF1 request to /${endpoint} failed with ${error.response.status} ${error.response.statusText}`,
      { cause: error },
    );
  }

  if (error.code === 'ECONNABORTED') {
    return new Error(`OpenF1 request to /${endpoint} timed out`, { cause: error });
  }

  return new Error(`OpenF1 request to /${endpoint} failed: ${error.message}`, {
    cause: error,
  });
}

async function requestOpenF1(endpoint, params = {}) {
  const normalizedEndpoint = normalizeEndpoint(endpoint);

  try {
    const { data } = await http.get(`/${normalizedEndpoint}`, { params });
    return data;
  } catch (error) {
    throw toOpenF1Error(normalizedEndpoint, error);
  }
}

function getMeetingsCacheKey(params = {}) {
  const serializedParams = serializeParams(params);
  return serializedParams || '__default__';
}

function getCachedMeetings(params = {}) {
  const cacheKey = getMeetingsCacheKey(params);
  const cachedEntry = meetingsCache.get(cacheKey);

  if (!cachedEntry) {
    return null;
  }

  if (Date.now() - cachedEntry.timestamp >= config.cacheTtlMs) {
    meetingsCache.delete(cacheKey);
    return null;
  }

  return cachedEntry.data;
}

function setCachedMeetings(params = {}, data = []) {
  meetingsCache.set(getMeetingsCacheKey(params), {
    data,
    timestamp: Date.now(),
  });
}

function isTestingMeeting(meeting) {
  return [meeting?.meeting_name, meeting?.meeting_official_name]
    .filter((value) => typeof value === 'string')
    .some((value) => /test/i.test(value));
}

async function fetchMeetingsByYear(year) {
  return requestOpenF1(OPENF1_ENDPOINTS.meetings, { year });
}

export function mergeQueryParams(...paramGroups) {
  return Object.assign({}, ...paramGroups.filter(Boolean));
}

export function filterBy(field, operator, value) {
  if (typeof field !== 'string' || field.trim().length === 0) {
    throw new Error('OpenF1 filter field must be a non-empty string');
  }

  if (!FILTER_OPERATORS.has(operator)) {
    throw new Error(`Unsupported OpenF1 filter operator: ${operator}`);
  }

  return { [`${field}${operator}`]: value };
}

export function withLatestMeeting(params = {}) {
  return { ...params, meeting_key: OPENF1_LATEST };
}

export function withLatestSession(params = {}) {
  return { ...params, session_key: OPENF1_LATEST };
}

export async function queryOpenF1(endpoint, params = {}) {
  return requestOpenF1(endpoint, params);
}

/**
 * Fetch meetings from OpenF1.
 * With no params it keeps the current behavior: current year with fallback to previous year.
 */
export async function getMeetings(params = {}) {
  const hasCustomFilters = Object.keys(params).length > 0;
  const cachedMeetings = getCachedMeetings(params);

  if (cachedMeetings) {
    return cachedMeetings;
  }

  let data;

  if (hasCustomFilters) {
    data = await requestOpenF1(OPENF1_ENDPOINTS.meetings, params);
  } else {
    const year = new Date().getFullYear();
    data = await fetchMeetingsByYear(year);

    if (!data || data.length === 0) {
      console.log(`[OpenF1] No meetings for ${year}, falling back to ${year - 1}`);
      data = await fetchMeetingsByYear(year - 1);
    }
  }

  setCachedMeetings(params, data);
  console.log(`[OpenF1] Fetched ${data.length} meetings`);

  return data;
}

export async function getSessions(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.sessions, params);
}

export async function getSessionResult(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.sessionResult, params);
}

export async function getStartingGrid(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.startingGrid, params);
}

export async function getDrivers(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.drivers, params);
}

export async function getLaps(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.laps, params);
}

export async function getStints(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.stints, params);
}

export async function getPit(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.pit, params);
}

export async function getPosition(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.position, params);
}

export async function getIntervals(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.intervals, params);
}

export async function getOvertakes(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.overtakes, params);
}

export async function getCarData(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.carData, params);
}

export async function getLocation(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.location, params);
}

export async function getRaceControl(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.raceControl, params);
}

export async function getWeather(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.weather, params);
}

export async function getTeamRadio(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.teamRadio, params);
}

export async function getChampionshipDrivers(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.championshipDrivers, params);
}

export async function getChampionshipTeams(params = {}) {
  return requestOpenF1(OPENF1_ENDPOINTS.championshipTeams, params);
}

export async function getRaceEvents(params = {}) {
  const meetings = await getMeetings(params);
  return meetings.filter((meeting) => !isTestingMeeting(meeting));
}

export async function getNextRace(params = {}) {
  const meetings = await getRaceEvents(params);
  const now = new Date();

  const upcomingMeetings = meetings
    .filter((meeting) => new Date(meeting.date_start) > now)
    .sort((a, b) => new Date(a.date_start) - new Date(b.date_start));

  return upcomingMeetings[0] || null;
}

export async function getLatestMeeting(params = {}) {
  const meetings = await getMeetings(withLatestMeeting(params));
  return meetings[0] || null;
}

export async function getLatestSession(params = {}) {
  const sessions = await getSessions(withLatestSession(params));
  return sessions[0] || null;
}

export const getSessionResults = getSessionResult;
export const getPitStops = getPit;
export const getPositions = getPosition;
