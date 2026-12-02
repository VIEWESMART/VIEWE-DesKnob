/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */
#include "brookesia/app_avi_player.hpp"

#include <memory>
#include <string>

#include "avi_player_engine.hpp"
#include "esp_err.h"

#define BROOKESIA_LOG_TAG "AviPlayer"
#include "brookesia/lib_utils/log.hpp"

namespace esp_brookesia::app::avi_player {
namespace {

constexpr const char *APP_ID = "brookesia.general.avi_player";
constexpr const char *APP_NAME_EN = "AVI Player";
constexpr const char *APP_NAME_ZH = "AVI播放";
constexpr const char *APP_ICON_ID = "launcher_icon";
constexpr const char *APP_ICON_PATH = "res/images/index.json";
constexpr const char *RESOURCE_DIR = "brookesia.general.avi_player";
constexpr const char *GUI_ROOT = "res/root.json";
constexpr const char *FLOW_ID = "avi";
constexpr const char *ACTION_REFRESH = "avi.refresh";
constexpr const char *ACTION_PLAY = "avi.play";
constexpr const char *ACTION_STOP = "avi.stop";
constexpr const char *PATH_STATUS = "/main/page/status";
constexpr const char *PATH_FILE = "/main/page/file";

} // namespace

struct AviPlayerApp::Impl {
    AviPlayerEngine engine;
    std::string current_file;

    std::expected<void, std::string> refresh_ui(system::core::AppContext &context)
    {
        auto mount = engine.ensure_sd_mounted();
        if (mount != ESP_OK) {
            BROOKESIA_LOGW("SD mount failed: %1%", esp_err_to_name(mount));
            (void)context.gui().set_text(PATH_STATUS, "SD 未挂载（可试 /littlefs）");
        } else {
            (void)context.gui().set_text(PATH_STATUS, "SD 已就绪");
        }

        current_file = engine.find_default_avi();
        if (current_file.empty()) {
            (void)context.gui().set_text(PATH_FILE, "未找到 .avi（放 /sdcard/output.avi）");
            (void)context.gui().set_text(PATH_STATUS, "无 AVI 文件");
        } else {
            (void)context.gui().set_text(PATH_FILE, current_file);
            (void)context.gui().set_text(PATH_STATUS, "就绪，点播放");
        }
        return {};
    }
};

AviPlayerApp::AviPlayerApp()
    : impl_(std::make_unique<Impl>())
{
}

AviPlayerApp::~AviPlayerApp() = default;

system::core::AppManifest AviPlayerApp::get_manifest() const
{
    return {
        .id = APP_ID,
        .name = APP_NAME_EN,
        .localized_names = {
            {"en", APP_NAME_EN},
            {"zh_CN", APP_NAME_ZH},
        },
        .version = "0.1.0",
        .kind = system::core::AppKind::Native,
        .visible = true,
        .preload_dom = false,
        .icon_id = APP_ICON_ID,
        .supported_systems = {},
        .icon_path = APP_ICON_PATH,
        .runtime_type = runtime::BackendType::Unknown,
        .app_path = {},
        .entry = {},
        .resource_dir = RESOURCE_DIR,
        .arguments = {},
    };
}

system::core::AppGuiDescriptor AviPlayerApp::get_gui_descriptor() const
{
    return {
        .root_kind = system::core::GuiRootKind::File,
        .root = GUI_ROOT,
        .resources = {},
        .screen_flows = {
            system::core::GuiScreenFlowEntry{
                .screen_flow = FLOW_ID,
                .layer = system::core::GuiAppLayer::AppDefault,
            },
        },
    };
}

std::expected<void, std::string> AviPlayerApp::on_start(system::core::AppContext &context)
{
    BROOKESIA_LOG_TRACE_GUARD_WITH_THIS();
    for (const char *action : {ACTION_REFRESH, ACTION_PLAY, ACTION_STOP}) {
        auto result = context.gui().subscribe_action(action);
        if (!result) {
            return result;
        }
    }
    return impl_->refresh_ui(context);
}

std::expected<void, std::string> AviPlayerApp::on_stop(system::core::AppContext &context)
{
    (void)context;
    impl_->engine.stop();
    return {};
}

std::expected<void, std::string> AviPlayerApp::on_pause(system::core::AppContext &context)
{
    (void)context;
    impl_->engine.stop();
    return {};
}

std::expected<void, std::string> AviPlayerApp::on_action(
    system::core::AppContext &context,
    std::string_view action
)
{
    if (action == ACTION_REFRESH) {
        return impl_->refresh_ui(context);
    }
    if (action == ACTION_STOP) {
        impl_->engine.stop();
        (void)context.gui().set_text(PATH_STATUS, "已停止");
        return {};
    }
    if (action == ACTION_PLAY) {
        if (impl_->current_file.empty()) {
            auto refreshed = impl_->refresh_ui(context);
            if (!refreshed) {
                return refreshed;
            }
        }
        if (impl_->current_file.empty()) {
            (void)context.gui().set_text(PATH_STATUS, "没有可播放文件");
            return {};
        }
        (void)context.gui().set_text(PATH_STATUS, "播放中…");
        auto err = impl_->engine.start(impl_->current_file);
        if (err != ESP_OK) {
            (void)context.gui().set_text(PATH_STATUS, std::string("播放失败: ") + esp_err_to_name(err));
            return std::unexpected(std::string("AVI play failed: ") + esp_err_to_name(err));
        }
        return {};
    }
    return {};
}

system::core::AppManifest AviPlayerAppProvider::get_manifest() const
{
    return AviPlayerApp().get_manifest();
}

std::shared_ptr<system::core::IApp> AviPlayerAppProvider::create_app()
{
    return std::make_shared<AviPlayerApp>();
}

BROOKESIA_SYSTEM_CORE_APP_PROVIDER_REGISTER_WITH_SYMBOL(
    AviPlayerAppProvider,
    APP_ID,
    app_avi_player_provider_symbol
);

} // namespace esp_brookesia::app::avi_player
