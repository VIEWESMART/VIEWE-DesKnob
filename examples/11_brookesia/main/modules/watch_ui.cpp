/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: CC0-1.0
 */
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdio>
#include <ctime>
#include <mutex>
#include <optional>
#include <string>
#include <utility>
#include <vector>
#include "lvgl.h"
#include "private/utils.hpp"
#include "knob.hpp"
#include "watch_services.hpp"
#include "watch_kit.hpp"
#include "apps/apps.hpp"
#include "watch_ui.hpp"

using namespace esp_brookesia;
using namespace watch;
using AppId = system::core::AppId;

namespace {

constexpr uint32_t TICK_PERIOD_MS = 40;
constexpr uint32_t CLOCK_PERIOD_MS = 500;
constexpr uint32_t STATUS_PERIOD_MS = 500;
constexpr uint32_t WIFI_POLL_PERIOD_MS = 3000;
constexpr uint32_t VALUE_APPLY_PERIOD_MS = 120;
constexpr uint32_t TOAST_DURATION_MS = 1800;
constexpr uint32_t VOLUME_OVERLAY_MS = 1200;
constexpr int32_t KNOB_VALUE_STEP = 5;
constexpr int32_t MIN_BRIGHTNESS = 5;

constexpr const char *WEEKDAYS[] = {"周日", "周一", "周二", "周三", "周四", "周五", "周六"};

const char *wifi_state_text(const std::string &state)
{
    if (state == "Connected") {
        return "已连接";
    }
    if (state == "Connecting") {
        return "连接中";
    }
    if (state == "Started") {
        return "未连接";
    }
    if (state == "Starting" || state == "Initing") {
        return "启动中";
    }
    if (state == "Disconnecting") {
        return "断开中";
    }
    return "已关闭";
}

uint32_t wifi_level_color(int level)
{
    if (level >= 3) {
        return COLOR_OK;
    }
    if (level >= 2) {
        return COLOR_WARN;
    }
    return COLOR_BAD;
}

// Compact keyboard maps for the round panel.
const char *const KB_MAP_LOWER[] = {
    "q", "w", "e", "r", "t", "y", "u", "i", "o", "p", "\n",
    "a", "s", "d", "f", "g", "h", "j", "k", "l", "\n",
    "ABC", "z", "x", "c", "v", "b", "n", "m", LV_SYMBOL_BACKSPACE, "\n",
    "1#", LV_SYMBOL_KEYBOARD, " ", LV_SYMBOL_OK, ""
};
const char *const KB_MAP_UPPER[] = {
    "Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "\n",
    "A", "S", "D", "F", "G", "H", "J", "K", "L", "\n",
    "abc", "Z", "X", "C", "V", "B", "N", "M", LV_SYMBOL_BACKSPACE, "\n",
    "1#", LV_SYMBOL_KEYBOARD, " ", LV_SYMBOL_OK, ""
};
const char *const KB_MAP_SPECIAL[] = {
    "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "\n",
    "-", "_", ".", "@", "#", "!", "?", "&", "*", "\n",
    "abc", "(", ")", "/", ":", ";", "+", "=", LV_SYMBOL_BACKSPACE, "\n",
    "%", LV_SYMBOL_KEYBOARD, " ", LV_SYMBOL_OK, ""
};

constexpr lv_buttonmatrix_ctrl_t KB_KEY = LV_BUTTONMATRIX_CTRL_WIDTH_1;
constexpr lv_buttonmatrix_ctrl_t KB_FN = static_cast<lv_buttonmatrix_ctrl_t>(
        LV_BUTTONMATRIX_CTRL_NO_REPEAT | LV_BUTTONMATRIX_CTRL_CLICK_TRIG | LV_BUTTONMATRIX_CTRL_CHECKED
                                         );
constexpr lv_buttonmatrix_ctrl_t kb_fn(uint32_t width)
{
    return static_cast<lv_buttonmatrix_ctrl_t>(KB_FN | width);
}

const lv_buttonmatrix_ctrl_t KB_CTRL_TEXT[] = {
    KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY,
    KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY,
    kb_fn(1), KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, kb_fn(1),
    kb_fn(2), kb_fn(2), LV_BUTTONMATRIX_CTRL_WIDTH_4, kb_fn(2),
};
const lv_buttonmatrix_ctrl_t KB_CTRL_SPECIAL[] = {
    KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY,
    KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY,
    kb_fn(1), KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, KB_KEY, kb_fn(1),
    LV_BUTTONMATRIX_CTRL_WIDTH_2, kb_fn(2), LV_BUTTONMATRIX_CTRL_WIDTH_4, kb_fn(2),
};

} // namespace

class WatchUi::Impl: public WatchHost {
public:
    bool start(WatchSystem &system);
    void app_started(AppId app_id);
    void app_stopped(AppId app_id);

    const Fonts &fonts() const override
    {
        return fonts_;
    }
    lv_obj_t *create_page() override;
    void push(lv_obj_t *page, std::unique_ptr<PageController> controller) override;
    void pop() override;
    void go_home() override;
    void toast(const std::string &text) override;
    void install_early_cover();
    void adjust_volume(int32_t steps) override;
    void run_in_background(std::function<void()> job) override;

private:
    enum class ShellKind {
        Face,
        Menu,
        Settings,
        Value,
        Wifi,
        Password,
        Native,
    };

    enum class ValueKind {
        Brightness,
        Volume,
    };

    struct Page {
        ShellKind kind = ShellKind::Face;
        lv_obj_t *obj = nullptr;
        std::unique_ptr<CurvedList> list;
        std::unique_ptr<PageController> controller;
        bool swipe_back = true;
    };

    void build_face();
    void build_overlays();
    void push_shell(Page page);
    Page &top_page()
    {
        return pages_.back();
    }

