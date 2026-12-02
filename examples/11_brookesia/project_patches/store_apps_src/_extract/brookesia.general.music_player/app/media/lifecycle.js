import { createI18nBundle } from "../common/i18n.js";

var coreHandle = 0;
var guiHandle = 0;
var audioHandle = 0;
var playbackEventHandle = 0;

var PLAYLIST_PATH = "/music_player/page/playlist_panel/playlist";
var TRACK_NAME_PATH = "/music_player/page/now_playing/track_name";
var STATUS_PATH = "/music_player/page/now_playing/status";
var PLAY_PAUSE_LABEL_PATH = "/music_player/page/now_playing/controls/play_pause/label";
var PREV_BUTTON_PATH = "/music_player/page/now_playing/controls/prev";
var PLAY_BUTTON_PATH = "/music_player/page/now_playing/controls/play_pause";
var NEXT_BUTTON_PATH = "/music_player/page/now_playing/controls/next";

var TRACK_TEMPLATE_ID = "music_track_item";
var TRACK_ID_PREFIX = "track_";
var MUSIC_DIR = "music";
var ACTION_PREV = "music.prev";
var ACTION_PLAY_PAUSE = "music.play_pause";
var ACTION_NEXT = "music.next";
var ACTION_TRACK_SELECT = "music.track.select";
var LOG_PREFIX = "[MusicPlayer] ";
var SERVICE_TIMEOUT_MS = 3000;

var ENABLED_OPACITY = 255;
var DISABLED_OPACITY = 120;

var tracks = [];
var playlistPaths = [];
var currentIndex = -1;
var audioAvailable = false;
var playing = false;
var paused = false;
var externalMusicHintPaths = [];
var noMp3DialogShown = false;

var i18n = createI18nBundle(function (name, params, timeoutMs) {
    return gui(name, params, timeoutMs);
}, "musicPlayer.i18n");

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

function audio(name, params, timeoutMs) {
    if (audioHandle === 0) {
        return {success: false, error: "AudioPlayback service is not running"};
    }
    return call(audioHandle, name, params, timeoutMs);
}

function bindingUpdate(path, key, value) {
    return {
        Path: path,
        Key: key,
        Value: String(value)
    };
}

function applyBindings(updates) {
    if (updates.length === 0) {
        return {success: true};
    }
    return gui("ExecuteBatch", {
        Commands: [
            {
                Name: "SetBindings",
                Params: {
                    Updates: updates
                }
            }
        ]
    });
}

