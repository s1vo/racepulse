import { getUserLang, getUserTimezone, t } from '../i18n/index.js';
import { driverKeyboard } from '../keyboards/main.keyboard.js';
import { formatTime, formatTimezoneLabel } from '../utils/date.js';
import {
  filterBy,
  getChampionshipDrivers,
  getChampionshipTeams,
  getIntervals,
  getLaps,
  getPosition,
  getRaceControl,
  getSessions,
  getSessionResult,
  getStartingGrid,
  getStints,
  getWeather,
  mergeQueryParams,
} from '../services/openf1.service.js';
import {
  findDriverByQuery,
  getActiveSession,
  getDriversIndex,
  getLastCompletedRaceSession,
  getLastCompletedSession,
  getMeetingForSession,
  getNextRaceSession,
  getNextSession,
  getSeasonContext,
  getWeekendContext,
  isRaceSession,
  isSessionCompleted,
} from '../services/openf1.helpers.js';
import {
  formatDateTime,
  formatGap,
  formatPosition,
  formatTimingValue,
  getDriverDisplay,
  getDriverName,
  getLatestRecord,
  getLatestRecordsByKey,
  localizeSessionName,
  pickBestLap,
  pickLatestStint,
} from '../utils/openf1.js';

function getUserContext(ctx) {
  return {
    lang: getUserLang(ctx.from.id),
    offset: getUserTimezone(ctx.from.id),
  };
}

function getCommandArgument(ctx) {
  const text = ctx.message?.text ?? '';
  return text.replace(/^\/[^\s@]+(?:@[^\s]+)?\s*/, '').trim();
}

function getDriverQuery(ctx) {
  const text = ctx.message?.text ?? '';
  return text.startsWith('/driver') ? getCommandArgument(ctx) : '';
}

function buildSessionHeader(title, session, meeting, lang, offset) {
  const timezoneLabel = formatTimezoneLabel(offset);
  const location = [
    meeting?.circuit_short_name || session?.circuit_short_name || meeting?.location || session?.location,
    meeting?.country_name || session?.country_name,
  ]
    .filter(Boolean)
    .join(', ');

  return [
    title,
    '',
    meeting?.meeting_name || `${session.country_name} Grand Prix`,
    `${localizeSessionName(session.session_name, lang)} • ${formatDateTime(session.date_start, lang, offset)} (${timezoneLabel})`,
    location,
    '',
  ];
}

function getSessionMarker(session, activeSession, nextSession) {
  if (activeSession?.session_key === session.session_key) {
    return '🟢';
  }

  if (nextSession?.session_key === session.session_key) {
    return '⏭';
  }

  if (isSessionCompleted(session)) {
    return '✅';
  }

  return '•';
}

function formatResultLine(result, driver, lang) {
  const pieces = [];

  if (result.dsq) {
    pieces.push('DSQ');
  } else if (result.dns) {
    pieces.push('DNS');
  } else if (result.dnf) {
    pieces.push('DNF');
  } else if (result.position === 1) {
    pieces.push(formatTimingValue(result.duration));
  } else if (result.gap_to_leader !== null && result.gap_to_leader !== undefined) {
    pieces.push(formatGap(result.gap_to_leader));
  } else if (result.duration !== null && result.duration !== undefined) {
    pieces.push(formatTimingValue(result.duration));
  }

  if (Number.isFinite(Number(result.number_of_laps))) {
    pieces.push(`${result.number_of_laps} ${t(lang, 'laps_label')}`);
  }

  if (Number.isFinite(Number(result.points))) {
    pieces.push(`${result.points} ${t(lang, 'points_label')}`);
  }

  return `${result.position}. ${getDriverDisplay(driver)} — ${pieces.join(' • ')}`;
}

function formatGridLine(entry, driver) {
  const lapTime = entry.lap_duration ? formatTimingValue(entry.lap_duration) : '---';
  return `${entry.position}. ${getDriverDisplay(driver)} — ${lapTime}`;
}

