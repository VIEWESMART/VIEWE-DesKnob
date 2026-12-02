var coreHandle = null;
var guiHandle = null;
var timerHandle = null;
var gameTimerId = 0;
var flapTimerId = 0;
var restartTimerId = 0;
var birdYAnimationId = 0;
var birdAngleAnimationId = 0;

var STATE_IDLE = "idle";
var STATE_RUNNING = "running";
var STATE_DYING = "dying";
var STATE_DEAD = "dead";

var SCREEN_PATH = "/flappybird";
var PLAYFIELD_PATH = "/flappybird/playfield";
var BACKGROUND_PATH = "/flappybird/playfield/background_layer";
var PIPE_LAYER_PATH = "/flappybird/playfield/pipe_layer";
var GRASS_PATH = "/flappybird/playfield/grass_layer";
var BIRD_PATH = "/flappybird/playfield/bird";
var SCORE_PATH = "/flappybird/playfield/score_label";
var START_PATH = "/flappybird/playfield/start_button";
var PIPE_TEMPLATE_ID = "pipe_template";
var ACTION_START = "flappybird.start";
var ACTION_JUMP = "flappybird.jump";
var TIMER_GAME = "game";
var TIMER_FLAP = "flap";
var TIMER_RESTART = "restart";
var BINDING_KEY_X = "x";
var BINDING_KEY_Y = "y";
var BINDING_KEY_WIDTH = "width";
var BINDING_KEY_HEIGHT = "height";
var BINDING_KEY_HIDDEN = "hidden";
var BINDING_KEY_ANGLE = "angle";
var BINDING_KEY_ZOOM = "zoom";
var BINDING_KEY_OFFSET_X = "offsetX";
var BINDING_KEY_CLICKABLE = "clickable";
var BINDING_KEY_SCORE_TEXT = "scoreText";
var BINDING_KEY_SCORE_FONT_SIZE = "scoreFontSize";
var BINDING_VALUE_ZERO = 0;

var MIN_SIZE_PX = 1;
var BASE_PLAYFIELD_SIZE = 600;
var DEFAULT_PLAYFIELD_SIZE = 360;
var PLAYFIELD_CENTER_DIVISOR = 2;
var BIRD_START_X_DIVISOR = 4;
var MIN_GAME_TICK_INTERVAL_MS = 5;
var MIN_ANIMATION_DURATION_MS = 1;
var BASE_GAME_TICK_INTERVAL_MS = 20;
var BACKGROUND_SCROLL_SPEED = 1;
var GRASS_SCROLL_SPEED = 4;
var PIPE_SCROLL_SPEED = 3;
var PIPE_SPAWN_TICKS = 70;
var PIPE_GAP_ANCHOR_MIN = 50;
var PIPE_GAP_ANCHOR_MAX = 299;
var RESTART_DELAY_MS = 2000;
var FLAP_INTERVAL_MS = 80;
var JUMP_RISE_DISTANCE_PX = 80;
var JUMP_RISE_DURATION_MS = 200;
var JUMP_ANGLE_DURATION_MS = 120;
var FALL_DURATION_MS = 2000;
var FALL_ANGLE_DURATION_MS = 300;
var INITIAL_BIRD_ANGLE_DEG = -10;
var JUMP_BIRD_ANGLE_DEG = -25;
var FALL_BIRD_ANGLE_DEG = 25;
var DEAD_BIRD_ANGLE_DEG = 90;
var ANIMATION_CURRENT_PLACEHOLDER = 0;
var HITBOX_MIN_INSET = 1;
var BIRD_HITBOX_X_DIVISOR = 5;
var BIRD_HITBOX_Y_DIVISOR = 6;
var DEATH_DURATION_SCALE_MS = 800;
var BASE_BG_TILE_WIDTH = 196;
var BASE_BG_TILE_HEIGHT = 150;
var BASE_GRASS_TILE_WIDTH = 34;
var BASE_GRASS_TILE_HEIGHT = 30;
var BASE_BIRD_ASSET_WIDTH = 57;
var BASE_BIRD_ASSET_HEIGHT = 41;
var BASE_PIPE_ASSET_WIDTH = 80;
var BASE_PIPE_ASSET_HEIGHT = 400;
var BASE_PIPE_GAP_HEIGHT = 200;
var BASE_START_BUTTON_WIDTH = 100;
var BASE_START_BUTTON_HEIGHT = 61;
var BASE_SCORE_FONT_SIZE = 32;
var BASE_ZOOM = 256;
var PIPE_POOL_SIZE = 4;
var RANDOM_SEED_INITIAL = 0x4a534246;
var RANDOM_MULTIPLIER = 1103515245;
var RANDOM_INCREMENT = 12345;
var RANDOM_MASK = 0x7fffffff;
var BIRD_FRAMES = ["bird_img1", "bird_img2", "bird_img3", "bird_img2"];

