import { createI18nBundle } from "../common/i18n.js";
import { PALETTE, THEME_STATIC_TARGETS, THEME_TEMPLATE_TARGETS } from "./theme_targets.js";

var coreHandle = 0;
var guiHandle = 0;
var timerHandle = 0;
var storageHandle = 0;
var audioHandle = 0;
var tickTimerId = 0;
var coreEventHandle = 0;
var dialogEventHandle = 0;
var audioEventHandle = 0;

var PACKAGE_ID = "brookesia.general.clock";
var FLOW_MAIN = "main";
var TIMER_TICK = "chronos.tick";
var TICK_INTERVAL_MS = 1000;
var MAX_CITIES = 6;
var MAX_ALARMS = 8;
var MAX_LAPS = 12;
var SNOOZE_MS = 5 * 60 * 1000;
var AUDIO_LOOP_FOREVER = 4294967295;
var LOG_PREFIX = "[Chronos] ";
var bindingCache = {};

var SCREEN_WORLD_CLOCK = "world_clock";
var SCREEN_CITY_PICKER = "city_picker";
var SCREEN_ALARMS = "alarms";
var SCREEN_ALARM_EDITOR = "alarm_editor";
var SCREEN_STOPWATCH = "stopwatch";
var SCREEN_TIMER = "timer";
var SCREEN_ALARM_RINGING = "alarm_ringing";
var SCREEN_TIMER_RINGING = "timer_ringing";
var SCREEN_APPEARANCE = "appearance";
var SCREEN_SETTINGS = "settings";
var SCREEN_ALARM_SOUND = "alarm_sound";

var RINGTONES = {
    ascending_dual_tone: "sounds/alarm_ascending_dual_tone.mp3",
    rhythmic_digital_beep: "sounds/alarm_rhythmic_digital_beep.mp3"
};

var CITY_CATALOG = [
    {id: "utc", name: "UTC", region: "COORDINATED UNIVERSAL TIME", offsetMinutes: 0},
    {id: "new_york", name: "NEW YORK", region: "UNITED STATES", offsetMinutes: -300},
    {id: "london", name: "LONDON", region: "UNITED KINGDOM", offsetMinutes: 0},
    {id: "dubai", name: "DUBAI", region: "UNITED ARAB EMIRATES", offsetMinutes: 240},
    {id: "tokyo", name: "TOKYO", region: "JAPAN", offsetMinutes: 540},
    {id: "paris", name: "PARIS", region: "FRANCE", offsetMinutes: 60}
];

var currentScreen = SCREEN_WORLD_CLOCK;
var selectedCityIds = ["london", "new_york", "paris"];
var alarms = [
    {id: "a1", label: "Work", hour: 6, minute: 30, repeatMask: 62, enabled: true},
    {id: "a2", label: "Gym", hour: 5, minute: 15, repeatMask: 84, enabled: false},
    {id: "a3", label: "Medicine", hour: 21, minute: 0, repeatMask: 127, enabled: true}
];
var nextAlarmId = 4;
var draftAlarm = null;
var keyboardField = "";
var keyboardRequestId = 0;
var storageNamespace = "";
var storageStateKey = "";
var lastAlarmMinuteKeys = {};
var snoozeUntilMs = 0;
var snoozedAlarm = null;
var currentRing = null;
var audioState = "IDLE";
var ringtoneId = "ascending_dual_tone";

var stopwatchRunning = false;
var stopwatchElapsedMs = 0;
var stopwatchStartedAtMs = 0;
var laps = [];

var timerDurationSec = 5 * 60;
var timerRemainingSec = 5 * 60;
var timerRunning = false;
var timerStartedAtMs = 0;
var timerStartedRemainingSec = 0;

var worldCityPaths = [];
var alarmPaths = [];
var lapPaths = [];
var alarmRowsSynchronized = false;

var appearanceMode = "system";
var systemTheme = "dark";
var effectiveTheme = "dark";
var themeOverrideActive = false;
var appearanceHintText = "";
var appearanceDialogRequestId = 0;

var PATH = {
    worldList: "/world_clock/world_clock_content/world_clock_body/world_clock_city_panel/world_clock_city_list",
    worldHomeTime: "/world_clock/world_clock_content/world_clock_body/world_clock_local_panel/world_clock_home_time",
    worldHomeDate: "/world_clock/world_clock_content/world_clock_body/world_clock_local_panel/world_clock_home_date",
    worldHourHand: "/world_clock/world_clock_content/world_clock_body/world_clock_local_panel/world_local_dial/world_local_hour_hand",
    worldMinuteHand: "/world_clock/world_clock_content/world_clock_body/world_clock_local_panel/world_local_dial/world_local_minute_hand",
    worldSecondHand: "/world_clock/world_clock_content/world_clock_body/world_clock_local_panel/world_local_dial/world_local_second_hand",
    worldCapacity: "/world_clock/world_clock_content/world_clock_body/world_clock_city_panel/world_clock_actions/world_clock_capacity",
    worldAdd: "/world_clock/world_clock_content/world_clock_body/world_clock_city_panel/world_clock_actions/world_clock_add_city",
    alarmsList: "/alarms/alarms_content/alarms_body/alarms_list",
    alarmsNext: "/alarms/alarms_content/alarms_body/alarms_summary/alarms_next_alarm",
    alarmsCapacity: "/alarms/alarms_content/alarms_body/alarms_actions/alarms_capacity",
    alarmsAdd: "/alarms/alarms_content/alarms_body/alarms_actions/alarms_add",
    editorHour: "/alarm_editor/alarm_editor_content/alarm_editor_body/alarm_editor_form/alarm_editor_time_controls/alarm_hour",
    editorMinute: "/alarm_editor/alarm_editor_content/alarm_editor_body/alarm_editor_form/alarm_editor_time_controls/alarm_minute",
    editorLabel: "/alarm_editor/alarm_editor_content/alarm_editor_body/alarm_editor_form/alarm_editor_label/alarm_editor_label_label",
    editorEnabled: "/alarm_editor/alarm_editor_content/alarm_editor_body/alarm_editor_form/alarm_editor_enabled/alarm_editor_toggle/alarm_editor_toggle_label",
    editorDelete: "/alarm_editor/alarm_editor_content/alarm_editor_body/alarm_editor_form/alarm_editor_actions/alarm_editor_delete",
    editorPreviewTime: "/alarm_editor/alarm_editor_content/alarm_editor_body/alarm_editor_preview/alarm_editor_preview_time",
    editorPreviewLabel: "/alarm_editor/alarm_editor_content/alarm_editor_body/alarm_editor_preview/alarm_editor_preview_label",
    editorPreviewDays: "/alarm_editor/alarm_editor_content/alarm_editor_body/alarm_editor_preview/alarm_editor_preview_days",
    stopwatchTime: "/stopwatch/stopwatch_content/stopwatch_body/stopwatch_timer_panel/stopwatch_time",
    stopwatchState: "/stopwatch/stopwatch_content/stopwatch_body/stopwatch_timer_panel/stopwatch_state",
    stopwatchHand: "/stopwatch/stopwatch_content/stopwatch_body/stopwatch_timer_panel/stopwatch_ring/stopwatch_second_hand",
    stopwatchStart: "/stopwatch/stopwatch_content/stopwatch_body/stopwatch_timer_panel/stopwatch_controls/stopwatch_start/stopwatch_start_label",
    stopwatchLapCount: "/stopwatch/stopwatch_content/stopwatch_body/stopwatch_lap_panel/stopwatch_lap_header/stopwatch_lap_count",
    stopwatchLapList: "/stopwatch/stopwatch_content/stopwatch_body/stopwatch_lap_panel/stopwatch_lap_list",
    timerTime: "/timer/timer_content/timer_body/timer_main_panel/timer_time",
    timerStart: "/timer/timer_content/timer_body/timer_main_panel/timer_controls/timer_start/timer_start_label",
    alarmRingTime: "/alarm_ringing/alarm_ringing_content/alarm_ringing_body/alarm_ringing_panel/alarm_ringing_time",
    alarmRingMessage: "/alarm_ringing/alarm_ringing_content/alarm_ringing_body/alarm_ringing_panel/alarm_ringing_message",
    alarmRingAudio: "/alarm_ringing/alarm_ringing_content/alarm_ringing_body/alarm_ringing_panel/alarm_ringing_audio_state",
    timerRingTime: "/timer_ringing/timer_ringing_content/timer_ringing_body/timer_ringing_panel/timer_ringing_time",
    timerRingMessage: "/timer_ringing/timer_ringing_content/timer_ringing_body/timer_ringing_panel/timer_ringing_message",
    timerRingAudio: "/timer_ringing/timer_ringing_content/timer_ringing_body/timer_ringing_panel/timer_ringing_audio_state",
    appearanceHint: "/appearance/appearance_content/appearance_body/appearance_hint"
};

var FLOW_ACTION_BY_SCREEN = {
    world_clock: "proto.city_picker_nav_world_clock.clicked",
    city_picker: "proto.world_clock_add_city.clicked",
    alarms: "proto.world_clock_nav_alarms.clicked",
    alarm_editor: "proto.alarms_add.clicked",
    stopwatch: "proto.world_clock_nav_stopwatch.clicked",
    timer: "proto.world_clock_nav_timer.clicked",
    alarm_ringing: "proto.alarm_preview_ring.clicked",
    timer_ringing: "proto.timer_preview_ring.clicked",
    appearance: "settings.open_appearance.clicked",
    settings: "proto.world_clock_nav_settings.clicked",
    alarm_sound: "settings.open_alarm_sound.clicked"
};