function setText(path, text) {
    applyBindings([bindingUpdate(path, "labelProps.text", text)]);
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

function storageUrl(kind, relativePath, volumeId) {
    return {
        "$brookesiaStorageUrl": storageLocation(kind, relativePath, volumeId)
    };
}

function trackInstanceId(index) {
    return TRACK_ID_PREFIX + String(index);
}

function joinPath(parent, child) {
    if (parent.length > 0 && parent.charAt(parent.length - 1) === "/") {
        return parent + child;
    }
    return parent + "/" + child;
}

function normalizePath(path) {
    return String(path || "").replace(/\/+/g, "/").replace(/\/$/, "");
}

function fileStem(name) {
    var slash = name.lastIndexOf("/");
    var base = slash >= 0 ? name.slice(slash + 1) : name;
    var dot = base.lastIndexOf(".");
    return dot > 0 ? base.slice(0, dot) : base;
}

function isMp3File(entry) {
    if (!entry || typeof entry.name !== "string") {
        return false;
    }
    var lower = entry.name.toLowerCase();
    if (lower.slice(-4) !== ".mp3") {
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

function volumeFilesPath(volume) {
    if (!volume) {
        return "";
    }
    var files = firstDefined([volume.files, volume.Files]);
    if (typeof files === "string") {
        return files;
    }
    if (files && typeof files === "object") {
        return String(firstDefined([files.path, files.Path, files.root_path, files.RootPath]) || "");
    }
    return String(firstDefined([volume.path, volume.Path, volume.root_path, volume.RootPath]) || "");
}

function makeStorageRoot(kind, volumeId, relativeRoot, source, external, realPath) {
    return {
        kind: kind,
        volumeId: volumeId || "",
        relativeRoot: relativeRoot || "",
        source: source,
        external: external === true,
        realPath: realPath || ""
    };
}

function appStorageRootsFromResult(result) {
    var roots = [];
    if (!result.success || !result.data) {
        log("GetAppStoragePaths failed: " + resultError(result));
        return roots;
    }

    var internal = firstDefined([result.data.internal, result.data.Internal]);
    if (internal && firstDefined([internal.available, internal.Available])) {
        roots.push(
            makeStorageRoot(
                "AppFiles",
                String(firstDefined([internal.volume_id, internal.VolumeId, internal.volumeId]) || ""),
                "",
                tr("source_app_files"),
                false,
                volumeFilesPath(internal)
            )
        );
    }

    var external = firstDefined([result.data.external, result.data.External]) || [];
    for (var i = 0; i < external.length; ++i) {
        var item = external[i];
        if (!item || !firstDefined([item.available, item.Available])) {
            continue;
        }
        roots.push(
            makeStorageRoot(
                "AppFiles",
                String(firstDefined([item.volume_id, item.VolumeId, item.volumeId]) || ""),
                "",
                tr("source_app_files"),
                true,
                volumeFilesPath(item)
            )
        );
    }
    return roots;
}

function publicMusicRootsFromResult(result) {
    var roots = [];
    if (!result.success || !result.data) {
        log("GetPublicStoragePaths failed: " + resultError(result));
        return roots;
    }

    var internal = firstDefined([result.data.internal, result.data.Internal]);
    if (internal && firstDefined([internal.available, internal.Available])) {
        roots.push(
            makeStorageRoot(
                "Music",
                String(firstDefined([internal.volume_id, internal.VolumeId, internal.volumeId]) || ""),
                "",
                tr("source_public_music"),
                false,
                volumeFilesPath(internal)
            )
        );
    }

    var external = firstDefined([result.data.external, result.data.External]) || [];
    for (var i = 0; i < external.length; ++i) {
        var item = external[i];
        if (!item || !firstDefined([item.available, item.Available])) {
            continue;
        }
        roots.push(
            makeStorageRoot(
                "Music",
                String(firstDefined([item.volume_id, item.VolumeId, item.volumeId]) || ""),
                "",
                tr("source_public_music"),
                true,
                volumeFilesPath(item)
            )
        );
    }
    return roots;
}

function scanTrackDirectory(root, relativePath, collected, seen) {
    var locationPath = relativePath;
    if (root.relativeRoot.length > 0) {
        locationPath = relativePath.length > 0 ? joinPath(root.relativeRoot, relativePath) : root.relativeRoot;
    }
    var result = core("StorageList", {
        Location: storageLocation(root.kind, locationPath, root.volumeId)
    }, SERVICE_TIMEOUT_MS);
    if (!result.success) {
        log("StorageList failed for " + root.kind + "/" + root.volumeId + "/" + locationPath + ": " +
            resultError(result));
        return;
    }

    var entries = result.data || [];
    entries.sort(function (a, b) {
        return String(a.name || "").localeCompare(String(b.name || ""));
    });
    for (var i = 0; i < entries.length; ++i) {
        var entry = entries[i];
        var name = String(entry.name || "");
        if (name.length === 0) {
            continue;
        }
        var childRelativePath = relativePath.length > 0 ? joinPath(relativePath, name) : name;
        if (isDirectory(entry)) {
            scanTrackDirectory(root, childRelativePath, collected, seen);
            continue;
        }
        if (!isMp3File(entry)) {
            continue;
        }
        var key = root.kind + "|" + root.volumeId + "|" + childRelativePath;
        if (seen[key]) {
            continue;
        }
        seen[key] = true;
        collected.push({
            title: fileStem(name),
            fileName: name,
            kind: root.kind,
            volumeId: root.volumeId,
            relativePath: childRelativePath,
            source: root.source
        });
    }
}

function scanTracks() {
    tracks = [];
    currentIndex = -1;
    externalMusicHintPaths = [];
    var roots = [];
    var seen = {};

    roots = roots.concat(appStorageRootsFromResult(core("GetAppStoragePaths", {}, SERVICE_TIMEOUT_MS)));
    roots = roots.concat(publicMusicRootsFromResult(core("GetPublicStoragePaths", {}, SERVICE_TIMEOUT_MS)));

    for (var i = 0; i < roots.length; ++i) {
        if (roots[i].external && roots[i].realPath.length > 0) {
            externalMusicHintPaths.push(roots[i].realPath);
        }
        scanTrackDirectory(roots[i], "", tracks, seen);
    }

    tracks.sort(function (left, right) {
        var titleCompare = String(left.title || "").localeCompare(String(right.title || ""));
        if (titleCompare !== 0) {
            return titleCompare;
        }
        if (left.kind !== right.kind) {
            return left.kind === "AppFiles" ? -1 : 1;
        }
        var volumeCompare = String(left.volumeId || "").localeCompare(String(right.volumeId || ""));
        if (volumeCompare !== 0) {
            return volumeCompare;
        }
        return normalizePath(left.relativePath || "").localeCompare(normalizePath(right.relativePath || ""));
    });

    for (var index = 0; index < tracks.length; ++index) {
        if (!tracks[index].fileName) {
            tracks[index].fileName = fileStem(tracks[index].relativePath);
        }
    }
    if (tracks.length > 0) {
        currentIndex = 0;
        noMp3DialogShown = false;
    }
    return true;
}

function showNoMp3DialogIfNeeded() {
    if (noMp3DialogShown || tracks.length > 0 || externalMusicHintPaths.length === 0 || coreHandle === 0) {
        return;
    }
    noMp3DialogShown = true;
    var path = externalMusicHintPaths[0];
    var result = core("ShowMessageDialog", {
        Options: {
            text: tr("no_music_dialog_title"),
            informativeText: tr("no_music_dialog_body_prefix") + path + tr("no_music_dialog_body_suffix"),
            icon: "Information",
            buttons: [
                {text: tr("ok"), role: "Accept"}
            ],
            autoCloseMs: 0
        }
    }, SERVICE_TIMEOUT_MS);
    if (!result.success) {
        log("Show no-MP3 dialog failed: " + resultError(result));
    }
}

function clearPlaylistViews() {
    for (var i = playlistPaths.length - 1; i >= 0; --i) {
        gui("DestroyView", {Path: playlistPaths[i]});
    }
    playlistPaths = [];
}

function createPlaylistViews() {
    clearPlaylistViews();
    for (var i = 0; i < tracks.length; ++i) {
        var instanceId = trackInstanceId(i);
        var result = gui("CreateView", {
            TemplateId: TRACK_TEMPLATE_ID,
            ParentPath: PLAYLIST_PATH,
            InstanceId: instanceId
        });
        if (!result.success) {
            log("CreateView failed for " + instanceId + ": " + resultError(result));
            setText(STATUS_PATH, tr("playlist_ui_error"));
            return false;
        }
        playlistPaths.push(joinPath(PLAYLIST_PATH, instanceId));
    }
    return true;
}

function statusText() {
    if (tracks.length === 0) {
        return tr("no_mp3");
    }
    if (!audioAvailable) {
        return tr("audio_unavailable");
    }
    if (playing) {
        return tr("playing");
    }
    if (paused) {
        return tr("paused");
    }
    return tr("ready");
}

function refreshUi() {
    var updates = [];
    var controlsEnabled = audioAvailable && tracks.length > 0;
    var status = statusText();
    var trackName = (currentIndex >= 0 && currentIndex < tracks.length) ? tracks[currentIndex].title : tr("no_music");

    updates.push(bindingUpdate(TRACK_NAME_PATH, "labelProps.text", trackName));
    updates.push(bindingUpdate(STATUS_PATH, "labelProps.text", status));
    updates.push(bindingUpdate(PLAY_PAUSE_LABEL_PATH, "labelProps.text", playing ? tr("pause") :
                               (paused ? tr("resume") : tr("play"))));

    var controlPaths = [PREV_BUTTON_PATH, PLAY_BUTTON_PATH, NEXT_BUTTON_PATH];
    for (var i = 0; i < controlPaths.length; ++i) {
        updates.push(bindingUpdate(controlPaths[i], "commonProps.disabled", !controlsEnabled));
        updates.push(bindingUpdate(controlPaths[i], "style.opacity", controlsEnabled ? ENABLED_OPACITY : DISABLED_OPACITY));
    }

    for (var index = 0; index < playlistPaths.length; ++index) {
        var selected = currentIndex === index;
        updates.push(bindingUpdate(playlistPaths[index], "disabled", !audioAvailable));
        updates.push(bindingUpdate(playlistPaths[index] + "/title", "title", tracks[index].title));
        updates.push(bindingUpdate(playlistPaths[index] + "/detail", "detail", selected ? status : tracks[index].fileName));
    }

    var result = applyBindings(updates);
    if (!result.success) {
        log("Refresh UI failed: " + resultError(result));
    }
}

function playTrack(index) {
    if (!audioAvailable || index < 0 || index >= tracks.length) {
        refreshUi();
        return;
    }
    var result = audio("Play", {
        Url: storageUrl(tracks[index].kind, tracks[index].relativePath, tracks[index].volumeId),
        Config: {
            interrupt: true,
            delay_ms: 0,
            loop_count: 0,
            loop_interval_ms: 0,
            timeout_ms: 0
        }
    }, 3000);
    if (!result.success) {
        log("Play failed: " + resultError(result));
        playing = false;
        paused = false;
        refreshUi();
        return;
    }
    currentIndex = index;
    playing = true;
    paused = false;
    refreshUi();
}

function pauseOrResume() {
    if (!audioAvailable || tracks.length === 0) {
        refreshUi();
        return;
    }
    if (currentIndex < 0) {
        currentIndex = 0;
    }
    if (playing) {
        var pauseResult = audio("Pause", {});
        if (pauseResult.success) {
            playing = false;
            paused = true;
        } else {
            log("Pause failed: " + resultError(pauseResult) + "; replaying current track");
            playing = false;
            paused = false;
            playTrack(currentIndex);
            return;
        }
        refreshUi();
        return;
    }
    if (paused) {
        var resumeResult = audio("Resume", {});
        if (resumeResult.success) {
            playing = true;
            paused = false;
            refreshUi();
        } else {
            log("Resume failed: " + resultError(resumeResult));
            playTrack(currentIndex);
        }
        return;
    }
    playTrack(currentIndex);
}

function playPrevious() {
    if (tracks.length === 0) {
        refreshUi();
        return;
    }
    var current = currentIndex >= 0 ? currentIndex : 0;
    playTrack(current === 0 ? tracks.length - 1 : current - 1);
}

function playNext() {
    if (tracks.length === 0) {
        refreshUi();
        return;
    }
    var current = currentIndex >= 0 ? currentIndex : 0;
    playTrack((current + 1) % tracks.length);
}

function trackIndexFromPath(path) {
    if (typeof path !== "string") {
        return -1;
    }
    var prefix = PLAYLIST_PATH + "/";
    if (path.indexOf(prefix) !== 0) {
        return -1;
    }
    var suffix = path.slice(prefix.length);
    var slash = suffix.indexOf("/");
    var instanceId = slash >= 0 ? suffix.slice(0, slash) : suffix;
    if (instanceId.indexOf(TRACK_ID_PREFIX) !== 0) {
        return -1;
    }
    var parsed = parseInt(instanceId.slice(TRACK_ID_PREFIX.length), 10);
    return isNaN(parsed) ? -1 : parsed;
}

function subscribeAction(action) {
    var result = gui("SubscribeAction", {Action: action});
    if (!result.success) {
        log("SubscribeAction failed: " + action + ": " + resultError(result));
    }
}

function subscribeActions() {
    subscribeAction(ACTION_PREV);
    subscribeAction(ACTION_PLAY_PAUSE);
    subscribeAction(ACTION_NEXT);
    subscribeAction(ACTION_TRACK_SELECT);
}

function subscribePlaybackEvent() {
    if (audioHandle === 0) {
        return;
    }
    try {
        playbackEventHandle = brookesia.subscribe_event(audioHandle, "PlayStateChanged") || 0;
    } catch (error) {
        log("Subscribe playback event failed: " + errorText(error));
    }
}

function stopAudio() {
    if (!audioAvailable || audioHandle === 0) {
        return;
    }
    audio("Stop", {});
}

function stopSupportServices() {
    if (playbackEventHandle !== 0) {
        try {
            brookesia.unsubscribe_event(playbackEventHandle);
        } catch (error) {
            log("Unsubscribe playback event failed: " + errorText(error));
        }
        playbackEventHandle = 0;
    }
    stopService(audioHandle);
    stopService(guiHandle);
    stopService(coreHandle);
    audioHandle = 0;
    guiHandle = 0;
    coreHandle = 0;
}

var brookesia_app = globalThis.brookesia_app = {};

brookesia_app.on_start = function () {
    log("Music Player starting");
    coreHandle = startService("SystemCore");
    guiHandle = startService("SystemGui");
    audioHandle = startService("AudioPlayback");
    audioAvailable = audioHandle !== 0;
    loadI18n();
    subscribePlaybackEvent();
    subscribeActions();
    scanTracks();
    createPlaylistViews();
    refreshUi();
    showNoMp3DialogIfNeeded();
    return true;
};

brookesia_app.on_action = function (action, path) {
    if (action === ACTION_PREV) {
        playPrevious();
        return true;
    }
    if (action === ACTION_PLAY_PAUSE) {
        pauseOrResume();
        return true;
    }
    if (action === ACTION_NEXT) {
        playNext();
        return true;
    }
    if (action === ACTION_TRACK_SELECT) {
        var index = trackIndexFromPath(path);
        if (index >= 0) {
            playTrack(index);
        }
        return true;
    }
    return true;
};

brookesia_app.on_event = function (serviceName, eventName, itemsJson) {
    if (serviceName !== "AudioPlayback" || eventName !== "PlayStateChanged") {
        return true;
    }
    var items = {};
    try {
        items = JSON.parse(itemsJson || "{}");
    } catch (error) {
        log("Invalid playback event payload: " + errorText(error));
        return true;
    }

    if (items.State === "Playing") {
        playing = true;
        paused = false;
    } else if (items.State === "Paused") {
        playing = false;
        paused = true;
    } else if (items.State === "Idle") {
        playing = false;
        paused = false;
    }
    refreshUi();
    return true;
};

brookesia_app.on_stop = function () {
    stopAudio();
    clearPlaylistViews();
    stopSupportServices();
    tracks = [];
    currentIndex = -1;
    playing = false;
    paused = false;
    audioAvailable = false;
    externalMusicHintPaths = [];
    noMp3DialogShown = false;
    return true;
};