    void open_menu();
    void open_settings();
    void open_value(ValueKind kind);
    void open_wifi();
    void rebuild_wifi_aps(CurvedList &list, const WatchServices::WifiSnapshot &snapshot);
    void open_password(const std::string &ssid);
    void open_store();

    void claim_display(bool own);
    void reassert_display_owner();
    void show_volume_overlay();
    void update_clock();
    void update_status();
    void apply_pending_value();
    void handle_knob();
    void tick();

    static void on_tick(lv_timer_t *timer);
    static void on_page_gesture(lv_event_t *e);
    static void on_face_clicked(lv_event_t *e);
    static void on_value_arc_changed(lv_event_t *e);
    static void on_keyboard_event(lv_event_t *e);

    WatchSystem *system_ = nullptr;
    Worker worker_;
    Fonts fonts_;

    lv_obj_t *root_ = nullptr;
    lv_obj_t *toast_ = nullptr;
    lv_obj_t *toast_label_ = nullptr;
    lv_obj_t *home_button_ = nullptr;
    lv_obj_t *volume_ring_ = nullptr;
    lv_obj_t *volume_label_ = nullptr;
    std::vector<Page> pages_;
    std::atomic<bool> owns_display_{true};

    lv_obj_t *face_time_ = nullptr;
    lv_obj_t *face_date_ = nullptr;
    lv_obj_t *face_wifi_ = nullptr;
    lv_obj_t *face_seconds_ = nullptr;
    std::string face_time_text_;
    std::string face_date_text_;
    std::string face_wifi_text_;

    ValueKind value_kind_ = ValueKind::Brightness;
    lv_obj_t *value_arc_ = nullptr;
    lv_obj_t *value_label_ = nullptr;
    int32_t value_pending_ = -1;

    size_t wifi_status_row_ = 0;
    size_t wifi_scan_row_ = 0;
    size_t wifi_first_ap_row_ = 0;
    uint32_t wifi_shown_generation_ = UINT32_MAX;
    std::string wifi_shown_error_;
    std::vector<WatchServices::WifiAp> wifi_aps_;

    lv_obj_t *password_textarea_ = nullptr;
    std::string password_ssid_;

    std::atomic<AppId> active_app_{system::core::INVALID_APP_ID};

    uint32_t last_clock_ms_ = 0;
    uint32_t last_status_ms_ = 0;
    uint32_t last_wifi_poll_ms_ = 0;
    uint32_t last_value_apply_ms_ = 0;
    uint32_t toast_until_ms_ = 0;
    uint32_t volume_until_ms_ = 0;
};

void WatchUi::Impl::install_early_cover()
{
    LvglLock lock;
    auto *display = lv_display_get_default();
    if (display == nullptr) {
        return;
    }
    if (root_ == nullptr) {
        root_ = create_plain(lv_display_get_layer_sys(display));
        lv_obj_set_size(root_, SCREEN_SIZE, SCREEN_SIZE);
        lv_obj_set_style_bg_color(root_, lv_color_hex(COLOR_BG), 0);
        lv_obj_set_style_bg_opa(root_, LV_OPA_COVER, 0);
        lv_obj_add_flag(root_, LV_OBJ_FLAG_CLICKABLE);
    }
    owns_display_ = true;
    for (auto *layer : {
                lv_display_get_screen_active(display), lv_display_get_layer_top(display),
                lv_display_get_layer_bottom(display)
            }) {
        if (layer != nullptr) {
            lv_obj_add_flag(layer, LV_OBJ_FLAG_HIDDEN);
        }
    }
    lv_obj_remove_flag(root_, LV_OBJ_FLAG_HIDDEN);
    lv_obj_move_foreground(root_);
}

bool WatchUi::Impl::start(WatchSystem &system)
{
    system_ = &system;
    worker_.start();

    {
        LvglLock lock;
        fonts_ = load_fonts();

        auto *display = lv_display_get_default();
        BROOKESIA_CHECK_NULL_RETURN(display, false, "No LVGL display");
        if (root_ == nullptr) {
            root_ = create_plain(lv_display_get_layer_sys(display));
            lv_obj_set_size(root_, SCREEN_SIZE, SCREEN_SIZE);
            lv_obj_set_style_bg_color(root_, lv_color_hex(COLOR_BG), 0);
            lv_obj_set_style_bg_opa(root_, LV_OPA_COVER, 0);
            lv_obj_add_flag(root_, LV_OBJ_FLAG_CLICKABLE);
        }
        lv_obj_set_style_text_color(root_, lv_color_hex(COLOR_TEXT), 0);
        lv_obj_set_style_text_font(root_, fonts_.body, 0);

        if (pages_.empty()) {
            build_face();
            build_overlays();
        }
        claim_display(true);
        update_clock();
        lv_timer_create(on_tick, TICK_PERIOD_MS, this);
    }

    BROOKESIA_LOGI("Watch UI started (native shell)");
    return true;
}

lv_obj_t *WatchUi::Impl::create_page()
{
    auto *page = create_plain(root_);
    lv_obj_set_size(page, SCREEN_SIZE, SCREEN_SIZE);
    lv_obj_set_style_bg_color(page, lv_color_hex(COLOR_BG), 0);
    lv_obj_set_style_bg_opa(page, LV_OPA_COVER, 0);
    lv_obj_add_flag(page, LV_OBJ_FLAG_CLICKABLE);
    lv_obj_add_event_cb(page, on_page_gesture, LV_EVENT_GESTURE, this);
    // Gestures start on the pressed child; bubble them so swipe-up home works on every page.
    lv_obj_add_event_cb(page, [](lv_event_t *e) {
        auto *child = static_cast<lv_obj_t *>(lv_event_get_param(e));
        if (child != nullptr) {
            lv_obj_add_flag(child, LV_OBJ_FLAG_GESTURE_BUBBLE);
        }
    }, LV_EVENT_CHILD_CHANGED, nullptr);
    return page;
}