var i18n = createI18nBundle(function (name, params, timeoutMs) {
    return gui(name, params, timeoutMs);
}, "clock.i18n");

function log(message) {
    try {
        brookesia.print(LOG_PREFIX + message);
    } catch (error) {
        /* Diagnostics only. */
    }
}

function errorText(error) {
    return error && error.message ? String(error.message) : String(error);
}

function resultError(result) {
    if (!result) {
        return "empty result";
    }
    return result.error || result.error_message || result.message || "unknown error";
}

function parseResult(raw) {
    if (typeof raw !== "string" || raw.length === 0) {
        return {success: false, error: "empty service result"};
    }
    try {
        return JSON.parse(raw);
    } catch (error) {
        return {success: false, error: "invalid service result: " + errorText(error)};
    }
}

function call(handle, name, params, timeoutMs) {
    if (handle === 0) {
        return {success: false, error: "service is not running"};
    }
    try {
        return parseResult(brookesia.call_function(handle, name, JSON.stringify(params || {}), timeoutMs || 0));
    } catch (error) {
        return {success: false, error: errorText(error)};
    }
}

function startService(name) {
    try {
        return brookesia.start_service(name) || 0;
    } catch (error) {
        log("Failed to start " + name + ": " + errorText(error));
        return 0;
    }
}

function stopService(handle) {
    if (handle === 0) {
        return;
    }
    try {
        brookesia.stop_service(handle);
    } catch (error) {
        log("Failed to stop service: " + errorText(error));
    }
}

function core(name, params, timeoutMs) {
    return call(coreHandle, name, params, timeoutMs);
}

function gui(name, params, timeoutMs) {
    return call(guiHandle, name, params, timeoutMs);
}

function tr(key, fallback) {
    return i18n.text(key, fallback);
}

function trFormat(key, fallback, values) {
    var text = tr(key, fallback);
    for (var name in values) {
        if (Object.prototype.hasOwnProperty.call(values, name)) {
            text = text.split("{" + name + "}").join(String(values[name]));
        }
    }
    return text;
}

function localizedAlarmLabel(label) {
    label = String(label || "Alarm");
    if (label === "Alarm") {
        return tr("default_alarm", "Alarm");
    }
    if (label === "Work") {
        return tr("default_work", "Work");
    }
    if (label === "Gym") {
        return tr("default_gym", "Gym");
    }
    if (label === "Medicine") {
        return tr("default_medicine", "Medicine");
    }
    return label;
}

function localizedAudioState(state) {
    if (state === "PLAYING") {
        return tr("audio_ringing", "RINGING");
    }
    if (state === "AUDIO UNAVAILABLE") {
        return tr("audio_unavailable", "AUDIO UNAVAILABLE");
    }
    if (state === "IDLE") {
        return tr("audio_idle", "IDLE");
    }
    return state;
}

function timer(name, params, timeoutMs) {
    return call(timerHandle, name, params, timeoutMs);
}

function storage(name, params, timeoutMs) {
    return call(storageHandle, name, params, timeoutMs);
}

function audio(name, params, timeoutMs) {
    return call(audioHandle, name, params, timeoutMs);
}

function storageUrl(kind, relativePath, volumeId) {
    return {
        "$brookesiaStorageUrl": {
            Kind: kind,
            RelativePath: relativePath || "",
            VolumeId: volumeId || ""
        }
    };
}

function bindingUpdate(path, key, value) {
    return {Path: path, Key: key, Value: String(value)};
}

function bindingCacheKey(path, key) {
    return path + "|" + key;
}

function forgetBindingCacheForPath(path) {
    var exactPrefix = path + "|";
    var childPrefix = path + "/";
    var nextCache = {};
    for (var key in bindingCache) {
        if (!Object.prototype.hasOwnProperty.call(bindingCache, key)) {
            continue;
        }
        if (key.indexOf(exactPrefix) === 0 || key.indexOf(childPrefix) === 0) {
            continue;
        }
        nextCache[key] = bindingCache[key];
    }
    bindingCache = nextCache;
}

function setBindings(updates, context) {
    var changedUpdates = [];
    for (var i = 0; i < updates.length; ++i) {
        var update = updates[i];
        if (bindingCache[bindingCacheKey(update.Path, update.Key)] !== update.Value) {
            changedUpdates.push(update);
        }
    }
    updates = changedUpdates;
    if (updates.length === 0) {
        return {success: true};
    }
    var result = gui("SetBindings", {Updates: updates});
    if (!result.success) {
        log((context || "SetBindings") + " failed: " + resultError(result));
    } else {
        for (var i = 0; i < updates.length; ++i) {
            var update = updates[i];
            bindingCache[bindingCacheKey(update.Path, update.Key)] = update.Value;
        }
    }
    return result;
}

function subscribeAction(action) {
    var result = gui("SubscribeAction", {Action: action});
    if (!result.success) {
        log("SubscribeAction failed for " + action + ": " + resultError(result));
    }
}

function subscribeEvent(handle, eventName) {
    if (handle === 0) {
        return 0;
    }
    try {
        return brookesia.subscribe_event(handle, eventName) || 0;
    } catch (error) {
        log("Subscribe event failed for " + eventName + ": " + errorText(error));
        return 0;
    }
}

function unsubscribeEvent(handle) {
    if (handle === 0) {
        return;
    }
    try {
        brookesia.unsubscribe_event(handle);
    } catch (error) {
        log("Unsubscribe event failed: " + errorText(error));
    }
}

function createView(templateId, parentPath, instanceId) {
    return gui("CreateView", {TemplateId: templateId, ParentPath: parentPath, InstanceId: instanceId});
}

function destroyView(path) {
    var result = gui("DestroyView", {Path: path});
    forgetBindingCacheForPath(path);
    return result;
}

function startTickTimer() {
    var result = timer("StartPeriodic", {Name: TIMER_TICK, IntervalMs: TICK_INTERVAL_MS});
    if (!result.success) {
        log("StartPeriodic failed: " + resultError(result));
        return 0;
    }
    return parseInt(result.data, 10) || 0;
}

function stopTickTimer() {
    if (tickTimerId !== 0 && timerHandle !== 0) {
        timer("Stop", {TimerId: tickTimerId});
    }
    tickTimerId = 0;
}

function nowMs() {
    return new Date().getTime();
}

function pad2(value) {
    value = Math.max(0, Math.floor(value));
    return value < 10 ? "0" + value : String(value);
}

function formatClock(date, withSeconds) {
    var text = pad2(date.getHours()) + ":" + pad2(date.getMinutes());
    return withSeconds ? text + ":" + pad2(date.getSeconds()) : text;
}

function formatUtcOffset(minutes) {
    var sign = minutes < 0 ? "-" : "+";
    var absolute = Math.abs(minutes);
    return "UTC " + sign + pad2(Math.floor(absolute / 60)) + ":" + pad2(absolute % 60);
}

function formatDateParts(dayIndex, monthIndex, dayOfMonth) {
    var fallbackDays = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    var fallbackMonths = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
    return trFormat(
        "date_pattern",
        "{weekday}, {month} {day}",
        {
            weekday: tr("weekday_" + dayIndex, fallbackDays[dayIndex]),
            month: tr("month_" + monthIndex, fallbackMonths[monthIndex]),
            day: dayOfMonth
        }
    );
}

function formatDate(date) {
    return formatDateParts(date.getDay(), date.getMonth(), date.getDate());
}

function fixedOffsetDate(date, offsetMinutes) {
    return new Date(date.getTime() + offsetMinutes * 60 * 1000);
}

function formatFixedOffsetTime(date, offsetMinutes) {
    var shifted = fixedOffsetDate(date, offsetMinutes);
    return pad2(shifted.getUTCHours()) + ":" + pad2(shifted.getUTCMinutes()) + ":" + pad2(shifted.getUTCSeconds());
}

function formatFixedOffsetDate(date, offsetMinutes) {
    var shifted = fixedOffsetDate(date, offsetMinutes);
    return formatDateParts(shifted.getUTCDay(), shifted.getUTCMonth(), shifted.getUTCDate());
}

function formatDuration(totalSeconds) {
    totalSeconds = Math.max(0, Math.floor(totalSeconds));
    var seconds = totalSeconds % 60;
    var minutes = Math.floor(totalSeconds / 60) % 60;
    var hours = Math.floor(totalSeconds / 3600);
    return pad2(hours) + ":" + pad2(minutes) + ":" + pad2(seconds);
}

function cityById(id) {
    for (var i = 0; i < CITY_CATALOG.length; ++i) {
        if (CITY_CATALOG[i].id === id) {
            return CITY_CATALOG[i];
        }
    }
    return null;
}

function alarmById(id) {
    for (var i = 0; i < alarms.length; ++i) {
        if (alarms[i].id === id) {
            return alarms[i];
        }
    }
    return null;
}

function makeKvName(functionName, rawName) {
    var result = storage(functionName, {Parts: [rawName], Separator: "."}, 1000);
    if (!result.success || !result.data || typeof result.data.name !== "string") {
        return "";
    }
    return result.data.name;
}

