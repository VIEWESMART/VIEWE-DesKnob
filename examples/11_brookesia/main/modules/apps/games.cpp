/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: CC0-1.0
 */
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <mutex>
#include <string>
#include <vector>
#include "apps.hpp"

namespace watch::apps {

namespace {

constexpr const char *NES_ROOT = "/sdcard";
constexpr int NES_SCAN_DEPTH = 3;
constexpr size_t NES_MAX_ROMS = 100;
const std::vector<std::string> NES_EXTENSIONS = {"nes"};

/** ROM scan state shared with the NES list page; scan runs off the LVGL thread. */
class NesModel {
public:
    struct Snapshot {
        std::vector<std::string> roms;
        bool scanning = false;
        bool scanned = false;
        uint32_t generation = 0;
    };

    static NesModel &get()
    {
        static NesModel instance;
        return instance;
    }

    void scan()
    {
        {
            std::lock_guard lock(mutex_);
            if (scanning_) {
                return;
            }
            scanning_ = true;
            ++generation_;
        }
        auto files = scan_files(NES_ROOT, NES_EXTENSIONS, NES_SCAN_DEPTH, NES_MAX_ROMS);
        std::sort(files.begin(), files.end(), [](const std::string & a, const std::string & b) {
            return file_name_of(a) < file_name_of(b);
        });
        std::lock_guard lock(mutex_);
        roms_ = std::move(files);
        scanning_ = false;
        scanned_ = true;
        ++generation_;
    }