void WatchUi::Impl::push(lv_obj_t *page, std::unique_ptr<PageController> controller)
{
    if (!pages_.empty()) {
        lv_obj_add_flag(top_page().obj, LV_OBJ_FLAG_HIDDEN);
    }
    const bool allow_back = controller ? controller->allow_swipe_back() : true;
    pages_.push_back(Page{ShellKind::Native, page, nullptr, std::move(controller), allow_back});
}

void WatchUi::Impl::push_shell(Page page)
{
    if (!pages_.empty()) {
        lv_obj_add_flag(top_page().obj, LV_OBJ_FLAG_HIDDEN);
    }
    pages_.push_back(std::move(page));
}

void WatchUi::Impl::pop()
{
    if (pages_.size() <= 1) {
        return;
    }
    const auto kind = top_page().kind;
    if (kind == ShellKind::Value) {
        apply_pending_value();
        value_arc_ = nullptr;
        value_label_ = nullptr;
    } else if (kind == ShellKind::Password) {
        password_textarea_ = nullptr;
    }
    lv_obj_delete(top_page().obj);
    pages_.pop_back();
    lv_obj_remove_flag(top_page().obj, LV_OBJ_FLAG_HIDDEN);
    if (top_page().controller) {
        top_page().controller->on_revealed();
    } else if (top_page().kind == ShellKind::Settings && top_page().list) {
        top_page().list->set_value(1, std::to_string(WatchServices::get_instance().brightness()) + "%");
        top_page().list->set_value(2, std::to_string(WatchServices::get_instance().volume()) + "%");
    }
}

void WatchUi::Impl::go_home()
{
    // Release AI audio before cascading page deletes so Suspend cannot race later music play.
    worker_.post([]() {
        apps::release_ai_audio();
    });
    while (pages_.size() > 1) {
        pop();
    }
}

void WatchUi::Impl::toast(const std::string &text)
{
    lv_label_set_text(toast_label_, text.c_str());
    lv_obj_remove_flag(toast_, LV_OBJ_FLAG_HIDDEN);
    lv_obj_move_foreground(toast_);
    toast_until_ms_ = lv_tick_get() + TOAST_DURATION_MS;
}

void WatchUi::Impl::adjust_volume(int32_t steps)
{
    auto &services = WatchServices::get_instance();
    services.set_volume(services.volume() + steps * KNOB_VALUE_STEP);
    show_volume_overlay();
}

void WatchUi::Impl::run_in_background(std::function<void()> job)
{
    worker_.post(std::move(job));
}

void WatchUi::Impl::build_face()
{
    auto *page = create_page();
    lv_obj_add_event_cb(page, on_face_clicked, LV_EVENT_CLICKED, this);

    constexpr int32_t TICK_RADIUS = 158;
    for (int i = 0; i < 12; ++i) {
        const bool major = (i % 3) == 0;
        const int32_t size = major ? 8 : 4;
        auto *dot = create_circle(page, size, major ? COLOR_TEXT : COLOR_DIM);
        lv_obj_remove_flag(dot, LV_OBJ_FLAG_CLICKABLE);
        const float angle = static_cast<float>(i) * 3.14159265F / 6.0F;
        const auto x = static_cast<int32_t>(std::sin(angle) * TICK_RADIUS);
        const auto y = static_cast<int32_t>(-std::cos(angle) * TICK_RADIUS);
        lv_obj_align(dot, LV_ALIGN_CENTER, x, y);
    }

    face_seconds_ = lv_arc_create(page);
    lv_obj_set_size(face_seconds_, 344, 344);
    lv_obj_center(face_seconds_);
    lv_arc_set_rotation(face_seconds_, 270);
    lv_arc_set_bg_angles(face_seconds_, 0, 360);
    lv_arc_set_range(face_seconds_, 0, 60);
    style_ring_arc(face_seconds_, 4, COLOR_TRACK, COLOR_ACCENT, false);

    face_wifi_ = create_label(page, fonts_.small, COLOR_MUTED, "");
    lv_obj_align(face_wifi_, LV_ALIGN_CENTER, 0, -84);

    face_time_ = create_label(page, fonts_.huge, COLOR_TEXT, "--:--");
    lv_obj_align(face_time_, LV_ALIGN_CENTER, 0, -12);

    face_date_ = create_label(page, fonts_.body, COLOR_ACCENT, "");
    lv_obj_align(face_date_, LV_ALIGN_CENTER, 0, 50);

    auto *hint = create_label(page, fonts_.small, COLOR_DIM, "轻触或旋转 打开应用");
    lv_obj_align(hint, LV_ALIGN_CENTER, 0, 104);

    pages_.push_back(Page{ShellKind::Face, page, nullptr, nullptr, false});
}