var state = STATE_IDLE;
var pipes = [];
var pipePool = [];
var pipePoolReady = false;
var tick = 0;
var nextPipeId = 0;
var score = 0;
var birdFrame = 0;
var backgroundOffsetX = 0;
var grassOffsetX = 0;
var birdX = DEFAULT_PLAYFIELD_SIZE / BIRD_START_X_DIVISOR;
var birdY = DEFAULT_PLAYFIELD_SIZE / PLAYFIELD_CENTER_DIVISOR;
var birdAngle = INITIAL_BIRD_ANGLE_DEG;
var randomSeed = RANDOM_SEED_INITIAL;

var playfieldSize = DEFAULT_PLAYFIELD_SIZE;
var playfieldX = 0;
var playfieldY = 0;
var screenRatio = DEFAULT_PLAYFIELD_SIZE / BASE_PLAYFIELD_SIZE;
var gameTickIntervalMs = 33;
var bgTileWidth = Math.round(BASE_BG_TILE_WIDTH * screenRatio);
var bgTileHeight = Math.round(BASE_BG_TILE_HEIGHT * screenRatio);
var grassTileWidth = Math.round(BASE_GRASS_TILE_WIDTH * screenRatio);
var grassTileHeight = Math.round(BASE_GRASS_TILE_HEIGHT * screenRatio);
var birdWidth = Math.round(BASE_BIRD_ASSET_WIDTH * screenRatio);
var birdHeight = Math.round(BASE_BIRD_ASSET_HEIGHT * screenRatio);
var pipeWidth = Math.round(BASE_PIPE_ASSET_WIDTH * screenRatio);
var pipeHeight = Math.round(BASE_PIPE_ASSET_HEIGHT * screenRatio);
var pipeGapHeight = Math.round(BASE_PIPE_GAP_HEIGHT * screenRatio);
var startButtonWidth = Math.round(BASE_START_BUTTON_WIDTH * screenRatio);
var startButtonHeight = Math.round(BASE_START_BUTTON_HEIGHT * screenRatio);
var scoreFontSize = Math.round(BASE_SCORE_FONT_SIZE * screenRatio);
var zoom = Math.round(BASE_ZOOM * screenRatio);
var riseElapsedMs = 0;
var risePendingFall = false;
var deathElapsedMs = 0;
var deathDurationMs = 0;
var birdYAnimationActive = false;
var birdYAnimationFrom = 0;
var birdYAnimationTo = 0;
var birdYAnimationDurationMs = 0;
var birdYAnimationElapsedMs = 0;
var birdYAnimationEasing = "Linear";
var bindingCache = {};
var pendingBindings = [];
var pendingBindingIndexes = {};

function rand() {
    randomSeed = (randomSeed * RANDOM_MULTIPLIER + RANDOM_INCREMENT) & RANDOM_MASK;
    return randomSeed;
}

function call(handle, name, params) {
    var result = brookesia.call_function(handle, name, JSON.stringify(params || {}));
    if (typeof result !== "string" || result.length === 0) {
        return {success: false, error_message: "empty service result"};
    }
    return JSON.parse(result);
}

function gui(name, params) {
    return call(guiHandle, name, params);
}

function core(name, params) {
    return call(coreHandle, name, params);
}

function timer(name, params) {
    return call(timerHandle, name, params);
}

function setBinding(path, key, value) {
    queueBinding(path, key, value, false);
    return {success: true};
}

function forceBinding(path, key, value) {
    queueBinding(path, key, value, true);
    return {success: true};
}

function invalidateBinding(path, key) {
    delete bindingCache[path + "|" + key];
}

function queueBinding(path, key, value, force) {
    var stringValue = String(value);
    var cacheKey = path + "|" + key;
    if (!force && bindingCache[cacheKey] === stringValue) {
        return;
    }
    bindingCache[cacheKey] = stringValue;

    var pendingIndex = pendingBindingIndexes[cacheKey];
    if (pendingIndex !== undefined) {
        pendingBindings[pendingIndex].Value = stringValue;
        return;
    }

    pendingBindingIndexes[cacheKey] = pendingBindings.length;
    pendingBindings.push({
        Path: path,
        Key: key,
        Value: stringValue
    });
}

