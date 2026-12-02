var timerHandle = 0;
var displayHandle = 0;
var encoderHandle = 0;
var retryTimerId = 0;
var previewStartTimerId = 0;
var fetchStartTimerId = 0;
var fetchTimerId = 0;
var sessionId = 0;
var appRunning = false;
var stopping = false;
var previewOpening = false;
var encoderOpened = false;
var encoderStarted = false;
var fetchInFlight = false;
var fetchInFlightTicks = 0;
var fetchWatchdogExpired = false;
var fetchRequestId = 0;
var fetchConsecutiveFailures = 0;
var fetchSuccessCount = 0;
var previewX = 80;
var previewY = 60;
var previewWidth = 640;
var previewHeight = 480;

var LOG_PREFIX = "[Camera] ";
var TIMER_RETRY = "camera_preview_retry";
var TIMER_PREVIEW_START = "camera_preview_start";
var TIMER_FETCH_START = "camera_preview_fetch_start";
var TIMER_FETCH = "camera_preview_fetch";
var PREVIEW_SOURCE_NAME = "Camera";
var PREVIEW_SOURCE_ROLE = "video";
var PREVIEW_WIDTH = 640;
var PREVIEW_HEIGHT = 480;
var PREVIEW_FALLBACK_X = 80;
var PREVIEW_FALLBACK_Y = 60;
var PREVIEW_FPS = 50;
var PREVIEW_V4L2_BUFFER_COUNT = 2;
var PREVIEW_RETRY_INTERVAL_MS = 250;
var PREVIEW_START_DELAY_MS = 300;
var PREVIEW_FETCH_START_DELAY_MS = 500;
var PREVIEW_FETCH_INTERVAL_MS = 20;
var PREVIEW_SERVICE_TIMEOUT_MS = 5000;
var PREVIEW_CLOSE_TIMEOUT_MS = 1500;
var PREVIEW_FETCH_TIMEOUT_MS = 500;
var PREVIEW_FETCH_WATCHDOG_MS = 750;
var PREVIEW_FETCH_WATCHDOG_TICKS = 23;
var PREVIEW_FETCH_FAILURE_LIMIT = 5;
var PREVIEW_FETCH_LOG_INTERVAL = 30;

function log(message) {
    try {
        brookesia.print(LOG_PREFIX + message);
    } catch (error) {
        /* Logging is diagnostic only. */
    }
}

function errorText(error) {
    if (error && error.message) {
        return error.message;
    }
    return String(error);
}

function resultError(result) {
    return result.error || result.error_message || "unknown error";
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
    try {
        var paramsJson = JSON.stringify(params || {});
        if (timeoutMs === undefined) {
            return parseResult(brookesia.call_function(handle, name, paramsJson));
        }
        return parseResult(brookesia.call_function(handle, name, paramsJson, timeoutMs));
    } catch (error) {
        return {success: false, error: errorText(error)};
    }
}

function callAsync(handle, name, params, timeoutMs) {
    try {
        return brookesia.call_function_async(
            handle,
            name,
            JSON.stringify(params || {}),
            timeoutMs || 0
        ).then(function (raw) {
            return parseResult(raw);
        }).catch(function (error) {
            return {success: false, error: errorText(error)};
        });
    } catch (error) {
        return Promise.resolve({success: false, error: errorText(error)});
    }
}

function startService(name) {
    try {
        return brookesia.start_service(name) || 0;
    } catch (error) {
        log("Failed to start service " + name + ": " + errorText(error));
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
        log("Failed to stop service handle " + handle + ": " + errorText(error));
    }
}

function serviceAvailable(name) {
    if (typeof brookesia.service_available !== "function") {
        return true;
    }
    try {
        return brookesia.service_available(name);
    } catch (error) {
        log("Failed to query service " + name + ": " + errorText(error));
        return false;
    }
}

function display(name, params, timeoutMs) {
    if (displayHandle === 0) {
        return {success: false, error: "display service is not running"};
    }
    return call(displayHandle, name, params, timeoutMs);
}

function timer(name, params) {
    if (timerHandle === 0) {
        return {success: false, error: "timer service is not running"};
    }
    return call(timerHandle, name, params);
}

function startPeriodicTimer(name, intervalMs) {
    return timer("StartPeriodic", {
        Name: name,
        IntervalMs: intervalMs
    });
}

function startDelayedTimer(name, delayMs) {
    return timer("StartDelayed", {
        Name: name,
        DelayMs: delayMs
    });
}

function stopTimer(timerId) {
    if (timerId === 0) {
        return;
    }
    timer("Stop", {TimerId: timerId});
}