void WatchUi::Impl::build_overlays()
{
    auto *layer = lv_display_get_layer_sys(lv_display_get_default());

    toast_ = create_plain(layer);
    lv_obj_set_style_bg_color(toast_, lv_color_hex(0x111827), 0);
    lv_obj_set_style_bg_opa(toast_, LV_OPA_90, 0);
    lv_obj_set_style_radius(toast_, 18, 0);
    lv_obj_set_style_pad_hor(toast_, 16, 0);
    lv_obj_set_style_pad_ver(toast_, 8, 0);
    lv_obj_set_size(toast_, LV_SIZE_CONTENT, LV_SIZE_CONTENT);
    lv_obj_remove_flag(toast_, LV_OBJ_FLAG_CLICKABLE);
    toast_label_ = create_label(toast_, fonts_.body, COLOR_TEXT, "");
    lv_obj_set_style_max_width(toast_label_, 220, 0);
    lv_obj_set_style_text_align(toast_label_, LV_TEXT_ALIGN_CENTER, 0);
    lv_label_set_long_mode(toast_label_, LV_LABEL_LONG_MODE_WRAP);
    lv_obj_align(toast_, LV_ALIGN_CENTER, 0, 112);
    lv_obj_add_flag(toast_, LV_OBJ_FLAG_HIDDEN);

    // Legacy Brookesia-app exit affordance. Native pages use swipe-back / 返回 instead.
    home_button_ = create_circle(layer, 40, 0x000000);
    lv_obj_set_style_bg_opa(home_button_, LV_OPA_60, 0);
    lv_obj_set_style_border_color(home_button_, lv_color_hex(COLOR_DIM), 0);
    lv_obj_set_style_border_width(home_button_, 1, 0);
    lv_obj_set_ext_click_area(home_button_, 10);
    lv_obj_add_flag(home_button_, LV_OBJ_FLAG_CLICKABLE);
    lv_obj_align(home_button_, LV_ALIGN_TOP_MID, 0, 6);
    auto *home_icon = create_label(home_button_, fonts_.symbol, COLOR_TEXT, LV_SYMBOL_HOME);
    lv_obj_center(home_icon);
    lv_obj_add_event_cb(home_button_, [](lv_event_t *e) {
        auto *self = static_cast<Impl *>(lv_event_get_user_data(e));
        // Reclaim the round shell immediately so Brookesia's launcher never peeks through
        // during the multi-second app teardown.
        self->claim_display(true);
        const auto app_id = self->active_app_.load();
        if (app_id == system::core::INVALID_APP_ID) {
            return;
        }
        self->worker_.post([self, app_id]() {
            auto result = self->system_->request_close_app(app_id);
            if (!result) {
                BROOKESIA_LOGW("Failed to close app %1%: %2%", app_id, result.error());
            }
        });
    }, LV_EVENT_CLICKED, this);
    lv_obj_add_flag(home_button_, LV_OBJ_FLAG_HIDDEN);

    volume_ring_ = lv_arc_create(layer);
    lv_obj_set_size(volume_ring_, 352, 352);
    lv_obj_center(volume_ring_);
    lv_arc_set_rotation(volume_ring_, 270);
    lv_arc_set_bg_angles(volume_ring_, 0, 360);
    lv_arc_set_range(volume_ring_, 0, 100);
    style_ring_arc(volume_ring_, 8, COLOR_TRACK, COLOR_VOLUME, false);
    volume_label_ = create_label(volume_ring_, fonts_.body, COLOR_TEXT, "");
    lv_obj_set_style_bg_color(volume_label_, lv_color_hex(0x111827), 0);
    lv_obj_set_style_bg_opa(volume_label_, LV_OPA_90, 0);
    lv_obj_set_style_radius(volume_label_, 16, 0);
    lv_obj_set_style_pad_hor(volume_label_, 14, 0);
    lv_obj_set_style_pad_ver(volume_label_, 6, 0);
    lv_obj_align(volume_label_, LV_ALIGN_BOTTOM_MID, 0, -26);
    lv_obj_add_flag(volume_ring_, LV_OBJ_FLAG_HIDDEN);
}

void WatchUi::Impl::open_menu()
{
    if (top_page().kind != ShellKind::Face) {
        return;
    }
    auto *page = create_page();
    auto list = std::make_unique<CurvedList>(page, fonts_, "应用");
    list->add_row(LV_SYMBOL_LEFT, "", COLOR_SURFACE, "表盘", "", [this]() {
        pop();
    });
    list->add_row(nullptr, "AI", 0x06B6D4, "AI 对话", "", [this]() {
        apps::open_ai_chat(*this);
    });
    list->add_row(LV_SYMBOL_AUDIO, "", 0xEC4899, "音乐", "", [this]() {
        apps::open_music(*this);
    });
    list->add_row(LV_SYMBOL_DIRECTORY, "", 0xF59E0B, "文件", "", [this]() {
        apps::open_files(*this);
    });
    list->add_row(LV_SYMBOL_SETTINGS, "", 0x6366F1, "设置", "", [this]() {
        open_settings();
    });
    list->add_row(LV_SYMBOL_WIFI, "", 0x0EA5E9, "无线网络", "", [this]() {
        open_wifi();
    });
    list->add_row(LV_SYMBOL_BELL, "", 0xF97316, "时钟工具", "", [this]() {
        apps::open_clock_tools(*this);
    });
    list->add_row(LV_SYMBOL_PLAY, "", 0x16A34A, "游戏", "", [this]() {
        apps::open_games(*this);
    });
    list->add_row(LV_SYMBOL_DOWNLOAD, "", 0x3B82F6, "应用商店", "", [this]() {
        open_store();
    });
    list->focus(1, false);
    push_shell(Page{ShellKind::Menu, page, std::move(list), nullptr, true});
}

void WatchUi::Impl::open_settings()
{
    auto &services = WatchServices::get_instance();
    auto *page = create_page();
    auto list = std::make_unique<CurvedList>(page, fonts_, "设置");
    list->add_row(LV_SYMBOL_LEFT, "", COLOR_SURFACE, "返回", "", [this]() {
        pop();
    });
    list->add_row(LV_SYMBOL_EYE_OPEN, "", 0xEAB308, "亮度", std::to_string(services.brightness()) + "%", [this]() {
        open_value(ValueKind::Brightness);
    });
    list->add_row(LV_SYMBOL_VOLUME_MAX, "", 0x8B5CF6, "音量", std::to_string(services.volume()) + "%", [this]() {
        open_value(ValueKind::Volume);
    });
    list->add_row(LV_SYMBOL_WIFI, "", 0x0EA5E9, "无线网络", wifi_state_text(services.wifi_snapshot().state), [this]() {
        open_wifi();
    });
    list->add_row(LV_SYMBOL_HOME, "", 0x334155, "关于", "", [this]() {
        toast("VIEWE DeskNob\nESP32-S31 · 圆形手表界面");
    });
    list->focus(1, false);
    push_shell(Page{ShellKind::Settings, page, std::move(list), nullptr, true});
}

