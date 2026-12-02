/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: CC0-1.0
 */
#pragma once

#include <condition_variable>
#include <cstdint>
#include <deque>
#include <functional>
#include <memory>
#include <mutex>
#include <string>
#include <vector>
#include "boost/thread.hpp"
#include "lvgl.h"

/** Shared building blocks for the round watch shell and its native apps. */
namespace watch {

constexpr int32_t SCREEN_SIZE = 360;
constexpr int32_t SCREEN_RADIUS = SCREEN_SIZE / 2;

constexpr uint32_t COLOR_BG = 0x000000;
constexpr uint32_t COLOR_TEXT = 0xF9FAFB;
constexpr uint32_t COLOR_MUTED = 0x9CA3AF;
constexpr uint32_t COLOR_DIM = 0x4B5563;
constexpr uint32_t COLOR_SURFACE = 0x1F2937;
constexpr uint32_t COLOR_PRESSED = 0x374151;
constexpr uint32_t COLOR_TRACK = 0x1A1F29;
constexpr uint32_t COLOR_ACCENT = 0x22D3EE;
constexpr uint32_t COLOR_VOLUME = 0xA78BFA;
constexpr uint32_t COLOR_OK = 0x22C55E;
constexpr uint32_t COLOR_WARN = 0xF59E0B;
constexpr uint32_t COLOR_BAD = 0xEF4444;

class LvglLock {
public:
    LvglLock();
    ~LvglLock();
    LvglLock(const LvglLock &) = delete;
    LvglLock &operator=(const LvglLock &) = delete;
};

/** Single background thread for blocking service / system calls that must not run under the LVGL lock. */
class Worker {
public:
    void start();
    void post(std::function<void()> job);

private:
    void run();

    std::mutex mutex_;
    std::condition_variable cv_;
    std::deque<std::function<void()>> jobs_;
    boost::thread thread_;
};

struct Fonts {
    const lv_font_t *small = nullptr;
    const lv_font_t *body = nullptr;
    const lv_font_t *title = nullptr;
    const lv_font_t *large = nullptr;
    const lv_font_t *huge = nullptr;
    const lv_font_t *symbol = nullptr;
    const lv_font_t *symbol_large = nullptr;
};

/** Loads the shared fonts; FreeType sizes fall back to Montserrat when the TTF cannot be opened. */
Fonts load_fonts();

/** Runs @p fn on the next LVGL timer cycle, outside the current event callback. */
void defer(std::function<void()> fn);

lv_obj_t *create_plain(lv_obj_t *parent);
lv_obj_t *create_label(lv_obj_t *parent, const lv_font_t *font, uint32_t color, const std::string &text);
lv_obj_t *create_circle(lv_obj_t *parent, int32_t size, uint32_t color);
/** Clickable round button with a centred symbol or text. */
lv_obj_t *create_round_button(
    lv_obj_t *parent, int32_t size, uint32_t color, const lv_font_t *font, const char *text,
    uint32_t text_color = COLOR_TEXT
);
void style_ring_arc(lv_obj_t *arc, int32_t width, uint32_t track_color, uint32_t indicator_color, bool with_knob);

/** Attaches @p fn to @p code on @p obj; the callable is freed together with the object. */
void on_event(lv_obj_t *obj, lv_event_code_t code, std::function<void()> fn);
/** Click handler that runs deferred, so it may safely delete @p obj or its page. */
void on_click(lv_obj_t *obj, std::function<void()> fn);

std::string first_utf8_char(const std::string &text);
bool contains(const std::string &text, const char *needle);
std::string format_size(uint64_t bytes);
std::string file_name_of(const std::string &path);
std::string lower_extension(const std::string &path);

/**
 * Vertical list whose rows bend along the round bezel. The row nearest to the screen centre
 * is highlighted; the knob moves that focus and a tap activates any row.
 */
class CurvedList {
public:
    struct Row {
        lv_obj_t *obj = nullptr;
        lv_obj_t *text = nullptr;
        lv_obj_t *value = nullptr;
        std::function<void()> on_click;
    };