function formatStandingsDelta(current, start) {
  const delta = Number(current) - Number(start);

  if (!Number.isFinite(delta) || delta === 0) {
    return '';
  }

  return ` (${delta > 0 ? '+' : ''}${delta})`;
}

function formatRaceControlLine(event, offset, lang) {
  const parts = [formatTime(event.date, offset)];

  if (Number.isFinite(Number(event.lap_number))) {
    parts.push(`${t(lang, 'lap_label')} ${event.lap_number}`);
  }

  if (event.flag) {
    parts.push(event.flag);
  }

  if (event.driver_number) {
    parts.push(`#${event.driver_number}`);
  }

  return `${parts.join(' • ')} — ${event.message}`;
}

function formatWeatherValue(value, fractionDigits = 1) {
  return Number.isFinite(Number(value)) ? Number(value).toFixed(fractionDigits) : '---';
}

function isImportantRaceControlEvent(event) {
  const message = String(event?.message ?? '').toUpperCase();
  const category = String(event?.category ?? '').toUpperCase();

  if (category === 'FLAG' || category === 'SAFETYCAR') {
    return true;
  }

  return /(PENALTY|INVESTIGATION|SAFETY CAR|VIRTUAL|YELLOW|RED|BLACK|WHITE|INCIDENT|DEBRIS|TRACK CLEAR|CHEQUERED)/.test(
    message,
  );
}

async function withCommandHandling(ctx, tag, handler) {
  const userContext = getUserContext(ctx);

  try {
    return await handler(userContext);
  } catch (error) {
    console.error(`[${tag}] Error:`, error.message);
    return ctx.reply(t(userContext.lang, 'no_data'));
  }
}

async function requestOrEmpty(request) {
  try {
    return await request();
  } catch (error) {
    if (
      error.message.includes('404 Not Found') ||
      error.message.includes('429 Too Many Requests')
    ) {
      return [];
    }

    throw error;
  }
}

async function resolveDriverSession(context, sessionKey) {
  if (!sessionKey) {
    return (
      getActiveSession(context.sessions) ??
      getLastCompletedSession(context.sessions) ??
      getNextSession(context.sessions)
    );
  }

  const existingSession = context.sessions.find(
    (session) => String(session.session_key) === String(sessionKey),
  );

  if (existingSession) {
    return existingSession;
  }

  const sessions = await requestOrEmpty(() => getSessions({ session_key: sessionKey }));
  return sessions[0] ?? null;
}

async function getDriverSelectionContext(sessionKey = null) {
  const context = await getSeasonContext();
  const session = await resolveDriverSession(context, sessionKey);

  if (!session) {
    return {
      context,
      session: null,
      meeting: null,
      driverIndex: null,
    };
  }

  return {
    context,
    session,
    meeting: getMeetingForSession(context, session),
    driverIndex: await getDriversIndex(session.session_key),
  };
}

function buildDriverPickerMessage(session, meeting, lang, offset) {
  return [
    t(lang, 'choose_driver'),
    '',
    meeting?.meeting_name || `${session.country_name} Grand Prix`,
    `${localizeSessionName(session.session_name, lang)} • ${formatDateTime(session.date_start, lang, offset)} (${formatTimezoneLabel(offset)})`,
  ].join('\n');
}

async function replyWithDriverPicker(ctx, lang, offset, sessionKey = null) {
  const { session, meeting, driverIndex } = await getDriverSelectionContext(sessionKey);

  if (!session || !driverIndex?.drivers.length) {
    return ctx.reply(t(lang, 'driver_not_found'));
  }

  return ctx.reply(
    buildDriverPickerMessage(session, meeting, lang, offset),
    driverKeyboard(driverIndex.drivers),
  );
}