void WatchUi::Impl::open_value(ValueKind kind)
{
    value_kind_ = kind;
    const bool brightness = kind == ValueKind::Brightness;
    const int32_t value = brightness ? WatchServices::get_instance().brightness() :
                          WatchServices::get_instance().volume();

    auto *page = create_page();
    value_arc_ = lv_arc_create(page);
    lv_obj_set_size(value_arc_, 316, 316);
    lv_obj_center(value_arc_);
    lv_arc_set_rotation(value_arc_, 135);
    lv_arc_set_bg_angles(value_arc_, 0, 270);
    lv_arc_set_range(value_arc_, brightness ? MIN_BRIGHTNESS : 0, 100);
    lv_arc_set_value(value_arc_, value);
    style_ring_arc(value_arc_, 22, COLOR_TRACK, brightness ? COLOR_ACCENT : COLOR_VOLUME, true);
    lv_obj_add_event_cb(value_arc_, on_value_arc_changed, LV_EVENT_VALUE_CHANGED, this);

    auto *title = create_label(page, fonts_.body, COLOR_MUTED, brightness ? "亮度" : "音量");
    lv_obj_align(title, LV_ALIGN_CENTER, 0, -86);
    auto *icon = create_label(page, fonts_.symbol_large, brightness ? COLOR_ACCENT : COLOR_VOLUME,
                              brightness ? LV_SYMBOL_EYE_OPEN : LV_SYMBOL_VOLUME_MAX);
    lv_obj_align(icon, LV_ALIGN_CENTER, 0, -50);
    value_label_ = create_label(page, fonts_.large, COLOR_TEXT, std::to_string(value) + "%");
    lv_obj_align(value_label_, LV_ALIGN_CENTER, 0, 12);

    auto *done = create_round_button(page, 60, brightness ? COLOR_ACCENT : COLOR_VOLUME, fonts_.symbol_large,
                                     LV_SYMBOL_OK, COLOR_BG);
    lv_obj_align(done, LV_ALIGN_BOTTOM_MID, 0, -22);
    on_click(done, [this]() {
        pop();
    });

    value_pending_ = -1;
    push_shell(Page{ShellKind::Value, page, nullptr, nullptr, true});
}

void WatchUi::Impl::open_wifi()
{
    auto &services = WatchServices::get_instance();
    const auto snapshot = services.wifi_snapshot();
    auto *page = create_page();
    auto list = std::make_unique<CurvedList>(page, fonts_, "无线网络");
    list->add_row(LV_SYMBOL_LEFT, "", COLOR_SURFACE, "返回", "", [this]() {
        pop();
    });
    wifi_status_row_ = list->add_row(LV_SYMBOL_WIFI, "", 0x0EA5E9, wifi_state_text(snapshot.state),
                                     snapshot.connected_ssid, [this]() {
        const auto current = WatchServices::get_instance().wifi_snapshot();
        if (current.state == "Connected") {
            WatchServices::get_instance().wifi_disconnect();
            toast("已断开 " + current.connected_ssid);
        } else {
            toast(wifi_state_text(current.state));
        }
    });
    wifi_scan_row_ = list->add_row(LV_SYMBOL_REFRESH, "", 0x334155, "扫描网络", "", []() {
        WatchServices::get_instance().wifi_start_scan();
    });
    wifi_first_ap_row_ = list->size();
    rebuild_wifi_aps(*list, snapshot);
    list->focus(wifi_status_row_, false);
    push_shell(Page{ShellKind::Wifi, page, std::move(list), nullptr, true});
    wifi_shown_error_.clear();
    services.wifi_start_scan();
}

void WatchUi::Impl::rebuild_wifi_aps(CurvedList &list, const WatchServices::WifiSnapshot &snapshot)
{
    list.truncate(wifi_first_ap_row_);
    wifi_aps_ = snapshot.aps;
    wifi_shown_generation_ = snapshot.scan_generation;
    for (size_t i = 0; i < wifi_aps_.size(); ++i) {
        const auto &ap = wifi_aps_[i];
        const bool connected = snapshot.state == "Connected" && ap.ssid == snapshot.connected_ssid;
        list.add_row(LV_SYMBOL_WIFI, "", wifi_level_color(ap.signal_level), ap.ssid,
        connected ? "已连接" : (ap.locked ? "加密" : "开放"), [this, i]() {
            if (i >= wifi_aps_.size()) {
                return;
            }
            const auto ap = wifi_aps_[i];
            const auto current = WatchServices::get_instance().wifi_snapshot();
            if (current.state == "Connected" && current.connected_ssid == ap.ssid) {
                toast("已连接 " + ap.ssid);
            } else if (ap.locked) {
                open_password(ap.ssid);
            } else {
                WatchServices::get_instance().wifi_connect(ap.ssid, "");
                toast("正在连接 " + ap.ssid);
            }
        });
    }
}