function initializeStorage() {
    if (storageHandle === 0) {
        return;
    }
    storageNamespace = makeKvName("MakeKVNamespace", PACKAGE_ID);
    storageStateKey = makeKvName("MakeKVKey", "state_v1");
}

function validCityIds(ids) {
    var result = [];
    if (!Array.isArray(ids)) {
        return result;
    }
    for (var i = 0; i < ids.length && result.length < MAX_CITIES; ++i) {
        if (cityById(ids[i]) && result.indexOf(ids[i]) < 0) {
            result.push(ids[i]);
        }
    }
    return result;
}

function normalizeAlarm(candidate) {
    if (!candidate || typeof candidate !== "object") {
        return null;
    }
    var id = String(candidate.id || "");
    if (id.length === 0) {
        return null;
    }
    return {
        id: id,
        label: String(candidate.label || "Alarm").slice(0, 20),
        hour: Math.max(0, Math.min(23, parseInt(candidate.hour, 10) || 0)),
        minute: Math.max(0, Math.min(59, parseInt(candidate.minute, 10) || 0)),
        repeatMask: Math.max(0, Math.min(127, parseInt(candidate.repeatMask, 10) || 0)),
        enabled: candidate.enabled !== false
    };
}

function normalizeRingtoneId(id) {
    return Object.prototype.hasOwnProperty.call(RINGTONES, id) ?
           id :
           "ascending_dual_tone";
}

function ringtoneRelativePath() {
    return RINGTONES[ringtoneId];
}

function loadState() {
    if (storageNamespace.length === 0 || storageStateKey.length === 0) {
        return;
    }
    var result = storage("KVGet", {Nspace: storageNamespace, Keys: [storageStateKey]}, 1000);
    if (!result.success || !result.data || result.data[storageStateKey] === undefined) {
        return;
    }
    try {
        var state = JSON.parse(String(result.data[storageStateKey]));
        ringtoneId = normalizeRingtoneId(state.ringtoneId);
        var cities = validCityIds(state.cities);
        if (cities.length > 0) {
            selectedCityIds = cities;
        }
        if (Array.isArray(state.alarms)) {
            var loadedAlarms = [];
            for (var i = 0; i < state.alarms.length && loadedAlarms.length < MAX_ALARMS; ++i) {
                var alarm = normalizeAlarm(state.alarms[i]);
                if (alarm) {
                    loadedAlarms.push(alarm);
                }
            }
            if (loadedAlarms.length > 0) {
                alarms = loadedAlarms;
            }
        }
        nextAlarmId = Math.max(1, parseInt(state.nextAlarmId, 10) || nextAlarmId);
        if (state.appearanceMode === "light" || state.appearanceMode === "dark" || state.appearanceMode === "system") {
            appearanceMode = state.appearanceMode;
        }
    } catch (error) {
        log("Stored state is invalid; using defaults: " + errorText(error));
    }
}

function saveState() {
    if (storageNamespace.length === 0 || storageStateKey.length === 0) {
        return;
    }
    var pairs = {};
    pairs[storageStateKey] = JSON.stringify({
        version: 1,
        cities: selectedCityIds,
        alarms: alarms,
        nextAlarmId: nextAlarmId,
        appearanceMode: appearanceMode,
        ringtoneId: ringtoneId
    });
    var result = storage("KVSet", {Nspace: storageNamespace, KeyValuePairs: pairs}, 1000);
    if (!result.success) {
        log("State save failed: " + resultError(result));
    }
}

function normalizeThemeId(themeId) {
    themeId = String(themeId || "").toLowerCase();
    if (themeId.indexOf("light") >= 0) {
        return "light";
    }
    if (themeId.indexOf("dark") >= 0) {
        return "dark";
    }
    return "dark";
}

function readSystemTheme() {
    var result = core("GetEnvironment", {}, 1000);
    if (result.success && result.data) {
        var theme = result.data.theme_id || result.data.ThemeId || result.data.theme || result.data.Theme;
        if (typeof theme === "string" && theme.length > 0) {
            return normalizeThemeId(theme);
        }
    }
    return "dark";
}

function resolveEffectiveTheme() {
    if (appearanceMode === "light" || appearanceMode === "dark") {
        return appearanceMode;
    }
    return systemTheme;
}

function paletteColor(role) {
    var palette = PALETTE[effectiveTheme] || PALETTE.dark;
    if (palette && Object.prototype.hasOwnProperty.call(palette, role)) {
        return palette[role];
    }
    return (PALETTE.dark && PALETTE.dark[role]) || "#0b0e12";
}

function isStartupThemePath(path) {
    return path.indexOf("/appearance") !== 0 &&
           path.indexOf("/alarm_ringing") !== 0 &&
           path.indexOf("/timer_ringing") !== 0;
}

function applyThemeOverridesIfNeeded() {
    systemTheme = readSystemTheme();
    effectiveTheme = resolveEffectiveTheme();
    themeOverrideActive = effectiveTheme !== systemTheme;
    if (!themeOverrideActive) {
        return;
    }
    var updates = [];
    for (var i = 0; i < THEME_STATIC_TARGETS.length; ++i) {
        var target = THEME_STATIC_TARGETS[i];
        if (!isStartupThemePath(target.path)) {
            continue;
        }
        updates.push(bindingUpdate(target.path, target.key, paletteColor(target.role)));
    }
    setBindings(updates, "Theme override");
}

function applyScreenThemeOverrides(screenId) {
    if (!themeOverrideActive || !screenId) {
        return;
    }
    var prefix = "/" + screenId;
    var updates = [];
    for (var i = 0; i < THEME_STATIC_TARGETS.length; ++i) {
        var target = THEME_STATIC_TARGETS[i];
        if (target.path === prefix || target.path.indexOf(prefix + "/") === 0) {
            updates.push(bindingUpdate(target.path, target.key, paletteColor(target.role)));
        }
    }
    setBindings(updates, "Theme screen override " + screenId);
}

function applyTemplateThemeOverrides(instancePaths, templateId) {
    if (!themeOverrideActive || !instancePaths || instancePaths.length === 0) {
        return;
    }
    var targets = THEME_TEMPLATE_TARGETS[templateId];
    if (!targets || targets.length === 0) {
        return;
    }
    var updates = [];
    for (var i = 0; i < instancePaths.length; ++i) {
        var prefix = instancePaths[i];
        for (var j = 0; j < targets.length; ++j) {
            var target = targets[j];
            updates.push(bindingUpdate(prefix + (target.path || ""), target.key, paletteColor(target.role)));
        }
    }
    setBindings(updates, "Theme template override " + templateId);
}

function syncTemplateRows(paths, desiredIds, templateId, parentPath, instancePrefix, errorContext) {
    var existingPaths = {};
    var desiredPaths = {};
    var nextPaths = [];
    var stats = {created: 0, reused: 0, destroyed: 0, failed: 0};

    for (var i = 0; i < paths.length; ++i) {
        existingPaths[paths[i]] = true;
    }

    for (var desiredIndex = 0; desiredIndex < desiredIds.length; ++desiredIndex) {
        var instanceId = instancePrefix + desiredIds[desiredIndex];
        var path = parentPath + "/" + instanceId;
        desiredPaths[path] = true;
        if (existingPaths[path]) {
            nextPaths.push(path);
            stats.reused += 1;
            continue;
        }
        var result = createView(templateId, parentPath, instanceId);
        if (!result.success) {
            log(errorContext + " failed: " + resultError(result));
            stats.failed += 1;
            continue;
        }
        nextPaths.push(path);
        stats.created += 1;
    }

    for (var existingIndex = 0; existingIndex < paths.length; ++existingIndex) {
        if (!desiredPaths[paths[existingIndex]]) {
            destroyView(paths[existingIndex]);
            stats.destroyed += 1;
        }
    }

    paths.length = 0;
    for (var nextIndex = 0; nextIndex < nextPaths.length; ++nextIndex) {
        paths.push(nextPaths[nextIndex]);
    }
    return stats;
}

function destroyDynamicViews(paths) {
    for (var i = paths.length - 1; i >= 0; --i) {
        destroyView(paths[i]);
    }
    paths.length = 0;
}

function syncWorldCityRows() {
    var desiredIds = [];
    for (var i = 0; i < selectedCityIds.length; ++i) {
        var city = cityById(selectedCityIds[i]);
        if (city) {
            desiredIds.push(city.id);
        }
    }
    syncTemplateRows(
        worldCityPaths,
        desiredIds,
        "world_city_row",
        PATH.worldList,
        "city_",
        "Create city row"
    );
    applyTemplateThemeOverrides(worldCityPaths, "world_city_row");
    flushWorldClock(new Date());
}

function syncAlarmRows(shouldFlush) {
    var desiredIds = [];
    for (var i = 0; i < alarms.length; ++i) {
        desiredIds.push(alarms[i].id);
    }
    var stats = syncTemplateRows(
        alarmPaths,
        desiredIds,
        "alarm_row",
        PATH.alarmsList,
        "alarm_",
        "Create alarm row"
    );
    alarmRowsSynchronized = stats.failed === 0 && alarmPaths.length === desiredIds.length;
    applyTemplateThemeOverrides(alarmPaths, "alarm_row");
    if (shouldFlush !== false) {
        flushAlarms();
    }
}