async function buildDriverCardMessage(lang, offset, session, meeting, driver) {
  const [positionRecords, laps, stints, results] = await Promise.all([
    requestOrEmpty(() =>
      getPosition({ session_key: session.session_key, driver_number: driver.driver_number }),
    ),
    requestOrEmpty(() =>
      getLaps({ session_key: session.session_key, driver_number: driver.driver_number }),
    ),
    requestOrEmpty(() =>
      getStints({ session_key: session.session_key, driver_number: driver.driver_number }),
    ),
    requestOrEmpty(() =>
      getSessionResult({ session_key: session.session_key, driver_number: driver.driver_number }),
    ),
  ]);
  const latestPosition = getLatestRecord(positionRecords);
  const result = results[0] ?? null;
  const bestLap = pickBestLap(laps);
  const latestStint = pickLatestStint(stints);
  const lines = buildSessionHeader(t(lang, 'driver_title'), session, meeting, lang, offset);

  lines.push(getDriverName(driver));
  lines.push(`${t(lang, 'team_label')}: ${driver.team_name}`);
  lines.push(`${t(lang, 'number_label')}: ${driver.driver_number}`);

  if (latestPosition?.position || result?.position) {
    lines.push(`${t(lang, 'position_label')}: ${latestPosition?.position ?? result?.position}`);
  }

  if (bestLap?.lap_duration) {
    lines.push(`${t(lang, 'best_lap_label')}: ${formatTimingValue(bestLap.lap_duration)}`);
  }

  if (latestStint) {
    lines.push(
      `${t(lang, 'stint_label')}: ${latestStint.compound} (${latestStint.lap_start}-${latestStint.lap_end})`,
    );
  }

  return lines.join('\n');
}

async function handleWeekend(ctx) {
  return withCommandHandling(ctx, 'Weekend', async ({ lang, offset }) => {
    const { meeting, sessions } = await getWeekendContext();

    if (!meeting || !sessions.length) {
      return ctx.reply(t(lang, 'no_sessions'));
    }

    const activeSession = getActiveSession(sessions);
    const nextSession = getNextSession(sessions);
    const timezoneLabel = formatTimezoneLabel(offset);
    const lines = [
      t(lang, 'weekend_title'),
      '',
      meeting.meeting_name,
      `${meeting.circuit_short_name || meeting.location}, ${meeting.country_name}`,
      '',
    ];

    for (const session of sessions) {
      const marker = getSessionMarker(session, activeSession, nextSession);
      lines.push(
        `${marker} ${localizeSessionName(session.session_name, lang)} — ${formatDateTime(session.date_start, lang, offset)} (${timezoneLabel})`,
      );
    }

    return ctx.reply(lines.join('\n'));
  });
}

async function handleResults(ctx) {
  return withCommandHandling(ctx, 'Results', async ({ lang, offset }) => {
    const context = await getSeasonContext();
    const session = getLastCompletedSession(context.sessions);

    if (!session) {
      return ctx.reply(t(lang, 'no_results'));
    }

    const results = await getSessionResult(
      mergeQueryParams({ session_key: session.session_key }, filterBy('position', '<=', 10)),
    );

    if (!results.length) {
      return ctx.reply(t(lang, 'no_results'));
    }

    const { byNumber } = await getDriversIndex(session.session_key);
    const meeting = getMeetingForSession(context, session);
    const lines = buildSessionHeader(t(lang, 'results_title'), session, meeting, lang, offset);

    for (const result of [...results].sort((left, right) => left.position - right.position)) {
      const driver = byNumber.get(result.driver_number) ?? {
        driver_number: result.driver_number,
        name_acronym: `#${result.driver_number}`,
      };
      lines.push(formatResultLine(result, driver, lang));
    }

    return ctx.reply(lines.join('\n'));
  });
}

