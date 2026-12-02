import { createI18nBundle } from "../common/i18n.js";

var coreHandle = 0;
var guiHandle = 0;
var timerHandle = 0;
var storageHandle = 0;
var displayHandle = 0;
var audioHandle = 0;
var coreEventHandle = 0;
var gestureEventHandle = 0;

var BOARD_PATH = "/game_2048/page/board";
var BACKGROUND_LAYER_PATH = BOARD_PATH + "/background_layer";
var TILE_LAYER_PATH = BOARD_PATH + "/tile_layer";
var TILE_TEMPLATE_ID = "tile_template";
var ACTION_NEW = "game2048.new";
var SIZE = 4;
var LOG_PREFIX = "[Game2048] ";

var TIMER_MEASURE = "measure_board";
var TIMER_SETTLE = "settle_move";
var MOVE_DURATION_MS = 155;
var MOVE_SETTLE_DELAY_MS = 185;
var MEASURE_RETRY_DELAY_MS = 30;
var MAX_MEASURE_ATTEMPTS = 8;
var AUDIO_PLAY_SUBMIT_TIMEOUT_MS = 1500;

var RAW_STORAGE_NAMESPACE = "brookesia.general.2048";
var RAW_BEST_SCORE_KEY = "BestScore";
var storageNamespace = "";
var bestScoreKey = "";
var WIN_TILE_VALUE = 2048;

var board = [];
var tiles = {};
var nextTileId = 1;
var score = 0;
var bestScore = 0;
var lastMoveGain = null;
var randomSeed = 0x20482048;
var cellFrames = [];
var cellsReady = false;
var measureAttempts = 0;
var measureRetryTimerId = 0;
var settleTimerId = 0;
var pendingMove = null;
var animating = false;
var statusOverride = "";
var wonThisGame = false;
var winDialogRequestId = 0;
var displayOutputName = "";
var displayOutputId = 0;
var audioAvailable = false;

var COLORS = {
    2: {bg: "#eee4da", color: "#776e65"},
    4: {bg: "#ede0c8", color: "#776e65"},
    8: {bg: "#f2b179", color: "#f9f6f2"},
    16: {bg: "#f59563", color: "#f9f6f2"},
    32: {bg: "#f67c5f", color: "#f9f6f2"},
    64: {bg: "#f65e3b", color: "#f9f6f2"},
    128: {bg: "#edcf72", color: "#f9f6f2"},
    256: {bg: "#edcc61", color: "#f9f6f2"},
    512: {bg: "#edc850", color: "#f9f6f2"},
    1024: {bg: "#edc53f", color: "#f9f6f2"},
    2048: {bg: "#edc22e", color: "#f9f6f2"}
};

var i18n = createI18nBundle(function (name, params, timeoutMs) {
    return gui(name, params, timeoutMs);
}, "app2048.i18n");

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

function storage(name, params, timeoutMs) {
    if (storageHandle === 0) {
        return {success: false, error: "Storage service is not running"};
    }
    return call(storageHandle, name, params, timeoutMs);
}

function display(name, params, timeoutMs) {
    if (displayHandle === 0) {
        return {success: false, error: "Display service is not running"};
    }
    return call(displayHandle, name, params, timeoutMs);
}

function audio(name, params, timeoutMs) {
    if (audioHandle === 0) {
        return {success: false, error: "AudioPlayback service is not running"};
    }
    return call(audioHandle, name, params, timeoutMs);
}