function ensureRetryTimer() {
    if (!appRunning || stopping || retryTimerId !== 0) {
        return true;
    }
    var result = startPeriodicTimer(TIMER_RETRY, PREVIEW_RETRY_INTERVAL_MS);
    if (!result.success) {
        log("Failed to start Camera preview retry timer: " + resultError(result));
        return false;
    }
    retryTimerId = result.data || 0;
    return retryTimerId !== 0;
}

function stopRetryTimer() {
    if (retryTimerId !== 0) {
        stopTimer(retryTimerId);
        retryTimerId = 0;
    }
}

function startPreviewStartTimer(currentSession) {
    if (!appRunning || stopping || currentSession !== sessionId || previewStartTimerId !== 0 || previewOpening || encoderStarted) {
        return true;
    }
    var result = startDelayedTimer(TIMER_PREVIEW_START, PREVIEW_START_DELAY_MS);
    if (!result.success) {
        log("Failed to start Camera preview start delay timer: " + resultError(result));
        return false;
    }
    previewStartTimerId = result.data || 0;
    if (previewStartTimerId === 0) {
        log("Failed to start Camera preview start delay timer: invalid timer id");
        return false;
    }
    return true;
}

function stopPreviewStartTimer() {
    if (previewStartTimerId !== 0) {
        stopTimer(previewStartTimerId);
        previewStartTimerId = 0;
    }
}

function startFetchPeriodicTimer(currentSession) {
    if (!appRunning || stopping || currentSession !== sessionId || fetchTimerId !== 0) {
        return true;
    }
    var result = startPeriodicTimer(TIMER_FETCH, PREVIEW_FETCH_INTERVAL_MS);
    if (!result.success) {
        log("Failed to start Camera preview periodic timer: " + resultError(result));
        return false;
    }
    fetchTimerId = result.data || 0;
    if (fetchTimerId === 0) {
        log("Failed to start Camera preview periodic timer: invalid timer id");
        return false;
    }
    return fetchTimerId !== 0;
}

function stopFetchTimer() {
    if (fetchStartTimerId !== 0) {
        stopTimer(fetchStartTimerId);
        fetchStartTimerId = 0;
    }
    if (fetchTimerId !== 0) {
        stopTimer(fetchTimerId);
        fetchTimerId = 0;
    }
}

function stopAllTimers() {
    stopPreviewStartTimer();
    stopRetryTimer();
    stopFetchTimer();
}

function stopSupportServices() {
    if (displayHandle !== 0) {
        stopService(displayHandle);
        displayHandle = 0;
    }
    if (timerHandle !== 0) {
        stopService(timerHandle);
        timerHandle = 0;
    }
}

function findPreviewOutput() {
    var result = display("GetOutputs", {}, PREVIEW_SERVICE_TIMEOUT_MS);
    if (!result.success || !Array.isArray(result.data)) {
        log("Failed to query Display outputs: " + resultError(result));
        return null;
    }

    if (result.data.length > 0) {
        return result.data[0];
    }

    log("Display output is not available");
    return null;
}

function updatePreviewPlacement() {
    previewX = PREVIEW_FALLBACK_X;
    previewY = PREVIEW_FALLBACK_Y;
    previewWidth = PREVIEW_WIDTH;
    previewHeight = PREVIEW_HEIGHT;

    var output = findPreviewOutput();
    if (!output) {
        return;
    }

    var outputWidth = Math.floor(Number(output.width || 0));
    var outputHeight = Math.floor(Number(output.height || 0));
    if (outputWidth <= 0 || outputHeight <= 0) {
        return;
    }

    // Keep the encoder sink within smaller displays, such as a 480x480 panel.
    previewWidth = Math.min(PREVIEW_WIDTH, outputWidth);
    previewHeight = Math.min(PREVIEW_HEIGHT, outputHeight);
    previewX = Math.max(0, Math.floor((outputWidth - previewWidth) / 2));
    previewY = Math.max(0, Math.floor((outputHeight - previewHeight) / 2));
    // log(
    //     "Camera preview placement: x=" +
    //     previewX +
    //     ", y=" +
    //     previewY +
    //     ", size=" +
    //     previewWidth +
    //     "x" +
    //     previewHeight
    // );
}