async function handleGrid(ctx) {
  return withCommandHandling(ctx, 'Grid', async ({ lang, offset }) => {
    const context = await getSeasonContext();
    const activeSession = getActiveSession(context.sessions);
    const session =
      (activeSession && isRaceSession(activeSession) ? activeSession : null) ??
      getNextRaceSession(context.sessions) ??
      getLastCompletedRaceSession(context.sessions);

    if (!session) {
      return ctx.reply(t(lang, 'no_grid'));
    }

    const grid = await requestOrEmpty(() =>
      getStartingGrid(
        mergeQueryParams({ meeting_key: session.meeting_key }, filterBy('position', '<=', 20)),
      ),
    );

    if (!grid.length) {
      return ctx.reply(t(lang, 'no_grid'));
    }

    const qualifyingSession = context.sessions.find(
      (candidate) =>
        candidate.meeting_key === session.meeting_key && candidate.session_name === 'Qualifying',
    );
    const filteredGrid = qualifyingSession
      ? grid.filter((entry) => entry.session_key === qualifyingSession.session_key)
      : grid;

    if (!filteredGrid.length) {
      return ctx.reply(t(lang, 'no_grid'));
    }

    const { byNumber } = await getDriversIndex(session.session_key);
    const meeting = getMeetingForSession(context, session);
    const lines = buildSessionHeader(t(lang, 'grid_title'), session, meeting, lang, offset);

    for (const entry of [...filteredGrid].sort((left, right) => left.position - right.position)) {
      const driver = byNumber.get(entry.driver_number) ?? {
        driver_number: entry.driver_number,
        name_acronym: `#${entry.driver_number}`,
      };
      lines.push(formatGridLine(entry, driver));
    }

    return ctx.reply(lines.join('\n'));
  });
}

async function handleLive(ctx) {
  return withCommandHandling(ctx, 'Live', async ({ lang, offset }) => {
    const context = await getSeasonContext();
    const activeSession = getActiveSession(context.sessions);

    if (!activeSession) {
      const nextSession = getNextSession(context.sessions);

      if (!nextSession) {
        return ctx.reply(t(lang, 'no_live_session'));
      }

      return ctx.reply(
        [
          t(lang, 'no_live_session'),
          '',
          `${t(lang, 'next_session_label')}: ${localizeSessionName(nextSession.session_name, lang)}`,
          `${formatDateTime(nextSession.date_start, lang, offset)} (${formatTimezoneLabel(offset)})`,
        ].join('\n'),
      );
    }

    const positionRecords = await getPosition(
      mergeQueryParams(
        { session_key: activeSession.session_key },
        filterBy('position', '<=', 10),
      ),
    );

    const latestPositions = [...getLatestRecordsByKey(positionRecords, 'driver_number').values()].sort(
      (left, right) => left.position - right.position,
    );

    if (!latestPositions.length) {
      return ctx.reply(t(lang, 'no_live_session'));
    }

    const driverNumbers = latestPositions.map((entry) => entry.driver_number);
    const [driverIndex, intervalRecords, raceControlRecords] = await Promise.all([
      getDriversIndex(activeSession.session_key),
      isRaceSession(activeSession)
        ? requestOrEmpty(() =>
            getIntervals({ session_key: activeSession.session_key, driver_number: driverNumbers }),
          )
        : Promise.resolve([]),
      requestOrEmpty(() => getRaceControl({ session_key: activeSession.session_key })),
    ]);
    const meeting = getMeetingForSession(context, activeSession);
    const latestIntervals = getLatestRecordsByKey(intervalRecords, 'driver_number');
    const latestRaceControl = getLatestRecord(raceControlRecords);
    const importantEvents = [...raceControlRecords]
      .filter(isImportantRaceControlEvent)
      .sort((left, right) => new Date(right.date) - new Date(left.date))
      .slice(0, 3);
    const lines = buildSessionHeader(t(lang, 'live_title'), activeSession, meeting, lang, offset);

    if (latestRaceControl?.lap_number) {
      lines.push(`${t(lang, 'current_lap_label')}: ${latestRaceControl.lap_number}`);
      lines.push('');
    }

    for (const entry of latestPositions) {
      const driver = driverIndex.byNumber.get(entry.driver_number) ?? {
        driver_number: entry.driver_number,
        name_acronym: `#${entry.driver_number}`,
      };
      const interval = latestIntervals.get(entry.driver_number);
      const gap =
        entry.position === 1
          ? t(lang, 'leader_label')
          : formatGap(interval?.interval ?? interval?.gap_to_leader);

      lines.push(`${formatPosition(entry.position)}. ${getDriverDisplay(driver)} — ${gap}`);
    }

    if (importantEvents.length) {
      lines.push('');
      lines.push(t(lang, 'incidents_title'));

      for (const event of importantEvents) {
        lines.push(formatRaceControlLine(event, offset, lang));
      }
    }

    return ctx.reply(lines.join('\n'));
  });
}