function audioAsync(name, params, timeoutMs) {
    if (audioHandle === 0) {
        return Promise.resolve({success: false, error: "AudioPlayback service is not running"});
    }
    return callAsync(audioHandle, name, params, timeoutMs);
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

function startViewAnimation(path, animation, context) {
    var result = gui("StartViewAnimation", {
        Path: path,
        Animation: animation
    });
    if (!result.success) {
        log((context || "StartViewAnimation") + " failed: " + path + ": " + resultError(result));
    }
    return result;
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
    return result.data || 0;
}

function stopTimer(timerId) {
    if (timerId === 0 || timerHandle === 0) {
        return;
    }
    timer("Stop", {TimerId: timerId});
}

function rand() {
    randomSeed = (randomSeed * 1103515245 + 12345) & 0x7fffffff;
    return randomSeed;
}

function index(row, col) {
    return row * SIZE + col;
}

function rowOf(cellIndex) {
    return Math.floor(cellIndex / SIZE);
}

function colOf(cellIndex) {
    return cellIndex % SIZE;
}

function cellPath(cellIndex) {
    return BACKGROUND_LAYER_PATH + "/cell_" + cellIndex;
}

function tilePath(tileId) {
    return TILE_LAYER_PATH + "/tile_" + tileId;
}

function tileVisualPath(tile) {
    return tile.path + "/visual";
}

function tileValuePath(tile) {
    return tileVisualPath(tile) + "/value";
}

function resetBoardArray() {
    board = [];
    for (var i = 0; i < SIZE * SIZE; ++i) {
        board.push(0);
    }
}

function tileStyle(value) {
    return COLORS[value] || {bg: "#3c3a32", color: "#f9f6f2"};
}

function boardValueAt(cellIndex) {
    var tileId = board[cellIndex] || 0;
    if (tileId === 0 || !tiles[tileId]) {
        return 0;
    }
    return tiles[tileId].value;
}

function canMove() {
    if (emptyIndexes().length > 0) {
        return true;
    }
    for (var row = 0; row < SIZE; ++row) {
        for (var col = 0; col < SIZE; ++col) {
            var value = boardValueAt(index(row, col));
            if (col + 1 < SIZE && value === boardValueAt(index(row, col + 1))) {
                return true;
            }
            if (row + 1 < SIZE && value === boardValueAt(index(row + 1, col))) {
                return true;
            }
        }
    }
    return false;
}

function statusText() {
    if (statusOverride.length > 0) {
        return statusOverride;
    }
    if (!cellsReady) {
        return tr("preparing_board");
    }
    if (!canMove()) {
        return tr("game_over");
    }
    if (lastMoveGain !== null) {
        return "+" + lastMoveGain;
    }
    return tr("status_swipe");
}

function renderHeader() {
    setBindings([
        bindingUpdate("/game_2048/page/header/score_box/value", "labelProps.text", score),
        bindingUpdate("/game_2048/page/header/best_box/value", "labelProps.text", bestScore),
        bindingUpdate("/game_2048/page/header/title_box/status", "labelProps.text", statusText())
    ], "Render header");
}

function isValidFrame(frame) {
    return frame &&
           frame.width !== undefined &&
           frame.height !== undefined &&
           frame.width > 0 &&
           frame.height > 0;
}

function measureCells() {
    var frames = [];
    for (var i = 0; i < SIZE * SIZE; ++i) {
        var frame = getViewFrame(cellPath(i));
        if (!isValidFrame(frame)) {
            return false;
        }
        frames.push({
            x: Math.round(frame.x || 0),
            y: Math.round(frame.y || 0),
            width: Math.round(frame.width),
            height: Math.round(frame.height)
        });
    }
    cellFrames = frames;
    cellsReady = true;
    measureAttempts = 0;
    return true;
}

function scheduleMeasureRetry() {
    if (measureRetryTimerId !== 0) {
        return;
    }
    ++measureAttempts;
    statusOverride = measureAttempts >= MAX_MEASURE_ATTEMPTS ? tr("board_unavailable") : tr("preparing_board");
    renderHeader();
    if (measureAttempts >= MAX_MEASURE_ATTEMPTS) {
        return;
    }
    if (timerHandle === 0) {
        log("SystemTimer unavailable; cannot retry board measurement");
        return;
    }
    measureRetryTimerId = startDelayedTimer(TIMER_MEASURE, MEASURE_RETRY_DELAY_MS);
}

function ensureCellsReady() {
    if (cellsReady) {
        return true;
    }
    if (measureCells()) {
        statusOverride = "";
        renderHeader();
        return true;
    }
    scheduleMeasureRetry();
    return false;
}

function frameForCell(cellIndex) {
    if (cellIndex < 0 || cellIndex >= cellFrames.length) {
        return null;
    }
    return cellFrames[cellIndex];
}

function updateTileView(tile) {
    var frame = frameForCell(index(tile.row, tile.col));
    if (!frame) {
        return;
    }
    var style = tileStyle(tile.value);
    setBindings([
        bindingUpdate(tile.path, "commonProps.hidden", false),
        bindingUpdate(tile.path, "placement.x", frame.x),
        bindingUpdate(tile.path, "placement.y", frame.y),
        bindingUpdate(tile.path, "placement.width", frame.width),
        bindingUpdate(tile.path, "placement.height", frame.height),
        bindingUpdate(tileVisualPath(tile), "placement.x", 0),
        bindingUpdate(tileVisualPath(tile), "placement.y", 0),
        bindingUpdate(tileVisualPath(tile), "placement.width", frame.width),
        bindingUpdate(tileVisualPath(tile), "placement.height", frame.height),
        bindingUpdate(tileVisualPath(tile), "style.bgColor", style.bg),
        bindingUpdate(tileValuePath(tile), "labelProps.text", tile.value),
        bindingUpdate(tileValuePath(tile), "style.textColor", style.color)
    ], "Update tile");
}

function positionAnimation(id, property, to, duration) {
    return {
        id: id,
        trigger: "manual",
        property: property,
        fromMode: "current",
        from: 0,
        toMode: "absolute",
        to: to,
        duration: duration,
        delay: 0,
        easing: "easeOut",
        repeat: 0,
        playback: false
    };
}

function createTile(row, col, value, animate) {
    if (!ensureCellsReady()) {
        return null;
    }
    var id = nextTileId++;
    var instanceId = "tile_" + id;
    var path = tilePath(id);
    var created = createView(TILE_TEMPLATE_ID, TILE_LAYER_PATH, instanceId);
    if (!created.success) {
        log("Create tile failed: " + resultError(created));
        return null;
    }
    var tile = {
        id: id,
        value: value,
        row: row,
        col: col,
        path: path
    };
    tiles[id] = tile;
    board[index(row, col)] = id;
    updateTileView(tile);
    return tile;
}

function clearTileViews() {
    var updates = [];
    for (var key in tiles) {
        if (Object.prototype.hasOwnProperty.call(tiles, key)) {
            var tile = tiles[key];
            updates.push(bindingUpdate(tile.path, "commonProps.hidden", true));
            updates.push(bindingUpdate(tileValuePath(tile), "labelProps.text", ""));
        }
    }
    if (updates.length > 0) {
        setBindings(updates, "Clear old tiles");
    }
}

function destroyTile(tileId) {
    var tile = tiles[tileId];
    if (!tile) {
        return;
    }
    destroyView(tile.path);
    delete tiles[tileId];
}

function destroyAllTiles() {
    for (var key in tiles) {
        if (Object.prototype.hasOwnProperty.call(tiles, key)) {
            destroyTile(key);
        }
    }
    tiles = {};
}

function emptyIndexes() {
    var indexes = [];
    for (var i = 0; i < board.length; ++i) {
        if (!board[i]) {
            indexes.push(i);
        }
    }
    return indexes;
}

function addRandomTile(animate) {
    var empty = emptyIndexes();
    if (empty.length === 0) {
        return null;
    }
    var picked = empty[rand() % empty.length];
    var value = (rand() % 10) === 0 ? 4 : 2;
    return createTile(rowOf(picked), colOf(picked), value, animate);
}

function makeKvName(functionName, parts, fallbackName) {
    var result = storage(functionName, {
        Parts: parts,
        Separator: "."
    }, 1000);
    if (!result.success || !result.data || typeof result.data.name !== "string" || result.data.name.length === 0) {
        log("Failed to generate " + functionName + " for " + fallbackName + ": " + resultError(result));
        return "";
    }
    if (result.data.hashed && result.data.warning) {
        log(result.data.warning);
    }
    return result.data.name;
}

function initializeStorageKvNames() {
    storageNamespace = makeKvName("MakeKVNamespace", [RAW_STORAGE_NAMESPACE], RAW_STORAGE_NAMESPACE);
    bestScoreKey = makeKvName("MakeKVKey", [RAW_BEST_SCORE_KEY], RAW_BEST_SCORE_KEY);
    if (storageNamespace.length === 0 || bestScoreKey.length === 0) {
        log("Best score KV is unavailable");
        storageNamespace = "";
        bestScoreKey = "";
    }
}

function loadBestScore() {
    if (storageNamespace.length === 0 || bestScoreKey.length === 0) {
        bestScore = 0;
        return;
    }
    var result = storage("KVGet", {
        Nspace: storageNamespace,
        Keys: [bestScoreKey]
    }, 1000);
    if (!result.success || !result.data || result.data[bestScoreKey] === undefined) {
        bestScore = 0;
        return;
    }
    bestScore = Math.max(0, parseInt(result.data[bestScoreKey], 10) || 0);
}

function saveBestScore() {
    if (storageNamespace.length === 0 || bestScoreKey.length === 0) {
        return;
    }
    var pairs = {};
    pairs[bestScoreKey] = bestScore;
    var result = storage("KVSet", {
        Nspace: storageNamespace,
        KeyValuePairs: pairs
    }, 1000);
    if (!result.success) {
        log("Failed to save best score to KV: " + resultError(result));
    }
}

function cancelPendingMove() {
    if (settleTimerId !== 0) {
        stopTimer(settleTimerId);
        settleTimerId = 0;
    }
    pendingMove = null;
    animating = false;
}

function newGame() {
    cancelPendingMove();
    if (!ensureCellsReady()) {
        return;
    }
    hideWinDialogIfVisible();
    clearTileViews();
    destroyAllTiles();
    score = 0;
    lastMoveGain = null;
    statusOverride = "";
    wonThisGame = false;
    resetBoardArray();
    addRandomTile(true);
    addRandomTile(true);
    renderHeader();
}

function boardIndexFor(direction, offset, linePos) {
    if (direction === "left") {
        return index(offset, linePos);
    }
    if (direction === "right") {
        return index(offset, SIZE - 1 - linePos);
    }
    if (direction === "up") {
        return index(linePos, offset);
    }
    return index(SIZE - 1 - linePos, offset);
}

function readLineEntries(direction, offset) {
    var entries = [];
    for (var linePos = 0; linePos < SIZE; ++linePos) {
        var boardIndex = boardIndexFor(direction, offset, linePos);
        var tileId = board[boardIndex] || 0;
        if (tileId !== 0 && tiles[tileId]) {
            entries.push({
                id: tileId,
                value: tiles[tileId].value,
                index: boardIndex,
                linePos: linePos
            });
        }
    }
    return entries;
}

function pushMove(moves, tileId, fromIndex, toIndex) {
    if (fromIndex === toIndex) {
        return;
    }
    moves.push({
        id: tileId,
        fromIndex: fromIndex,
        toIndex: toIndex
    });
}

function buildLinePlan(entries, direction, offset) {
    var finalIds = [];
    var gained = 0;
    var moves = [];
    var merges = [];
    var targetPos = 0;

    for (var i = 0; i < entries.length; ++i) {
        var current = entries[i];
        if (i + 1 < entries.length && current.value === entries[i + 1].value) {
            var next = entries[i + 1];
            var targetIndex = boardIndexFor(direction, offset, targetPos);
            var mergedValue = current.value * 2;
            finalIds.push(current.id);
            pushMove(moves, current.id, current.index, targetIndex);
            pushMove(moves, next.id, next.index, targetIndex);
            merges.push({
                survivorId: current.id,
                removedId: next.id,
                targetIndex: targetIndex,
                value: mergedValue
            });
            gained += mergedValue;
            ++i;
        } else {
            targetIndex = boardIndexFor(direction, offset, targetPos);
            finalIds.push(current.id);
            pushMove(moves, current.id, current.index, targetIndex);
        }
        ++targetPos;
    }

    while (finalIds.length < SIZE) {
        finalIds.push(0);
    }

    return {
        finalIds: finalIds,
        gained: gained,
        moves: moves,
        merges: merges
    };
}

function buildMovePlan(direction) {
    var finalBoard = [];
    var moves = [];
    var merges = [];
    var gained = 0;

    for (var i = 0; i < SIZE * SIZE; ++i) {
        finalBoard.push(0);
    }

    for (var offset = 0; offset < SIZE; ++offset) {
        var linePlan = buildLinePlan(readLineEntries(direction, offset), direction, offset);
        gained += linePlan.gained;
        moves = moves.concat(linePlan.moves);
        merges = merges.concat(linePlan.merges);
        for (var linePos = 0; linePos < SIZE; ++linePos) {
            finalBoard[boardIndexFor(direction, offset, linePos)] = linePlan.finalIds[linePos];
        }
    }

    return {
        changed: board.join(",") !== finalBoard.join(","),
        finalBoard: finalBoard,
        moves: moves,
        merges: merges,
        gained: gained
    };
}

function animateTileMove(moveItem) {
    var tile = tiles[moveItem.id];
    var targetFrame = frameForCell(moveItem.toIndex);
    if (!tile || !targetFrame) {
        return;
    }
    var fromFrame = frameForCell(moveItem.fromIndex);
    var seq = String(moveItem.id) + "_" + String(moveItem.toIndex) + "_" + String(rand());
    if (!fromFrame || fromFrame.x !== targetFrame.x) {
        startViewAnimation(
            tile.path,
            positionAnimation("tile_move_x_" + seq, "x", targetFrame.x, MOVE_DURATION_MS),
            "Tile x move animation"
        );
    }
    if (!fromFrame || fromFrame.y !== targetFrame.y) {
        startViewAnimation(
            tile.path,
            positionAnimation("tile_move_y_" + seq, "y", targetFrame.y, MOVE_DURATION_MS),
            "Tile y move animation"
        );
    }
}

function animateMove(plan) {
    for (var i = 0; i < plan.moves.length; ++i) {
        animateTileMove(plan.moves[i]);
    }
}

function scheduleSettle() {
    if (timerHandle === 0) {
        log("SystemTimer unavailable; settling move immediately");
        settlePendingMove();
        return;
    }
    settleTimerId = startDelayedTimer(TIMER_SETTLE, MOVE_SETTLE_DELAY_MS);
    if (settleTimerId === 0) {
        settlePendingMove();
    }
}

function updateTilesAfterSettle() {
    for (var i = 0; i < board.length; ++i) {
        var tileId = board[i] || 0;
        var tile = tiles[tileId];
        if (!tile) {
            continue;
        }
        tile.row = rowOf(i);
        tile.col = colOf(i);
        updateTileView(tile);
    }
}

function settlePendingMove() {
    settleTimerId = 0;
    if (!pendingMove) {
        animating = false;
        return;
    }

    var settledMerges = pendingMove.merges;
    board = pendingMove.finalBoard;
    for (var i = 0; i < settledMerges.length; ++i) {
        var merge = settledMerges[i];
        destroyTile(merge.removedId);
        if (tiles[merge.survivorId]) {
            tiles[merge.survivorId].value = merge.value;
        }
    }

    updateTilesAfterSettle();

    addRandomTile(true);
    pendingMove = null;
    animating = false;
    renderHeader();
    checkWinFromMerges(settledMerges);
}

function soundForGain(gained) {
    if (gained <= 0) {
        return "weak.mp3";
    }
    if (gained < 8) {
        return "normal.mp3";
    }
    if (gained < 64) {
        return "good.mp3";
    }
    return "excellent.mp3";
}

function playMoveSound(gained) {
    playSoundFile(soundForGain(gained));
}

function playSoundFile(fileName) {
    if (!audioAvailable) {
        return;
    }
    audioAsync("Play", {
        Url: storageUrl("AppFiles", "music/" + fileName),
        Config: {
            interrupt: true,
            delay_ms: 0,
            loop_count: 0,
            loop_interval_ms: 0,
            timeout_ms: 0
        }
    }, AUDIO_PLAY_SUBMIT_TIMEOUT_MS).then(function (result) {
        if (!result.success) {
            log("Play sound failed: " + resultError(result));
        }
    });
}

function hideWinDialogIfVisible() {
    if (winDialogRequestId === 0 || coreHandle === 0) {
        winDialogRequestId = 0;
        return;
    }
    core("HideMessageDialog", {RequestId: winDialogRequestId}, 500);
    winDialogRequestId = 0;
}

function showWinDialog() {
    if (winDialogRequestId !== 0 || coreHandle === 0) {
        return;
    }
    playSoundFile("success.mp3");
    var result = core("ShowMessageDialog", {
        Options: {
            text: tr("win_title"),
            informativeText: tr("win_body"),
            icon: "Question",
            buttons: [
                {text: tr("restart"), role: "Accept"},
                {text: tr("continue"), role: "Reject"}
            ],
            autoCloseMs: 0
        }
    }, 1000);
    if (!result.success || !result.data) {
        log("Show win dialog failed: " + resultError(result));
        return;
    }
    winDialogRequestId = parseInt(
                             firstDefined([result.data.RequestId, result.data.request_id, result.data.requestId, result.data]),
                             10
                         ) || 0;
}

function checkWinFromMerges(merges) {
    if (wonThisGame) {
        return;
    }
    for (var i = 0; i < merges.length; ++i) {
        if (merges[i].value >= WIN_TILE_VALUE) {
            wonThisGame = true;
            showWinDialog();
            return;
        }
    }
}

function handleMessageDialogClosed(itemsJson) {
    var items = {};
    try {
        items = JSON.parse(itemsJson || "{}");
    } catch (error) {
        log("Invalid message dialog event payload: " + errorText(error));
        return;
    }
    var requestId = parseInt(firstDefined([items.RequestId, items.request_id, items.requestId]), 10) || 0;
    if (!wonThisGame && winDialogRequestId === 0) {
        return;
    }
    if (winDialogRequestId !== 0 && requestId !== 0 && requestId !== winDialogRequestId) {
        return;
    }
    var reason = String(firstDefined([items.Reason, items.reason]) || "");
    var role = String(firstDefined([items.ButtonRole, items.button_role, items.buttonRole]) || "");
    var buttonIndex = parseInt(firstDefined([items.ButtonIndex, items.button_index, items.buttonIndex]), 10);
    var buttonText = String(firstDefined([items.ButtonText, items.button_text, items.buttonText]) || "");
    var reasonText = reason.toLowerCase();
    var roleText = role.toLowerCase();
    var hasButtonRole = roleText.length > 0 && roleText !== "invalid";
    var isButtonClose = reasonText === "button" || hasButtonRole || buttonIndex >= 0 || buttonText.length > 0;
    var isRestart = roleText === "accept" || buttonText.toLowerCase() === "restart" ||
                    (!hasButtonRole && buttonIndex === 0);
    if (isButtonClose && isRestart) {
        winDialogRequestId = 0;
        newGame();
        return;
    }
    winDialogRequestId = 0;
}

function move(direction) {
    if (animating || !ensureCellsReady()) {
        return;
    }
    var plan = buildMovePlan(direction);
    if (!plan.changed) {
        renderHeader();
        return;
    }

    animating = true;
    pendingMove = plan;
    lastMoveGain = plan.gained;
    score += plan.gained;
    if (score > bestScore) {
        bestScore = score;
        saveBestScore();
    }
    renderHeader();
    animateMove(plan);
    playMoveSound(plan.gained);
    scheduleSettle();
}

function outputId(output) {
    return parseInt(output.id !== undefined ? output.id : output.Id, 10) || 0;
}

function outputName(output) {
    return String(output.name !== undefined ? output.name : (output.Name || ""));
}

function outputHasTouch(output) {
    return output && (output.touch || output.Touch);
}

function firstDefined(values) {
    for (var i = 0; i < values.length; ++i) {
        if (values[i] !== undefined && values[i] !== null) {
            return values[i];
        }
    }
    return undefined;
}

function fallbackGestureConfig() {
    return {
        enabled: true,
        detect_period_ms: 20,
        direction_lock_enabled: true,
        release_debounce_ms: 40,
        threshold: {
            direction_angle: 45,
            direction_vertical: 0,
            direction_horizon: 0,
            horizontal_edge: 0,
            vertical_edge: 0,
            duration_short_ms: 220,
            speed_slow_px_per_ms: 0.6
        }
    };
}

function setupDisplayGesture() {
    if (displayHandle === 0) {
        return;
    }

    var outputsResult = display("GetOutputs", {});
    if (!outputsResult.success || !outputsResult.data || outputsResult.data.length === 0) {
        log("Display GetOutputs failed: " + resultError(outputsResult));
        return;
    }

    var output = outputsResult.data[0];
    for (var i = 0; i < outputsResult.data.length; ++i) {
        if (outputHasTouch(outputsResult.data[i])) {
            output = outputsResult.data[i];
            break;
        }
    }
    displayOutputId = outputId(output);
    displayOutputName = outputName(output);
    if (displayOutputId === 0) {
        log("Display output id is unavailable");
        return;
    }

    var configResult = display("GetTouchGestureConfig", {OutputId: displayOutputId});
    var config = configResult.success && configResult.data ? configResult.data : fallbackGestureConfig();
    config.enabled = true;

    var setResult = display("SetTouchGestureConfig", {
        OutputId: displayOutputId,
        Config: config
    }, 1000);
    if (!setResult.success) {
        log("SetTouchGestureConfig failed: " + resultError(setResult));
    }

    try {
        gestureEventHandle = brookesia.subscribe_event(displayHandle, "TouchGesture") || 0;
    } catch (error) {
        log("Subscribe Display touch gesture failed: " + errorText(error));
    }
}

function setupCoreEvents() {
    if (coreHandle === 0) {
        return;
    }
    try {
        coreEventHandle = brookesia.subscribe_event(coreHandle, "MessageDialogClosed") || 0;
    } catch (error) {
        log("Subscribe SystemCore message dialog event failed: " + errorText(error));
    }
}

function directionFromGesture(info) {
    var eventType = firstDefined([info.event_type, info.EventType, info.eventType]);
    var direction = firstDefined([info.direction, info.Direction]);
    var eventTypeText = String(eventType || "").toLowerCase();
    if (!(eventType === 2 || eventTypeText === "release")) {
        return "";
    }
    var directionText = String(direction || "").toLowerCase();
    if (direction === 1 || directionText === "up") {
        return "up";
    }
    if (direction === 2 || directionText === "down") {
        return "down";
    }
    if (direction === 3 || directionText === "left") {
        return "left";
    }
    if (direction === 4 || directionText === "right") {
        return "right";
    }
    return "";
}

function handleTouchGesture(itemsJson) {
    var items = {};
    try {
        items = JSON.parse(itemsJson || "{}");
    } catch (error) {
        log("Invalid Display gesture payload: " + errorText(error));
        return;
    }

    var info = firstDefined([items.Info, items.info, items]);
    if (!info) {
        return;
    }
    var eventOutputName = firstDefined([info.output_name, info.OutputName, info.outputName]) || "";
    if (displayOutputName.length > 0 && eventOutputName.length > 0 && eventOutputName !== displayOutputName) {
        return;
    }
    var direction = directionFromGesture(info);
    if (direction.length > 0) {
        move(direction);
    }
}

function stopSupportServices() {
    hideWinDialogIfVisible();
    if (coreEventHandle !== 0) {
        try {
            brookesia.unsubscribe_event(coreEventHandle);
        } catch (error) {
            log("Unsubscribe SystemCore event failed: " + errorText(error));
        }
        coreEventHandle = 0;
    }
    if (gestureEventHandle !== 0) {
        try {
            brookesia.unsubscribe_event(gestureEventHandle);
        } catch (error) {
            log("Unsubscribe gesture event failed: " + errorText(error));
        }
        gestureEventHandle = 0;
    }
    stopTimer(settleTimerId);
    stopTimer(measureRetryTimerId);
    settleTimerId = 0;
    measureRetryTimerId = 0;
    stopService(audioHandle);
    stopService(displayHandle);
    stopService(storageHandle);
    stopService(timerHandle);
    stopService(guiHandle);
    stopService(coreHandle);
    audioHandle = 0;
    displayHandle = 0;
    storageHandle = 0;
    timerHandle = 0;
    guiHandle = 0;
    coreHandle = 0;
}

function startGameWhenReady() {
    if (ensureCellsReady()) {
        newGame();
    }
}

var brookesia_app = globalThis.brookesia_app = {};

brookesia_app.on_start = function () {
    coreHandle = startService("SystemCore");
    guiHandle = startService("SystemGui");
    timerHandle = startService("SystemTimer");
    storageHandle = startService("Storage");
    displayHandle = startService("Display");
    audioHandle = startService("AudioPlayback");
    audioAvailable = audioHandle !== 0;

    if (guiHandle === 0 || coreHandle === 0) {
        log("Required services are unavailable");
        stopSupportServices();
        return false;
    }

    loadI18n();
    subscribeAction(ACTION_NEW);
    setupCoreEvents();
    setupDisplayGesture();
    initializeStorageKvNames();
    loadBestScore();
    renderHeader();
    startGameWhenReady();
    return true;
};

brookesia_app.on_action = function (action) {
    if (action === ACTION_NEW) {
        newGame();
    }
    return true;
};

brookesia_app.on_event = function (serviceName, eventName, itemsJson) {
    if (serviceName === "Display" && eventName === "TouchGesture") {
        handleTouchGesture(itemsJson);
    } else if (serviceName === "SystemCore" && eventName === "MessageDialogClosed") {
        handleMessageDialogClosed(itemsJson);
    }
    return true;
};

brookesia_app.on_timer = function (timerId, name) {
    if (name === TIMER_MEASURE && timerId === measureRetryTimerId) {
        measureRetryTimerId = 0;
        startGameWhenReady();
    } else if (name === TIMER_SETTLE && timerId === settleTimerId) {
        settlePendingMove();
    }
    return true;
};

brookesia_app.on_stop = function () {
    cancelPendingMove();
    destroyAllTiles();
    stopSupportServices();
    cellsReady = false;
    cellFrames = [];
    board = [];
    tiles = {};
    nextTileId = 1;
    score = 0;
    lastMoveGain = null;
    pendingMove = null;
    animating = false;
    wonThisGame = false;
    winDialogRequestId = 0;
    audioAvailable = false;
    displayOutputName = "";
    displayOutputId = 0;
    statusOverride = "";
    return true;
};
