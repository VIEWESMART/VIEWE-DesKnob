import {
    ACTIONS,
    CITY_DATA,
    DEFAULT_FAVORITE_CITY_IDS,
    MAX_FAVORITES,
    buildAirQualityUrl,
    buildForecastUrl,
    buildGeocodingUrl,
    buildHomeViewModel,
    buildPickerViewModel,
    buildViewModel,
    makeHomeInitialBindingUpdates,
    makeHomeBindingUpdates,
    makePickerBindingUpdates,
    makeBindingUpdates,
    mergeOpenMeteoAirQuality,
    parseOpenMeteoForecast,
    parseOpenMeteoGeocoding,
    setSunOrbit
} from "./model.js";

const LOG_PREFIX = "[Weather] ";
const PACKAGE_ID = "brookesia.general.weather";
const SCREEN_FLOW = "main";
const TIMER_NAME = "weather.refresh";
const BOOTSTRAP_TIMER_NAME = "weather.bootstrap";
const STORAGE_STATE_KEY = "state_v1";
const BOOTSTRAP_INTERVAL_MS = 120;
const UI_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const NETWORK_REFRESH_INTERVAL_MS = 15 * 60 * 1000;
const SERVICE_TIMEOUT_MS = 1000;
const SUN_ORBIT_CONSTANT_PATH = "weather.layout.sunOrbit";
const HTTP_TIMEOUT_MS = 8000;
const HTTP_MAX_RESPONSE_BYTES = 8192;
const HTTP_EVENTS = ["RequestCompleted", "RequestFailed", "RequestCanceled"];
const HTTP_GENERAL_STATE_EVENT = "GeneralStateChanged";

let coreHandle = 0;
let guiHandle = 0;
let timerHandle = 0;
let httpHandle = 0;
let storageHandle = 0;
let coreEventHandle = 0;
let refreshTimerId = 0;
let bootstrapTimerId = 0;
let bootstrapStage = 0;
let keyboardRequestId = 0;
let currentCityId = "shanghai";
let favoriteCityIds = [...DEFAULT_FAVORITE_CITY_IDS];
let cities = Object.assign(Object.create(null), CITY_DATA);
let searchState = {query: "", status: "idle", results: []};
let searchGeneration = 0;
let storageNamespace = "";
let storageStateKey = "";
let bindingCache = Object.create(null);
let snapshots = Object.create(null);
let weatherRequests = Object.create(null);
let aqiRequests = Object.create(null);
let pendingHttp = Object.create(null);
let httpEventHandles = [];
let appRunning = false;
let sessionId = 0;
let activeScreen = "home";
let storageInitialized = false;
let homeDetailsReady = false;
let subscribedActions = Object.create(null);
let deferredViewPaths = Object.create(null);

const DEFERRED_HOME_VIEWS = [
    ...Array.from({length: 7}, (_, index) => ({
        templateId: "daily_row",
        parentPath: "/weather_home/home_scroll/home_daily_card/home_daily_list",
        instanceId: `home_day_${String(index).padStart(2, "0")}`
    })),
    ...[
        ["home_metrics_row_01", "home_metric_uv"],
        ["home_metrics_row_01", "home_metric_wind"],
        ["home_metrics_row_02", "home_metric_humidity"],
        ["home_metrics_row_02", "home_metric_visibility"],
        ["home_metrics_row_03", "home_metric_pressure"],
        ["home_metrics_row_03", "home_metric_sunrise"]
    ].map(([rowId, instanceId]) => ({
        templateId: "metric_tile",
        parentPath: `/weather_home/home_scroll/home_metrics_section/${rowId}`,
        instanceId
    }))
];

function log(message) {
    try {
        brookesia.print(LOG_PREFIX + message);
    } catch {
        // Diagnostics must not affect the app lifecycle.
    }
}

function errorText(error) {
    return error && error.message ? String(error.message) : String(error);
}

