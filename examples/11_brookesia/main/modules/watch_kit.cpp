/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: CC0-1.0
 */
#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdio>
#include "esp_lv_adapter.h"
#include "brookesia/gui_lvgl.hpp"
#include "brookesia/lib_utils/thread_config.hpp"
#include "private/utils.hpp"
#include "watch_kit.hpp"

namespace watch {

namespace {

constexpr int32_t LIST_RADIUS = 176;
constexpr float LIST_CURVE_FACTOR = 0.7F;
constexpr int32_t ROW_WIDTH = 252;
constexpr int32_t ROW_HEIGHT = 60;
constexpr int32_t ROW_GAP = 6;
constexpr int32_t ROW_ICON_SIZE = 42;
constexpr const char *FONT_PATH = "/littlefs/system/fonts/NotoSansSC-Regular.subset.ttf";

/** Loads the Noto Sans SC subset at @p size and chains Montserrat as fallback for LV_SYMBOL glyphs. */
const lv_font_t *load_text_font(uint16_t size, const lv_font_t *fallback)
{
    esp_lv_adapter_ft_font_handle_t handle = nullptr;
    const esp_lv_adapter_ft_font_config_t config = ESP_LV_ADAPTER_FT_FONT_FILE_CONFIG(
                FONT_PATH, size, ESP_LV_ADAPTER_FT_FONT_STYLE_NORMAL
            );
    if ((esp_lv_adapter_ft_font_init(&config, &handle) != ESP_OK) || (handle == nullptr)) {
        BROOKESIA_LOGW("Failed to load FreeType font size %1%, using Montserrat", size);
        return fallback;
    }
    auto *font = const_cast<lv_font_t *>(esp_lv_adapter_ft_font_get(handle));
    if (font == nullptr) {
        return fallback;
    }
    font->fallback = fallback;
    return font;
}

struct EventCallback {
    std::function<void()> fn;
    bool deferred = false;
};

} // namespace

LvglLock::LvglLock()
{
    esp_brookesia::gui::lvgl::lock_thread();
}

LvglLock::~LvglLock()
{
    esp_brookesia::gui::lvgl::unlock_thread();
}

void Worker::start()
{
    BROOKESIA_THREAD_CONFIG_GUARD({
        .name = "watch_worker",
        // Agent start/suspend + JSON sync calls need more than 12K; overflow reboots the chip.
        .stack_size = 24 * 1024,
        .stack_in_ext = true,
    });
    thread_ = boost::thread([this]() {
        run();
    });
}

void Worker::post(std::function<void()> job)
{
    {
        std::lock_guard lock(mutex_);
        jobs_.push_back(std::move(job));
    }
    cv_.notify_one();
}

void Worker::run()
{
    for (;;) {
        std::function<void()> job;
        {
            std::unique_lock lock(mutex_);
            cv_.wait(lock, [this]() {
                return !jobs_.empty();
            });
            job = std::move(jobs_.front());
            jobs_.pop_front();
        }
        job();
    }
}

Fonts load_fonts()
{
    Fonts fonts;
    fonts.symbol = &lv_font_montserrat_20;
    fonts.symbol_large = &lv_font_montserrat_28;
    fonts.small = load_text_font(16, &lv_font_montserrat_16);
    fonts.body = load_text_font(20, &lv_font_montserrat_20);
    fonts.title = load_text_font(26, &lv_font_montserrat_28);
    fonts.large = load_text_font(52, &lv_font_montserrat_48);
    fonts.huge = load_text_font(76, &lv_font_montserrat_48);
    return fonts;
}

void defer(std::function<void()> fn)
{
    auto *heap_fn = new std::function<void()>(std::move(fn));
    lv_async_call([](void *data) {
        auto *callback = static_cast<std::function<void()> *>(data);
        (*callback)();
        delete callback;
    }, heap_fn);
}

lv_obj_t *create_plain(lv_obj_t *parent)
{
    auto *obj = lv_obj_create(parent);
    lv_obj_remove_style_all(obj);
    lv_obj_remove_flag(obj, LV_OBJ_FLAG_SCROLLABLE);
    // Let swipe-up / swipe-back reach the page even when the press starts on a child.
    lv_obj_add_flag(obj, LV_OBJ_FLAG_GESTURE_BUBBLE);
    return obj;
}

lv_obj_t *create_label(lv_obj_t *parent, const lv_font_t *font, uint32_t color, const std::string &text)
{
    auto *label = lv_label_create(parent);
    lv_obj_add_flag(label, LV_OBJ_FLAG_GESTURE_BUBBLE);
    lv_obj_set_style_text_font(label, font, 0);
    lv_obj_set_style_text_color(label, lv_color_hex(color), 0);
    lv_label_set_text(label, text.c_str());
    return label;
}

lv_obj_t *create_circle(lv_obj_t *parent, int32_t size, uint32_t color)
{
    auto *obj = create_plain(parent);
    lv_obj_set_size(obj, size, size);
    lv_obj_set_style_radius(obj, LV_RADIUS_CIRCLE, 0);
    lv_obj_set_style_bg_color(obj, lv_color_hex(color), 0);
    lv_obj_set_style_bg_opa(obj, LV_OPA_COVER, 0);
    return obj;
}

lv_obj_t *create_round_button(
    lv_obj_t *parent, int32_t size, uint32_t color, const lv_font_t *font, const char *text, uint32_t text_color
)
{
    auto *button = create_circle(parent, size, color);
    lv_obj_add_flag(button, LV_OBJ_FLAG_CLICKABLE);
    lv_obj_set_style_bg_color(button, lv_color_hex(COLOR_PRESSED), LV_STATE_PRESSED);
    lv_obj_set_ext_click_area(button, 6);
    auto *label = create_label(button, font, text_color, text);
    lv_obj_center(label);
    return button;
}

void style_ring_arc(lv_obj_t *arc, int32_t width, uint32_t track_color, uint32_t indicator_color, bool with_knob)
{
    lv_obj_set_style_arc_width(arc, width, LV_PART_MAIN);
    lv_obj_set_style_arc_color(arc, lv_color_hex(track_color), LV_PART_MAIN);
    lv_obj_set_style_arc_opa(arc, LV_OPA_COVER, LV_PART_MAIN);
    lv_obj_set_style_arc_rounded(arc, true, LV_PART_MAIN);
    lv_obj_set_style_arc_width(arc, width, LV_PART_INDICATOR);
    lv_obj_set_style_arc_color(arc, lv_color_hex(indicator_color), LV_PART_INDICATOR);
    lv_obj_set_style_arc_opa(arc, LV_OPA_COVER, LV_PART_INDICATOR);
    lv_obj_set_style_arc_rounded(arc, true, LV_PART_INDICATOR);
    if (with_knob) {
        lv_obj_set_style_bg_color(arc, lv_color_hex(COLOR_TEXT), LV_PART_KNOB);
        lv_obj_set_style_bg_opa(arc, LV_OPA_COVER, LV_PART_KNOB);
        lv_obj_set_style_radius(arc, LV_RADIUS_CIRCLE, LV_PART_KNOB);
        lv_obj_set_style_pad_all(arc, 4, LV_PART_KNOB);
    } else {
        lv_obj_set_style_bg_opa(arc, LV_OPA_TRANSP, LV_PART_KNOB);
        lv_obj_set_style_pad_all(arc, 0, LV_PART_KNOB);
        lv_obj_remove_flag(arc, LV_OBJ_FLAG_CLICKABLE);
    }
}

static void attach_callback(lv_obj_t *obj, lv_event_code_t code, std::function<void()> fn, bool deferred)
{
    auto *callback = new EventCallback{std::move(fn), deferred};
    lv_obj_add_event_cb(obj, [](lv_event_t *e) {
        auto *cb = static_cast<EventCallback *>(lv_event_get_user_data(e));
        if (cb->deferred) {
            defer(cb->fn);
        } else {
            cb->fn();
        }
    }, code, callback);
    lv_obj_add_event_cb(obj, [](lv_event_t *e) {
        delete static_cast<EventCallback *>(lv_event_get_user_data(e));
    }, LV_EVENT_DELETE, callback);
}

void on_event(lv_obj_t *obj, lv_event_code_t code, std::function<void()> fn)
{
    attach_callback(obj, code, std::move(fn), false);
}

void on_click(lv_obj_t *obj, std::function<void()> fn)
{
    attach_callback(obj, LV_EVENT_CLICKED, std::move(fn), true);
}

std::string first_utf8_char(const std::string &text)
{
    if (text.empty()) {
        return "?";
    }
    const auto first = static_cast<unsigned char>(text.front());
    size_t length = 1;
    if ((first & 0xE0U) == 0xC0U) {
        length = 2;
    } else if ((first & 0xF0U) == 0xE0U) {
        length = 3;
    } else if ((first & 0xF8U) == 0xF0U) {
        length = 4;
    }
    return text.substr(0, std::min(length, text.size()));
}

bool contains(const std::string &text, const char *needle)
{
    return text.find(needle) != std::string::npos;
}

std::string format_size(uint64_t bytes)
{
    char buffer[24];
    if (bytes < 1024) {
        snprintf(buffer, sizeof(buffer), "%uB", static_cast<unsigned>(bytes));
    } else if (bytes < 1024 * 1024) {
        snprintf(buffer, sizeof(buffer), "%.1fK", static_cast<double>(bytes) / 1024.0);
    } else if (bytes < 1024ULL * 1024 * 1024) {
        snprintf(buffer, sizeof(buffer), "%.1fM", static_cast<double>(bytes) / (1024.0 * 1024.0));
    } else {
        snprintf(buffer, sizeof(buffer), "%.1fG", static_cast<double>(bytes) / (1024.0 * 1024.0 * 1024.0));
    }
    return buffer;
}

std::string file_name_of(const std::string &path)
{
    const auto pos = path.find_last_of('/');
    return pos == std::string::npos ? path : path.substr(pos + 1);
}

std::string lower_extension(const std::string &path)
{
    const auto name = file_name_of(path);
    const auto pos = name.find_last_of('.');
    if (pos == std::string::npos) {
        return "";
    }
    std::string ext = name.substr(pos + 1);
    std::transform(ext.begin(), ext.end(), ext.begin(), [](unsigned char c) {
        return static_cast<char>(std::tolower(c));
    });
    return ext;
}

CurvedList::CurvedList(lv_obj_t *page, const Fonts &fonts, const std::string &title)
    : fonts_(fonts)
{
    cont_ = create_plain(page);
    lv_obj_set_size(cont_, SCREEN_SIZE, SCREEN_SIZE);
    lv_obj_add_flag(cont_, LV_OBJ_FLAG_SCROLLABLE);
    lv_obj_set_scroll_dir(cont_, LV_DIR_VER);
    lv_obj_set_scroll_snap_y(cont_, LV_SCROLL_SNAP_CENTER);
    lv_obj_set_scrollbar_mode(cont_, LV_SCROLLBAR_MODE_OFF);
    lv_obj_set_flex_flow(cont_, LV_FLEX_FLOW_COLUMN);
    lv_obj_set_flex_align(cont_, LV_FLEX_ALIGN_START, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER);
    lv_obj_set_style_pad_top(cont_, (SCREEN_SIZE - ROW_HEIGHT) / 2, 0);
    lv_obj_set_style_pad_bottom(cont_, (SCREEN_SIZE - ROW_HEIGHT) / 2, 0);
    lv_obj_set_style_pad_row(cont_, ROW_GAP, 0);
    lv_obj_add_event_cb(cont_, on_scroll, LV_EVENT_SCROLL, this);
    lv_obj_add_event_cb(cont_, on_scroll_end, LV_EVENT_SCROLL_END, this);

    title_ = create_label(page, fonts_.small, COLOR_MUTED, title);
    lv_obj_set_style_bg_color(title_, lv_color_hex(COLOR_BG), 0);
    lv_obj_set_style_bg_opa(title_, LV_OPA_COVER, 0);
    lv_obj_set_style_pad_hor(title_, 14, 0);
    lv_obj_set_style_pad_ver(title_, 4, 0);
    lv_obj_set_style_radius(title_, 12, 0);
    lv_obj_align(title_, LV_ALIGN_TOP_MID, 0, 18);
}

size_t CurvedList::add_row(
    const char *symbol, const std::string &icon_text, uint32_t icon_color, const std::string &text,
    const std::string &value, std::function<void()> on_click
)
{
    auto row = std::make_unique<Row>();
    row->on_click = std::move(on_click);

    row->obj = create_plain(cont_);
    lv_obj_set_size(row->obj, ROW_WIDTH, ROW_HEIGHT);
    lv_obj_add_flag(row->obj, LV_OBJ_FLAG_CLICKABLE);
    lv_obj_set_style_radius(row->obj, ROW_HEIGHT / 2, 0);
    lv_obj_set_style_bg_color(row->obj, lv_color_hex(COLOR_SURFACE), 0);
    lv_obj_set_style_bg_opa(row->obj, LV_OPA_TRANSP, 0);
    lv_obj_set_style_bg_color(row->obj, lv_color_hex(COLOR_PRESSED), LV_STATE_PRESSED);
    lv_obj_set_style_bg_opa(row->obj, LV_OPA_COVER, LV_STATE_PRESSED);
    lv_obj_set_style_pad_hor(row->obj, 9, 0);
    lv_obj_set_style_pad_column(row->obj, 12, 0);
    lv_obj_set_flex_flow(row->obj, LV_FLEX_FLOW_ROW);
    lv_obj_set_flex_align(row->obj, LV_FLEX_ALIGN_START, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER);
    lv_obj_add_event_cb(row->obj, on_row_clicked, LV_EVENT_CLICKED, row.get());

    auto *icon = create_circle(row->obj, ROW_ICON_SIZE, icon_color);
    lv_obj_remove_flag(icon, LV_OBJ_FLAG_CLICKABLE);
    auto *icon_label = symbol != nullptr ?
                       create_label(icon, fonts_.symbol, COLOR_TEXT, symbol) :
                       create_label(icon, fonts_.body, COLOR_TEXT, icon_text);
    lv_obj_center(icon_label);

    row->text = create_label(row->obj, fonts_.body, COLOR_TEXT, text);
    lv_label_set_long_mode(row->text, LV_LABEL_LONG_MODE_DOTS);
    lv_obj_set_flex_grow(row->text, 1);

    row->value = create_label(row->obj, fonts_.small, COLOR_MUTED, value);
    lv_label_set_long_mode(row->value, LV_LABEL_LONG_MODE_DOTS);
    lv_obj_set_style_max_width(row->value, 96, 0);
    if (value.empty()) {
        lv_obj_add_flag(row->value, LV_OBJ_FLAG_HIDDEN);
    }

    rows_.push_back(std::move(row));
    return rows_.size() - 1;
}

void CurvedList::set_text(size_t index, const std::string &text)
{
    if (index < rows_.size()) {
        lv_label_set_text(rows_[index]->text, text.c_str());
    }
}

void CurvedList::set_value(size_t index, const std::string &value)
{
    if (index >= rows_.size()) {
        return;
    }
    lv_label_set_text(rows_[index]->value, value.c_str());
    if (value.empty()) {
        lv_obj_add_flag(rows_[index]->value, LV_OBJ_FLAG_HIDDEN);
    } else {
        lv_obj_remove_flag(rows_[index]->value, LV_OBJ_FLAG_HIDDEN);
    }
}

void CurvedList::set_title(const std::string &title)
{
    lv_label_set_text(title_, title.c_str());
}

void CurvedList::truncate(size_t count)
{
    while (rows_.size() > count) {
        lv_obj_delete(rows_.back()->obj);
        rows_.pop_back();
    }
    focused_ = -1;
    target_ = std::min<int32_t>(target_, static_cast<int32_t>(rows_.size()) - 1);
}

void CurvedList::focus(size_t index, bool animate)
{
    if (index >= rows_.size()) {
        return;
    }
    lv_obj_update_layout(cont_);
    lv_area_t cont_area;
    lv_area_t row_area;
    lv_obj_get_coords(cont_, &cont_area);
    lv_obj_get_coords(rows_[index]->obj, &row_area);
    const int32_t delta = (row_area.y1 + row_area.y2) / 2 - (cont_area.y1 + cont_area.y2) / 2;
    target_ = static_cast<int32_t>(index);
    lv_obj_scroll_to_y(cont_, lv_obj_get_scroll_y(cont_) + delta, animate ? LV_ANIM_ON : LV_ANIM_OFF);
    refresh_geometry();
}

void CurvedList::move_focus(int32_t delta)
{
    if (rows_.empty()) {
        return;
    }
    const int32_t base = target_ >= 0 ? target_ : std::max<int32_t>(focused_, 0);
    const auto next = std::clamp<int32_t>(base + delta, 0, static_cast<int32_t>(rows_.size()) - 1);
    focus(static_cast<size_t>(next), true);
}

void CurvedList::refresh_geometry(bool force)
{
    const uint32_t now = lv_tick_get();
    // Throttle mid-scroll updates: rewriting translate_x on every pixel invalidates huge
    // regions and looks like tearing on SPI panels.
    if (!force && last_geometry_ms_ != 0 && (now - last_geometry_ms_) < 32) {
        return;
    }
    last_geometry_ms_ = now;

    lv_area_t cont_area;
    lv_obj_get_coords(cont_, &cont_area);
    const int32_t center_y = (cont_area.y1 + cont_area.y2) / 2;
    int32_t nearest = -1;
    int32_t nearest_dy = INT32_MAX;
    for (size_t i = 0; i < rows_.size(); ++i) {
        auto &row = *rows_[i];
        lv_area_t area;
        lv_obj_get_coords(row.obj, &area);
        const int32_t dy = std::abs((area.y1 + area.y2) / 2 - center_y);
        const int32_t clamped = std::min(dy, LIST_RADIUS);
        const float edge = std::sqrt(static_cast<float>(LIST_RADIUS * LIST_RADIUS - clamped * clamped));
        const auto shift = static_cast<int32_t>((static_cast<float>(LIST_RADIUS) - edge) * LIST_CURVE_FACTOR);
        if (lv_obj_get_style_translate_x(row.obj, LV_PART_MAIN) != shift) {
            lv_obj_set_style_translate_x(row.obj, shift, 0);
        }

        uint32_t color = COLOR_DIM;
        if (dy < ROW_HEIGHT / 2) {
            color = COLOR_TEXT;
        } else if (dy < 2 * ROW_HEIGHT) {
            color = COLOR_MUTED;
        }
        lv_obj_set_style_text_color(row.text, lv_color_hex(color), 0);
        if (dy < nearest_dy) {
            nearest_dy = dy;
            nearest = static_cast<int32_t>(i);
        }
    }
    if (nearest != focused_) {
        if (focused_ >= 0 && focused_ < static_cast<int32_t>(rows_.size())) {
            lv_obj_set_style_bg_opa(rows_[focused_]->obj, LV_OPA_TRANSP, 0);
        }
        if (nearest >= 0) {
            lv_obj_set_style_bg_opa(rows_[nearest]->obj, LV_OPA_COVER, 0);
        }
        focused_ = nearest;
    }
}

void CurvedList::on_scroll(lv_event_t *e)
{
    static_cast<CurvedList *>(lv_event_get_user_data(e))->refresh_geometry(false);
}

void CurvedList::on_scroll_end(lv_event_t *e)
{
    auto *self = static_cast<CurvedList *>(lv_event_get_user_data(e));
    self->refresh_geometry(true);
    self->target_ = self->focused_;
}

void CurvedList::on_row_clicked(lv_event_t *e)
{
    auto *row = static_cast<Row *>(lv_event_get_user_data(e));
    if (row->on_click) {
        defer(row->on_click);
    }
}

} // namespace watch
