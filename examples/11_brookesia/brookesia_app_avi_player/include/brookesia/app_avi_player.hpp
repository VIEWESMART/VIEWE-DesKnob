/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */
#pragma once

#include <memory>
#include <string>
#include <string_view>
#include <vector>

#include "brookesia/system_core.hpp"

namespace esp_brookesia::app::avi_player {

class AviPlayerApp final: public system::core::IApp {
public:
    AviPlayerApp();
    ~AviPlayerApp() override;

    system::core::AppManifest get_manifest() const override;
    system::core::AppGuiDescriptor get_gui_descriptor() const override;
    std::expected<void, std::string> on_start(system::core::AppContext &context) override;
    std::expected<void, std::string> on_stop(system::core::AppContext &context) override;
    std::expected<void, std::string> on_pause(system::core::AppContext &context) override;
    std::expected<void, std::string> on_action(
        system::core::AppContext &context,
        std::string_view action
    ) override;

private:
    struct Impl;
    std::unique_ptr<Impl> impl_;
};

class AviPlayerAppProvider final: public system::core::IAppProvider {
public:
    system::core::AppManifest get_manifest() const override;
    std::shared_ptr<system::core::IApp> create_app() override;
};

} // namespace esp_brookesia::app::avi_player