    Snapshot snapshot() const
    {
        std::lock_guard lock(mutex_);
        Snapshot snap;
        snap.roms = roms_;
        snap.scanning = scanning_;
        snap.scanned = scanned_;
        snap.generation = generation_;
        return snap;
    }

private:
    mutable std::mutex mutex_;
    std::vector<std::string> roms_;
    bool scanning_ = false;
    bool scanned_ = false;
    uint32_t generation_ = 0;
};

constexpr int GRID = 4;
constexpr int32_t TILE = 58;
constexpr int32_t GAP = 6;
constexpr int32_t BOARD = GRID * TILE + (GRID + 1) * GAP;

uint32_t tile_color(int value)
{
    switch (value) {
    case 2: return 0x334155;
    case 4: return 0x475569;
    case 8: return 0xB45309;
    case 16: return 0xC2410C;
    case 32: return 0xDC2626;
    case 64: return 0xE11D48;
    case 128: return 0xCA8A04;
    case 256: return 0x65A30D;
    case 512: return 0x0891B2;
    case 1024: return 0x2563EB;
    case 2048: return 0x7C3AED;
    default: return value > 0 ? 0x4C1D95 : 0x111827;
    }
}

int random_empty_index(const int cells[GRID * GRID])
{
    int empties[GRID * GRID];
    int count = 0;
    for (int i = 0; i < GRID * GRID; ++i) {
        if (cells[i] == 0) {
            empties[count++] = i;
        }
    }
    if (count == 0) {
        return -1;
    }
    return empties[rand() % count];
}

bool slide_line(int line[GRID], int &score)
{
    int packed[GRID] = {};
    int n = 0;
    for (int i = 0; i < GRID; ++i) {
        if (line[i] != 0) {
            packed[n++] = line[i];
        }
    }
    int merged[GRID] = {};
    int m = 0;
    for (int i = 0; i < n; ++i) {
        if (i + 1 < n && packed[i] == packed[i + 1]) {
            merged[m] = packed[i] * 2;
            score += merged[m];
            ++m;
            ++i;
        } else {
            merged[m++] = packed[i];
        }
    }
    bool changed = false;
    for (int i = 0; i < GRID; ++i) {
        if (line[i] != merged[i]) {
            changed = true;
            line[i] = merged[i];
        }
    }
    return changed;
}

bool move_board(int cells[GRID * GRID], lv_dir_t dir, int &score)
{
    bool changed = false;
    if (dir == LV_DIR_LEFT || dir == LV_DIR_RIGHT) {
        for (int r = 0; r < GRID; ++r) {
            int line[GRID];
            for (int c = 0; c < GRID; ++c) {
                const int src = (dir == LV_DIR_LEFT) ? c : (GRID - 1 - c);
                line[c] = cells[r * GRID + src];
            }
            if (slide_line(line, score)) {
                changed = true;
            }
            for (int c = 0; c < GRID; ++c) {
                const int dst = (dir == LV_DIR_LEFT) ? c : (GRID - 1 - c);
                cells[r * GRID + dst] = line[c];
            }
        }
    } else if (dir == LV_DIR_TOP || dir == LV_DIR_BOTTOM) {
        for (int c = 0; c < GRID; ++c) {
            int line[GRID];
            for (int r = 0; r < GRID; ++r) {
                const int src = (dir == LV_DIR_TOP) ? r : (GRID - 1 - r);
                line[r] = cells[src * GRID + c];
            }
            if (slide_line(line, score)) {
                changed = true;
            }
            for (int r = 0; r < GRID; ++r) {
                const int dst = (dir == LV_DIR_TOP) ? r : (GRID - 1 - r);
                cells[dst * GRID + c] = line[r];
            }
        }
    }
    return changed;
}

bool any_moves(const int cells[GRID * GRID])
{
    for (int i = 0; i < GRID * GRID; ++i) {
        if (cells[i] == 0) {
            return true;
        }
    }
    for (int r = 0; r < GRID; ++r) {
        for (int c = 0; c < GRID; ++c) {
            const int v = cells[r * GRID + c];
            if (c + 1 < GRID && cells[r * GRID + c + 1] == v) {
                return true;
            }
            if (r + 1 < GRID && cells[(r + 1) * GRID + c] == v) {
                return true;
            }
        }
    }
    return false;
}

class Game2048Page: public PageController {
public:
    Game2048Page(WatchHost &host, lv_obj_t *page)
        : host_(host)
    {
        const auto &fonts = host.fonts();

        score_ = create_label(page, fonts.small, COLOR_MUTED, "得分 0");
        lv_obj_align(score_, LV_ALIGN_TOP_MID, 0, 18);

        board_ = create_plain(page);
        lv_obj_set_size(board_, BOARD, BOARD);
        lv_obj_set_style_bg_color(board_, lv_color_hex(0x0F172A), 0);
        lv_obj_set_style_bg_opa(board_, LV_OPA_COVER, 0);
        lv_obj_set_style_radius(board_, 16, 0);
        lv_obj_align(board_, LV_ALIGN_CENTER, 0, -8);
        lv_obj_add_flag(board_, LV_OBJ_FLAG_CLICKABLE);
        lv_obj_add_event_cb(board_, on_board_pressed, LV_EVENT_PRESSED, this);
        lv_obj_add_event_cb(board_, on_board_released, LV_EVENT_RELEASED, this);

        for (int i = 0; i < GRID * GRID; ++i) {
            const int r = i / GRID;
            const int c = i % GRID;
            tiles_[i] = create_plain(board_);
            lv_obj_set_size(tiles_[i], TILE, TILE);
            lv_obj_set_style_radius(tiles_[i], 10, 0);
            lv_obj_set_style_bg_opa(tiles_[i], LV_OPA_COVER, 0);
            lv_obj_set_pos(tiles_[i], GAP + c * (TILE + GAP), GAP + r * (TILE + GAP));
            lv_obj_remove_flag(tiles_[i], LV_OBJ_FLAG_CLICKABLE);
            labels_[i] = create_label(tiles_[i], fonts.body, COLOR_TEXT, "");
            lv_obj_center(labels_[i]);
        }

        hint_ = create_label(page, fonts.small, COLOR_DIM, "棋盘上滑动 · 上滑回表盘");
        lv_obj_align(hint_, LV_ALIGN_BOTTOM_MID, 0, -52);

        auto *restart = create_round_button(page, 48, COLOR_SURFACE, fonts.symbol, LV_SYMBOL_REFRESH);
        lv_obj_align(restart, LV_ALIGN_BOTTOM_MID, 40, -10);
        on_click(restart, guarded([this]() {
            new_game();
        }));

        host.add_back_button(page);
        new_game();
    }

    bool allow_swipe_back() const override
    {
        return false;
    }

    // Page-level gestures are reserved for “swipe up = home”; moves come from board drag.
    bool on_gesture(lv_dir_t dir) override
    {
        (void)dir;
        return false;
    }