async function handleStandings(ctx) {
  return withCommandHandling(ctx, 'Standings', async ({ lang, offset }) => {
    const context = await getSeasonContext();
    const activeSession = getActiveSession(context.sessions);
    const session =
      (activeSession && isRaceSession(activeSession) ? activeSession : null) ??
      getLastCompletedRaceSession(context.sessions);

    if (!session) {
      return ctx.reply(t(lang, 'no_standings'));
    }

    const [driverStandings, teamStandings, driverIndex] = await Promise.all([
      requestOrEmpty(() =>
        getChampionshipDrivers(
          mergeQueryParams(
            { session_key: session.session_key },
            filterBy('position_current', '<=', 10),
          ),
        ),
      ),
      requestOrEmpty(() =>
        getChampionshipTeams(
          mergeQueryParams(
            { session_key: session.session_key },
            filterBy('position_current', '<=', 10),
          ),
        ),
      ),
      getDriversIndex(session.session_key),
    ]);

    if (!driverStandings.length && !teamStandings.length) {
      return ctx.reply(t(lang, 'no_standings'));
    }

    const meeting = getMeetingForSession(context, session);
    const lines = buildSessionHeader(t(lang, 'standings_title'), session, meeting, lang, offset);

    if (driverStandings.length) {
      lines.push(t(lang, 'drivers_standings_title'));

      for (const entry of [...driverStandings].sort(
        (left, right) => left.position_current - right.position_current,
      )) {
        const driver = driverIndex.byNumber.get(entry.driver_number) ?? {
          driver_number: entry.driver_number,
          name_acronym: `#${entry.driver_number}`,
        };
        lines.push(
          `${entry.position_current}. ${getDriverDisplay(driver)} — ${entry.points_current} ${t(lang, 'points_label')}${formatStandingsDelta(entry.points_current, entry.points_start)}`,
        );
      }
    }

    if (teamStandings.length) {
      if (driverStandings.length) {
        lines.push('');
      }

      lines.push(t(lang, 'teams_standings_title'));

      for (const entry of [...teamStandings].sort(
        (left, right) => left.position_current - right.position_current,
      )) {
        lines.push(
          `${entry.position_current}. ${entry.team_name} — ${entry.points_current} ${t(lang, 'points_label')}${formatStandingsDelta(entry.points_current, entry.points_start)}`,
        );
      }
    }

    return ctx.reply(lines.join('\n'));
  });
}

async function handleDriver(ctx) {
  return withCommandHandling(ctx, 'Driver', async ({ lang, offset }) => {
    const query = getDriverQuery(ctx);

    if (!query) {
      return replyWithDriverPicker(ctx, lang, offset);
    }

    const { session, meeting, driverIndex } = await getDriverSelectionContext();

    if (!session || !driverIndex) {
      return ctx.reply(t(lang, 'driver_not_found'));
    }

    const driver = findDriverByQuery(driverIndex.drivers, query);

    if (!driver) {
      return ctx.reply(
        t(lang, 'driver_not_found'),
        driverKeyboard(driverIndex.drivers),
      );
    }

    return ctx.reply(await buildDriverCardMessage(lang, offset, session, meeting, driver));
  });
}

async function handleDriverSelection(ctx) {
  return withCommandHandling(ctx, 'DriverSelection', async ({ lang, offset }) => {
    const sessionKey = Number(ctx.match[1]);
    const driverNumber = Number(ctx.match[2]);
    const { session, meeting, driverIndex } = await getDriverSelectionContext(sessionKey);

    if (!session || !driverIndex) {
      await ctx.answerCbQuery(t(lang, 'driver_not_found'));
      return;
    }

    const driver = driverIndex.byNumber.get(driverNumber);

    if (!driver) {
      await ctx.answerCbQuery(t(lang, 'driver_not_found'));
      return;
    }

    await ctx.answerCbQuery();
    return ctx.editMessageText(
      await buildDriverCardMessage(lang, offset, session, meeting, driver),
    );
  });
}

