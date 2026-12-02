/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */
#include "private/utils.hpp"
#include "boost/chrono.hpp"
#include "boost/thread.hpp"
#include "brookesia/lib_utils/thread_config.hpp"
#include "brookesia/gui_lvgl.hpp"
#include "brookesia/system_super.hpp"
#include "modules/general_services.hpp"
#include "modules/display.hpp"
#include "modules/knob.hpp"
#include "modules/watch_services.hpp"
#include "modules/watch_system.hpp"
#include "modules/watch_ui.hpp"

using namespace esp_brookesia;

extern "C" void app_main(void)
{
    BROOKESIA_LOGI("\n\n=== System Example ===\n");

    auto setup_task = []() {
        /* Initialize general services */
        BROOKESIA_CHECK_FALSE_EXIT(
            GeneralServices::get_instance().init(), "Failed to initialize general services"
        );

        /* Start display UI */
        auto &display = Display::get_instance();
        auto display_start_ret = display.start({});
        BROOKESIA_CHECK_FALSE_EXIT(display_start_ret, "Failed to start display");
        /* Cover Brookesia's rectangular shell before it can paint the launcher. */
        WatchUi::get_instance().install_early_cover();
        /* Start audio services */
        BROOKESIA_CHECK_FALSE_EXIT(
            GeneralServices::get_instance().start_audio_services(), "Failed to start audio services"
        );

        /* Create system instance */
        static std::unique_ptr<WatchSystem> system_instance;
        system_instance = std::make_unique<WatchSystem>();
        system_instance->set_app_hooks(
        [](const WatchSystem::AppInfo & app) {
            WatchUi::get_instance().on_app_started(app);
        },
        [](const WatchSystem::AppInfo & app) {
            WatchUi::get_instance().on_app_stopped(app);
        }
        );

        /* Configure system */
        system::super::System::Config config;
        config.core_config.gui_backend = std::make_unique<gui::lvgl::Backend>();
        config.core_config.environment = {
            .width_px = static_cast<int32_t>(display.width()),
            .height_px = static_cast<int32_t>(display.height()),
            .density = 1.0F,
            .font_scale = 1.0F,
            // .language = "zh_CN",
            // .theme_id = "dark",
        };
        // config.core_config.enable_gui_view_debug = true;

        /* Initialize and start system */
        auto init_result = system_instance->init(std::move(config));
        BROOKESIA_CHECK_FALSE_EXIT(init_result, "System init failed: %1%", init_result.error());
        auto start_result = system_instance->start();
        BROOKESIA_CHECK_FALSE_EXIT(start_result, "System start failed: %1%", start_result.error());

        /* Round watch shell on top of the Brookesia system */
        if (!WatchServices::get_instance().init()) {
            BROOKESIA_LOGW("Watch services partially unavailable");
        }
        if (!Knob::get_instance().start()) {
            BROOKESIA_LOGW("Knob unavailable, touch only");
        }
        BROOKESIA_CHECK_FALSE_EXIT(WatchUi::get_instance().start(*system_instance), "Failed to start watch UI");
        WatchServices::get_instance().wifi_auto_connect();

        boost::this_thread::sleep_for(boost::chrono::seconds(10));

        BROOKESIA_LOGI("=== System Example Completed ===");
    };
    {
        /* Setup task in a high stack size thread to avoid stack overflow */
        BROOKESIA_THREAD_CONFIG_GUARD({
            .stack_size = 40 * 1024,
        });
        boost::thread(setup_task).detach();
    }
}