    void on_knob(int32_t steps) override
    {
        (void)steps;
    }

private:
    static void on_board_pressed(lv_event_t *e)
    {
        auto *self = static_cast<Game2048Page *>(lv_event_get_user_data(e));
        auto *indev = lv_indev_active();
        if (indev == nullptr) {
            return;
        }
        lv_point_t point = {};
        lv_indev_get_point(indev, &point);
        self->drag_active_ = true;
        self->drag_start_ = point;
    }

    static void on_board_released(lv_event_t *e)
    {
        auto *self = static_cast<Game2048Page *>(lv_event_get_user_data(e));
        if (!self->drag_active_) {
            return;
        }
        self->drag_active_ = false;
        auto *indev = lv_indev_active();
        if (indev == nullptr) {
            return;
        }
        lv_point_t point = {};
        lv_indev_get_point(indev, &point);
        const int32_t dx = point.x - self->drag_start_.x;
        const int32_t dy = point.y - self->drag_start_.y;
        constexpr int32_t THRESHOLD = 24;
        if (std::abs(dx) < THRESHOLD && std::abs(dy) < THRESHOLD) {
            return;
        }
        if (std::abs(dx) > std::abs(dy)) {
            self->try_move(dx > 0 ? LV_DIR_RIGHT : LV_DIR_LEFT);
        } else {
            self->try_move(dy > 0 ? LV_DIR_BOTTOM : LV_DIR_TOP);
        }
    }

    void new_game()
    {
        std::memset(cells_, 0, sizeof(cells_));
        score_value_ = 0;
        over_ = false;
        spawn();
        spawn();
        paint();
        lv_label_set_text(hint_, "棋盘上滑动 · 上滑回表盘");
    }

    void spawn()
    {
        const int index = random_empty_index(cells_);
        if (index < 0) {
            return;
        }
        cells_[index] = (rand() % 10 == 0) ? 4 : 2;
    }

    void try_move(lv_dir_t dir)
    {
        if (over_) {
            return;
        }
        if (!move_board(cells_, dir, score_value_)) {
            return;
        }
        spawn();
        paint();
        if (!any_moves(cells_)) {
            over_ = true;
            lv_label_set_text(hint_, "没有可移动步了");
            host_.toast("游戏结束");
        }
    }

    void paint()
    {
        char buffer[24];
        snprintf(buffer, sizeof(buffer), "得分 %d", score_value_);
        lv_label_set_text(score_, buffer);
        for (int i = 0; i < GRID * GRID; ++i) {
            lv_obj_set_style_bg_color(tiles_[i], lv_color_hex(tile_color(cells_[i])), 0);
            if (cells_[i] == 0) {
                lv_label_set_text(labels_[i], "");
            } else {
                snprintf(buffer, sizeof(buffer), "%d", cells_[i]);
                lv_label_set_text(labels_[i], buffer);
            }
        }
    }

    WatchHost &host_;
    lv_obj_t *board_ = nullptr;
    lv_obj_t *score_ = nullptr;
    lv_obj_t *hint_ = nullptr;
    lv_obj_t *tiles_[GRID * GRID] = {};
    lv_obj_t *labels_[GRID * GRID] = {};
    int cells_[GRID * GRID] = {};
    int score_value_ = 0;
    bool over_ = false;
    bool drag_active_ = false;
    lv_point_t drag_start_ = {};
};

constexpr int32_t FLAPPY_W = 280;
constexpr int32_t FLAPPY_H = 260;
constexpr int32_t BIRD_SIZE = 22;
constexpr int32_t PIPE_W = 36;
constexpr int32_t PIPE_GAP = 78;
constexpr uint32_t FLAPPY_TICK_MS = 50;

class FlappyPage: public PageController {
public:
    FlappyPage(WatchHost &host, lv_obj_t *page)
        : host_(host)
    {
        const auto &fonts = host.fonts();

        score_ = create_label(page, fonts.small, COLOR_MUTED, "得分 0");
        lv_obj_align(score_, LV_ALIGN_TOP_MID, 0, 18);

        stage_ = create_plain(page);
        lv_obj_set_size(stage_, FLAPPY_W, FLAPPY_H);
        lv_obj_set_style_bg_color(stage_, lv_color_hex(0x0B1220), 0);
        lv_obj_set_style_bg_opa(stage_, LV_OPA_COVER, 0);
        lv_obj_set_style_radius(stage_, 18, 0);
        lv_obj_set_style_clip_corner(stage_, true, 0);
        lv_obj_align(stage_, LV_ALIGN_CENTER, 0, -4);
        lv_obj_add_flag(stage_, LV_OBJ_FLAG_CLICKABLE);
        on_click(stage_, guarded([this]() {
            flap();
        }));

        pipe_top_ = create_plain(stage_);
        lv_obj_set_style_bg_color(pipe_top_, lv_color_hex(0x16A34A), 0);
        lv_obj_set_style_bg_opa(pipe_top_, LV_OPA_COVER, 0);
        lv_obj_set_style_radius(pipe_top_, 8, 0);

        pipe_bot_ = create_plain(stage_);
        lv_obj_set_style_bg_color(pipe_bot_, lv_color_hex(0x16A34A), 0);
        lv_obj_set_style_bg_opa(pipe_bot_, LV_OPA_COVER, 0);
        lv_obj_set_style_radius(pipe_bot_, 8, 0);

        bird_ = create_circle(stage_, BIRD_SIZE, 0xFACC15);
        lv_obj_set_pos(bird_, 48, FLAPPY_H / 2);

        hint_ = create_label(page, fonts.small, COLOR_DIM, "点击飞翔 · 上滑回表盘");
        lv_obj_align(hint_, LV_ALIGN_BOTTOM_MID, 0, -48);

        auto *restart = create_round_button(page, 48, COLOR_SURFACE, fonts.symbol, LV_SYMBOL_REFRESH);
        lv_obj_align(restart, LV_ALIGN_BOTTOM_MID, 40, -8);
        on_click(restart, guarded([this]() {
            reset_game();
        }));

        host.add_back_button(page);
        reset_game();
    }

