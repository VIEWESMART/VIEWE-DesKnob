import { createI18nBundle } from "../common/i18n.js";

var coreHandle = 0;
var guiHandle = 0;
var timerHandle = 0;
var displayHandle = 0;
var nesHandle = 0;

var APP_ID = "brookesia.general.nes_emulator";
var LOG_PREFIX = "[NesEmulator] ";
var DISPLAY_SOURCE_NAME = "NES";
var GUI_DISPLAY_SOURCE_ROLE = "gui";
var ROM_TEMPLATE_ID = "nes_rom_item";
var ROM_LIST_PATH = "/nes_emulator/game_viewport/menu/rom_list";
var GAME_VIEWPORT_PATH = "/nes_emulator/game_viewport";
var MENU_PATH = "/nes_emulator/game_viewport/menu";
var STATUS_PATH = "/nes_emulator/game_viewport/menu/status";
var DISPLAY_SWITCH_TIMER_NAME = "nes.display.switch";
var DISPLAY_SWITCH_DELAY_MS = 120;
var SERVICE_TIMEOUT_MS = 5000;
var EXTERNAL_FILES_FALLBACK = "/sdcard/apps/" + APP_ID + "/files";

var ACTIONS = [
    "nes.up.press",
    "nes.up.release",
    "nes.down.press",
    "nes.down.release",
    "nes.left.press",
    "nes.left.release",
    "nes.right.press",
    "nes.right.release",
    "nes.a.press",
    "nes.a.release",
    "nes.b.press",
    "nes.b.release",
    "nes.select.press",
    "nes.select.release",
    "nes.start.press",
    "nes.start.release",
    "nes.pause",
    "nes.reset",
    "nes.menu",
    "nes.rom.select"
];

var roms = [];
var romViewPaths = [];
var currentRomIndex = -1;
var pendingDisplaySwitchTimerId = 0;
var loaded = false;
var paused = false;
var noRomDialogRequestId = 0;
var externalFilesHintPath = EXTERNAL_FILES_FALLBACK;
var gamepadState = {
    up: false,
    down: false,
    left: false,
    right: false,
    a: false,
    b: false,
    select: false,
    start: false,
    x: false
};

var i18n = createI18nBundle(function (name, params, timeoutMs) {
    return gui(name, params, timeoutMs);
}, "nesEmulator.i18n");