function flushBindings() {
    if (pendingBindings.length === 0) {
        return {success: true};
    }

    var updates = pendingBindings;
    pendingBindings = [];
    pendingBindingIndexes = {};
    return gui("SetBindings", {Updates: updates});
}

function subscribe(action) {
    return gui("SubscribeAction", {Action: action});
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

function setViewSrc(path, src) {
    return gui("SetViewSrc", {
        Path: path,
        Src: src
    });
}

function startViewAnimation(path, animation) {
    return gui("StartViewAnimation", {
        Path: path,
        Animation: animation
    });
}

function executeGuiBatch(commands) {
    return gui("ExecuteBatch", {Commands: commands});
}

function getBatchResultItem(result, index) {
    if (!result || !result.success || !result.data || !result.data.Results) {
        return null;
    }
    return result.data.Results[index] || null;
}

function getStartedAnimationData(result, index) {
    var item = getBatchResultItem(result, index);
    if (!item || !item.Success || !item.Data) {
        return null;
    }
    return item.Data;
}

function stopAnimation(animationId) {
    if (animationId === 0) {
        return;
    }
    gui("StopAnimation", {AnimationId: animationId});
}

function appendStopAnimationCommand(commands, animationId) {
    if (animationId === 0) {
        return;
    }
    commands.push({
        Name: "StopAnimation",
        Params: {AnimationId: animationId}
    });
}

function appendStopBirdAnimationCommands(commands) {
    appendStopAnimationCommand(commands, birdYAnimationId);
    appendStopAnimationCommand(commands, birdAngleAnimationId);
    if (birdYAnimationId !== 0) {
        invalidateBinding(BIRD_PATH, BINDING_KEY_Y);
    }
    if (birdAngleAnimationId !== 0) {
        invalidateBinding(BIRD_PATH, BINDING_KEY_ANGLE);
    }
    birdYAnimationId = 0;
    birdAngleAnimationId = 0;
}

function makeSetBindingsCommand(updates) {
    return {
        Name: "SetBindings",
        Params: {Updates: updates}
    };
}

function makeStartAnimationCommand(path, animation) {
    return {
        Name: "StartViewAnimation",
        Params: {
            Path: path,
            Animation: animation
        }
    };
}

function startPeriodic(name, intervalMs) {
    return timer("StartPeriodic", {
        Name: name,
        IntervalMs: intervalMs
    });
}

function startDelayed(name, delayMs) {
    return timer("StartDelayed", {
        Name: name,
        DelayMs: delayMs
    });
}

function stopTimer(timerId) {
    return timer("Stop", {TimerId: timerId});
}

function boolValue(value) {
    return value ? "true" : "false";
}

function intValue(value) {
    return Math.round(value);
}

function fontSizeValue(value) {
    return String(Math.round(value)) + "sp";
}

function scaleValue(value) {
    return Math.round(value * screenRatio);
}

function easingProgress(progress, easing) {
    if (easing === "EaseIn") {
        return progress * progress;
    }
    return progress;
}

function clearBirdYAnimation() {
    birdYAnimationActive = false;
    birdYAnimationFrom = birdY;
    birdYAnimationTo = birdY;
    birdYAnimationDurationMs = 0;
    birdYAnimationElapsedMs = 0;
    birdYAnimationEasing = "Linear";
}

function startBirdYAnimation(fromY, toY, durationMs, easing) {
    birdYAnimationActive = true;
    birdYAnimationFrom = fromY;
    birdYAnimationTo = toY;
    birdYAnimationDurationMs = Math.max(MIN_ANIMATION_DURATION_MS, durationMs);
    birdYAnimationElapsedMs = 0;
    birdYAnimationEasing = easing || "Linear";
    birdY = fromY;
}

function updateBirdYAnimation(deltaMs) {
    if (!birdYAnimationActive) {
        return;
    }

    birdYAnimationElapsedMs += deltaMs;
    var progress = Math.min(1, birdYAnimationElapsedMs / birdYAnimationDurationMs);
    var eased = easingProgress(progress, birdYAnimationEasing);
    birdY = birdYAnimationFrom + (birdYAnimationTo - birdYAnimationFrom) * eased;
    if (progress >= 1) {
        birdY = birdYAnimationTo;
        birdYAnimationActive = false;
    }
}

function configureGeometry() {
    var width = DEFAULT_PLAYFIELD_SIZE;
    var height = DEFAULT_PLAYFIELD_SIZE;
    var screenFrame = getViewFrame(SCREEN_PATH);
    if (!screenFrame || screenFrame.width <= 0 || screenFrame.height <= 0) {
        screenFrame = getViewFrame(PLAYFIELD_PATH);
    }
    if (screenFrame && screenFrame.width > 0 && screenFrame.height > 0) {
        width = Math.round(screenFrame.width);
        height = Math.round(screenFrame.height);
    }

    playfieldSize = Math.max(MIN_SIZE_PX, Math.min(width, height));
    playfieldX = Math.max(0, Math.floor((width - playfieldSize) / PLAYFIELD_CENTER_DIVISOR));
    playfieldY = Math.max(0, Math.floor((height - playfieldSize) / PLAYFIELD_CENTER_DIVISOR));
    screenRatio = playfieldSize / BASE_PLAYFIELD_SIZE;
    gameTickIntervalMs = Math.max(MIN_GAME_TICK_INTERVAL_MS, Math.floor(BASE_GAME_TICK_INTERVAL_MS / screenRatio));

    bgTileWidth = scaleValue(BASE_BG_TILE_WIDTH);
    bgTileHeight = scaleValue(BASE_BG_TILE_HEIGHT);
    grassTileWidth = scaleValue(BASE_GRASS_TILE_WIDTH);
    grassTileHeight = scaleValue(BASE_GRASS_TILE_HEIGHT);
    birdX = Math.floor(playfieldSize / BIRD_START_X_DIVISOR);
    birdWidth = scaleValue(BASE_BIRD_ASSET_WIDTH);
    birdHeight = scaleValue(BASE_BIRD_ASSET_HEIGHT);
    pipeWidth = scaleValue(BASE_PIPE_ASSET_WIDTH);
    pipeHeight = scaleValue(BASE_PIPE_ASSET_HEIGHT);
    pipeGapHeight = scaleValue(BASE_PIPE_GAP_HEIGHT);
    startButtonWidth = scaleValue(BASE_START_BUTTON_WIDTH);
    startButtonHeight = scaleValue(BASE_START_BUTTON_HEIGHT);
    scoreFontSize = scaleValue(BASE_SCORE_FONT_SIZE);
    zoom = scaleValue(BASE_ZOOM);
}

function resetScene() {
    cancelBirdAnimations();
    if (!ensurePipePool()) {
        return false;
    }
    releaseAllPipes();
    tick = 0;
    nextPipeId = 0;
    score = 0;
    birdFrame = 0;
    backgroundOffsetX = 0;
    grassOffsetX = 0;
    birdX = Math.floor(playfieldSize / BIRD_START_X_DIVISOR);
    birdY = playfieldSize / PLAYFIELD_CENTER_DIVISOR;
    birdAngle = INITIAL_BIRD_ANGLE_DEG;
    riseElapsedMs = 0;
    risePendingFall = false;
    deathElapsedMs = 0;
    deathDurationMs = 0;
    clearBirdYAnimation();

    setBinding(PLAYFIELD_PATH, BINDING_KEY_X, playfieldX);
    setBinding(PLAYFIELD_PATH, BINDING_KEY_Y, playfieldY);
    setBinding(PLAYFIELD_PATH, BINDING_KEY_WIDTH, playfieldSize);
    setBinding(PLAYFIELD_PATH, BINDING_KEY_HEIGHT, playfieldSize);
    setPlayfieldClickable(false);

    applyBackground();
    applyGrass();
    setViewSrc(BIRD_PATH, BIRD_FRAMES[0]);
    applyBird(true);
    updateScore();
    setStartVisible(true);
    state = STATE_IDLE;
    flushBindings();
    return true;
}

function startGame() {
    if (state === STATE_RUNNING) {
        return;
    }

    if (restartTimerId !== 0) {
        stopTimer(restartTimerId);
        restartTimerId = 0;
    }
    cancelBirdAnimations();
    releaseAllPipes();
    tick = 0;
    nextPipeId = 0;
    score = 0;
    birdFrame = 0;
    birdX = Math.floor(playfieldSize / BIRD_START_X_DIVISOR);
    birdY = playfieldSize / PLAYFIELD_CENTER_DIVISOR;
    birdAngle = INITIAL_BIRD_ANGLE_DEG;
    riseElapsedMs = 0;
    risePendingFall = false;
    deathElapsedMs = 0;
    deathDurationMs = 0;
    clearBirdYAnimation();
    setViewSrc(BIRD_PATH, BIRD_FRAMES[0]);
    updateScore();
    applyBird(true);
    setStartVisible(false);
    setPlayfieldClickable(true);
    state = STATE_RUNNING;
    flushBindings();
}

function jump() {
    if (state !== STATE_RUNNING) {
        return;
    }

    var commands = [];
    appendStopBirdAnimationCommands(commands);
    birdAngle = JUMP_BIRD_ANGLE_DEG;
    var riseCommandIndex = commands.length;
    commands.push(makeStartAnimationCommand(BIRD_PATH, {
        property: "Y",
        fromMode: "Current",
        from: ANIMATION_CURRENT_PLACEHOLDER,
        toMode: "Relative",
        to: -scaleValue(JUMP_RISE_DISTANCE_PX),
        duration: JUMP_RISE_DURATION_MS,
        easing: "Linear"
    }));
    var angleCommandIndex = commands.length;
    commands.push(makeStartAnimationCommand(BIRD_PATH, {
        property: "Angle",
        fromMode: "Current",
        from: ANIMATION_CURRENT_PLACEHOLDER,
        to: JUMP_BIRD_ANGLE_DEG,
        duration: JUMP_ANGLE_DURATION_MS,
        easing: "EaseOut"
    }));

    var rise = executeGuiBatch(commands);
    var riseData = getStartedAnimationData(rise, riseCommandIndex);
    if (riseData) {
        birdYAnimationId = riseData.AnimationId || 0;
        invalidateBinding(BIRD_PATH, BINDING_KEY_Y);
        startBirdYAnimation(
            riseData.ResolvedFrom || Math.round(birdY),
            riseData.ResolvedTo || (Math.round(birdY) - scaleValue(JUMP_RISE_DISTANCE_PX)),
            JUMP_RISE_DURATION_MS,
            "Linear"
        );
        riseElapsedMs = 0;
        risePendingFall = true;
    }
    var angleData = getStartedAnimationData(rise, angleCommandIndex);
    if (angleData) {
        birdAngleAnimationId = angleData.AnimationId || 0;
    }
}

function updateGameTick() {
    var result = true;
    if (state === STATE_RUNNING) {
        result = updateRunningGameTick();
        flushBindings();
        return result;
    }
    if (state === STATE_DYING) {
        updateBirdYAnimation(gameTickIntervalMs);
        deathElapsedMs += gameTickIntervalMs;
        if (deathElapsedMs >= deathDurationMs) {
            state = STATE_DEAD;
        }
    }
    flushBindings();
    return result;
}

function updateRunningGameTick() {
    tick += 1;
    var birdTop = Math.round(birdY);
    var hitboxInsetX = Math.max(HITBOX_MIN_INSET, Math.floor(birdWidth / BIRD_HITBOX_X_DIVISOR));
    var hitboxInsetY = Math.max(HITBOX_MIN_INSET, Math.floor(birdHeight / BIRD_HITBOX_Y_DIVISOR));
    var birdLeft = birdX + hitboxInsetX;
    var birdHitTop = birdTop + hitboxInsetY;
    var birdRight = birdX + birdWidth - hitboxInsetX;
    var birdBottom = birdTop + birdHeight - hitboxInsetY;

    if ((birdHitTop < 0) || (birdBottom > playfieldSize - grassTileHeight)) {
        onDeath();
        return true;
    }

    for (var j = 0; j < pipes.length; ++j) {
        var pipe = pipes[j];
        if (!pipe.scored && birdLeft > pipe.x + pipeWidth) {
            pipe.scored = true;
            score += 1;
            updateScore();
        }
        var hitUpper = (birdRight > pipe.x) && (birdLeft < pipe.x + pipeWidth) &&
            (birdBottom > pipe.upperY) && (birdHitTop < pipe.upperY + pipeHeight);
        var hitLower = (birdRight > pipe.x) && (birdLeft < pipe.x + pipeWidth) &&
            (birdBottom > pipe.lowerY) && (birdHitTop < pipe.lowerY + pipeHeight);
        if (hitUpper || hitLower) {
            onDeath();
            return true;
        }
    }

    updateBirdYAnimation(gameTickIntervalMs);

    backgroundOffsetX -= BACKGROUND_SCROLL_SPEED;
    grassOffsetX -= GRASS_SCROLL_SPEED;
    applyBackgroundOffset();
    applyGrassOffset();

    if (risePendingFall) {
        riseElapsedMs += gameTickIntervalMs;
        if (riseElapsedMs >= JUMP_RISE_DURATION_MS) {
            var fromY = birdY;
            startBirdFallAnimation(fromY, JUMP_BIRD_ANGLE_DEG);
            risePendingFall = false;
        }
    }

    if ((tick % PIPE_SPAWN_TICKS) === 0) {
        if (!createPipePair()) {
            return false;
        }
    }

    for (var i = 0; i < pipes.length; ++i) {
        pipes[i].x -= PIPE_SCROLL_SPEED;
        applyPipePosition(pipes[i]);
    }
    for (var p = pipes.length - 1; p >= 0; --p) {
        if (pipes[p].x < -pipeWidth) {
            releasePipe(pipes[p]);
            pipes.splice(p, 1);
        }
    }
    return true;
}

function createPipePair() {
    var gapAnchor = scaleValue(PIPE_GAP_ANCHOR_MIN + (rand() % (PIPE_GAP_ANCHOR_MAX - PIPE_GAP_ANCHOR_MIN + 1)));
    var pipe = acquirePipePair();
    if (!pipe) {
        return false;
    }

    nextPipeId += 1;
    pipe.x = playfieldSize;
    pipe.upperY = gapAnchor - pipeHeight;
    pipe.lowerY = gapAnchor + pipeGapHeight;
    pipe.scored = false;
    pipe.inUse = true;
    applyPipeLayout(pipe);
    setPipeVisible(pipe, true);
    pipes.push(pipe);
    return true;
}

function ensurePipePool() {
    if (pipePoolReady) {
        return true;
    }
    for (var i = 0; i < PIPE_POOL_SIZE; ++i) {
        var upperId = "pipe_pool_upper_" + i;
        var lowerId = "pipe_pool_lower_" + i;
        var upper = createView(PIPE_TEMPLATE_ID, PIPE_LAYER_PATH, upperId);
        if (!upper.success) {
            return false;
        }
        var lower = createView(PIPE_TEMPLATE_ID, PIPE_LAYER_PATH, lowerId);
        if (!lower.success) {
            return false;
        }
        var pipe = {
            upperPath: PIPE_LAYER_PATH + "/" + upperId,
            lowerPath: PIPE_LAYER_PATH + "/" + lowerId,
            x: playfieldSize,
            upperY: -pipeHeight,
            lowerY: playfieldSize,
            scored: false,
            inUse: false
        };
        applyPipeLayout(pipe);
        setPipeVisible(pipe, false);
        pipePool.push(pipe);
    }
    pipePoolReady = true;
    flushBindings();
    return true;
}

function acquirePipePair() {
    for (var i = 0; i < pipePool.length; ++i) {
        if (!pipePool[i].inUse) {
            return pipePool[i];
        }
    }
    return null;
}

function setPipeVisible(pipe, visible) {
    setBinding(pipe.upperPath, BINDING_KEY_HIDDEN, boolValue(!visible));
    setBinding(pipe.lowerPath, BINDING_KEY_HIDDEN, boolValue(!visible));
}

function releasePipe(pipe) {
    pipe.inUse = false;
    pipe.scored = false;
    setPipeVisible(pipe, false);
}

function releaseAllPipes() {
    for (var i = 0; i < pipes.length; ++i) {
        releasePipe(pipes[i]);
    }
    pipes = [];
}

function destroyPipePool() {
    releaseAllPipes();
    for (var i = 0; i < pipePool.length; ++i) {
        destroyView(pipePool[i].upperPath);
        destroyView(pipePool[i].lowerPath);
    }
    pipePool = [];
    pipePoolReady = false;
    bindingCache = {};
    pendingBindings = [];
    pendingBindingIndexes = {};
}

function applyPipeLayout(pipe) {
    setBinding(pipe.upperPath, BINDING_KEY_X, pipe.x);
    setBinding(pipe.upperPath, BINDING_KEY_Y, pipe.upperY);
    setBinding(pipe.upperPath, BINDING_KEY_WIDTH, pipeWidth);
    setBinding(pipe.upperPath, BINDING_KEY_HEIGHT, pipeHeight);
    setBinding(pipe.upperPath, BINDING_KEY_ZOOM, zoom);
    setBinding(pipe.lowerPath, BINDING_KEY_X, pipe.x);
    setBinding(pipe.lowerPath, BINDING_KEY_Y, pipe.lowerY);
    setBinding(pipe.lowerPath, BINDING_KEY_WIDTH, pipeWidth);
    setBinding(pipe.lowerPath, BINDING_KEY_HEIGHT, pipeHeight);
    setBinding(pipe.lowerPath, BINDING_KEY_ZOOM, zoom);
}

function applyPipePosition(pipe) {
    setBinding(pipe.upperPath, BINDING_KEY_X, pipe.x);
    setBinding(pipe.lowerPath, BINDING_KEY_X, pipe.x);
}

function applyBird(force) {
    var bind = force ? forceBinding : setBinding;
    bind(BIRD_PATH, BINDING_KEY_X, birdX);
    bind(BIRD_PATH, BINDING_KEY_Y, Math.round(birdY));
    bind(BIRD_PATH, BINDING_KEY_WIDTH, birdWidth);
    bind(BIRD_PATH, BINDING_KEY_HEIGHT, birdHeight);
    bind(BIRD_PATH, BINDING_KEY_ANGLE, birdAngle);
}

function applyBackground() {
    setBinding(BACKGROUND_PATH, BINDING_KEY_X, BINDING_VALUE_ZERO);
    setBinding(BACKGROUND_PATH, BINDING_KEY_Y, playfieldSize - grassTileHeight - bgTileHeight);
    setBinding(BACKGROUND_PATH, BINDING_KEY_WIDTH, playfieldSize);
    setBinding(BACKGROUND_PATH, BINDING_KEY_HEIGHT, bgTileHeight);
    applyBackgroundOffset();
}

function applyBackgroundOffset() {
    setBinding(BACKGROUND_PATH, BINDING_KEY_OFFSET_X, backgroundOffsetX % Math.max(MIN_SIZE_PX, bgTileWidth));
}

function applyGrass() {
    setBinding(GRASS_PATH, BINDING_KEY_X, BINDING_VALUE_ZERO);
    setBinding(GRASS_PATH, BINDING_KEY_Y, playfieldSize - grassTileHeight);
    setBinding(GRASS_PATH, BINDING_KEY_WIDTH, playfieldSize);
    setBinding(GRASS_PATH, BINDING_KEY_HEIGHT, grassTileHeight);
    applyGrassOffset();
}

function applyGrassOffset() {
    setBinding(GRASS_PATH, BINDING_KEY_OFFSET_X, grassOffsetX % Math.max(MIN_SIZE_PX, grassTileWidth));
}

function updateScore() {
    setBinding(SCORE_PATH, BINDING_KEY_SCORE_TEXT, score);
    setBinding(SCORE_PATH, BINDING_KEY_SCORE_FONT_SIZE, fontSizeValue(scoreFontSize));
}

function setStartVisible(visible) {
    setBinding(START_PATH, BINDING_KEY_HIDDEN, boolValue(!visible));
    setBinding(START_PATH, BINDING_KEY_X, Math.floor((playfieldSize - startButtonWidth) / PLAYFIELD_CENTER_DIVISOR));
    setBinding(START_PATH, BINDING_KEY_Y, Math.floor((playfieldSize - startButtonHeight) / PLAYFIELD_CENTER_DIVISOR));
    setBinding(START_PATH, BINDING_KEY_WIDTH, startButtonWidth);
    setBinding(START_PATH, BINDING_KEY_HEIGHT, startButtonHeight);
}

function setPlayfieldClickable(clickable) {
    setBinding(PLAYFIELD_PATH, BINDING_KEY_CLICKABLE, boolValue(clickable));
}

function cancelBirdAnimations() {
    var commands = [];
    appendStopBirdAnimationCommands(commands);
    if (commands.length > 0) {
        executeGuiBatch(commands);
    }
    clearBirdYAnimation();
    riseElapsedMs = 0;
    risePendingFall = false;
}

function startBirdFallAnimation(fromY, fromAngle) {
    var commands = [];
    appendStopBirdAnimationCommands(commands);
    var yCommandIndex = commands.length;
    commands.push(makeStartAnimationCommand(BIRD_PATH, {
        property: "Y",
        fromMode: "Current",
        from: ANIMATION_CURRENT_PLACEHOLDER,
        toMode: "Relative",
        to: playfieldSize,
        duration: FALL_DURATION_MS,
        easing: "EaseIn"
    }));
    var angleCommandIndex = commands.length;
    commands.push(makeStartAnimationCommand(BIRD_PATH, {
        property: "Angle",
        fromMode: "Current",
        from: fromAngle,
        to: FALL_BIRD_ANGLE_DEG,
        duration: FALL_ANGLE_DURATION_MS,
        easing: "EaseOut"
    }));

    var result = executeGuiBatch(commands);
    var yData = getStartedAnimationData(result, yCommandIndex);
    if (yData) {
        birdYAnimationId = yData.AnimationId || 0;
        invalidateBinding(BIRD_PATH, BINDING_KEY_Y);
        startBirdYAnimation(yData.ResolvedFrom || fromY, yData.ResolvedTo || (fromY + playfieldSize), FALL_DURATION_MS, "EaseIn");
    }
    var angleData = getStartedAnimationData(result, angleCommandIndex);
    if (angleData) {
        birdAngleAnimationId = angleData.AnimationId || 0;
        invalidateBinding(BIRD_PATH, BINDING_KEY_ANGLE);
    }
}

function onDeath() {
    if (state === STATE_DYING || state === STATE_DEAD) {
        return;
    }

    state = STATE_DYING;
    setPlayfieldClickable(false);

    var currentY = Math.round(birdY);
    var targetY = playfieldSize - grassTileHeight - birdHeight;
    deathDurationMs = Math.max(
        gameTickIntervalMs,
        Math.round(DEATH_DURATION_SCALE_MS * Math.max(0, targetY - currentY) / Math.max(MIN_SIZE_PX, playfieldSize))
    );
    deathElapsedMs = 0;

    var commands = [];
    appendStopBirdAnimationCommands(commands);
    if (pendingBindings.length > 0) {
        commands.push(makeSetBindingsCommand(pendingBindings));
        pendingBindings = [];
        pendingBindingIndexes = {};
    }
    var yCommandIndex = commands.length;
    commands.push(makeStartAnimationCommand(BIRD_PATH, {
        property: "Y",
        fromMode: "Current",
        from: currentY,
        to: targetY,
        duration: deathDurationMs,
        easing: "EaseIn"
    }));
    var angleCommandIndex = commands.length;
    commands.push(makeStartAnimationCommand(BIRD_PATH, {
        property: "Angle",
        fromMode: "Current",
        from: ANIMATION_CURRENT_PLACEHOLDER,
        to: DEAD_BIRD_ANGLE_DEG,
        duration: FALL_ANGLE_DURATION_MS,
        easing: "EaseOut"
    }));

    var result = executeGuiBatch(commands);
    var yData = getStartedAnimationData(result, yCommandIndex);
    if (yData) {
        birdYAnimationId = yData.AnimationId || 0;
        invalidateBinding(BIRD_PATH, BINDING_KEY_Y);
        startBirdYAnimation(yData.ResolvedFrom || currentY, yData.ResolvedTo || targetY, deathDurationMs, "EaseIn");
    }
    var angleData = getStartedAnimationData(result, angleCommandIndex);
    if (angleData) {
        birdAngleAnimationId = angleData.AnimationId || 0;
        invalidateBinding(BIRD_PATH, BINDING_KEY_ANGLE);
    }
    scheduleRestart();
}

function scheduleRestart() {
    if (restartTimerId !== 0) {
        stopTimer(restartTimerId);
        restartTimerId = 0;
    }
    var timerResult = startDelayed(TIMER_RESTART, RESTART_DELAY_MS);
    if (timerResult.success) {
        restartTimerId = timerResult.data || 0;
    }
}

function updateFlapFrame() {
    if (state === STATE_DYING || state === STATE_DEAD) {
        return;
    }
    birdFrame = (birdFrame + 1) % BIRD_FRAMES.length;
    setViewSrc(BIRD_PATH, BIRD_FRAMES[birdFrame]);
}

var brookesia_app = globalThis.brookesia_app = {};

brookesia_app.on_start = function() {
    coreHandle = brookesia.start_service("SystemCore");
    guiHandle = brookesia.start_service("SystemGui");
    timerHandle = brookesia.start_service("SystemTimer");

    subscribe(ACTION_START);
    subscribe(ACTION_JUMP);
    configureGeometry();
    if (!resetScene()) {
        return false;
    }

    var flapTimer = startPeriodic(TIMER_FLAP, FLAP_INTERVAL_MS);
    if (!flapTimer.success) {
        return false;
    }
    flapTimerId = flapTimer.data || 0;

    var gameTimer = startPeriodic(TIMER_GAME, gameTickIntervalMs);
    if (!gameTimer.success) {
        return false;
    }
    gameTimerId = gameTimer.data || 0;
    return true;
};

brookesia_app.on_action = function(action) {
    if (action === ACTION_START) {
        startGame();
    } else if (action === ACTION_JUMP) {
        jump();
    }
    return true;
};

brookesia_app.on_timer = function(timerId, name) {
    if (name === TIMER_FLAP) {
        updateFlapFrame();
        return true;
    }
    if (name === TIMER_GAME) {
        return updateGameTick();
    }
    if (name === TIMER_RESTART) {
        restartTimerId = 0;
        return resetScene();
    }
    return true;
};

brookesia_app.on_stop = function() {
    cancelBirdAnimations();
    if (gameTimerId !== 0) {
        stopTimer(gameTimerId);
        gameTimerId = 0;
    }
    if (flapTimerId !== 0) {
        stopTimer(flapTimerId);
        flapTimerId = 0;
    }
    if (restartTimerId !== 0) {
        stopTimer(restartTimerId);
        restartTimerId = 0;
    }
    destroyPipePool();
    state = STATE_IDLE;
    return true;
};
