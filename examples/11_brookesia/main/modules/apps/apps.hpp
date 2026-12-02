/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: CC0-1.0
 */
#pragma once

#include <string>
#include <vector>
#include "modules/watch_kit.hpp"

/** Native round-screen apps of the watch shell. */
namespace watch::apps {

void open_ai_chat(WatchHost &host);
/** Stops/suspends the XiaoZhi agent audio path if it is still holding the shared Audio service. */
void release_ai_audio();

void open_music(WatchHost &host);
/** Opens the player and starts @p path (adding it to the playlist when it was not scanned). */
void open_music_file(WatchHost &host, const std::string &path);

void open_files(WatchHost &host);

void open_clock_tools(WatchHost &host);
/** Called from the shell tick so a running countdown can alert even when its page is closed. */
void poll_clock_tools(WatchHost &host);

void open_games(WatchHost &host);
void open_2048(WatchHost &host);
void open_flappy(WatchHost &host);
void open_nes(WatchHost &host);
void open_nes_rom(WatchHost &host, const std::string &path);

/** Recursively collects files under @p root whose lower-case extension is in @p extensions. */
std::vector<std::string> scan_files(
    const std::string &root, const std::vector<std::string> &extensions, int max_depth, size_t max_count
);

} // namespace watch::apps
