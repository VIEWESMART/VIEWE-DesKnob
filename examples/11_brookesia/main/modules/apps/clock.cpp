/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: CC0-1.0
 */
#include <cstdio>
#include "apps.hpp"

namespace watch::apps {

namespace {

constexpr uint32_t CLOCK_REFRESH_MS = 50;
constexpr uint32_t COUNTDOWN_STEP_MS = 10000;
constexpr uint32_t COUNTDOWN_MIN_MS = 10000;
constexpr uint32_t COUNTDOWN_MAX_MS = 99 * 60 * 1000UL + 50 * 1000UL;
constexpr uint32_t COUNTDOWN_DEFAULT_MS = 5 * 60 * 1000UL;

/** Survives page close so poll_clock_tools can toast when the countdown expires. */
struct CountdownModel {
    bool running = false;
    bool fired = false;
    uint32_t remaining_ms = COUNTDOWN_DEFAULT_MS;
    uint32_t deadline_ms = 0;

    static CountdownModel &get()
    {
        static CountdownModel instance;
        return instance;
    }

    uint32_t display_ms(uint32_t now_ms) const
    {
        if (running) {
            if (static_cast<int32_t>(deadline_ms - now_ms) <= 0) {
                return 0;
            }
            return deadline_ms - now_ms;
        }
        return remaining_ms;
    }

    void start(uint32_t now_ms)
    {
        if (remaining_ms == 0) {
            remaining_ms = COUNTDOWN_DEFAULT_MS;
        }
        deadline_ms = now_ms + remaining_ms;
        running = true;
        fired = false;
    }

    void pause(uint32_t now_ms)
    {
        if (!running) {
            return;
        }
        remaining_ms = display_ms(now_ms);
        running = false;
    }

    void reset()
    {
        running = false;
        fired = false;
        remaining_ms = COUNTDOWN_DEFAULT_MS;
        deadline_ms = 0;
    }

    void adjust(int32_t steps)
    {
        if (running || steps == 0) {
            return;
        }
        const int64_t next = static_cast<int64_t>(remaining_ms) + static_cast<int64_t>(steps) * COUNTDOWN_STEP_MS;
        if (next < static_cast<int64_t>(COUNTDOWN_MIN_MS)) {
            remaining_ms = COUNTDOWN_MIN_MS;
        } else if (next > static_cast<int64_t>(COUNTDOWN_MAX_MS)) {
            remaining_ms = COUNTDOWN_MAX_MS;
        } else {
            remaining_ms = static_cast<uint32_t>(next);
        }
        fired = false;
    }

    bool take_expired(uint32_t now_ms)
    {
        if (!running || fired) {
            return false;
        }
        if (static_cast<int32_t>(deadline_ms - now_ms) > 0) {
            return false;
        }
        running = false;
        remaining_ms = 0;
        fired = true;
        return true;
    }
};

void format_mm_ss(char *buffer, size_t size, uint32_t ms)
{
    const uint32_t total_sec = ms / 1000;
    snprintf(buffer, size, "%02u:%02u", static_cast<unsigned>(total_sec / 60),
             static_cast<unsigned>(total_sec % 60));
}

void format_mm_ss_cs(char *buffer, size_t size, uint32_t ms)
{
    const uint32_t total_cs = ms / 10;
    const uint32_t cs = total_cs % 100;
    const uint32_t total_sec = total_cs / 100;
    snprintf(buffer, size, "%02u:%02u.%02u", static_cast<unsigned>(total_sec / 60),
             static_cast<unsigned>(total_sec % 60), static_cast<unsigned>(cs));
}

void open_stopwatch(WatchHost &host);
void open_countdown(WatchHost &host);

class StopwatchPage: public PageController {
public:
    StopwatchPage(WatchHost &host, lv_obj_t *page)
        : host_(host)
    {
        const auto &fonts = host.fonts();

        auto *title = create_label(page, fonts.small, COLOR_MUTED, "秒表");
        lv_obj_align(title, LV_ALIGN_TOP_MID, 0, 36);

        time_ = create_label(page, fonts.huge, COLOR_TEXT, "00:00.00");
        lv_obj_align(time_, LV_ALIGN_CENTER, 0, -36);

        status_ = create_label(page, fonts.small, COLOR_MUTED, "点击开始");
        lv_obj_align(status_, LV_ALIGN_CENTER, 0, 20);

        auto *reset = create_round_button(page, 56, COLOR_SURFACE, fonts.symbol, LV_SYMBOL_REFRESH);
        lv_obj_align(reset, LV_ALIGN_CENTER, -78, 96);
        on_click(reset, guarded([this]() {
            running_ = false;
            elapsed_ms_ = 0;
            lv_label_set_text(time_, "00:00.00");
            lv_label_set_text(status_, "已复位");
            lv_label_set_text(play_icon_, LV_SYMBOL_PLAY);
        }));

        play_ = create_round_button(page, 76, COLOR_ACCENT, fonts.symbol_large, LV_SYMBOL_PLAY);
        lv_obj_align(play_, LV_ALIGN_CENTER, 0, 96);
        play_icon_ = lv_obj_get_child(play_, 0);
        on_click(play_, guarded([this]() {
            toggle();
        }));

        auto *lap = create_round_button(page, 56, COLOR_SURFACE, fonts.body, "计次");
        lv_obj_align(lap, LV_ALIGN_CENTER, 78, 96);
        on_click(lap, guarded([this]() {
            if (!running_ && elapsed_ms_ == 0) {
                host_.toast("先开始计时");
                return;
            }
            char buffer[24];
            format_mm_ss_cs(buffer, sizeof(buffer), running_ ? current_ms(lv_tick_get()) : elapsed_ms_);
            host_.toast(std::string("计次 ") + buffer);
        }));

        host.add_back_button(page);
    }