void WatchUi::Impl::open_password(const std::string &ssid)
{
    password_ssid_ = ssid;
    auto *page = create_page();

    auto *title = create_label(page, fonts_.small, COLOR_MUTED, ssid);
    lv_label_set_long_mode(title, LV_LABEL_LONG_MODE_DOTS);
    lv_obj_set_width(title, 180);
    lv_obj_set_style_text_align(title, LV_TEXT_ALIGN_CENTER, 0);
    lv_obj_align(title, LV_ALIGN_TOP_MID, 0, 34);

    password_textarea_ = lv_textarea_create(page);
    lv_obj_remove_style_all(password_textarea_);
    lv_obj_set_size(password_textarea_, 220, 42);
    lv_obj_align(password_textarea_, LV_ALIGN_TOP_MID, 0, 62);
    lv_textarea_set_one_line(password_textarea_, true);
    lv_textarea_set_password_mode(password_textarea_, true);
    lv_textarea_set_placeholder_text(password_textarea_, "Password");
    lv_obj_set_style_bg_color(password_textarea_, lv_color_hex(COLOR_SURFACE), 0);
    lv_obj_set_style_bg_opa(password_textarea_, LV_OPA_COVER, 0);
    lv_obj_set_style_radius(password_textarea_, 21, 0);
    lv_obj_set_style_pad_hor(password_textarea_, 16, 0);
    lv_obj_set_style_pad_ver(password_textarea_, 9, 0);
    lv_obj_set_style_text_font(password_textarea_, &lv_font_montserrat_20, 0);
    lv_obj_set_style_text_color(password_textarea_, lv_color_hex(COLOR_TEXT), 0);
    lv_obj_set_style_text_color(password_textarea_, lv_color_hex(COLOR_DIM), LV_PART_TEXTAREA_PLACEHOLDER);
    lv_obj_set_style_border_color(password_textarea_, lv_color_hex(COLOR_ACCENT), LV_PART_CURSOR);
    lv_obj_set_style_border_width(password_textarea_, 2, LV_PART_CURSOR);
    lv_obj_set_style_border_side(password_textarea_, LV_BORDER_SIDE_LEFT, LV_PART_CURSOR);
    lv_obj_set_style_anim_duration(password_textarea_, 500, LV_PART_CURSOR);
    lv_obj_add_state(password_textarea_, LV_STATE_FOCUSED);

    auto *keyboard = lv_keyboard_create(page);
    lv_obj_remove_style_all(keyboard);
    lv_obj_set_size(keyboard, 284, 176);
    lv_obj_align(keyboard, LV_ALIGN_TOP_MID, 0, 114);
    lv_keyboard_set_map(keyboard, LV_KEYBOARD_MODE_TEXT_LOWER, KB_MAP_LOWER, KB_CTRL_TEXT);
    lv_keyboard_set_map(keyboard, LV_KEYBOARD_MODE_TEXT_UPPER, KB_MAP_UPPER, KB_CTRL_TEXT);
    lv_keyboard_set_map(keyboard, LV_KEYBOARD_MODE_SPECIAL, KB_MAP_SPECIAL, KB_CTRL_SPECIAL);
    lv_keyboard_set_mode(keyboard, LV_KEYBOARD_MODE_TEXT_LOWER);
    lv_keyboard_set_textarea(keyboard, password_textarea_);
    lv_obj_set_style_pad_all(keyboard, 0, 0);
    lv_obj_set_style_pad_row(keyboard, 5, 0);
    lv_obj_set_style_pad_column(keyboard, 4, 0);
    lv_obj_set_style_bg_color(keyboard, lv_color_hex(COLOR_SURFACE), LV_PART_ITEMS);
    lv_obj_set_style_bg_opa(keyboard, LV_OPA_COVER, LV_PART_ITEMS);
    lv_obj_set_style_radius(keyboard, 8, LV_PART_ITEMS);
    lv_obj_set_style_text_font(keyboard, &lv_font_montserrat_20, LV_PART_ITEMS);
    lv_obj_set_style_text_color(keyboard, lv_color_hex(COLOR_TEXT), LV_PART_ITEMS);
    lv_obj_set_style_bg_color(keyboard, lv_color_hex(0x0F172A),
                              static_cast<lv_style_selector_t>(LV_PART_ITEMS) | LV_STATE_CHECKED);
    lv_obj_set_style_text_color(keyboard, lv_color_hex(COLOR_ACCENT),
                                static_cast<lv_style_selector_t>(LV_PART_ITEMS) | LV_STATE_CHECKED);
    lv_obj_set_style_bg_color(keyboard, lv_color_hex(COLOR_ACCENT),
                              static_cast<lv_style_selector_t>(LV_PART_ITEMS) | LV_STATE_PRESSED);
    lv_obj_set_style_text_color(keyboard, lv_color_hex(COLOR_BG),
                                static_cast<lv_style_selector_t>(LV_PART_ITEMS) | LV_STATE_PRESSED);
    lv_obj_add_event_cb(keyboard, on_keyboard_event, LV_EVENT_READY, this);
    lv_obj_add_event_cb(keyboard, on_keyboard_event, LV_EVENT_CANCEL, this);

    push_shell(Page{ShellKind::Password, page, nullptr, nullptr, false});
}

void WatchUi::Impl::open_store()
{
    auto *page = create_page();
    auto list = std::make_unique<CurvedList>(page, fonts_, "应用商店");
    list->add_row(LV_SYMBOL_LEFT, "", COLOR_SURFACE, "返回", "", [this]() {
        pop();
    });
    list->add_row(LV_SYMBOL_SD_CARD, "", 0x0EA5E9, "从 SD 卡安装", ".bpk", [this]() {
        toast("请把 .bpk 放到 SD 卡\n用「文件」打开安装包");
    });
    list->add_row(LV_SYMBOL_DIRECTORY, "", 0xF59E0B, "浏览文件", "", [this]() {
        apps::open_files(*this);
    });
    list->add_row(LV_SYMBOL_WARNING, "", COLOR_WARN, "在线商店", "适配中", [this]() {
        toast("在线商店圆屏版适配中");
    });
    list->focus(1, false);
    push(page, std::make_unique<ListController>(std::move(list)));
}