function syncLapRows() {
    while (lapPaths.length < laps.length) {
        var instanceId = "lap_" + lapPaths.length;
        var result = createView("lap_row", PATH.stopwatchLapList, instanceId);
        if (!result.success) {
            log("Create lap row failed: " + resultError(result));
            break;
        }
        lapPaths.push(PATH.stopwatchLapList + "/" + instanceId);
    }
    applyTemplateThemeOverrides(lapPaths, "lap_row");
    flushStopwatch();
}

function statusUpdates(date) {
    var updates = [];
    var screen = currentScreen;
    var base = "/" + screen + "/" + screen + "_content/" + screen + "_status/";
    updates.push(bindingUpdate(base + screen + "_status_date", "status_date", formatDate(date)));
    updates.push(bindingUpdate(base + screen + "_status_time", "status_time", formatClock(date, false)));
    return updates;
}

function flushWorldClock(date) {
    var updates = statusUpdates(date);
    if (currentScreen === SCREEN_CITY_PICKER) {
        for (var option = 0; option < CITY_CATALOG.length; ++option) {
            var optionPath = "/city_picker/city_picker_content/city_picker_body/city_picker_catalog/city_option_" +
                             (option + 1) + "/city_option_add_" + (option + 1);
            var disabled = selectedCityIds.indexOf(CITY_CATALOG[option].id) >= 0 ||
                           selectedCityIds.length >= MAX_CITIES;
            updates.push(bindingUpdate(optionPath, "disabled", disabled));
            updates.push(bindingUpdate(optionPath, "opacity", disabled ? 96 : 255));
        }
        setBindings(updates, "City picker bindings");
        return;
    }

    var beijing = fixedOffsetDate(date, 480);
    var hour = beijing.getUTCHours();
    var minute = beijing.getUTCMinutes();
    var second = beijing.getUTCSeconds();
    updates.push(bindingUpdate(PATH.worldHomeTime, "home_time", formatFixedOffsetTime(date, 480)));
    updates.push(bindingUpdate(PATH.worldHomeDate, "home_date", formatFixedOffsetDate(date, 480)));
    updates.push(bindingUpdate(PATH.worldHourHand, "home_hour_angle", Math.round((hour % 12) * 30 + minute * 0.5)));
    updates.push(bindingUpdate(PATH.worldMinuteHand, "home_minute_angle", Math.round(minute * 6 + second * 0.1)));
    updates.push(bindingUpdate(PATH.worldSecondHand, "home_second_angle", second * 6));
    updates.push(bindingUpdate(
        PATH.worldCapacity,
        "city_capacity",
        trFormat("city_capacity_pattern", "{count} / {max} cities", {
            count: selectedCityIds.length,
            max: MAX_CITIES
        })
    ));
    updates.push(bindingUpdate(PATH.worldAdd, "city_add_disabled", selectedCityIds.length >= MAX_CITIES));
    updates.push(bindingUpdate(PATH.worldAdd, "city_add_opacity", selectedCityIds.length >= MAX_CITIES ? 128 : 255));
    for (var i = 0; i < worldCityPaths.length; ++i) {
        var city = cityById(selectedCityIds[i]);
        if (!city) {
            continue;
        }
        var path = worldCityPaths[i];
        updates.push(bindingUpdate(path, "hidden", false));
        updates.push(bindingUpdate(
            path + "/world_city_template_info/name",
            "labelProps.text",
            tr("city_" + city.id + "_name", city.name)
        ));
        updates.push(bindingUpdate(
            path + "/world_city_template_info/region",
            "labelProps.text",
            tr("city_" + city.id + "_region", city.region)
        ));
        updates.push(bindingUpdate(path + "/world_city_template_time_stack/time", "labelProps.text", formatFixedOffsetTime(date, city.offsetMinutes)));
        updates.push(bindingUpdate(path + "/world_city_template_time_stack/offset", "labelProps.text", formatUtcOffset(city.offsetMinutes)));
    }
    updates.push(bindingUpdate(PATH.worldList, "rows_hidden", false));
    setBindings(updates, "World clock bindings");
}

function repeatText(mask) {
    if (mask === 0) {
        return tr("alarm_once", "ONCE");
    }
    if (mask === 127) {
        return tr("alarm_every_day", "EVERY DAY");
    }
    var fallbackNames = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    var result = [];
    for (var day = 0; day < 7; ++day) {
        if ((mask & (1 << day)) !== 0) {
            result.push(tr("repeat_day_" + day, fallbackNames[day]));
        }
    }
    return result.join(" ");
}

function nextAlarmInfo() {
    var now = new Date();
    var best = null;
    for (var i = 0; i < alarms.length; ++i) {
        var alarm = alarms[i];
        if (!alarm.enabled) {
            continue;
        }
        for (var addDay = 0; addDay <= 7; ++addDay) {
            var candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + addDay, alarm.hour, alarm.minute, 0, 0);
            if (candidate.getTime() <= now.getTime()) {
                continue;
            }
            if (alarm.repeatMask !== 0 && (alarm.repeatMask & (1 << candidate.getDay())) === 0) {
                continue;
            }
            if (!best || candidate.getTime() < best.time) {
                best = {alarm: alarm, time: candidate.getTime()};
            }
            break;
        }
    }
    return best;
}

function nextAlarmText() {
    var info = nextAlarmInfo();
    if (!info) {
        return tr("alarm_none_active", "No alarms active");
    }
    var minutes = Math.max(1, Math.ceil((info.time - nowMs()) / 60000));
    var hours = Math.floor(minutes / 60);
    minutes %= 60;
    var duration = "";
    if (hours > 0) {
        duration += trFormat("duration_hour", "{value}h ", {value: hours});
    }
    duration += trFormat("duration_minute", "{value}m", {value: minutes});
    return trFormat("next_alarm_pattern", "{label} in {duration}", {
        label: localizedAlarmLabel(info.alarm.label),
        duration: duration
    });
}

function flushAlarms() {
    var updates = statusUpdates(new Date());
    updates.push(bindingUpdate(PATH.alarmsNext, "next_alarm", nextAlarmText()));
    updates.push(bindingUpdate(
        PATH.alarmsCapacity,
        "alarm_capacity",
        trFormat("alarm_capacity_pattern", "{count} / {max} alarms", {
            count: alarms.length,
            max: MAX_ALARMS
        })
    ));
    updates.push(bindingUpdate(PATH.alarmsAdd, "alarm_add_disabled", alarms.length >= MAX_ALARMS));
    updates.push(bindingUpdate(PATH.alarmsAdd, "alarm_add_opacity", alarms.length >= MAX_ALARMS ? 128 : 255));
    for (var i = 0; i < alarmPaths.length; ++i) {
        var alarm = alarms[i];
        var path = alarmPaths[i];
        updates.push(bindingUpdate(path, "hidden", false));
        updates.push(bindingUpdate(
            path + "/alarm_template_info/label",
            "labelProps.text",
            localizedAlarmLabel(alarm.label).toUpperCase()
        ));
        updates.push(bindingUpdate(path + "/alarm_template_info/time_2", "labelProps.text", pad2(alarm.hour) + ":" + pad2(alarm.minute)));
        updates.push(bindingUpdate(path + "/repeat", "labelProps.text", repeatText(alarm.repeatMask)));
        updates.push(bindingUpdate(path + "/repeat", "textColor", alarm.enabled ? paletteColor("accent") : paletteColor("textSubtle")));
        updates.push(bindingUpdate(
            path + "/toggle/toggle_label",
            "text",
            alarm.enabled ? tr("state_on", "ON") : tr("state_off", "OFF")
        ));
        updates.push(bindingUpdate(path + "/toggle/toggle_label", "textColor", alarm.enabled ? paletteColor("accent") : paletteColor("textMuted")));
        updates.push(bindingUpdate(path + "/toggle", "bgColor", alarm.enabled ? paletteColor("accentSoft") : paletteColor("surfaceRaised")));
    }
    updates.push(bindingUpdate(PATH.alarmsList, "rows_hidden", false));
    setBindings(updates, "Alarm bindings");
}

function flushEditor() {
    if (!draftAlarm) {
        return;
    }
    var updates = statusUpdates(new Date());
    updates.push(bindingUpdate(PATH.editorHour, "alarm_hour", pad2(draftAlarm.hour)));
    updates.push(bindingUpdate(PATH.editorMinute, "alarm_minute", pad2(draftAlarm.minute)));
    updates.push(bindingUpdate(PATH.editorLabel, "alarm_label", localizedAlarmLabel(draftAlarm.label)));
    updates.push(bindingUpdate(
        PATH.editorEnabled,
        "alarm_enabled_text",
        draftAlarm.enabled ? tr("state_on", "ON") : tr("state_off", "OFF")
    ));
    updates.push(bindingUpdate(PATH.editorEnabled, "textColor", draftAlarm.enabled ? paletteColor("accent") : paletteColor("textMuted")));
    updates.push(bindingUpdate(PATH.editorDelete, "hidden", draftAlarm.isNew));
    updates.push(bindingUpdate(PATH.editorPreviewTime, "alarm_preview_time", pad2(draftAlarm.hour) + ":" + pad2(draftAlarm.minute)));
    updates.push(bindingUpdate(PATH.editorPreviewLabel, "alarm_preview_label", localizedAlarmLabel(draftAlarm.label)));
    updates.push(bindingUpdate(PATH.editorPreviewDays, "alarm_preview_days", repeatText(draftAlarm.repeatMask)));
    var dayBits = [2, 4, 8, 16, 32, 64, 1];
    var dayIds = ["alarm_day_m_0", "alarm_day_t_1", "alarm_day_w_2", "alarm_day_t_3", "alarm_day_f_4", "alarm_day_s_5", "alarm_day_s_6"];
    for (var i = 0; i < dayBits.length; ++i) {
        var active = (draftAlarm.repeatMask & dayBits[i]) !== 0;
        var dayPath = "/alarm_editor/alarm_editor_content/alarm_editor_body/alarm_editor_form/alarm_editor_days/" + dayIds[i];
        updates.push(bindingUpdate(dayPath, "bgColor", active ? paletteColor("accentSoft") : paletteColor("surfaceRaised")));
        updates.push(bindingUpdate(dayPath + "/" + dayIds[i] + "_label", "textColor", active ? paletteColor("accent") : paletteColor("textMuted")));
    }
    setBindings(updates, "Alarm editor bindings");
}

