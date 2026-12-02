/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */
#pragma once

#include <atomic>
#include <cstdint>
#include <memory>
#include <mutex>
#include <string>
#include <string_view>
#include <vector>

#include "esp_err.h"

namespace esp_brookesia::app::avi_player {

/**
 * @brief Mount microSD (safe GPIO60 sequence) and play MJPEG+PCM AVI fullscreen.
 */
class AviPlayerEngine {
public:
    AviPlayerEngine();
    ~AviPlayerEngine();

    AviPlayerEngine(const AviPlayerEngine &) = delete;
    AviPlayerEngine &operator=(const AviPlayerEngine &) = delete;

    /** Ensure /sdcard is mounted. Safe to call repeatedly. */
    esp_err_t ensure_sd_mounted();

    /** Scan /sdcard (and /littlefs/media) for .avi paths. */
    std::vector<std::string> list_avi_files();

    /** Prefer /sdcard/output.avi, else first found .avi. */
    std::string find_default_avi();

    esp_err_t start(std::string_view path);
    void stop();
    bool is_playing() const;

private:
    esp_err_t setup_display();
    void teardown_display();
    esp_err_t setup_audio(uint32_t sample_rate, uint32_t bits, uint32_t channels);
    void teardown_audio();
    esp_err_t setup_jpeg();
    void teardown_jpeg();
    esp_err_t setup_player();
    void teardown_player();

    void on_video(void *data);
    void on_audio(void *data);
    void on_audio_clock(uint32_t rate, uint32_t bits_cfg, uint32_t ch);
    void on_play_end();

    mutable std::mutex mutex_;
    std::string path_;
    std::atomic<bool> playing_{false};
    std::atomic<bool> loop_{true};
    bool sd_mounted_ = false;

    void *avi_handle_ = nullptr;
    void *jpeg_dec_ = nullptr;
    uint8_t *jpeg_input_ = nullptr;
    size_t jpeg_input_size_ = 0;

    // Type-erased shared_ptrs holding VisualOperation / AudioPlaybackOperation.
    std::shared_ptr<void> visual_op_holder_;
    std::shared_ptr<void> audio_op_holder_;
    std::string display_output_name_;
    std::string audio_output_name_ = "Speaker0";
    uint32_t display_w_ = 0;
    uint32_t display_h_ = 0;

    // Must be jpeg_alloc_decoder_mem OUTPUT buffers (DMA/alignment).
    uint8_t *frame_bufs_[2] = {nullptr, nullptr};
    size_t frame_buf_sizes_[2] = {0, 0};
    int frame_buf_idx_ = 0;
    uint32_t audio_rate_ = 44100;
    uint32_t audio_bits_ = 16;
    uint32_t audio_ch_ = 2;
};

} // namespace esp_brookesia::app::avi_player