    CurvedList(lv_obj_t *page, const Fonts &fonts, const std::string &title);

    size_t add_row(
        const char *symbol, const std::string &icon_text, uint32_t icon_color, const std::string &text,
        const std::string &value, std::function<void()> on_click
    );
    void set_text(size_t index, const std::string &text);
    void set_value(size_t index, const std::string &value);
    void set_title(const std::string &title);
    void truncate(size_t count);
    size_t size() const
    {
        return rows_.size();
    }
    void focus(size_t index, bool animate);
    void move_focus(int32_t delta);
    void refresh_geometry(bool force = true);

private:
    static void on_scroll(lv_event_t *e);
    static void on_scroll_end(lv_event_t *e);
    static void on_row_clicked(lv_event_t *e);

    const Fonts &fonts_;
    lv_obj_t *cont_ = nullptr;
    lv_obj_t *title_ = nullptr;
    std::vector<std::unique_ptr<Row>> rows_;
    int32_t focused_ = -1;
    int32_t target_ = -1;
    uint32_t last_geometry_ms_ = 0;
};

/** Per-page behaviour for native app pages pushed on the watch page stack. */
class PageController {
public:
    virtual ~PageController()
    {
        *alive_ = false;
    }

    virtual void on_knob(int32_t steps)
    {
        (void)steps;
    }
    virtual void on_tick(uint32_t now_ms)
    {
        (void)now_ms;
    }
    /** Called when the page becomes the top page again after the page above it was popped. */
    virtual void on_revealed() {}
    /** @return true when the gesture was consumed and must not trigger "swipe right = back". */
    virtual bool on_gesture(lv_dir_t dir)
    {
        (void)dir;
        return false;
    }
    virtual bool allow_swipe_back() const
    {
        return true;
    }

protected:
    /** Wraps @p fn so it becomes a no-op once this controller has been destroyed. */
    std::function<void()> guarded(std::function<void()> fn) const
    {
        std::weak_ptr<bool> alive = alive_;
        return [alive, fn = std::move(fn)]() {
            auto locked = alive.lock();
            if (locked && *locked) {
                fn();
            }
        };
    }

private:
    std::shared_ptr<bool> alive_ = std::make_shared<bool>(true);
};

/** List-based page: the knob moves the curved list focus. */
class ListController: public PageController {
public:
    explicit ListController(std::unique_ptr<CurvedList> list)
        : list_(std::move(list))
    {
    }

    void on_knob(int32_t steps) override
    {
        list_->move_focus(steps);
    }

    CurvedList &list()
    {
        return *list_;
    }

protected:
    std::unique_ptr<CurvedList> list_;
};

/** Services the shell offers to native app pages. All calls must happen with the LVGL lock held. */
class WatchHost {
public:
    virtual ~WatchHost() = default;

    virtual const Fonts &fonts() const = 0;
    /** Creates a full-screen black page under the shell root; it is shown once pushed. */
    virtual lv_obj_t *create_page() = 0;
    virtual void push(lv_obj_t *page, std::unique_ptr<PageController> controller) = 0;
    virtual void pop() = 0;
    /** Pops every page above the watch face. Prefer this for “swipe up = home”. */
    virtual void go_home() = 0;
    virtual void toast(const std::string &text) = 0;
    /** Adjusts the playback volume and shows the volume ring. */
    virtual void adjust_volume(int32_t steps) = 0;
    /** Runs @p job on the shell worker thread (no LVGL lock held). */
    virtual void run_in_background(std::function<void()> job) = 0;

    /** Adds the standard back button at the left edge of @p page. */
    void add_back_button(lv_obj_t *page)
    {
        auto *button = create_round_button(page, 44, COLOR_SURFACE, fonts().symbol, LV_SYMBOL_LEFT);
        lv_obj_align(button, LV_ALIGN_LEFT_MID, 10, 0);
        on_click(button, [this]() {
            pop();
        });
    }
};

} // namespace watch