function currentStopwatchSeconds() {
    var elapsed = stopwatchElapsedMs;
    if (stopwatchRunning) {
        elapsed += nowMs() - stopwatchStartedAtMs;
    }
    return Math.floor(elapsed / 1000);
}

function flushStopwatch() {
    var seconds = currentStopwatchSeconds();
    var updates = statusUpdates(new Date());
    updates.push(bindingUpdate(PATH.stopwatchTime, "stopwatch_time", formatDuration(seconds)));
    updates.push(bindingUpdate(
        PATH.stopwatchState,
        "stopwatch_state",
        stopwatchRunning ? tr("state_running", "RUNNING") :
        (seconds > 0 ? tr("state_paused", "PAUSED") : tr("state_ready", "READY"))
    ));
    updates.push(bindingUpdate(PATH.stopwatchHand, "stopwatch_second_angle", (seconds % 60) * 6));
    updates.push(bindingUpdate(
        PATH.stopwatchStart,
        "stopwatch_start_label",
        stopwatchRunning ? tr("button_pause", "PAUSE") :
        (seconds > 0 ? tr("button_resume", "RESUME") : tr("button_start", "START"))
    ));
    updates.push(bindingUpdate(PATH.stopwatchLapCount, "lap_count", pad2(laps.length)));
    for (var i = 0; i < lapPaths.length; ++i) {
        var active = i < laps.length;
        updates.push(bindingUpdate(lapPaths[i], "hidden", !active));
        if (!active) {
            continue;
        }
        updates.push(bindingUpdate(
            lapPaths[i] + "/index",
            "labelProps.text",
            trFormat("lap_pattern", "LAP {value}", {value: pad2(laps.length - i)})
        ));
        updates.push(bindingUpdate(lapPaths[i] + "/value", "labelProps.text", formatDuration(laps[i])));
    }
    setBindings(updates, "Stopwatch bindings");
}

function currentTimerSeconds() {
    if (!timerRunning) {
        return timerRemainingSec;
    }
    var elapsed = Math.floor((nowMs() - timerStartedAtMs) / 1000);
    return Math.max(0, timerStartedRemainingSec - elapsed);
}

function flushTimer() {
    timerRemainingSec = currentTimerSeconds();
    var updates = statusUpdates(new Date());
    updates.push(bindingUpdate(PATH.timerTime, "timer_time", formatDuration(timerRemainingSec)));
    updates.push(bindingUpdate(
        PATH.timerStart,
        "timer_start_label",
        timerRunning ? tr("button_pause", "PAUSE") :
        (timerRemainingSec < timerDurationSec ? tr("button_resume", "RESUME") : tr("button_start", "START"))
    ));
    setBindings(updates, "Timer bindings");
}

function flushRinging() {
    if (!currentRing) {
        return;
    }
    var updates = statusUpdates(new Date());
    var audioText = localizedAudioState(audioState);
    if (currentRing.kind === "alarm") {
        updates.push(bindingUpdate(PATH.alarmRingTime, "alarm_ringing_time", currentRing.time));
        updates.push(bindingUpdate(PATH.alarmRingMessage, "alarm_ringing_message", currentRing.message));
        updates.push(bindingUpdate(PATH.alarmRingAudio, "alarm_ringing_audio_state", audioText));
    } else {
        updates.push(bindingUpdate(PATH.timerRingTime, "timer_ringing_time", "00:00:00"));
        updates.push(bindingUpdate(PATH.timerRingMessage, "timer_ringing_message", currentRing.message));
        updates.push(bindingUpdate(PATH.timerRingAudio, "timer_ringing_audio_state", audioText));
    }
    setBindings(updates, "Ringing bindings");
}

function flushAppearance() {
    var modes = ["light", "dark", "system"];
    var updates = [];
    for (var i = 0; i < modes.length; ++i) {
        var mode = modes[i];
        var selected = appearanceMode === mode;
        var path = "/appearance/appearance_content/appearance_body/appearance_option_" + mode;
        updates.push(bindingUpdate(path, "bgColor", selected ? paletteColor("accentSoft") : paletteColor("surfaceRaised")));
        updates.push(bindingUpdate(path, "borderColor", selected ? paletteColor("accent") : paletteColor("border")));
        updates.push(bindingUpdate(path + "/appearance_option_" + mode + "_title", "textColor", selected ? paletteColor("text") : paletteColor("text")));
        updates.push(bindingUpdate(path + "/appearance_option_" + mode + "_desc", "textColor", selected ? paletteColor("textMuted") : paletteColor("textMuted")));
    }
    updates.push(bindingUpdate(PATH.appearanceHint, "hint", appearanceHintText));
    setBindings(updates, "Appearance bindings");
}

function flushAlarmSound() {
    var ringtoneIds = ["ascending_dual_tone", "rhythmic_digital_beep"];
    var updates = [];
    for (var i = 0; i < ringtoneIds.length; ++i) {
        var id = ringtoneIds[i];
        var selected = ringtoneId === id;
        var path = "/alarm_sound/alarm_sound_content/alarm_sound_body/alarm_sound_option_" + id;
        updates.push(bindingUpdate(path, "bgColor", selected ? paletteColor("accentSoft") : paletteColor("surfaceRaised")));
        updates.push(bindingUpdate(path, "borderColor", selected ? paletteColor("accent") : paletteColor("border")));
    }
    setBindings(updates, "Alarm sound bindings");
}

function parseDialogRequestId(data) {
    if (data && typeof data === "object") {
        return parseInt(data.RequestId || data.request_id || data.requestId || 0, 10) || 0;
    }
    return parseInt(data, 10) || 0;
}

function showAppearanceRestartDialog() {
    var result = core("ShowMessageDialog", {
        Options: {
            text: tr("appearance_restart_title", "Restart required"),
            informativeText: tr(
                "appearance_restart_body",
                "Close Chronos now and reopen it from the launcher to apply this appearance."
            ),
            icon: "Information",
            buttons: [
                {text: tr("appearance_restart_later", "Later"), role: "Reject"},
                {text: tr("appearance_restart_now", "Close now"), role: "Accept"}
            ],
            autoCloseMs: 0
        }
    }, 1000);
    if (!result.success) {
        log("Show appearance restart dialog failed: " + resultError(result));
        return;
    }
    appearanceDialogRequestId = parseDialogRequestId(result.data);
}

function closeChronosForAppearanceRestart() {
    var activeApp = core("GetActiveApp", {}, 1000);
    var appId = activeApp.success && activeApp.data ?
                parseInt(activeApp.data.app_id || activeApp.data.AppId || 0, 10) || 0 :
                0;
    if (appId === 0) {
        log("Could not resolve Chronos app ID for restart");
        return;
    }
    var result = core("RequestCloseApp", {AppId: appId}, 1000);
    if (!result.success) {
        log("Close Chronos for restart failed: " + resultError(result));
    }
}

function handleAppearanceDialogClosed(items) {
    var requestId = parseDialogRequestId(items);
    if (appearanceDialogRequestId === 0 || (requestId !== 0 && requestId !== appearanceDialogRequestId)) {
        return;
    }
    appearanceDialogRequestId = 0;
    var role = String(items.ButtonRole || items.button_role || items.buttonRole || "").toLowerCase();
    var buttonIndex = parseInt(items.ButtonIndex || items.button_index || items.buttonIndex, 10);
    var restartNow = role === "accept" || (role.length === 0 && buttonIndex === 1);
    if (restartNow) {
        closeChronosForAppearanceRestart();
    }
}

function selectAppearanceMode(mode) {
    if (mode !== "light" && mode !== "dark" && mode !== "system") {
        return;
    }
    appearanceMode = mode;
    appearanceHintText = tr("appearance_restart_hint", "Saved. Reopen Chronos to apply.");
    saveState();
    flushAppearance();
    showAppearanceRestartDialog();
}

function selectRingtone(id) {
    ringtoneId = normalizeRingtoneId(id);
    saveState();
    flushAlarmSound();
}

function flushCurrentScreen() {
    if (currentScreen === SCREEN_WORLD_CLOCK || currentScreen === SCREEN_CITY_PICKER) {
        flushWorldClock(new Date());
    } else if (currentScreen === SCREEN_ALARMS) {
        flushAlarms();
    } else if (currentScreen === SCREEN_ALARM_EDITOR) {
        flushEditor();
    } else if (currentScreen === SCREEN_STOPWATCH) {
        flushStopwatch();
    } else if (currentScreen === SCREEN_TIMER) {
        flushTimer();
    } else if (currentScreen === SCREEN_APPEARANCE) {
        flushAppearance();
    } else if (currentScreen === SCREEN_ALARM_SOUND) {
        flushAlarmSound();
    } else if (currentScreen === SCREEN_SETTINGS) {
        /* Settings has no dynamic bindings in Task 2. */
    } else {
        flushRinging();
    }
}