void WatchUi::Impl::claim_display(bool own)
{
    owns_display_ = own;
    auto *display = lv_display_get_default();
    for (auto *layer : {
                lv_display_get_screen_active(display), lv_display_get_layer_top(display),
                lv_display_get_layer_bottom(display)
            }) {
        if (layer == nullptr) {
            continue;
        }
        if (own) {
            lv_obj_add_flag(layer, LV_OBJ_FLAG_HIDDEN);
        } else {
            lv_obj_remove_flag(layer, LV_OBJ_FLAG_HIDDEN);
        }
    }

    if (own) {
        lv_obj_remove_flag(root_, LV_OBJ_FLAG_HIDDEN);
        lv_obj_move_foreground(root_);
        lv_obj_add_flag(home_button_, LV_OBJ_FLAG_HIDDEN);
        lv_obj_add_flag(volume_ring_, LV_OBJ_FLAG_HIDDEN);
    } else {
        lv_obj_add_flag(root_, LV_OBJ_FLAG_HIDDEN);
        lv_obj_add_flag(toast_, LV_OBJ_FLAG_HIDDEN);
        lv_obj_remove_flag(home_button_, LV_OBJ_FLAG_HIDDEN);
        lv_obj_move_foreground(home_button_);
    }
}

void WatchUi::Impl::reassert_display_owner()
{
    if (!owns_display_.load()) {
        return;
    }
    // Brookesia recreates screens while tearing apps down; keep them buried under the shell.
    // Avoid move_foreground every tick — it dirties the whole tree and can hitch under audio load.
    auto *display = lv_display_get_default();
    bool touched = false;
    for (auto *layer : {
                lv_display_get_screen_active(display), lv_display_get_layer_top(display)
            }) {
        if (layer != nullptr && !lv_obj_has_flag(layer, LV_OBJ_FLAG_HIDDEN)) {
            lv_obj_add_flag(layer, LV_OBJ_FLAG_HIDDEN);
            touched = true;
        }
    }
    if (lv_obj_has_flag(root_, LV_OBJ_FLAG_HIDDEN)) {
        lv_obj_remove_flag(root_, LV_OBJ_FLAG_HIDDEN);
        touched = true;
    }
    if (touched) {
        lv_obj_move_foreground(root_);
    }
}

void WatchUi::Impl::app_started(AppId app_id)
{
    // Only hide the shell when a legacy Brookesia app really comes to the foreground.
    // Native watch pages never go through these hooks.
    active_app_ = app_id;
    LvglLock lock;
    claim_display(false);
}

void WatchUi::Impl::app_stopped(AppId app_id)
{
    auto expected = app_id;
    if (!active_app_.compare_exchange_strong(expected, system::core::INVALID_APP_ID)) {
        return;
    }
    LvglLock lock;
    claim_display(true);
}

void WatchUi::Impl::show_volume_overlay()
{
    const int32_t volume = WatchServices::get_instance().volume();
    lv_arc_set_value(volume_ring_, volume);
    lv_label_set_text(volume_label_, (std::string(LV_SYMBOL_VOLUME_MAX " ") + std::to_string(volume)).c_str());
    lv_obj_remove_flag(volume_ring_, LV_OBJ_FLAG_HIDDEN);
    lv_obj_move_foreground(volume_ring_);
    volume_until_ms_ = lv_tick_get() + VOLUME_OVERLAY_MS;
}

void WatchUi::Impl::update_clock()
{
    const time_t now = time(nullptr);
    struct tm local = {};
    localtime_r(&now, &local);

    char buffer[32];
    snprintf(buffer, sizeof(buffer), "%02d:%02d", local.tm_hour, local.tm_min);
    if (face_time_text_ != buffer) {
        face_time_text_ = buffer;
        lv_label_set_text(face_time_, buffer);
    }
    lv_arc_set_value(face_seconds_, local.tm_sec);

    std::string date;
    if (local.tm_year + 1900 < 2024) {
        date = "时间未同步";
    } else {
        snprintf(buffer, sizeof(buffer), "%d月%d日 ", local.tm_mon + 1, local.tm_mday);
        date = std::string(buffer) + WEEKDAYS[local.tm_wday % 7];
    }
    if (face_date_text_ != date) {
        face_date_text_ = date;
        lv_label_set_text(face_date_, date.c_str());
    }
}

void WatchUi::Impl::update_status()
{
    const auto snapshot = WatchServices::get_instance().wifi_snapshot();
    const bool connected = snapshot.state == "Connected";
    std::string wifi_text = std::string(LV_SYMBOL_WIFI " ") +
                            (connected && !snapshot.connected_ssid.empty() ? snapshot.connected_ssid :
                             wifi_state_text(snapshot.state));
    if (wifi_text != face_wifi_text_) {
        face_wifi_text_ = wifi_text;
        lv_label_set_text(face_wifi_, wifi_text.c_str());
        lv_obj_set_style_text_color(face_wifi_, lv_color_hex(connected ? COLOR_OK : COLOR_MUTED), 0);
    }

    auto &page = top_page();
    if (page.kind == ShellKind::Settings && page.list) {
        page.list->set_value(3, wifi_state_text(snapshot.state));
    } else if (page.kind == ShellKind::Wifi && page.list) {
        page.list->set_text(wifi_status_row_, wifi_state_text(snapshot.state));
        page.list->set_value(wifi_status_row_, snapshot.connected_ssid);
        page.list->set_text(wifi_scan_row_, snapshot.scanning ? "扫描中…" : "扫描网络");
        if (snapshot.scan_generation != wifi_shown_generation_) {
            rebuild_wifi_aps(*page.list, snapshot);
            page.list->refresh_geometry();
        }
        if (!snapshot.last_error.empty() && snapshot.last_error != wifi_shown_error_) {
            toast(snapshot.last_error);
        }
        wifi_shown_error_ = snapshot.last_error;
    }
}