function log(message) {
    try {
        brookesia.print(LOG_PREFIX + message);
    } catch (error) {
        /* Diagnostics only. */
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

function core(name, params, timeoutMs) {
    if (coreHandle === 0) {
        return {success: false, error: "SystemCore service is not running"};
    }
    return call(coreHandle, name, params, timeoutMs);
}

function loadI18n() {
    i18n.load();
}

function tr(key) {
    return i18n.text(key);
}

function gui(name, params, timeoutMs) {
    if (guiHandle === 0) {
        return {success: false, error: "SystemGui service is not running"};
    }
    return call(guiHandle, name, params, timeoutMs);
}

function timer(name, params, timeoutMs) {
    if (timerHandle === 0) {
        return {success: false, error: "SystemTimer service is not running"};
    }
    return call(timerHandle, name, params, timeoutMs);
}

function display(name, params, timeoutMs) {
    if (displayHandle === 0) {
        return {success: false, error: "Display service is not running"};
    }
    return call(displayHandle, name, params, timeoutMs);
}

function nes(name, params, timeoutMs) {
    if (nesHandle === 0) {
        return {success: false, error: "NES service is not running"};
    }
    return call(nesHandle, name, params, timeoutMs);
}

function firstDefined(values) {
    for (var i = 0; i < values.length; ++i) {
        if (values[i] !== undefined && values[i] !== null) {
            return values[i];
        }
    }
    return undefined;
}

function storageLocation(kind, relativePath, volumeId) {
    return {
        Kind: kind,
        RelativePath: relativePath || "",
        VolumeId: volumeId || ""
    };
}

function bindingUpdate(path, key, value) {
    return {
        Path: path,
        Key: key,
        Value: String(value)
    };
}

function setBindings(updates, context) {
    if (updates.length === 0) {
        return {success: true};
    }
    var result = gui("ExecuteBatch", {
        Commands: [
            {
                Name: "SetBindings",
                Params: {
                    Updates: updates
                }
            }
        ]
    });
    if (!result.success) {
        log((context || "SetBindings") + " failed: " + resultError(result));
    }
    return result;
}

function setText(path, text) {
    setBindings([bindingUpdate(path, "statusText", text)], "SetText");
}

function createView(templateId, parentPath, instanceId) {
    return gui("CreateView", {
        TemplateId: templateId,
        ParentPath: parentPath,
        InstanceId: instanceId
    });
}

function destroyView(path) {
    return gui("DestroyView", {Path: path});
}

function getViewFrame(path) {
    var result = gui("GetViewFrame", {Path: path});
    if (!result.success || !result.data) {
        return null;
    }
    return result.data;
}

function subscribeAction(action) {
    var result = gui("SubscribeAction", {Action: action});
    if (!result.success) {
        log("SubscribeAction failed: " + action + ": " + resultError(result));
    }
}

function startDelayedTimer(name, delayMs) {
    var result = timer("StartDelayed", {
        Name: name,
        DelayMs: delayMs
    });
    if (!result.success) {
        log("StartDelayed failed: " + name + ": " + resultError(result));
        return 0;
    }
    return parseInt(result.data, 10) || 0;
}

function stopTimer(timerId) {
    if (timerId === 0 || timerHandle === 0) {
        return;
    }
    var result = timer("Stop", {TimerId: timerId});
    if (!result.success) {
        log("Stop timer failed: " + resultError(result));
    }
}

function joinPath(parent, child) {
    if (!parent || parent.length === 0) {
        return child || "";
    }
    if (!child || child.length === 0) {
        return parent;
    }
    if (parent.charAt(parent.length - 1) === "/") {
        return parent + child;
    }
    return parent + "/" + child;
}

function fileStem(name) {
    var slash = name.lastIndexOf("/");
    var base = slash >= 0 ? name.slice(slash + 1) : name;
    var dot = base.lastIndexOf(".");
    return dot > 0 ? base.slice(0, dot) : base;
}

function isNesFile(entry) {
    if (!entry || typeof entry.name !== "string") {
        return false;
    }
    var lower = entry.name.toLowerCase();
    if (lower.slice(-4) !== ".nes") {
        return false;
    }
    if (!entry.info || !entry.info.exists) {
        return false;
    }
    return String(entry.info.type || "").toLowerCase() === "file";
}

function isDirectory(entry) {
    if (!entry || !entry.info || !entry.info.exists) {
        return false;
    }
    return String(entry.info.type || "").toLowerCase() === "directory";
}

function normalizePath(path) {
    return String(path || "").replace(/\/+/g, "/").replace(/\/$/, "");
}

function appStorageDirsFromResult(result) {
    var paths = [];
    externalFilesHintPath = EXTERNAL_FILES_FALLBACK;
    if (!result.success || !result.data) {
        log("GetAppStoragePaths failed: " + resultError(result));
        return paths;
    }
    var internal = firstDefined([result.data.internal, result.data.Internal]);
    if (internal && firstDefined([internal.available, internal.Available])) {
        var internalFiles = String(firstDefined([internal.files, internal.Files]) || "");
        if (internalFiles.length > 0) {
            paths.push({
                label: tr("source_internal"),
                volumeId: String(firstDefined([internal.volume_id, internal.VolumeId, internal.volumeId]) || ""),
                filesRoot: normalizePath(internalFiles)
            });
        }
    }
    var external = firstDefined([result.data.external, result.data.External]) || [];
    for (var i = 0; i < external.length; ++i) {
        var item = external[i];
        if (!item || !firstDefined([item.available, item.Available])) {
            continue;
        }
        var files = String(firstDefined([item.files, item.Files]) || "");
        if (files.length === 0) {
            continue;
        }
        var volumeId = String(firstDefined([item.volume_id, item.VolumeId, item.volumeId]) || "");
        var normalizedFiles = normalizePath(files);
        paths.push({
            label: tr("source_external"),
            volumeId: volumeId,
            filesRoot: normalizedFiles
        });
        if (externalFilesHintPath === EXTERNAL_FILES_FALLBACK) {
            externalFilesHintPath = normalizedFiles;
        }
    }
    return paths;
}

function scanStorageDirectory(root, relativePath, entries, seenPaths) {
    var result = core("StorageList", {
        Location: storageLocation("AppFiles", relativePath, root.volumeId)
    }, SERVICE_TIMEOUT_MS);
    if (!result.success) {
        log("StorageList failed for " + root.filesRoot + "/" + relativePath + ": " + resultError(result));
        return;
    }
    var children = result.data || [];
    children.sort(function (a, b) {
        return String(a.name || "").localeCompare(String(b.name || ""));
    });
    for (var i = 0; i < children.length; ++i) {
        var entry = children[i];
        var name = String(entry.name || "");
        if (name.length === 0) {
            continue;
        }
        var childRelativePath = relativePath.length > 0 ? joinPath(relativePath, name) : name;
        if (isDirectory(entry)) {
            scanStorageDirectory(root, childRelativePath, entries, seenPaths);
            continue;
        }
        if (!isNesFile(entry)) {
            continue;
        }
        var absolutePath = normalizePath(joinPath(root.filesRoot, childRelativePath));
        if (seenPaths[absolutePath]) {
            continue;
        }
        seenPaths[absolutePath] = true;
        entries.push({
            title: fileStem(name),
            fileName: name,
            relativePath: childRelativePath,
            path: absolutePath,
            source: root.label
        });
    }
}

function scanRoms() {
    var entries = [];
    var seenPaths = {};
    var roots = appStorageDirsFromResult(core("GetAppStoragePaths", {}, SERVICE_TIMEOUT_MS));
    for (var i = 0; i < roots.length; ++i) {
        scanStorageDirectory(roots[i], "", entries, seenPaths);
    }
    entries.sort(function (a, b) {
        if (a.title !== b.title) {
            return a.title.localeCompare(b.title);
        }
        return a.path.localeCompare(b.path);
    });
    roms = entries;
}

function showNoRomDialogIfNeeded() {
    if (roms.length !== 0 || coreHandle === 0 || noRomDialogRequestId !== 0) {
        return;
    }
    var message = tr("no_rom_body_prefix") + externalFilesHintPath + tr("no_rom_body_suffix");
    var result = core("ShowMessageDialog", {
        Options: {
            text: tr("no_rom_title"),
            informativeText: message,
            icon: "Information",
            buttons: [
                {text: tr("ok"), role: "Accept"}
            ],
            autoCloseMs: 0
        }
    }, 5000);
    if (!result.success) {
        log("Show no-ROM dialog failed: " + resultError(result));
        return;
    }
    noRomDialogRequestId = parseInt(
                             firstDefined([result.data && result.data.RequestId, result.data && result.data.request_id,
                                           result.data && result.data.requestId, result.data]),
                             10
                         ) || 0;
}

function hideNoRomDialogIfVisible() {
    if (noRomDialogRequestId === 0 || coreHandle === 0) {
        noRomDialogRequestId = 0;
        return;
    }
    core("HideMessageDialog", {RequestId: noRomDialogRequestId}, 500);
    noRomDialogRequestId = 0;
}

function clearRomViews() {
    for (var i = romViewPaths.length - 1; i >= 0; --i) {
        destroyView(romViewPaths[i]);
    }
    romViewPaths = [];
}

function romInstanceId(index) {
    return "rom_" + String(index);
}

function createRomViews() {
    clearRomViews();
    for (var i = 0; i < roms.length; ++i) {
        var instanceId = romInstanceId(i);
        var result = createView(ROM_TEMPLATE_ID, ROM_LIST_PATH, instanceId);
        if (!result.success) {
            log("Create ROM view failed: " + instanceId + ": " + resultError(result));
            clearRomViews();
            return false;
        }
        romViewPaths.push(joinPath(ROM_LIST_PATH, instanceId));
    }
    return true;
}

function refreshMenu() {
    var updates = [];
    var status = roms.length > 0 ? tr("status_select") : tr("status_empty");
    if (loaded && currentRomIndex >= 0 && currentRomIndex < roms.length) {
        status = (paused ? tr("status_paused_prefix") : tr("status_running_prefix")) + roms[currentRomIndex].title;
    }
    updates.push(bindingUpdate(STATUS_PATH, "statusText", status));
    for (var i = 0; i < romViewPaths.length; ++i) {
        updates.push(bindingUpdate(romViewPaths[i], "disabled", "false"));
        updates.push(bindingUpdate(romViewPaths[i] + "/title", "title", roms[i].title));
        updates.push(bindingUpdate(romViewPaths[i] + "/detail", "detail", roms[i].source + " - " + roms[i].relativePath));
    }
    return setBindings(updates, "RefreshMenu");
}

function setMenuVisible(visible) {
    return setBindings([bindingUpdate(MENU_PATH, "menuHidden", visible ? "false" : "true")], "SetMenuVisible");
}

function setActiveSource(sourceName) {
    var result = display("SetActiveSource", {
        OutputName: "",
        SourceName: sourceName
    }, SERVICE_TIMEOUT_MS);
    if (!result.success) {
        log("SetActiveSource failed: " + sourceName + ": " + resultError(result));
    }
}

function setActiveSourceRole(role) {
    var result = display("SetActiveSourceRole", {
        OutputName: "",
        Role: role
    }, SERVICE_TIMEOUT_MS);
    if (!result.success) {
        log("SetActiveSourceRole failed: " + role + ": " + resultError(result));
    }
}

function cancelDisplaySwitchTimer() {
    if (pendingDisplaySwitchTimerId !== 0) {
        stopTimer(pendingDisplaySwitchTimerId);
        pendingDisplaySwitchTimerId = 0;
    }
}

function scheduleDisplaySwitchTimer() {
    cancelDisplaySwitchTimer();
    pendingDisplaySwitchTimerId = startDelayedTimer(DISPLAY_SWITCH_TIMER_NAME, DISPLAY_SWITCH_DELAY_MS);
    return pendingDisplaySwitchTimerId !== 0;
}

function resetGamepadState() {
    gamepadState = {
        up: false,
        down: false,
        left: false,
        right: false,
        a: false,
        b: false,
        select: false,
        start: false,
        x: false
    };
    publishGamepadState();
}

function publishGamepadState() {
    if (nesHandle === 0) {
        return;
    }
    var result = nes("SetGamepadState", {State: gamepadState}, SERVICE_TIMEOUT_MS);
    if (!result.success) {
        log("SetGamepadState failed: " + resultError(result));
    }
}

function stopRuntime() {
    if (nesHandle !== 0) {
        var result = nes("Stop", {}, SERVICE_TIMEOUT_MS);
        if (!result.success) {
            log("NES Stop failed: " + resultError(result));
        }
    }
    loaded = false;
    paused = false;
}

function loadAndStart(index) {
    if (index < 0 || index >= roms.length) {
        return;
    }
    var viewport = getViewFrame(GAME_VIEWPORT_PATH);
    if (!viewport || Number(viewport.width || 0) <= 0 || Number(viewport.height || 0) <= 0) {
        log("Failed to resolve NES game viewport frame");
        return;
    }

    hideNoRomDialogIfVisible();
    cancelDisplaySwitchTimer();
    stopRuntime();
    setMenuVisible(false);

    var rom = roms[index];
    var config = {
        rom_path: rom.path,
        save_path: "",
        display_output_name: "",
        display_source_name: DISPLAY_SOURCE_NAME,
        video_area: {
            x: Math.max(0, Math.floor(Number(viewport.x || 0))),
            y: Math.max(0, Math.floor(Number(viewport.y || 0))),
            width: Math.max(1, Math.floor(Number(viewport.width || 0))),
            height: Math.max(1, Math.floor(Number(viewport.height || 0)))
        },
        video_mode: "Fit",
        audio_mode: "Auto",
        auto_activate_display: false
    };
    var loadResult = nes("Load", {Config: config}, SERVICE_TIMEOUT_MS);
    if (!loadResult.success) {
        log("NES Load failed: " + resultError(loadResult));
        setMenuVisible(true);
        refreshMenu();
        return;
    }
    var startResult = nes("Start", {}, SERVICE_TIMEOUT_MS);
    if (!startResult.success) {
        log("NES Start failed: " + resultError(startResult));
        setMenuVisible(true);
        refreshMenu();
        return;
    }

    loaded = true;
    paused = false;
    currentRomIndex = index;
    if (!scheduleDisplaySwitchTimer()) {
        stopRuntime();
        setMenuVisible(true);
        refreshMenu();
        return;
    }
    log("NES started: " + rom.path);
}

function showMenu() {
    cancelDisplaySwitchTimer();
    resetGamepadState();
    stopRuntime();
    setActiveSourceRole(GUI_DISPLAY_SOURCE_ROLE);

    var previousPath = currentRomIndex >= 0 && currentRomIndex < roms.length ? roms[currentRomIndex].path : "";
    scanRoms();
    if (roms.length > 0) {
        hideNoRomDialogIfVisible();
    }
    currentRomIndex = -1;
    if (previousPath.length > 0) {
        for (var i = 0; i < roms.length; ++i) {
            if (roms[i].path === previousPath) {
                currentRomIndex = i;
                break;
            }
        }
    }
    createRomViews();
    refreshMenu();
    setMenuVisible(true);
    showNoRomDialogIfNeeded();
}

function setButton(action, pressed) {
    if (action === "nes.up.press" || action === "nes.up.release") {
        gamepadState.up = pressed;
    } else if (action === "nes.down.press" || action === "nes.down.release") {
        gamepadState.down = pressed;
    } else if (action === "nes.left.press" || action === "nes.left.release") {
        gamepadState.left = pressed;
    } else if (action === "nes.right.press" || action === "nes.right.release") {
        gamepadState.right = pressed;
    } else if (action === "nes.a.press" || action === "nes.a.release") {
        gamepadState.a = pressed;
    } else if (action === "nes.b.press" || action === "nes.b.release") {
        gamepadState.b = pressed;
    } else if (action === "nes.select.press" || action === "nes.select.release") {
        gamepadState.select = pressed;
    } else if (action === "nes.start.press" || action === "nes.start.release") {
        gamepadState.start = pressed;
    } else {
        return;
    }
    publishGamepadState();
}

function pauseOrResume() {
    if (!loaded) {
        return;
    }
    var result = paused ? nes("Resume", {}, SERVICE_TIMEOUT_MS) : nes("Pause", {}, SERVICE_TIMEOUT_MS);
    if (!result.success) {
        log("Pause/Resume failed: " + resultError(result));
        return;
    }
    paused = !paused;
    refreshMenu();
}

function reset() {
    if (!loaded) {
        return;
    }
    var result = nes("Reset", {}, SERVICE_TIMEOUT_MS);
    if (!result.success) {
        log("Reset failed: " + resultError(result));
    }
}

function romIndexFromPath(path) {
    if (!path || path.indexOf(ROM_LIST_PATH) !== 0) {
        return -1;
    }
    var suffix = path.slice(ROM_LIST_PATH.length);
    if (suffix.charAt(0) === "/") {
        suffix = suffix.slice(1);
    }
    var slash = suffix.indexOf("/");
    var instanceId = slash >= 0 ? suffix.slice(0, slash) : suffix;
    if (instanceId.indexOf("rom_") !== 0) {
        return -1;
    }
    var index = parseInt(instanceId.slice(4), 10);
    if (isNaN(index)) {
        return -1;
    }
    return index;
}

function subscribeActions() {
    for (var i = 0; i < ACTIONS.length; ++i) {
        subscribeAction(ACTIONS[i]);
    }
}

function stopSupportServices() {
    hideNoRomDialogIfVisible();
    cancelDisplaySwitchTimer();
    stopService(nesHandle);
    stopService(displayHandle);
    stopService(timerHandle);
    stopService(guiHandle);
    stopService(coreHandle);
    nesHandle = 0;
    displayHandle = 0;
    timerHandle = 0;
    guiHandle = 0;
    coreHandle = 0;
}

var brookesia_app = globalThis.brookesia_app = {};

brookesia_app.on_start = function () {
    coreHandle = startService("SystemCore");
    guiHandle = startService("SystemGui");
    timerHandle = startService("SystemTimer");
    displayHandle = startService("Display");
    nesHandle = startService("NES");
    if (coreHandle === 0 || guiHandle === 0 || timerHandle === 0 || displayHandle === 0 || nesHandle === 0) {
        log("Required services are unavailable");
        stopSupportServices();
        return false;
    }
    loadI18n();
    subscribeActions();
    showMenu();
    return true;
};

brookesia_app.on_action = function (action, path) {
    if (action === "nes.menu") {
        showMenu();
    } else if (action === "nes.pause") {
        pauseOrResume();
    } else if (action === "nes.reset") {
        reset();
    } else if (action === "nes.rom.select") {
        loadAndStart(romIndexFromPath(path));
    } else if (action.slice(-6) === ".press") {
        setButton(action, true);
    } else if (action.slice(-8) === ".release") {
        setButton(action, false);
    }
    return true;
};

brookesia_app.on_timer = function (timerId, name) {
    if (name === DISPLAY_SWITCH_TIMER_NAME && timerId === pendingDisplaySwitchTimerId) {
        pendingDisplaySwitchTimerId = 0;
        if (loaded) {
            setActiveSource(DISPLAY_SOURCE_NAME);
        }
    }
    return true;
};

brookesia_app.on_stop = function () {
    resetGamepadState();
    stopRuntime();
    setActiveSourceRole(GUI_DISPLAY_SOURCE_ROLE);
    clearRomViews();
    stopSupportServices();
    roms = [];
    currentRomIndex = -1;
    loaded = false;
    paused = false;
    return true;
};