function isEagerScreen(screen) {
    return screen === SCREEN_WORLD_CLOCK ||
           screen === SCREEN_CITY_PICKER ||
           screen === SCREEN_ALARMS ||
           screen === SCREEN_ALARM_EDITOR ||
           screen === SCREEN_STOPWATCH ||
           screen === SCREEN_TIMER;
}

function preRenderEagerScreen(targetScreen) {
    if (!isEagerScreen(targetScreen)) {
        return false;
    }
    if (targetScreen === SCREEN_ALARMS && !alarmRowsSynchronized) {
        syncAlarmRows(false);
    }
    var sourceScreen = currentScreen;
    currentScreen = targetScreen;
    try {
        flushCurrentScreen();
    } finally {
        currentScreen = sourceScreen;
    }
    return true;
}

function navigate(flowAction, targetScreen) {
    var transitionAction = FLOW_ACTION_BY_SCREEN[targetScreen] || flowAction;
    var preRendered = preRenderEagerScreen(targetScreen);
    var result = gui("TriggerScreenFlow", {ScreenFlow: FLOW_MAIN, Action: transitionAction});
    if (!result.success) {
        log("Navigation failed for " + transitionAction + ": " + resultError(result));
        return false;
    }
    currentScreen = targetScreen;
    if (currentScreen === SCREEN_ALARM_RINGING ||
            currentScreen === SCREEN_TIMER_RINGING ||
            currentScreen === SCREEN_APPEARANCE ||
            currentScreen === SCREEN_SETTINGS ||
            currentScreen === SCREEN_ALARM_SOUND) {
        forgetBindingCacheForPath("/" + currentScreen);
    }
    if (!isEagerScreen(currentScreen)) {
        applyScreenThemeOverrides(currentScreen);
    }
    if (!preRendered) {
        flushCurrentScreen();
    }
    return true;
}

function stopAudio() {
    if (audioHandle !== 0) {
        audio("Stop", {}, 1000);
    }
    audioState = "IDLE";
}

function playRingtone() {
    if (audioHandle === 0) {
        audioState = "AUDIO UNAVAILABLE";
        flushRinging();
        return;
    }
    var result = audio("Play", {
        Url: storageUrl("AppFiles", ringtoneRelativePath()),
        Config: {
            interrupt: true,
            delay_ms: 0,
            loop_count: AUDIO_LOOP_FOREVER,
            loop_interval_ms: 0,
            timeout_ms: 0
        }
    }, 3000);
    if (!result.success) {
        audioState = "AUDIO UNAVAILABLE";
        log("Ringtone play failed: " + resultError(result));
    } else {
        audioState = "PLAYING";
        log("AudioPlayback Play succeeded");
    }
    flushRinging();
}

function beginAlarmRing(alarm) {
    if (currentRing) {
        return;
    }
    currentRing = {
        kind: "alarm",
        alarmId: alarm.id,
        time: pad2(alarm.hour) + ":" + pad2(alarm.minute),
        message: localizedAlarmLabel(alarm.label)
    };
    navigate("open_alarm", SCREEN_ALARM_RINGING);
    playRingtone();
}

function beginTimerRing(message) {
    if (currentRing) {
        return;
    }
    currentRing = {
        kind: "timer",
        time: "00:00:00",
        message: message || tr("timer_complete_message", "Timer complete")
    };
    navigate("open_timer_complete", SCREEN_TIMER_RINGING);
    playRingtone();
}

function dismissRing() {
    if (!currentRing) {
        return;
    }
    var kind = currentRing.kind;
    stopAudio();
    currentRing = null;
    if (kind === "alarm") {
        navigate("open_alarms", SCREEN_ALARMS);
    } else {
        timerRemainingSec = timerDurationSec;
        navigate("open_timer", SCREEN_TIMER);
    }
}

function requestAlarmSnooze() {
    if (!currentRing || currentRing.kind !== "alarm") {
        return;
    }
    snoozedAlarm = alarmById(currentRing.alarmId) || {
        id: currentRing.alarmId,
        label: currentRing.message,
        hour: new Date().getHours(),
        minute: new Date().getMinutes(),
        repeatMask: 0,
        enabled: true
    };
    snoozeUntilMs = nowMs() + SNOOZE_MS;
    stopAudio();
    currentRing = null;
    navigate("open_alarms", SCREEN_ALARMS);
}

function checkAlarms(date) {
    if (currentRing) {
        return;
    }
    if (snoozeUntilMs > 0 && nowMs() >= snoozeUntilMs && snoozedAlarm) {
        var alarm = snoozedAlarm;
        snoozeUntilMs = 0;
        snoozedAlarm = null;
        beginAlarmRing(alarm);
        return;
    }
    var minuteKey = date.getFullYear() + "-" + date.getMonth() + "-" + date.getDate() + "-" + date.getHours() + "-" + date.getMinutes();
    for (var i = 0; i < alarms.length; ++i) {
        var item = alarms[i];
        if (!item.enabled || item.hour !== date.getHours() || item.minute !== date.getMinutes()) {
            continue;
        }
        if (item.repeatMask !== 0 && (item.repeatMask & (1 << date.getDay())) === 0) {
            continue;
        }
        if (lastAlarmMinuteKeys[item.id] === minuteKey) {
            continue;
        }
        lastAlarmMinuteKeys[item.id] = minuteKey;
        if (item.repeatMask === 0) {
            item.enabled = false;
            saveState();
            flushAlarms();
        }
        beginAlarmRing(item);
        return;
    }
}

function checkTimerCompletion() {
    if (!timerRunning) {
        return;
    }
    timerRemainingSec = currentTimerSeconds();
    if (timerRemainingSec > 0) {
        return;
    }
    timerRunning = false;
    timerRemainingSec = 0;
    log("Timer completed");
    beginTimerRing(tr("timer_complete_message", "Timer complete"));
}

function addCity(index) {
    var city = CITY_CATALOG[index];
    if (!city || selectedCityIds.length >= MAX_CITIES || selectedCityIds.indexOf(city.id) >= 0) {
        return;
    }
    selectedCityIds.push(city.id);
    log("City added: " + city.id);
    saveState();
    syncWorldCityRows();
}

function cityIdFromPath(path) {
    path = String(path || "");
    for (var i = 0; i < selectedCityIds.length; ++i) {
        if (path.indexOf("/city_" + selectedCityIds[i] + "/") >= 0) {
            return selectedCityIds[i];
        }
    }
    return "";
}

function deleteCity(path) {
    var id = cityIdFromPath(path);
    var index = selectedCityIds.indexOf(id);
    if (index < 0) {
        return;
    }
    selectedCityIds.splice(index, 1);
    log("City deleted: " + id);
    saveState();
    syncWorldCityRows();
}

function alarmIdFromPath(path) {
    path = String(path || "");
    for (var i = 0; i < alarms.length; ++i) {
        if (path.indexOf("/alarm_" + alarms[i].id + "/") >= 0) {
            return alarms[i].id;
        }
    }
    return "";
}

function newAlarmDraft() {
    if (alarms.length >= MAX_ALARMS) {
        return;
    }
    var date = new Date(nowMs() + 60 * 1000);
    draftAlarm = {
        id: "a" + nextAlarmId,
        label: "Alarm",
        hour: date.getHours(),
        minute: date.getMinutes(),
        repeatMask: 0,
        enabled: true,
        isNew: true
    };
    navigate("open_alarm_editor", SCREEN_ALARM_EDITOR);
}

function editAlarm(path) {
    var alarm = alarmById(alarmIdFromPath(path));
    if (!alarm) {
        return;
    }
    draftAlarm = {
        id: alarm.id,
        label: alarm.label,
        hour: alarm.hour,
        minute: alarm.minute,
        repeatMask: alarm.repeatMask,
        enabled: alarm.enabled,
        isNew: false
    };
    navigate("open_alarm_editor", SCREEN_ALARM_EDITOR);
}

function toggleAlarm(path) {
    var alarm = alarmById(alarmIdFromPath(path));
    if (!alarm) {
        return;
    }
    alarm.enabled = !alarm.enabled;
    log("Alarm toggled: " + alarm.id + "=" + (alarm.enabled ? "ON" : "OFF"));
    saveState();
    flushAlarms();
}

function saveDraftAlarm() {
    if (!draftAlarm) {
        return;
    }
    var normalized = normalizeAlarm(draftAlarm);
    if (!normalized) {
        return;
    }
    if (draftAlarm.isNew) {
        alarms.push(normalized);
        nextAlarmId += 1;
    } else {
        for (var i = 0; i < alarms.length; ++i) {
            if (alarms[i].id === normalized.id) {
                alarms[i] = normalized;
                break;
            }
        }
    }
    log("Alarm saved: " + normalized.id);
    draftAlarm = null;
    saveState();
    syncAlarmRows(false);
    navigate("open_alarms", SCREEN_ALARMS);
}