    void on_tick(uint32_t now_ms) override
    {
        if (!running_) {
            return;
        }
        if (now_ms - last_refresh_ms_ < CLOCK_REFRESH_MS) {
            return;
        }
        last_refresh_ms_ = now_ms;
        char buffer[16];
        format_mm_ss_cs(buffer, sizeof(buffer), current_ms(now_ms));
        lv_label_set_text(time_, buffer);
    }

private:
    uint32_t current_ms(uint32_t now_ms) const
    {
        return elapsed_ms_ + (now_ms - started_ms_);
    }

    void toggle()
    {
        const uint32_t now = lv_tick_get();
        if (running_) {
            elapsed_ms_ = current_ms(now);
            running_ = false;
            lv_label_set_text(status_, "已暂停");
            lv_label_set_text(play_icon_, LV_SYMBOL_PLAY);
            return;
        }
        started_ms_ = now;
        running_ = true;
        lv_label_set_text(status_, "计时中");
        lv_label_set_text(play_icon_, LV_SYMBOL_PAUSE);
    }

    WatchHost &host_;
    lv_obj_t *time_ = nullptr;
    lv_obj_t *status_ = nullptr;
    lv_obj_t *play_ = nullptr;
    lv_obj_t *play_icon_ = nullptr;
    bool running_ = false;
    uint32_t elapsed_ms_ = 0;
    uint32_t started_ms_ = 0;
    uint32_t last_refresh_ms_ = 0;
};

class CountdownPage: public PageController {
public:
    CountdownPage(WatchHost &host, lv_obj_t *page)
        : host_(host)
    {
        const auto &fonts = host.fonts();

        auto *title = create_label(page, fonts.small, COLOR_MUTED, "倒计时");
        lv_obj_align(title, LV_ALIGN_TOP_MID, 0, 36);

        hint_ = create_label(page, fonts.small, COLOR_DIM, "旋钮调节时长");
        lv_obj_align(hint_, LV_ALIGN_TOP_MID, 0, 62);

        time_ = create_label(page, fonts.huge, COLOR_TEXT, "00:00");
        lv_obj_align(time_, LV_ALIGN_CENTER, 0, -36);

        status_ = create_label(page, fonts.small, COLOR_MUTED, "");
        lv_obj_align(status_, LV_ALIGN_CENTER, 0, 20);

        auto *reset = create_round_button(page, 56, COLOR_SURFACE, fonts.symbol, LV_SYMBOL_REFRESH);
        lv_obj_align(reset, LV_ALIGN_CENTER, -78, 96);
        on_click(reset, guarded([this]() {
            CountdownModel::get().reset();
            refresh(lv_tick_get());
        }));

        play_ = create_round_button(page, 76, COLOR_WARN, fonts.symbol_large, LV_SYMBOL_PLAY);
        lv_obj_align(play_, LV_ALIGN_CENTER, 0, 96);
        play_icon_ = lv_obj_get_child(play_, 0);
        on_click(play_, guarded([this]() {
            auto &model = CountdownModel::get();
            const uint32_t now = lv_tick_get();
            if (model.running) {
                model.pause(now);
            } else {
                if (model.remaining_ms == 0) {
                    model.remaining_ms = COUNTDOWN_DEFAULT_MS;
                }
                model.start(now);
            }
            refresh(now);
        }));

        auto *plus = create_round_button(page, 56, COLOR_SURFACE, fonts.title, "+");
        lv_obj_align(plus, LV_ALIGN_CENTER, 78, 96);
        on_click(plus, guarded([this]() {
            CountdownModel::get().adjust(1);
            refresh(lv_tick_get());
        }));

        host.add_back_button(page);
        refresh(lv_tick_get());
    }