function makeEncoderConfig() {
    return {
        sinks: [
            {
                format: "Max",
                width: previewWidth,
                height: previewHeight,
                fps: PREVIEW_FPS
            }
        ],
        enable_stream_mode: true,
        source: {
            v4l2_buffer_count: PREVIEW_V4L2_BUFFER_COUNT
        },
        display: {
            output_name: "",
            source_name: PREVIEW_SOURCE_NAME,
            source_role: PREVIEW_SOURCE_ROLE,
            x: previewX,
            y: previewY,
            draw_timeout_ms: 100,
            publish_sink_event: false,
            activate_source: true,
            sink_index: 0
        }
    };
}

function closeEncoderHandle(releaseHandle) {
    fetchRequestId += 1;
    stopFetchTimer();
    fetchInFlight = false;
    fetchInFlightTicks = 0;
    fetchWatchdogExpired = false;
    fetchConsecutiveFailures = 0;
    fetchSuccessCount = 0;
    previewOpening = false;

    if (encoderHandle !== 0) {
        var result = call(encoderHandle, "Close", {}, PREVIEW_CLOSE_TIMEOUT_MS);
        if (!result.success) {
            log("Failed to close Camera video encoder: " + resultError(result));
        }
        if (releaseHandle) {
            stopService(encoderHandle);
            encoderHandle = 0;
        }
    }

    encoderOpened = false;
    encoderStarted = false;
}

function resetPreviewForRetry() {
    if (stopping) {
        return;
    }
    closeEncoderHandle(true);
    if (appRunning) {
        ensureRetryTimer();
    }
}

function startFetchLoop(currentSession) {
    if (!appRunning || stopping || currentSession !== sessionId || fetchStartTimerId !== 0 || fetchTimerId !== 0) {
        return;
    }
    var result = startDelayedTimer(TIMER_FETCH_START, PREVIEW_FETCH_START_DELAY_MS);
    if (!result.success) {
        log("Failed to start Camera preview fetch delay timer: " + resultError(result));
        resetPreviewForRetry();
        return;
    }
    fetchStartTimerId = result.data || 0;
    if (fetchStartTimerId === 0) {
        log("Failed to start Camera preview fetch delay timer: invalid timer id");
        resetPreviewForRetry();
        return;
    }
    stopRetryTimer();
}

function recordFetchFailure(currentSession, message) {
    fetchConsecutiveFailures += 1;
    log(
        "Failed to fetch Camera preview frame (" +
        fetchConsecutiveFailures +
        "/" +
        PREVIEW_FETCH_FAILURE_LIMIT +
        "): " +
        message
    );
    if (fetchConsecutiveFailures >= PREVIEW_FETCH_FAILURE_LIMIT) {
        if (currentSession === sessionId && appRunning && !stopping) {
            resetPreviewForRetry();
        }
    }
}

function completeFetchRequest(currentSession, requestId) {
    if (currentSession === sessionId && fetchInFlight && requestId < fetchRequestId) {
        fetchInFlight = false;
        fetchInFlightTicks = 0;
        fetchWatchdogExpired = false;
        return false;
    }
    if (currentSession !== sessionId || requestId !== fetchRequestId) {
        return false;
    }
    fetchInFlight = false;
    fetchInFlightTicks = 0;
    fetchWatchdogExpired = false;
    return appRunning && !stopping;
}

function handleFetchWatchdog(currentSession) {
    if (!fetchInFlight) {
        return false;
    }
    fetchInFlightTicks += 1;
    if (fetchInFlightTicks < PREVIEW_FETCH_WATCHDOG_TICKS) {
        return true;
    }

    if (!fetchWatchdogExpired) {
        fetchWatchdogExpired = true;
        fetchRequestId += 1;
        recordFetchFailure(currentSession, "fetch watchdog timeout after " + PREVIEW_FETCH_WATCHDOG_MS + " ms");
    }
    return true;
}

function tryStartPreview(currentSession) {
    if (!appRunning || stopping || currentSession !== sessionId || previewOpening || encoderStarted) {
        return;
    }

    if (!serviceAvailable("VideoEncoder0")) {
        ensureRetryTimer();
        return;
    }

    // Re-read the output size before each open so delayed display registration is handled too.
    updatePreviewPlacement();

    if (encoderHandle === 0) {
        encoderHandle = startService("VideoEncoder0");
        if (encoderHandle === 0) {
            ensureRetryTimer();
            return;
        }
    }

    previewOpening = true;
    try {
        log("Opening Camera preview");
        var openResult = call(encoderHandle, "Open", {Config: makeEncoderConfig()}, PREVIEW_SERVICE_TIMEOUT_MS);
        if (currentSession !== sessionId || !appRunning || stopping) {
            previewOpening = false;
            return;
        }
        if (!openResult.success) {
            previewOpening = false;
            log("Camera preview is not ready: " + resultError(openResult));
            resetPreviewForRetry();
            return;
        }

        encoderOpened = true;
        var startResult = call(encoderHandle, "Start", {}, PREVIEW_SERVICE_TIMEOUT_MS);
        previewOpening = false;
        if (currentSession !== sessionId || !appRunning || stopping) {
            return;
        }
        if (!startResult.success) {
            log("Failed to start Camera video encoder: " + resultError(startResult));
            resetPreviewForRetry();
            return;
        }
        encoderStarted = true;
        log("Camera preview started");
        startFetchLoop(currentSession);
    } catch (error) {
        previewOpening = false;
        if (currentSession !== sessionId || !appRunning || stopping) {
            return;
        }
        log("Camera preview start failed: " + errorText(error));
        resetPreviewForRetry();
    }
}