void WatchUi::Impl::apply_pending_value()
{
    if (value_pending_ < 0) {
        return;
    }
    auto &services = WatchServices::get_instance();
    if (value_kind_ == ValueKind::Brightness) {
        services.set_brightness(value_pending_);
    } else {
        services.set_volume(value_pending_);
    }
    value_pending_ = -1;
    last_value_apply_ms_ = lv_tick_get();
}

void WatchUi::Impl::handle_knob()
{
    const int32_t steps = Knob::get_instance().take_steps();
    if (steps == 0) {
        return;
    }
    if (active_app_.load() != system::core::INVALID_APP_ID) {
        adjust_volume(steps);
        return;
    }

    auto &page = top_page();
    if (page.controller) {
        page.controller->on_knob(steps);
        return;
    }
    switch (page.kind) {
    case ShellKind::Face:
        open_menu();
        break;
    case ShellKind::Value:
        if (value_arc_ != nullptr) {
            const int32_t next = std::clamp<int32_t>(
                                     lv_arc_get_value(value_arc_) + steps * KNOB_VALUE_STEP,
                                     lv_arc_get_min_value(value_arc_), lv_arc_get_max_value(value_arc_)
                                 );
            lv_arc_set_value(value_arc_, next);
            lv_obj_send_event(value_arc_, LV_EVENT_VALUE_CHANGED, nullptr);
        }
        break;
    case ShellKind::Password:
        break;
    default:
        if (page.list) {
            page.list->move_focus(steps);
        }
        break;
    }
}

void WatchUi::Impl::tick()
{
    const uint32_t now = lv_tick_get();
    reassert_display_owner();
    handle_knob();
    apps::poll_clock_tools(*this);

    if (toast_until_ms_ != 0 && static_cast<int32_t>(now - toast_until_ms_) >= 0) {
        toast_until_ms_ = 0;
        lv_obj_add_flag(toast_, LV_OBJ_FLAG_HIDDEN);
    }
    if (volume_until_ms_ != 0 && static_cast<int32_t>(now - volume_until_ms_) >= 0) {
        volume_until_ms_ = 0;
        lv_obj_add_flag(volume_ring_, LV_OBJ_FLAG_HIDDEN);
    }
    if (now - last_wifi_poll_ms_ >= WIFI_POLL_PERIOD_MS) {
        last_wifi_poll_ms_ = now;
        WatchServices::get_instance().wifi_refresh_state();
    }
    if (value_pending_ >= 0 && now - last_value_apply_ms_ >= VALUE_APPLY_PERIOD_MS) {
        apply_pending_value();
    }

    if (!owns_display_.load()) {
        return;
    }
    if (now - last_clock_ms_ >= CLOCK_PERIOD_MS) {
        last_clock_ms_ = now;
        update_clock();
    }
    if (now - last_status_ms_ >= STATUS_PERIOD_MS) {
        last_status_ms_ = now;
        update_status();
    }
    if (top_page().controller) {
        top_page().controller->on_tick(now);
    }
}

void WatchUi::Impl::on_tick(lv_timer_t *timer)
{
    static_cast<Impl *>(lv_timer_get_user_data(timer))->tick();
}

void WatchUi::Impl::on_page_gesture(lv_event_t *e)
{
    auto *self = static_cast<Impl *>(lv_event_get_user_data(e));
    auto *indev = lv_indev_active();
    if (indev == nullptr) {
        return;
    }
    const auto dir = lv_indev_get_gesture_dir(indev);
    auto &page = self->top_page();
    if (page.controller && page.controller->on_gesture(dir)) {
        lv_indev_wait_release(indev);
        return;
    }
    if (page.kind == ShellKind::Face) {
        if (dir == LV_DIR_TOP || dir == LV_DIR_LEFT) {
            lv_indev_wait_release(indev);
            defer([self]() {
                self->open_menu();
            });
        }
        return;
    }
    // Unified watch navigation: swipe up returns to the face from any page.
    if (dir == LV_DIR_TOP) {
        lv_indev_wait_release(indev);
        defer([self]() {
            self->go_home();
        });
        return;
    }
    if (dir == LV_DIR_RIGHT && page.swipe_back) {
        lv_indev_wait_release(indev);
        defer([self]() {
            self->pop();
        });
    }
}

void WatchUi::Impl::on_face_clicked(lv_event_t *e)
{
    auto *self = static_cast<Impl *>(lv_event_get_user_data(e));
    defer([self]() {
        self->open_menu();
    });
}

void WatchUi::Impl::on_value_arc_changed(lv_event_t *e)
{
    auto *self = static_cast<Impl *>(lv_event_get_user_data(e));
    if (self->value_arc_ == nullptr) {
        return;
    }
    const int32_t value = lv_arc_get_value(self->value_arc_);
    lv_label_set_text(self->value_label_, (std::to_string(value) + "%").c_str());
    self->value_pending_ = value;
}

void WatchUi::Impl::on_keyboard_event(lv_event_t *e)
{
    auto *self = static_cast<Impl *>(lv_event_get_user_data(e));
    if (lv_event_get_code(e) == LV_EVENT_READY && self->password_textarea_ != nullptr) {
        const std::string password = lv_textarea_get_text(self->password_textarea_);
        const auto ssid = self->password_ssid_;
        WatchServices::get_instance().wifi_connect(ssid, password);
        self->toast("正在连接 " + ssid);
    }
    defer([self]() {
        self->pop();
    });
}

WatchUi::WatchUi()
    : impl_(std::make_unique<Impl>())
{
}

WatchUi::~WatchUi() = default;

void WatchUi::install_early_cover()
{
    impl_->install_early_cover();
}

bool WatchUi::start(WatchSystem &system)
{
    return impl_->start(system);
}

void WatchUi::on_app_started(const WatchSystem::AppInfo &app)
{
    impl_->app_started(app.app_id);
}

void WatchUi::on_app_stopped(const WatchSystem::AppInfo &app)
{
    impl_->app_stopped(app.app_id);
}