    void on_knob(int32_t steps) override
    {
        CountdownModel::get().adjust(steps);
        refresh(lv_tick_get());
    }

    void on_tick(uint32_t now_ms) override
    {
        auto &model = CountdownModel::get();
        if (model.take_expired(now_ms)) {
            host_.toast("倒计时结束");
            refresh(now_ms);
            return;
        }
        if (!model.running) {
            return;
        }
        if (now_ms - last_refresh_ms_ < CLOCK_REFRESH_MS) {
            return;
        }
        last_refresh_ms_ = now_ms;
        refresh(now_ms);
    }

private:
    void refresh(uint32_t now_ms)
    {
        auto &model = CountdownModel::get();
        char buffer[16];
        format_mm_ss(buffer, sizeof(buffer), model.display_ms(now_ms));
        lv_label_set_text(time_, buffer);
        if (model.running) {
            lv_label_set_text(status_, "倒计时中");
            lv_label_set_text(hint_, "离开页面也会继续");
            lv_label_set_text(play_icon_, LV_SYMBOL_PAUSE);
        } else if (model.remaining_ms == 0 && model.fired) {
            lv_label_set_text(status_, "已结束");
            lv_label_set_text(hint_, "点击复位或调节时长");
            lv_label_set_text(play_icon_, LV_SYMBOL_PLAY);
        } else {
            lv_label_set_text(status_, "旋钮调节 · 点击开始");
            lv_label_set_text(hint_, "旋钮调节时长");
            lv_label_set_text(play_icon_, LV_SYMBOL_PLAY);
        }
    }

    WatchHost &host_;
    lv_obj_t *time_ = nullptr;
    lv_obj_t *status_ = nullptr;
    lv_obj_t *hint_ = nullptr;
    lv_obj_t *play_ = nullptr;
    lv_obj_t *play_icon_ = nullptr;
    uint32_t last_refresh_ms_ = 0;
};

void open_stopwatch(WatchHost &host)
{
    auto *page = host.create_page();
    host.push(page, std::make_unique<StopwatchPage>(host, page));
}

void open_countdown(WatchHost &host)
{
    auto *page = host.create_page();
    host.push(page, std::make_unique<CountdownPage>(host, page));
}

} // namespace

void open_clock_tools(WatchHost &host)
{
    auto *page = host.create_page();
    auto list = std::make_unique<CurvedList>(page, host.fonts(), "时钟工具");
    list->add_row(LV_SYMBOL_LEFT, "", COLOR_SURFACE, "返回", "", [&host]() {
        host.pop();
    });
    list->add_row(LV_SYMBOL_PLAY, "", COLOR_ACCENT, "秒表", "", [&host]() {
        open_stopwatch(host);
    });
    list->add_row(LV_SYMBOL_BELL, "", COLOR_WARN, "倒计时", "", [&host]() {
        open_countdown(host);
    });
    list->focus(1, false);
    host.push(page, std::make_unique<ListController>(std::move(list)));
}

void poll_clock_tools(WatchHost &host)
{
    if (CountdownModel::get().take_expired(lv_tick_get())) {
        host.toast("倒计时结束");
    }
}

} // namespace watch::apps