async function handleIncidents(ctx) {
  return withCommandHandling(ctx, 'Incidents', async ({ lang, offset }) => {
    const context = await getSeasonContext();
    const session = getActiveSession(context.sessions) ?? getLastCompletedSession(context.sessions);

    if (!session) {
      return ctx.reply(t(lang, 'no_incidents'));
    }

    const raceControlRecords = await requestOrEmpty(() =>
      getRaceControl({ session_key: session.session_key }),
    );
    const importantEvents = [...raceControlRecords]
      .filter(isImportantRaceControlEvent)
      .sort((left, right) => new Date(right.date) - new Date(left.date))
      .slice(0, 10);

    if (!importantEvents.length) {
      return ctx.reply(t(lang, 'no_incidents'));
    }

    const meeting = getMeetingForSession(context, session);
    const lines = buildSessionHeader(t(lang, 'incidents_title'), session, meeting, lang, offset);

    for (const event of importantEvents) {
      lines.push(formatRaceControlLine(event, offset, lang));
    }

    return ctx.reply(lines.join('\n'));
  });
}

async function handleWeather(ctx) {
  return withCommandHandling(ctx, 'Weather', async ({ lang, offset }) => {
    const context = await getSeasonContext();
    const session =
      getActiveSession(context.sessions) ??
      getNextSession(context.sessions) ??
      getLastCompletedSession(context.sessions);

    if (!session) {
      return ctx.reply(t(lang, 'no_weather'));
    }

    const weatherRecords = await requestOrEmpty(() => getWeather({ session_key: session.session_key }));
    const weather = getLatestRecord(weatherRecords);

    if (!weather) {
      return ctx.reply(t(lang, 'no_weather'));
    }

    const meeting = getMeetingForSession(context, session);
    const lines = buildSessionHeader(t(lang, 'weather_title'), session, meeting, lang, offset);

    lines.push(`${t(lang, 'air_temperature_label')}: ${formatWeatherValue(weather.air_temperature)}°C`);
    lines.push(`${t(lang, 'track_temperature_label')}: ${formatWeatherValue(weather.track_temperature)}°C`);
    lines.push(`${t(lang, 'humidity_label')}: ${formatWeatherValue(weather.humidity, 0)}%`);
    lines.push(`${t(lang, 'pressure_label')}: ${formatWeatherValue(weather.pressure)} hPa`);
    lines.push(
      `${t(lang, 'wind_label')}: ${formatWeatherValue(weather.wind_speed, 0)} m/s • ${formatWeatherValue(weather.wind_direction, 0)}°`,
    );
    lines.push(
      `${t(lang, 'rain_label')}: ${weather.rainfall ? t(lang, 'yes_label') : t(lang, 'no_label')}`,
    );
    lines.push(
      `${t(lang, 'updated_at_label')}: ${formatDateTime(weather.date, lang, offset)} (${formatTimezoneLabel(offset)})`,
    );

    return ctx.reply(lines.join('\n'));
  });
}

export function registerRaceInfoCommands(bot) {
  bot.action(/^driver:(\d+):(\d+)$/, handleDriverSelection);
  bot.command('weekend', handleWeekend);
  bot.command('results', handleResults);
  bot.command('grid', handleGrid);
  bot.command('live', handleLive);
  bot.command('standings', handleStandings);
  bot.command('driver', handleDriver);
  bot.command('incidents', handleIncidents);
  bot.command('weather', handleWeather);

  bot.hears(/^🏁/, handleWeekend);
  bot.hears(/^📊/, handleResults);
  bot.hears(/^🟦/, handleGrid);
  bot.hears(/^🟢/, handleLive);
  bot.hears(/^🏆/, handleStandings);
  bot.hears(/^👤/, handleDriver);
  bot.hears(/^🚩/, handleIncidents);
  bot.hears(/^🌦/, handleWeather);
}