function resultError(result) {
    return result?.error || result?.error_message || "unknown error";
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
        const paramsJson = JSON.stringify(params || {});
        const raw = timeoutMs === undefined ?
            brookesia.call_function(handle, name, paramsJson) :
            brookesia.call_function(handle, name, paramsJson, timeoutMs);
        return parseResult(raw);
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

function subscribeEvent(handle, eventName) {
    if (handle === 0) {
        return 0;
    }
    try {
        return brookesia.subscribe_event(handle, eventName) || 0;
    } catch (error) {
        log("Subscribe event failed: " + eventName + ": " + errorText(error));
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

function core(name, params, timeoutMs) {
    return call(coreHandle, name, params, timeoutMs);
}

function gui(name, params) {
    return call(guiHandle, name, params);
}

function timer(name, params) {
    return call(timerHandle, name, params);
}

function storage(name, params, timeoutMs) {
    return call(storageHandle, name, params, timeoutMs);
}

function changedUpdates(updates, force) {
    const changed = [];
    for (let index = 0; index < updates.length; ++index) {
        const update = updates[index];
        const cacheKey = update.Path + "|" + update.Key;
        if (!force && bindingCache[cacheKey] === update.Value) {
            continue;
        }
        bindingCache[cacheKey] = update.Value;
        changed.push(update);
    }
    return changed;
}

function applyBindingUpdates(updates, force) {
    const changed = changedUpdates(updates, Boolean(force));
    if (changed.length === 0) {
        return {success: true, unchanged: true};
    }
    const result = gui("ExecuteBatch", {
        Commands: [
            {
                Name: "SetBindings",
                Params: {Updates: changed}
            }
        ]
    });
    if (!result.success) {
        log("UI update failed: " + resultError(result));
    }
    return result;
}

function loadSunOrbitConstant() {
    const result = gui("GetConstant", {Path: SUN_ORBIT_CONSTANT_PATH});
    if (!result.success) {
        log("GetConstant failed: " + SUN_ORBIT_CONSTANT_PATH + ": " + resultError(result));
        return;
    }
    const orbit = result.data?.Value;
    if (!orbit || typeof orbit !== "object") {
        log("Sun orbit constant is missing or not an object");
        return;
    }
    setSunOrbit(orbit);
}

function refreshHomeUi(date, force) {
    const viewModel = buildHomeViewModel(
        currentCityId,
        date || new Date(),
        snapshots,
        cities
    );
    const updates = homeDetailsReady ?
        makeHomeBindingUpdates(viewModel) :
        makeHomeInitialBindingUpdates(viewModel);
    return applyBindingUpdates(updates, force);
}

function refreshPickerUi(date, force) {
    const viewModel = buildPickerViewModel(
        currentCityId,
        date || new Date(),
        snapshots,
        cities,
        favoriteCityIds,
        searchState
    );
    return applyBindingUpdates(makePickerBindingUpdates(viewModel), force);
}

function refreshActiveUi(date, force) {
    return activeScreen === "picker" ?
        refreshPickerUi(date, force) :
        refreshHomeUi(date, force);
}

function refreshAllUi(date, force) {
    const viewModel = buildViewModel(
        currentCityId,
        date || new Date(),
        snapshots,
        cities,
        favoriteCityIds,
        searchState
    );
    return applyBindingUpdates(makeBindingUpdates(viewModel), force);
}

function subscribeActions(actions = ACTIONS) {
    for (const action of actions) {
        if (subscribedActions[action]) {
            continue;
        }
        const result = gui("SubscribeAction", {Action: action});
        if (!result.success) {
            log("SubscribeAction failed: " + action);
            continue;
        }
        subscribedActions[action] = true;
    }
}

function createDeferredHomeViews(views) {
    if (homeDetailsReady) {
        return true;
    }
    let allReady = true;
    for (const view of views) {
        const path = `${view.parentPath}/${view.instanceId}`;
        if (deferredViewPaths[path]) {
            continue;
        }
        const result = gui("CreateView", {
            TemplateId: view.templateId,
            ParentPath: view.parentPath,
            InstanceId: view.instanceId
        });
        if (!result.success) {
            allReady = false;
            log("Deferred view creation failed: " + path + ": " + resultError(result));
            continue;
        }
        deferredViewPaths[path] = true;
    }
    homeDetailsReady = allReady &&
        Object.keys(deferredViewPaths).length === DEFERRED_HOME_VIEWS.length;
    if (homeDetailsReady) {
        refreshHomeUi(new Date(), false);
    }
    return homeDetailsReady;
}

function ensureHomeDetails() {
    return createDeferredHomeViews(DEFERRED_HOME_VIEWS);
}

function triggerFlow(action) {
    const result = gui("TriggerScreenFlow", {
        ScreenFlow: SCREEN_FLOW,
        Action: action
    });
    if (!result.success) {
        log("TriggerScreenFlow failed: " + action);
    }
    return result;
}

function startRefreshTimer() {
    const result = timer("StartPeriodic", {
        Name: TIMER_NAME,
        IntervalMs: UI_REFRESH_INTERVAL_MS
    });
    if (!result.success) {
        log("StartPeriodic failed");
        return 0;
    }
    return parseInt(result.data, 10) || 0;
}

function startBootstrapTimer() {
    const result = timer("StartPeriodic", {
        Name: BOOTSTRAP_TIMER_NAME,
        IntervalMs: BOOTSTRAP_INTERVAL_MS
    });
    if (!result.success) {
        log("Bootstrap timer failed");
        return 0;
    }
    return parseInt(result.data, 10) || 0;
}

function stopBootstrapTimer() {
    if (bootstrapTimerId !== 0 && timerHandle !== 0) {
        timer("Stop", {TimerId: bootstrapTimerId});
    }
    bootstrapTimerId = 0;
}

function stopRefreshTimer() {
    if (refreshTimerId !== 0 && timerHandle !== 0) {
        timer("Stop", {TimerId: refreshTimerId});
    }
    refreshTimerId = 0;
}

function ensureCoreService() {
    if (coreHandle !== 0) {
        return true;
    }
    coreHandle = startService("SystemCore");
    if (coreHandle === 0) {
        log("SystemCore service unavailable");
        return false;
    }
    coreEventHandle = subscribeEvent(coreHandle, "KeyboardClosed");
    if (coreEventHandle === 0) {
        stopService(coreHandle);
        coreHandle = 0;
        log("KeyboardClosed event is unavailable");
        return false;
    }
    return true;
}

function ensureStorageService() {
    if (storageInitialized) {
        return true;
    }
    if (storageHandle === 0) {
        storageHandle = startService("Storage");
    }
    if (storageHandle === 0) {
        log("Storage service unavailable; city choices will not persist");
        return false;
    }
    initializeStorage();
    loadState();
    storageInitialized = true;
    return true;
}

function ensureHttpService() {
    if (httpHandle !== 0) {
        return true;
    }
    httpHandle = startService("Http");
    if (httpHandle === 0) {
        log("HTTP service unavailable; using offline weather");
        return false;
    }
    if (!subscribeHttpEvents()) {
        unsubscribeHttpEvents();
        stopService(httpHandle);
        httpHandle = 0;
        log("HTTP events unavailable; using offline weather");
        return false;
    }
    return true;
}

function ensureInteractionServices() {
    subscribeActions();
    ensureCoreService();
    if (ensureStorageService()) {
        refreshActiveUi(new Date(), false);
    }
}

function makeKvName(functionName, rawName) {
    const result = storage(functionName, {Parts: [rawName], Separator: "."}, SERVICE_TIMEOUT_MS);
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
    storageStateKey = makeKvName("MakeKVKey", STORAGE_STATE_KEY);
}

function normalizeStoredCity(value) {
    if (!value || typeof value !== "object") {
        throw new Error("stored custom city is not an object");
    }
    const geonamesId = Number(value.geonamesId);
    const id = String(value.id || "");
    const name = String(value.name || "").trim();
    const latitude = Number(value.latitude);
    const longitude = Number(value.longitude);
    const timezone = String(value.timezone || "");
    const country = String(value.country || "");
    const admin1 = String(value.admin1 || "");
    if (
        !Number.isSafeInteger(geonamesId) ||
        geonamesId <= 0 ||
        id !== `geo_${geonamesId}` ||
        name.length === 0 ||
        name.length > 64 ||
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180 ||
        timezone.length === 0 ||
        timezone.length > 64 ||
        value.countryCode !== "CN" ||
        country.length > 64 ||
        admin1.length > 64
    ) {
        throw new Error("stored custom city is invalid");
    }
    return {
        id,
        geonamesId,
        name,
        latitude,
        longitude,
        timezone,
        countryCode: "CN",
        country: country || "中国",
        admin1
    };
}

function restoreStoredState(value) {
    if (
        !value ||
        value.version !== 1 ||
        !Array.isArray(value.favoriteCityIds) ||
        !Array.isArray(value.customCities) ||
        value.favoriteCityIds.length < 1 ||
        value.favoriteCityIds.length > MAX_FAVORITES ||
        value.customCities.length > MAX_FAVORITES
    ) {
        throw new Error("stored state shape is invalid");
    }
    const nextCities = Object.assign(Object.create(null), CITY_DATA);
    for (const storedCity of value.customCities) {
        const city = normalizeStoredCity(storedCity);
        if (nextCities[city.id]) {
            throw new Error("stored custom city is duplicated");
        }
        nextCities[city.id] = city;
    }
    const nextFavoriteIds = [];
    const seen = new Set();
    for (const rawId of value.favoriteCityIds) {
        const cityId = String(rawId || "");
        if (!nextCities[cityId] || seen.has(cityId)) {
            throw new Error("stored favorite city is invalid");
        }
        seen.add(cityId);
        nextFavoriteIds.push(cityId);
    }
    for (const cityId of Object.keys(nextCities)) {
        if (!CITY_DATA[cityId] && !seen.has(cityId)) {
            throw new Error("stored custom city is not a favorite");
        }
    }
    const nextCurrentCityId = String(value.currentCityId || "");
    if (!seen.has(nextCurrentCityId)) {
        throw new Error("stored current city is not a favorite");
    }
    cities = nextCities;
    favoriteCityIds = nextFavoriteIds;
    currentCityId = nextCurrentCityId;
}

function loadState() {
    if (storageNamespace.length === 0 || storageStateKey.length === 0) {
        return;
    }
    const result = storage("KVGet", {
        Nspace: storageNamespace,
        Keys: [storageStateKey]
    }, SERVICE_TIMEOUT_MS);
    if (!result.success || !result.data || result.data[storageStateKey] === undefined) {
        return;
    }
    try {
        restoreStoredState(JSON.parse(String(result.data[storageStateKey])));
        log("Restored current city: " + currentCityId);
    } catch (error) {
        log("Stored city state is invalid; using defaults: " + errorText(error));
    }
}

function storedCity(city) {
    return {
        id: city.id,
        geonamesId: city.geonamesId,
        name: city.name,
        latitude: city.latitude,
        longitude: city.longitude,
        timezone: city.timezone,
        countryCode: city.countryCode,
        country: city.country,
        admin1: city.admin1
    };
}

function saveState() {
    if (storageNamespace.length === 0 || storageStateKey.length === 0) {
        return;
    }
    const customCities = favoriteCityIds
        .filter((cityId) => !CITY_DATA[cityId])
        .map((cityId) => storedCity(cities[cityId]));
    const pairs = {};
    pairs[storageStateKey] = JSON.stringify({
        version: 1,
        currentCityId,
        favoriteCityIds,
        customCities
    });
    const result = storage("KVSet", {
        Nspace: storageNamespace,
        KeyValuePairs: pairs
    }, SERVICE_TIMEOUT_MS);
    if (!result.success) {
        log("City state save failed: " + resultError(result));
    }
}

function subscribeHttpEvents() {
    httpEventHandles = [];
    for (const eventName of [...HTTP_EVENTS, HTTP_GENERAL_STATE_EVENT]) {
        const handle = subscribeEvent(httpHandle, eventName);
        if (handle === 0) {
            log("Subscribe HTTP event failed: " + eventName);
            return false;
        }
        httpEventHandles.push(handle);
    }
    return true;
}

function unsubscribeHttpEvents() {
    for (const handle of httpEventHandles) {
        unsubscribeEvent(handle);
    }
    httpEventHandles = [];
}

function httpRequest(url) {
    return new Promise((resolve, reject) => {
        const result = call(httpHandle, "RequestAsync", {
            Request: {
                url,
                method: "Get",
                headers: {Accept: "application/json"},
                body: "",
                timeout_ms: HTTP_TIMEOUT_MS,
                tls_verify: "Verify",
                cert_pem: "",
                use_crt_bundle: true,
                download_path: "",
                max_response_size: HTTP_MAX_RESPONSE_BYTES,
                max_file_size: 0,
                retry_count: 0,
                retry_on_status_codes: [429, 500, 502, 503, 504]
            }
        });
        const requestId = Number(result.data);
        if (!result.success || !Number.isFinite(requestId) || requestId <= 0) {
            reject(new Error(resultError(result)));
            return;
        }
        pendingHttp[requestId] = {resolve, reject};
    }).then((response) => {
        if (response.error && response.error !== "Ok") {
            throw new Error(response.error_message || response.error);
        }
        if (response.status_code < 200 || response.status_code >= 300) {
            throw new Error("HTTP " + response.status_code);
        }
        if (typeof response.body !== "string" || response.body.length === 0) {
            throw new Error("empty HTTP body");
        }
        return JSON.parse(response.body);
    });
}

function settleHttpEvent(eventName, itemsJson) {
    let items;
    try {
        items = JSON.parse(itemsJson || "{}");
    } catch (error) {
        log("Invalid HTTP event payload: " + errorText(error));
        return;
    }
    const requestId = Number(items.RequestId);
    const pending = pendingHttp[requestId];
    if (!pending) {
        return;
    }
    delete pendingHttp[requestId];
    if (eventName === "RequestCompleted") {
        pending.resolve(items.Response || {});
    } else {
        const response = items.Response || {};
        pending.reject(new Error(response.error_message || response.error || eventName));
    }
}

function cancelPendingHttp() {
    for (const requestIdText of Object.keys(pendingHttp)) {
        const requestId = Number(requestIdText);
        call(httpHandle, "CancelRequest", {RequestId: requestId});
        pendingHttp[requestId].reject(new Error("app stopped"));
        delete pendingHttp[requestId];
    }
}

function requestStillValid(requestSession) {
    return appRunning && requestSession === sessionId;
}

function fetchWeather(cityId) {
    if (weatherRequests[cityId]) {
        return weatherRequests[cityId];
    }
    const city = cities[cityId];
    if (!city) {
        return Promise.resolve(null);
    }
    const requestSession = sessionId;
    const promise = httpRequest(buildForecastUrl(city)).then((payload) => {
        const snapshot = parseOpenMeteoForecast(city, payload, Date.now());
        if (requestStillValid(requestSession)) {
            snapshots[cityId] = snapshot;
            if (cityId === currentCityId || activeScreen === "picker") {
                refreshActiveUi(new Date(), false);
            }
            log(cityId + " forecast updated");
        }
        return snapshot;
    }).catch((error) => {
        if (requestStillValid(requestSession)) {
            snapshots[cityId] = {...city, source: "unavailable"};
            if (cityId === currentCityId || activeScreen === "picker") {
                refreshActiveUi(new Date(), false);
            }
            log(cityId + " forecast fallback: " + errorText(error));
        }
        return null;
    }).finally(() => {
        if (weatherRequests[cityId] === promise) {
            delete weatherRequests[cityId];
        }
    });
    weatherRequests[cityId] = promise;
    return promise;
}

function fetchAirQuality(cityId) {
    if (aqiRequests[cityId]) {
        return aqiRequests[cityId];
    }
    const city = cities[cityId] || snapshots[cityId];
    if (!city) {
        return Promise.resolve(null);
    }
    const requestSession = sessionId;
    const promise = httpRequest(buildAirQualityUrl(city)).then((payload) => {
        if (!requestStillValid(requestSession) || !snapshots[cityId]) {
            return null;
        }
        snapshots[cityId] = mergeOpenMeteoAirQuality(snapshots[cityId], payload);
        refreshActiveUi(new Date(), false);
        log(cityId + " air quality updated");
        return snapshots[cityId];
    }).catch((error) => {
        if (requestStillValid(requestSession)) {
            log(cityId + " air-quality fallback: " + errorText(error));
        }
        return null;
    }).finally(() => {
        if (aqiRequests[cityId] === promise) {
            delete aqiRequests[cityId];
        }
    });
    aqiRequests[cityId] = promise;
    return promise;
}

function refreshCityOnline(cityId, includeAirQuality) {
    if (!appRunning || !cities[cityId] || (httpHandle === 0 && !ensureHttpService())) {
        return Promise.resolve(null);
    }
    return fetchWeather(cityId).then((snapshot) => {
        if (!snapshot || !includeAirQuality) {
            return snapshot;
        }
        return fetchAirQuality(cityId);
    });
}

function isWeatherStale(cityId, nowMs) {
    const snapshot = snapshots[cityId];
    return !snapshot || !snapshot.fetchedAtMs ||
        nowMs - snapshot.fetchedAtMs >= NETWORK_REFRESH_INTERVAL_MS;
}

function warmCityPicker() {
    let chain = Promise.resolve();
    const nowMs = Date.now();
    for (const cityId of favoriteCityIds) {
        if (cityId === currentCityId || !isWeatherStale(cityId, nowMs)) {
            continue;
        }
        // Sequential requests keep the HTTP and JSON peak below one response.
        chain = chain.then(() => refreshCityOnline(cityId, false));
    }
    return chain;
}

function selectCity(cityId, action) {
    if (!cities[cityId] || !favoriteCityIds.includes(cityId)) {
        return false;
    }
    currentCityId = cityId;
    saveState();
    activeScreen = "home";
    triggerFlow(action);
    refreshHomeUi(new Date(), false);
    const nowMs = Date.now();
    if (isWeatherStale(cityId, nowMs)) {
        refreshCityOnline(cityId, true);
    } else if (snapshots[cityId]?.aqi === null || snapshots[cityId]?.aqi === undefined) {
        fetchAirQuality(cityId);
    }
    log("Selected city: " + cityId);
    return true;
}

function setSearchState(status, query, results) {
    searchState = {
        query: String(query ?? searchState.query ?? ""),
        status,
        results: Array.isArray(results) ? results : []
    };
    refreshPickerUi(new Date(), false);
}

function startCitySearch(query) {
    const normalized = String(query || "").trim().slice(0, 32);
    const generation = ++searchGeneration;
    const requestSession = sessionId;
    if (normalized.length < 2) {
        setSearchState("invalid", normalized, []);
        return Promise.resolve([]);
    }
    if (httpHandle === 0 && !ensureHttpService()) {
        setSearchState("error", normalized, []);
        return Promise.resolve([]);
    }
    setSearchState("loading", normalized, []);
    return httpRequest(buildGeocodingUrl(normalized)).then((payload) => {
        if (!requestStillValid(requestSession) || generation !== searchGeneration) {
            return [];
        }
        const results = parseOpenMeteoGeocoding(payload);
        setSearchState(results.length > 0 ? "results" : "empty", normalized, results);
        log(`Search results updated: query=${normalized} count=${results.length}`);
        return results;
    }).catch((error) => {
        if (requestStillValid(requestSession) && generation === searchGeneration) {
            setSearchState("error", normalized, []);
            log("City search failed: " + errorText(error));
        }
        return [];
    });
}

function showSearchKeyboard() {
    if (keyboardRequestId !== 0) {
        return;
    }
    if (!ensureCoreService()) {
        setSearchState("error", searchState.query, []);
        return;
    }
    const result = core("ShowKeyboard", {
        Options: {
            title: "搜索中国城市",
            placeholder: "例如 Beijing 或 Guangzhou",
            initial_text: searchState.query,
            max_length: 32,
            password: false,
            mode: "text",
            allowedModes: ["text", "upper", "special"]
        }
    }, SERVICE_TIMEOUT_MS);
    if (!result.success || !result.data) {
        setSearchState("error", searchState.query, []);
        log("ShowKeyboard failed: " + resultError(result));
        return;
    }
    keyboardRequestId = parseInt(result.data.RequestId, 10) || 0;
    if (keyboardRequestId === 0) {
        setSearchState("error", searchState.query, []);
    }
}

function applyKeyboardResult(items) {
    if (!items || parseInt(items.RequestId, 10) !== keyboardRequestId) {
        return;
    }
    keyboardRequestId = 0;
    if (!items.Confirmed) {
        return;
    }
    startCitySearch(String(items.Text || ""));
}

function selectSearchResult(index, action) {
    const city = searchState.results[index];
    if (!city) {
        return false;
    }
    const isFavorite = favoriteCityIds.includes(city.id);
    if (!isFavorite && favoriteCityIds.length >= MAX_FAVORITES) {
        setSearchState("full", searchState.query, searchState.results);
        return false;
    }
    cities[city.id] = city;
    if (!isFavorite) {
        favoriteCityIds.push(city.id);
    }
    return selectCity(city.id, action);
}

function selectFavorite(index, action) {
    const cityId = favoriteCityIds[index];
    return cityId ? selectCity(cityId, action) : false;
}

function deleteFavorite(index) {
    const cityId = favoriteCityIds[index];
    if (!cityId || cityId === currentCityId || favoriteCityIds.length <= 1) {
        log("Refused to delete current or last favorite city");
        return false;
    }
    favoriteCityIds.splice(index, 1);
    delete snapshots[cityId];
    if (!CITY_DATA[cityId]) {
        delete cities[cityId];
    }
    if (searchState.status === "full") {
        searchState = {...searchState, status: "results"};
    }
    saveState();
    refreshPickerUi(new Date(), false);
    log("Deleted favorite city: " + cityId);
    return true;
}

function actionIndex(action, prefix) {
    if (!action.startsWith(prefix)) {
        return -1;
    }
    const value = Number(action.slice(prefix.length));
    return Number.isInteger(value) && value >= 0 ? value : -1;
}

function resetRuntimeState() {
    bindingCache = Object.create(null);
    snapshots = Object.create(null);
    weatherRequests = Object.create(null);
    aqiRequests = Object.create(null);
    pendingHttp = Object.create(null);
    httpEventHandles = [];
    cities = Object.assign(Object.create(null), CITY_DATA);
    favoriteCityIds = [...DEFAULT_FAVORITE_CITY_IDS];
    currentCityId = "shanghai";
    searchState = {query: "", status: "idle", results: []};
    searchGeneration = 0;
    keyboardRequestId = 0;
    refreshTimerId = 0;
    bootstrapTimerId = 0;
    storageNamespace = "";
    storageStateKey = "";
    activeScreen = "home";
    storageInitialized = false;
    homeDetailsReady = false;
    bootstrapStage = 0;
    subscribedActions = Object.create(null);
    deferredViewPaths = Object.create(null);
}

function stopAllServices() {
    stopBootstrapTimer();
    unsubscribeHttpEvents();
    unsubscribeEvent(coreEventHandle);
    coreEventHandle = 0;
    stopService(storageHandle);
    stopService(httpHandle);
    stopService(timerHandle);
    stopService(guiHandle);
    stopService(coreHandle);
    storageHandle = 0;
    httpHandle = 0;
    timerHandle = 0;
    guiHandle = 0;
    coreHandle = 0;
}

globalThis.weather_app = {
    get_current_city() {
        return currentCityId;
    },
    get_favorite_cities() {
        return [...favoriteCityIds];
    },
    get_city(cityId) {
        return cities[cityId] || null;
    },
    get_snapshot(cityId) {
        return snapshots[cityId] || null;
    },
    get_search_state() {
        return {...searchState, results: [...searchState.results]};
    },
    build_view_model: buildViewModel,
    refresh_for_test(cityId, timestampMs) {
        if (cities[cityId]) {
            currentCityId = cityId;
        }
        return refreshAllUi(new Date(timestampMs), true);
    },
    refresh_online_for_test(cityId, includeAirQuality) {
        return refreshCityOnline(cityId, Boolean(includeAirQuality));
    },
    search_for_test(query) {
        return startCitySearch(query);
    }
};

const brookesiaApp = globalThis.brookesia_app = {};

function runBootstrapStage() {
    bootstrapStage += 1;
    if (bootstrapStage === 1) {
        subscribeActions();
        ensureCoreService();
        if (ensureStorageService()) {
            refreshHomeUi(new Date(), false);
        }
        return;
    }
    if (bootstrapStage === 2) {
        createDeferredHomeViews(DEFERRED_HOME_VIEWS.slice(0, 7));
        return;
    }
    if (bootstrapStage === 3) {
        createDeferredHomeViews(DEFERRED_HOME_VIEWS.slice(7));
        return;
    }
    if (bootstrapStage === 4) {
        refreshPickerUi(new Date(), false);
        return;
    }
    ensureHttpService();
    if (httpHandle !== 0) {
        refreshCityOnline(currentCityId, true);
    }
    stopBootstrapTimer();
    if (refreshTimerId === 0) {
        refreshTimerId = startRefreshTimer();
    }
}

brookesiaApp.on_start = function () {
    sessionId += 1;
    appRunning = true;
    resetRuntimeState();
    guiHandle = startService("SystemGui");
    timerHandle = startService("SystemTimer");
    if (guiHandle === 0 || timerHandle === 0) {
        log("Required UI services are unavailable");
        appRunning = false;
        stopAllServices();
        return false;
    }
    loadSunOrbitConstant();
    subscribeActions(["weather.city.open_picker"]);
    refreshHomeUi(new Date(), true);
    bootstrapTimerId = startBootstrapTimer();
    if (bootstrapTimerId === 0) {
        runBootstrapStage();
        runBootstrapStage();
        runBootstrapStage();
        runBootstrapStage();
        runBootstrapStage();
    }
    return true;
};

brookesiaApp.on_action = function (action) {
    if (action === "weather.city.open_picker") {
        const result = triggerFlow(action);
        if (result.success) {
            activeScreen = "picker";
            refreshPickerUi(new Date(), false);
            ensureInteractionServices();
            warmCityPicker();
        }
    } else if (action === "weather.city.cancel") {
        const result = triggerFlow(action);
        if (result.success) {
            activeScreen = "home";
            refreshHomeUi(new Date(), false);
        }
    } else if (action === "weather.city.search.open") {
        showSearchKeyboard();
    } else {
        const searchIndex = actionIndex(action, "weather.city.search.select.");
        const favoriteIndex = actionIndex(action, "weather.city.favorite.select.");
        const deleteIndex = actionIndex(action, "weather.city.favorite.delete.");
        if (searchIndex >= 0) {
            selectSearchResult(searchIndex, action);
        } else if (favoriteIndex >= 0) {
            selectFavorite(favoriteIndex, action);
        } else if (deleteIndex >= 0) {
            deleteFavorite(deleteIndex);
        }
    }
    return true;
};

brookesiaApp.on_timer = function (timerId, name) {
    if (timerId === bootstrapTimerId && name === BOOTSTRAP_TIMER_NAME) {
        runBootstrapStage();
    } else if (timerId === refreshTimerId && name === TIMER_NAME) {
        refreshActiveUi(new Date(), false);
        if (isWeatherStale(currentCityId, Date.now())) {
            refreshCityOnline(currentCityId, true);
        }
    }
    return true;
};

brookesiaApp.on_event = function (serviceName, eventName, itemsJson) {
    if (serviceName === "Http" && HTTP_EVENTS.includes(eventName)) {
        settleHttpEvent(eventName, itemsJson);
    } else if (serviceName === "Http" && eventName === HTTP_GENERAL_STATE_EVENT) {
        let state = "";
        try {
            state = JSON.parse(itemsJson || "{}").State || "";
        } catch {
            state = "invalid";
        }
        if (state === "Started" && isWeatherStale(currentCityId, Date.now())) {
            refreshCityOnline(currentCityId, true);
        }
    } else if (serviceName === "SystemCore" && eventName === "KeyboardClosed") {
        try {
            applyKeyboardResult(JSON.parse(itemsJson || "{}"));
        } catch (error) {
            log("Invalid keyboard event payload: " + errorText(error));
        }
    }
    return true;
};

brookesiaApp.on_stop = function () {
    saveState();
    appRunning = false;
    sessionId += 1;
    searchGeneration += 1;
    keyboardRequestId = 0;
    stopRefreshTimer();
    cancelPendingHttp();
    stopAllServices();
    resetRuntimeState();
    return true;
};