    void on_knob(int32_t steps) override
    {
        (void)steps;
    }

    void on_tick(uint32_t now_ms) override
    {
        if (!running_) {
            return;
        }
        if (now_ms - last_ms_ < FLAPPY_TICK_MS) {
            return;
        }
        last_ms_ = now_ms;

        vy_ += 0.55F;
        bird_y_ += vy_;
        pipe_x_ -= 3.2F;

        if (pipe_x_ < -PIPE_W) {
            pipe_x_ = static_cast<float>(FLAPPY_W);
            gap_y_ = 40 + (rand() % (FLAPPY_H - PIPE_GAP - 80));
            ++score_value_;
            char buffer[24];
            snprintf(buffer, sizeof(buffer), "得分 %d", score_value_);
            lv_label_set_text(score_, buffer);
        }

        layout();

        const float bird_cx = 48.0F + BIRD_SIZE * 0.5F;
        const float bird_cy = bird_y_ + BIRD_SIZE * 0.5F;
        const bool hit_floor = bird_y_ < 0 || bird_y_ + BIRD_SIZE > FLAPPY_H;
        const bool in_x = bird_cx + 8 > pipe_x_ && bird_cx - 8 < pipe_x_ + PIPE_W;
        const bool hit_pipe = in_x && (bird_cy - 8 < gap_y_ || bird_cy + 8 > gap_y_ + PIPE_GAP);
        if (hit_floor || hit_pipe) {
            running_ = false;
            ended_ = true;
            lv_label_set_text(hint_, "撞到了 · 点击重开");
            host_.toast("游戏结束");
        }
    }

private:
    void reset_game()
    {
        running_ = false;
        ended_ = false;
        score_value_ = 0;
        bird_y_ = FLAPPY_H * 0.45F;
        vy_ = 0;
        pipe_x_ = static_cast<float>(FLAPPY_W - 20);
        gap_y_ = FLAPPY_H / 2 - PIPE_GAP / 2;
        lv_label_set_text(score_, "得分 0");
        lv_label_set_text(hint_, "点击飞翔");
        layout();
    }

    void flap()
    {
        if (!running_) {
            if (ended_) {
                reset_game();
            }
            running_ = true;
            ended_ = false;
            lv_label_set_text(hint_, "飞行中");
        }
        vy_ = -6.2F;
    }

    void layout()
    {
        lv_obj_set_pos(bird_, 48, static_cast<int32_t>(bird_y_));
        const int32_t px = static_cast<int32_t>(pipe_x_);
        lv_obj_set_size(pipe_top_, PIPE_W, static_cast<int32_t>(gap_y_));
        lv_obj_set_pos(pipe_top_, px, 0);
        const int32_t bot_y = static_cast<int32_t>(gap_y_ + PIPE_GAP);
        lv_obj_set_size(pipe_bot_, PIPE_W, FLAPPY_H - bot_y);
        lv_obj_set_pos(pipe_bot_, px, bot_y);
    }