function fetchPreviewFrame(currentSession) {
    if (!appRunning || stopping || currentSession !== sessionId || !encoderStarted || encoderHandle === 0 || fetchInFlight) {
        return;
    }

    fetchInFlight = true;
    fetchInFlightTicks = 0;
    fetchWatchdogExpired = false;
    fetchRequestId += 1;
    var requestId = fetchRequestId;

    callAsync(
        encoderHandle,
        "FetchFrame",
        {SinkIndex: 0},
        PREVIEW_FETCH_TIMEOUT_MS
    ).then(function (result) {
        if (!completeFetchRequest(currentSession, requestId)) {
            return;
        }
        if (!result.success) {
            recordFetchFailure(currentSession, resultError(result));
            return;
        }

        fetchConsecutiveFailures = 0;
        fetchSuccessCount += 1;
        if ((fetchSuccessCount % PREVIEW_FETCH_LOG_INTERVAL) === 0) {
            log("Camera preview fetched frames: " + fetchSuccessCount);
        }
    }).catch(function (error) {
        if (!completeFetchRequest(currentSession, requestId)) {
            return;
        }
        recordFetchFailure(currentSession, errorText(error));
    });
}

var brookesia_app = globalThis.brookesia_app = {};

brookesia_app.on_start = function () {
    sessionId += 1;
    appRunning = true;
    stopping = false;
    previewOpening = false;
    encoderOpened = false;
    encoderStarted = false;
    fetchInFlight = false;
    fetchInFlightTicks = 0;
    fetchWatchdogExpired = false;
    fetchRequestId += 1;
    fetchConsecutiveFailures = 0;
    fetchSuccessCount = 0;
    previewStartTimerId = 0;
    previewX = PREVIEW_FALLBACK_X;
    previewY = PREVIEW_FALLBACK_Y;
    previewWidth = PREVIEW_WIDTH;
    previewHeight = PREVIEW_HEIGHT;

    log("Camera app starting");
    displayHandle = startService("Display");
    if (displayHandle === 0) {
        appRunning = false;
        return false;
    }
    timerHandle = startService("SystemTimer");
    if (timerHandle === 0) {
        appRunning = false;
        stopSupportServices();
        return false;
    }
    updatePreviewPlacement();
    if (!startPreviewStartTimer(sessionId)) {
        appRunning = false;
        stopSupportServices();
        return false;
    }
    return true;
};

brookesia_app.on_timer = function (timerId, name) {
    if (stopping) {
        return true;
    }
    if (name === TIMER_RETRY) {
        if (encoderStarted) {
            stopRetryTimer();
        } else {
            tryStartPreview(sessionId);
        }
        return true;
    }
    if (name === TIMER_PREVIEW_START) {
        if (previewStartTimerId !== 0 && timerId !== previewStartTimerId) {
            return true;
        }
        previewStartTimerId = 0;
        if (!appRunning) {
            return true;
        }
        tryStartPreview(sessionId);
        return true;
    }
    if (name === TIMER_FETCH_START) {
        fetchStartTimerId = 0;
        if (!appRunning || !encoderStarted) {
            return true;
        }
        if (!startFetchPeriodicTimer(sessionId)) {
            resetPreviewForRetry();
            return true;
        }
        // fetchPreviewFrame(sessionId);
        return true;
    }
    if (name === TIMER_FETCH) {
        if (handleFetchWatchdog(sessionId)) {
            return true;
        }
        // fetchPreviewFrame(sessionId);
        return true;
    }
    return true;
};

brookesia_app.on_stop = function () {
    log("Camera app stopping");
    sessionId += 1;
    stopping = true;
    appRunning = false;
    stopAllTimers();
    closeEncoderHandle(true);
    stopSupportServices();
    return true;
};