function deleteDraftAlarm() {
    if (!draftAlarm) {
        return;
    }
    if (!draftAlarm.isNew) {
        for (var i = 0; i < alarms.length; ++i) {
            if (alarms[i].id === draftAlarm.id) {
                alarms.splice(i, 1);
                break;
            }
        }
    }
    log("Alarm deleted: " + draftAlarm.id);
    draftAlarm = null;
    saveState();
    syncAlarmRows(false);
    navigate("open_alarms", SCREEN_ALARMS);
}

function toggleDraftDay(index) {
    if (!draftAlarm || index < 0 || index > 6) {
        return;
    }
    var bits = [2, 4, 8, 16, 32, 64, 1];
    draftAlarm.repeatMask ^= bits[index];
    log("Alarm repeat mask: " + draftAlarm.repeatMask);
    flushEditor();
}

function showKeyboard(field, title, initialText, maxLength) {
    if (keyboardRequestId !== 0) {
        return;
    }
    var result = core("ShowKeyboard", {
        Options: {
            title: title,
            placeholder: initialText,
            initial_text: initialText,
            max_length: maxLength,
            password: false,
            mode: field === "alarm_label" ? "text" : "number",
            allowedModes: field === "alarm_label" ? ["text", "upper", "number", "special"] : ["number"]
        }
    }, 1000);
    if (!result.success || !result.data) {
        log("ShowKeyboard failed: " + resultError(result));
        return;
    }
    keyboardRequestId = parseInt(result.data.RequestId, 10) || 0;
    keyboardField = keyboardRequestId !== 0 ? field : "";
}

function openAlarmField(field) {
    if (!draftAlarm) {
        return;
    }
    if (field === "alarm_hour") {
        showKeyboard(
            field,
            tr("keyboard_alarm_hour", "Set alarm hour (0-23)"),
            String(draftAlarm.hour),
            2
        );
    } else if (field === "alarm_minute") {
        showKeyboard(
            field,
            tr("keyboard_alarm_minute", "Set alarm minute (0-59)"),
            String(draftAlarm.minute),
            2
        );
    } else {
        showKeyboard(
            "alarm_label",
            tr("keyboard_alarm_label", "Alarm label"),
            localizedAlarmLabel(draftAlarm.label),
            20
        );
    }
}

function setTimerPreset(seconds) {
    stopAudio();
    timerRunning = false;
    timerDurationSec = seconds;
    timerRemainingSec = seconds;
    flushTimer();
}

function openTimerField(field) {
    if (timerRunning) {
        timerRemainingSec = currentTimerSeconds();
        timerRunning = false;
    }
    var hours = Math.floor(timerDurationSec / 3600);
    var minutes = Math.floor(timerDurationSec / 60) % 60;
    var seconds = timerDurationSec % 60;
    var value = field === "timer_hours" ? hours : (field === "timer_minutes" ? minutes : seconds);
    showKeyboard(
        field,
        tr("keyboard_" + field, "Set timer " + field.slice(6)),
        String(value),
        2
    );
    flushTimer();
}

function applyKeyboardValue(items) {
    if (!items || parseInt(items.RequestId, 10) !== keyboardRequestId) {
        return;
    }
    var field = keyboardField;
    keyboardField = "";
    keyboardRequestId = 0;
    if (!items.Confirmed) {
        return;
    }
    var text = String(items.Text || "");
    if (field === "alarm_label") {
        text = text.trim().slice(0, 20);
        if (draftAlarm) {
            draftAlarm.label = text.length > 0 ? text : "Alarm";
            flushEditor();
        }
        return;
    }
    var value = parseInt(text, 10);
    if (isNaN(value)) {
        return;
    }
    if (field === "alarm_hour" && draftAlarm) {
        draftAlarm.hour = Math.max(0, Math.min(23, value));
        flushEditor();
    } else if (field === "alarm_minute" && draftAlarm) {
        draftAlarm.minute = Math.max(0, Math.min(59, value));
        flushEditor();
    } else if (field.indexOf("timer_") === 0) {
        var hours = Math.floor(timerDurationSec / 3600);
        var minutes = Math.floor(timerDurationSec / 60) % 60;
        var seconds = timerDurationSec % 60;
        if (field === "timer_hours") {
            hours = Math.max(0, Math.min(99, value));
        } else if (field === "timer_minutes") {
            minutes = Math.max(0, Math.min(59, value));
        } else {
            seconds = Math.max(0, Math.min(59, value));
        }
        timerDurationSec = hours * 3600 + minutes * 60 + seconds;
        timerRemainingSec = timerDurationSec;
        flushTimer();
    }
}

function toggleStopwatch() {
    if (stopwatchRunning) {
        stopwatchElapsedMs += nowMs() - stopwatchStartedAtMs;
        stopwatchRunning = false;
    } else {
        stopwatchStartedAtMs = nowMs();
        stopwatchRunning = true;
    }
    flushStopwatch();
}

function addLap() {
    var seconds = currentStopwatchSeconds();
    if (seconds <= 0) {
        return;
    }
    laps.unshift(seconds);
    if (laps.length > MAX_LAPS) {
        laps.length = MAX_LAPS;
    }
    syncLapRows();
}

function resetStopwatch() {
    stopwatchRunning = false;
    stopwatchElapsedMs = 0;
    stopwatchStartedAtMs = 0;
    laps = [];
    syncLapRows();
}

function toggleTimer() {
    if (timerRunning) {
        timerRemainingSec = currentTimerSeconds();
        timerRunning = false;
        log("Timer paused at " + formatDuration(timerRemainingSec));
    } else if (timerRemainingSec > 0) {
        timerStartedRemainingSec = timerRemainingSec;
        timerStartedAtMs = nowMs();
        timerRunning = true;
        log("Timer started at " + formatDuration(timerRemainingSec));
    }
    flushTimer();
}

function resetTimer() {
    stopAudio();
    currentRing = null;
    timerRunning = false;
    timerRemainingSec = timerDurationSec;
    if (currentScreen === SCREEN_TIMER_RINGING) {
        navigate("open_timer", SCREEN_TIMER);
    } else {
        flushTimer();
    }
}

function subscribePrototypeActions() {
    var navTargetsByScreen = {
        world_clock: ["alarms", "stopwatch", "timer", "settings"],
        city_picker: ["world_clock", "alarms", "stopwatch", "timer", "settings"],
        alarms: ["world_clock", "stopwatch", "timer", "settings"],
        alarm_editor: ["world_clock", "alarms", "stopwatch", "timer", "settings"],
        stopwatch: ["world_clock", "alarms", "timer", "settings"],
        timer: ["world_clock", "alarms", "stopwatch", "settings"],
        alarm_ringing: ["world_clock", "alarms", "stopwatch", "timer", "settings"],
        timer_ringing: ["world_clock", "alarms", "stopwatch", "timer", "settings"],
        appearance: ["world_clock", "alarms", "stopwatch", "timer", "settings"],
        settings: ["world_clock", "alarms", "stopwatch", "timer"],
        alarm_sound: ["world_clock", "alarms", "stopwatch", "timer", "settings"]
    };
    for (var source in navTargetsByScreen) {
        var targets = navTargetsByScreen[source];
        for (var i = 0; i < targets.length; ++i) {
            subscribeAction("proto." + source + "_nav_" + targets[i] + ".clicked");
        }
    }
    var extras = [
        "world_clock_add_city", "city_picker_cancel", "alarm_preview_edit_1",
        "alarm_preview_edit_2", "alarm_preview_edit_3", "alarms_add", "alarm_editor_delete", "alarm_editor_cancel",
        "alarm_editor_save", "alarm_preview_ring", "timer_preview_ring", "alarm_ringing_primary",
        "timer_ringing_secondary", "timer_ringing_primary"
    ];
    for (var extra = 0; extra < extras.length; ++extra) {
        subscribeAction("proto." + extras[extra] + ".clicked");
    }
}

function normalizePrototypeAction(action) {
    if (action.indexOf("proto.") !== 0 || action.slice(-8) !== ".clicked") {
        return action;
    }
    var id = action.slice(6, -8);
    var navMarker = "_nav_";
    var navIndex = id.indexOf(navMarker);
    if (navIndex >= 0) {
        return "open_" + id.slice(navIndex + navMarker.length);
    }
    var aliases = {
        world_clock_add_city: "open_city_picker",
        city_picker_cancel: "open_world_clock",
        alarms_add: "alarm_add.clicked",
        alarm_editor_delete: "alarm_delete.clicked",
        alarm_editor_cancel: "alarm_cancel.clicked",
        alarm_editor_save: "alarm_save.clicked",
        alarm_preview_ring: "alarm_preview.clicked",
        timer_preview_ring: "timer_preview.clicked",
        alarm_ringing_primary: "alarm_dismiss.clicked",
        timer_ringing_secondary: "timer_reset.clicked",
        timer_ringing_primary: "timer_dismiss.clicked"
    };
    if (aliases[id]) {
        return aliases[id];
    }
    if (id.indexOf("alarm_preview_edit_") === 0) {
        return id + ".clicked";
    }
    return action;
}