    WatchHost &host_;
    lv_obj_t *stage_ = nullptr;
    lv_obj_t *bird_ = nullptr;
    lv_obj_t *pipe_top_ = nullptr;
    lv_obj_t *pipe_bot_ = nullptr;
    lv_obj_t *score_ = nullptr;
    lv_obj_t *hint_ = nullptr;
    bool running_ = false;
    bool ended_ = false;
    int score_value_ = 0;
    float bird_y_ = 0;
    float vy_ = 0;
    float pipe_x_ = 0;
    int gap_y_ = 0;
    uint32_t last_ms_ = 0;
};

class NesListPage: public ListController {
public:
    NesListPage(WatchHost &host, std::unique_ptr<CurvedList> list)
        : ListController(std::move(list))
        , host_(host)
    {
        auto snap = NesModel::get().snapshot();
        if (!snap.scanned && !snap.scanning) {
            host_.run_in_background([]() {
                NesModel::get().scan();
            });
            snap = NesModel::get().snapshot();
        }
        rebuild(snap);
    }

    void on_tick(uint32_t now_ms) override
    {
        (void)now_ms;
        const auto snap = NesModel::get().snapshot();
        if (snap.generation != shown_generation_) {
            rebuild(snap);
        }
    }

private:
    void rebuild(const NesModel::Snapshot &snap)
    {
        shown_generation_ = snap.generation;
        list_->truncate(1);
        if (snap.scanning) {
            list_->add_row(LV_SYMBOL_REFRESH, "", COLOR_SURFACE, "正在扫描 SD 卡…", "", nullptr);
        } else if (snap.roms.empty()) {
            list_->add_row(LV_SYMBOL_WARNING, "", COLOR_SURFACE, "未找到 NES ROM", "放到 SD 卡", nullptr);
        } else {
            roms_ = snap.roms;
            for (size_t i = 0; i < roms_.size(); ++i) {
                list_->add_row(LV_SYMBOL_PLAY, "", 0x16A34A, file_name_of(roms_[i]), "",
                guarded([this, i]() {
                    if (i < roms_.size()) {
                        open_nes_rom(host_, roms_[i]);
                    }
                }));
            }
        }
        list_->focus(list_->size() > 1 ? 1 : 0, false);
    }

    WatchHost &host_;
    std::vector<std::string> roms_;
    uint32_t shown_generation_ = UINT32_MAX;
};

} // namespace

void open_games(WatchHost &host)
{
    auto *page = host.create_page();
    auto list = std::make_unique<CurvedList>(page, host.fonts(), "游戏");
    list->add_row(LV_SYMBOL_LEFT, "", COLOR_SURFACE, "返回", "", [&host]() {
        host.pop();
    });
    list->add_row(LV_SYMBOL_LIST, "", 0xF59E0B, "2048", "滑动合并", [&host]() {
        open_2048(host);
    });
    list->add_row(LV_SYMBOL_PLAY, "", 0x22C55E, "Flappy", "点击飞翔", [&host]() {
        open_flappy(host);
    });
    list->add_row(LV_SYMBOL_PLAY, "", 0x16A34A, "NES", "ROM 列表", [&host]() {
        open_nes(host);
    });
    list->focus(1, false);
    host.push(page, std::make_unique<ListController>(std::move(list)));
}

void open_2048(WatchHost &host)
{
    auto *page = host.create_page();
    host.push(page, std::make_unique<Game2048Page>(host, page));
}

void open_flappy(WatchHost &host)
{
    auto *page = host.create_page();
    host.push(page, std::make_unique<FlappyPage>(host, page));
}

void open_nes(WatchHost &host)
{
    auto *page = host.create_page();
    auto list = std::make_unique<CurvedList>(page, host.fonts(), "NES");
    list->add_row(LV_SYMBOL_LEFT, "", COLOR_SURFACE, "返回", "", [&host]() {
        host.pop();
    });
    host.push(page, std::make_unique<NesListPage>(host, std::move(list)));
}

void open_nes_rom(WatchHost &host, const std::string &path)
{
    (void)path;
    host.toast("NES 模拟器适配中");
}

} // namespace watch::apps