function subscribeActions() {
    var actions = [
        "open_world_clock", "open_city_picker", "open_alarms", "open_alarm_editor", "open_stopwatch", "open_timer",
        "open_appearance", "open_settings", "settings.open_appearance.clicked", "settings.open_alarm_sound.clicked",
        "city.delete", "alarm.edit", "alarm.toggle", "alarm_add.clicked", "alarm_hour_down.clicked",
        "alarm_minute_up.clicked", "alarm_label.clicked", "alarm_enabled.clicked", "alarm_delete.clicked",
        "alarm_save.clicked", "alarm_preview.clicked", "alarm_snooze.clicked", "alarm_dismiss.clicked",
        "stopwatch_start.clicked", "stopwatch_lap.clicked", "stopwatch_reset.clicked",
        "timer_hours_down.clicked", "timer_minutes_down.clicked", "timer_seconds_down.clicked",
        "timer_start.clicked", "timer_reset.clicked", "timer_preset_1.clicked", "timer_preset_5.clicked",
        "timer_preset_10.clicked", "timer_preset_25.clicked", "timer_preview.clicked", "timer_dismiss.clicked",
        "appearance_select_light.clicked", "appearance_select_dark.clicked", "appearance_select_system.clicked",
        "alarm_sound_select_ascending_dual_tone.clicked", "alarm_sound_select_rhythmic_digital_beep.clicked"
    ];
    for (var day = 0; day < 7; ++day) {
        actions.push("alarm_day_" + day + ".clicked");
    }
    for (var city = 1; city <= CITY_CATALOG.length; ++city) {
        actions.push("city_add_" + city + ".clicked");
    }
    for (var i = 0; i < actions.length; ++i) {
        subscribeAction(actions[i]);
    }
    subscribePrototypeActions();
}

function startServices() {
    coreHandle = startService("SystemCore");
    guiHandle = startService("SystemGui");
    timerHandle = startService("SystemTimer");
    storageHandle = startService("Storage");
    audioHandle = startService("AudioPlayback");
    if (coreHandle === 0 || guiHandle === 0 || timerHandle === 0) {
        log("Required services are unavailable");
        return false;
    }
    coreEventHandle = subscribeEvent(coreHandle, "KeyboardClosed");
    dialogEventHandle = subscribeEvent(coreHandle, "MessageDialogClosed");
    audioEventHandle = subscribeEvent(audioHandle, "PlayStateChanged");
    return true;
}

function stopServices() {
    stopTickTimer();
    stopAudio();
    unsubscribeEvent(audioEventHandle);
    unsubscribeEvent(dialogEventHandle);
    unsubscribeEvent(coreEventHandle);
    audioEventHandle = 0;
    dialogEventHandle = 0;
    coreEventHandle = 0;
    destroyDynamicViews(lapPaths);
    destroyDynamicViews(alarmPaths);
    destroyDynamicViews(worldCityPaths);
    alarmRowsSynchronized = false;
    stopService(audioHandle);
    stopService(storageHandle);
    stopService(timerHandle);
    stopService(guiHandle);
    stopService(coreHandle);
    audioHandle = 0;
    storageHandle = 0;
    timerHandle = 0;
    guiHandle = 0;
    coreHandle = 0;
}

var brookesia_app = globalThis.brookesia_app = {};

brookesia_app.on_start = function () {
    bindingCache = {};
    alarmRowsSynchronized = false;
    if (!startServices()) {
        stopServices();
        return false;
    }
    i18n.load();
    initializeStorage();
    loadState();
    applyThemeOverridesIfNeeded();
    subscribeActions();
    currentScreen = SCREEN_WORLD_CLOCK;
    syncWorldCityRows();
    tickTimerId = startTickTimer();
    return tickTimerId !== 0;
};

brookesia_app.on_action = function (action, path) {
    action = normalizePrototypeAction(action);
    if (action === "open_world_clock") {
        if (currentRing) {
            stopAudio();
            currentRing = null;
        }
        navigate(action, SCREEN_WORLD_CLOCK);
    } else if (action === "open_city_picker") {
        navigate("open_add_city", SCREEN_CITY_PICKER);
    } else if (action === "open_appearance") {
        appearanceHintText = "";
        navigate(action, SCREEN_APPEARANCE);
    } else if (action === "open_settings") {
        navigate(action, SCREEN_SETTINGS);
    } else if (action === "settings.open_appearance.clicked") {
        appearanceHintText = "";
        navigate(action, SCREEN_APPEARANCE);
    } else if (action === "settings.open_alarm_sound.clicked") {
        navigate(action, SCREEN_ALARM_SOUND);
    } else if (action === "alarm_sound_select_ascending_dual_tone.clicked") {
        selectRingtone("ascending_dual_tone");
    } else if (action === "alarm_sound_select_rhythmic_digital_beep.clicked") {
        selectRingtone("rhythmic_digital_beep");
    } else if (action === "open_alarms") {
        if (currentRing) {
            stopAudio();
            currentRing = null;
        }
        navigate(action, SCREEN_ALARMS);
    } else if (action === "open_stopwatch") {
        if (currentRing) {
            stopAudio();
            currentRing = null;
        }
        navigate(action, SCREEN_STOPWATCH);
    } else if (action === "open_timer") {
        if (currentRing) {
            stopAudio();
            currentRing = null;
        }
        navigate(action, SCREEN_TIMER);
    } else if (action.indexOf("city_add_") === 0) {
        addCity((parseInt(action.slice(9), 10) || 1) - 1);
    } else if (action === "city.delete") {
        deleteCity(path);
    } else if (action === "alarm_add.clicked") {
        newAlarmDraft();
    } else if (action.indexOf("alarm_preview_edit_") === 0) {
        var previewIndex = (parseInt(action.slice(19), 10) || 1) - 1;
        if (previewIndex >= 0 && previewIndex < alarms.length) {
            editAlarm(PATH.alarmsList + "/alarm_" + alarms[previewIndex].id + "/edit");
        }
    } else if (action === "alarm.edit") {
        editAlarm(path);
    } else if (action === "alarm.toggle") {
        toggleAlarm(path);
    } else if (action === "alarm_hour_down.clicked") {
        openAlarmField("alarm_hour");
    } else if (action === "alarm_minute_up.clicked") {
        openAlarmField("alarm_minute");
    } else if (action === "alarm_label.clicked") {
        openAlarmField("alarm_label");
    } else if (action.indexOf("alarm_day_") === 0) {
        toggleDraftDay(parseInt(action.slice(10), 10) || 0);
    } else if (action === "alarm_enabled.clicked" && draftAlarm) {
        draftAlarm.enabled = !draftAlarm.enabled;
        flushEditor();
    } else if (action === "alarm_save.clicked") {
        saveDraftAlarm();
    } else if (action === "alarm_delete.clicked") {
        deleteDraftAlarm();
    } else if (action === "alarm_cancel.clicked") {
        draftAlarm = null;
        navigate("open_alarms", SCREEN_ALARMS);
    } else if (action === "alarm_preview.clicked" && draftAlarm) {
        beginAlarmRing(draftAlarm);
    } else if (action === "alarm_snooze.clicked") {
        requestAlarmSnooze();
    } else if (action === "alarm_dismiss.clicked") {
        dismissRing();
    } else if (action === "stopwatch_start.clicked") {
        toggleStopwatch();
    } else if (action === "stopwatch_lap.clicked") {
        addLap();
    } else if (action === "stopwatch_reset.clicked") {
        resetStopwatch();
    } else if (action === "timer_hours_down.clicked") {
        openTimerField("timer_hours");
    } else if (action === "timer_minutes_down.clicked") {
        openTimerField("timer_minutes");
    } else if (action === "timer_seconds_down.clicked") {
        openTimerField("timer_seconds");
    } else if (action === "timer_start.clicked") {
        toggleTimer();
    } else if (action === "timer_reset.clicked") {
        resetTimer();
    } else if (action === "timer_preset_1.clicked") {
        setTimerPreset(60);
    } else if (action === "timer_preset_5.clicked") {
        setTimerPreset(5 * 60);
    } else if (action === "timer_preset_10.clicked") {
        setTimerPreset(10 * 60);
    } else if (action === "timer_preset_25.clicked") {
        setTimerPreset(25 * 60);
    } else if (action === "timer_preview.clicked") {
        beginTimerRing(tr("timer_preview_message", "Timer preview"));
    } else if (action === "timer_dismiss.clicked") {
        dismissRing();
    } else if (action === "appearance_select_light.clicked") {
        selectAppearanceMode("light");
    } else if (action === "appearance_select_dark.clicked") {
        selectAppearanceMode("dark");
    } else if (action === "appearance_select_system.clicked") {
        selectAppearanceMode("system");
    }
    return true;
};

brookesia_app.on_timer = function (timerId, name) {
    if (timerId !== tickTimerId || name !== TIMER_TICK) {
        return true;
    }
    var date = new Date();
    checkAlarms(date);
    checkTimerCompletion();
    flushCurrentScreen();
    return true;
};

brookesia_app.on_event = function (serviceName, eventName, itemsJson) {
    var items = {};
    try {
        items = JSON.parse(itemsJson || "{}");
    } catch (error) {
        log("Invalid event payload: " + errorText(error));
        return true;
    }
    if (serviceName === "SystemCore" && eventName === "KeyboardClosed") {
        applyKeyboardValue(items);
    } else if (serviceName === "SystemCore" && eventName === "MessageDialogClosed") {
        handleAppearanceDialogClosed(items);
    } else if (serviceName === "AudioPlayback" && eventName === "PlayStateChanged") {
        audioState = String(items.State || "UNKNOWN").toUpperCase();
        log("AudioPlayback PlayStateChanged=" + audioState);
        flushRinging();
    }
    return true;
};

brookesia_app.on_stop = function () {
    saveState();
    stopServices();
    return true;
};
