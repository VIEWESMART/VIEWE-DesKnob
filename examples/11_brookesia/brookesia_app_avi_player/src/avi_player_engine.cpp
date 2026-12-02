/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */
#include "avi_player_engine.hpp"

#include <algorithm>
#include <cctype>
#include <cstdlib>
#include <cstring>
#include <dirent.h>
#include <sys/stat.h>

#include <span>

#include "avi_player.h"
#include "driver/gpio.h"
#include "driver/jpeg_decode.h"
#include "driver/sdmmc_host.h"
#include "esp_check.h"
#include "esp_log.h"
#include "esp_vfs_fat.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "sdmmc_cmd.h"

#include "brookesia/service_manager/dataflow/audio/playback_operation.hpp"
#include "brookesia/service_manager/dataflow/registry.hpp"
#include "brookesia/service_manager/dataflow/visual/operation.hpp"
#include "brookesia/service_manager/service/manager.hpp"

namespace esp_brookesia::app::avi_player {
namespace {

constexpr const char *TAG = "avi_app";
constexpr gpio_num_t kSdPowerGpio = GPIO_NUM_60; // active low; do not drive as OUTPUT from cold boot
constexpr const char *kSdMountPoint = "/sdcard";
constexpr const char *kDefaultAvi = "/sdcard/output.avi";
constexpr size_t kRgb565Bpp = 2;
// video.avi JPEG is 768x768 → RGB888 needs 1769472 (too big); RGB565 needs 1179648.
// Cap at 800x768 RGB565 (~1.2MB) — fits DMA mem that rejected 1024x768 RGB888.
constexpr uint32_t kMaxDecodeW = 800;
constexpr uint32_t kMaxDecodeH = 768;
constexpr int kPcmGainNum = 4;
constexpr int kPcmGainDen = 5;
constexpr uint32_t kPresentTimeoutMs = 80;

using VisualOp = service::dataflow::VisualOperation;
using AudioOp = service::dataflow::AudioPlaybackOperation;

bool ends_with_avi(const char *name)
{
    const size_t n = std::strlen(name);
    if (n < 4) {
        return false;
    }
    return std::tolower(static_cast<unsigned char>(name[n - 4])) == '.' &&
           std::tolower(static_cast<unsigned char>(name[n - 3])) == 'a' &&
           std::tolower(static_cast<unsigned char>(name[n - 2])) == 'v' &&
           std::tolower(static_cast<unsigned char>(name[n - 1])) == 'i';
}

void scan_dir_for_avi(const char *dir_path, std::vector<std::string> &out)
{
    DIR *d = opendir(dir_path);
    if (!d) {
        return;
    }
    while (auto *e = readdir(d)) {
        if (e->d_name[0] == '.') {
            continue;
        }
        if (!ends_with_avi(e->d_name)) {
            continue;
        }
        std::string path = std::string(dir_path) + "/" + e->d_name;
        out.push_back(std::move(path));
    }
    closedir(d);
}

std::shared_ptr<VisualOp> as_visual(const std::shared_ptr<void> &holder)
{
    return std::static_pointer_cast<VisualOp>(holder);
}

std::shared_ptr<AudioOp> as_audio(const std::shared_ptr<void> &holder)
{
    return std::static_pointer_cast<AudioOp>(holder);
}

} // namespace

AviPlayerEngine::AviPlayerEngine() = default;

AviPlayerEngine::~AviPlayerEngine()
{
    stop();
}

esp_err_t AviPlayerEngine::ensure_sd_mounted()
{
    std::lock_guard lock(mutex_);
    if (sd_mounted_) {
        return ESP_OK;
    }

    // Board already configured GPIO60 as INPUT. Switch to OUTPUT after a short
    // settle so the 3.3 V rail does not collapse (see board_peripherals.yaml).
    vTaskDelay(pdMS_TO_TICKS(500));
    gpio_config_t pwr = {};
    pwr.pin_bit_mask = 1ULL << kSdPowerGpio;
    pwr.mode = GPIO_MODE_OUTPUT;
    pwr.pull_up_en = GPIO_PULLUP_DISABLE;
    pwr.pull_down_en = GPIO_PULLDOWN_DISABLE;
    pwr.intr_type = GPIO_INTR_DISABLE;
    ESP_RETURN_ON_ERROR(gpio_config(&pwr), TAG, "sd power gpio");
    gpio_set_level(kSdPowerGpio, 0); // active low = power on
    vTaskDelay(pdMS_TO_TICKS(200));

    sdmmc_host_t host = SDMMC_HOST_DEFAULT();
    host.slot = SDMMC_HOST_SLOT_0;
    host.max_freq_khz = SDMMC_FREQ_DEFAULT;

    sdmmc_slot_config_t slot = SDMMC_SLOT_CONFIG_DEFAULT();
    slot.width = 4;
    slot.clk = GPIO_NUM_24;
    slot.cmd = GPIO_NUM_25;
    slot.d0 = GPIO_NUM_20;
    slot.d1 = GPIO_NUM_21;
    slot.d2 = GPIO_NUM_22;
    slot.d3 = GPIO_NUM_23;
    slot.cd = SDMMC_SLOT_NO_CD;
    slot.wp = SDMMC_SLOT_NO_WP;
    slot.flags = SDMMC_SLOT_FLAG_INTERNAL_PULLUP;

    esp_vfs_fat_sdmmc_mount_config_t mount = {};
    mount.format_if_mount_failed = false;
    mount.max_files = 8;
    mount.allocation_unit_size = 16 * 1024;

    sdmmc_card_t *card = nullptr;
    esp_err_t err = ESP_FAIL;
    for (int i = 0; i < 3; ++i) {
        err = esp_vfs_fat_sdmmc_mount(kSdMountPoint, &host, &slot, &mount, &card);
        if (err == ESP_OK) {
            ESP_LOGI(TAG, "SD mounted at %s", kSdMountPoint);
            sd_mounted_ = true;
            return ESP_OK;
        }
        ESP_LOGW(TAG, "SD mount try %d failed: %s", i + 1, esp_err_to_name(err));
        vTaskDelay(pdMS_TO_TICKS(200));
    }
    return err;
}

std::vector<std::string> AviPlayerEngine::list_avi_files()
{
    std::vector<std::string> files;
    scan_dir_for_avi(kSdMountPoint, files);
    scan_dir_for_avi("/littlefs/media", files);
    scan_dir_for_avi("/littlefs", files);
    return files;
}

std::string AviPlayerEngine::find_default_avi()
{
    struct stat st {};
    if (stat(kDefaultAvi, &st) == 0) {
        return kDefaultAvi;
    }
    auto files = list_avi_files();
    if (!files.empty()) {
        return files.front();
    }
    return {};
}

esp_err_t AviPlayerEngine::setup_display()
{
    service::dataflow::VisualOperationConfig cfg;
    cfg.owner = "brookesia.general.avi_player";
    cfg.source = {
        .name = "AVI",
        .role = "video",
        .preferred_outputs = {},
        .priority = 10,
    };
    auto op_result = service::ServiceManager::get_instance().get_dataflow_registry().open_visual_operation(
        std::move(cfg)
    );
    if (!op_result) {
        ESP_LOGE(TAG, "open visual op: %s", op_result.error().c_str());
        return ESP_FAIL;
    }
    auto op = std::move(op_result.value());
    auto outputs = op->get_outputs();
    if (outputs.empty()) {
        op->close();
        return ESP_ERR_NOT_FOUND;
    }
    auto it = outputs.begin();
    if (it->pixel_format != service::dataflow::VisualPixelFormat::RGB565) {
        ESP_LOGE(TAG, "display is not RGB565");
        op->close();
        return ESP_ERR_NOT_SUPPORTED;
    }
    display_output_name_ = it->output.name;
    display_w_ = it->output.width;
    display_h_ = it->output.height;
    auto req = op->request_output(display_output_name_);
    if (!req) {
        ESP_LOGE(TAG, "request output: %s", req.error().c_str());
        op->close();
        return ESP_FAIL;
    }
    auto act = op->set_active_source(display_output_name_);
    if (!act) {
        ESP_LOGW(TAG, "activate source: %s", act.error().c_str());
    }

    visual_op_holder_ = std::static_pointer_cast<void>(op);
    ESP_LOGI(TAG, "display ready %lux%lu (%s)",
             static_cast<unsigned long>(display_w_),
             static_cast<unsigned long>(display_h_),
             display_output_name_.c_str());
    return ESP_OK;
}

void AviPlayerEngine::teardown_display()
{
    if (auto op = as_visual(visual_op_holder_)) {
        (void)op->release_output(display_output_name_);
        op->close();
    }
    visual_op_holder_.reset();
    display_output_name_.clear();
}

esp_err_t AviPlayerEngine::setup_audio(uint32_t sample_rate, uint32_t bits, uint32_t channels)
{
    teardown_audio();
    service::dataflow::AudioStreamConfig stream{
        .type = service::dataflow::AudioCodecFormat::PCM,
        .general = {
            .channels = static_cast<uint8_t>(channels ? channels : 2),
            .sample_bits = static_cast<uint8_t>(bits ? bits : 16),
            .sample_rate = sample_rate ? sample_rate : 44100,
            .frame_duration = 20,
        },
        .queue_size_bytes = 64 * 1024,
        .queue_policy = service::dataflow::AudioStreamQueuePolicy::DropNewest,
    };
    service::dataflow::AudioPlaybackOperationConfig cfg;
    cfg.owner = "brookesia.general.avi_player";
    cfg.source = {
        .name = "AVI",
        .role = "media",
        .preferred_outputs = {audio_output_name_},
        .priority = 10,
    };
    cfg.output_name = audio_output_name_;
    cfg.stream = stream;
    cfg.open_stream = false;

    auto op_result = service::ServiceManager::get_instance().get_dataflow_registry().open_audio_playback_operation(
        std::move(cfg)
    );
    if (!op_result) {
        ESP_LOGW(TAG, "audio unavailable: %s", op_result.error().c_str());
        return ESP_OK; // video-only fallback
    }
    auto op = std::move(op_result.value());
    auto req = op->request_output(audio_output_name_);
    if (!req) {
        ESP_LOGW(TAG, "audio request: %s", req.error().c_str());
        op->close();
        return ESP_OK;
    }
    (void)op->set_active_source(audio_output_name_);
    auto open = op->open_stream(audio_output_name_, stream);
    if (!open) {
        ESP_LOGW(TAG, "audio open: %s", open.error().c_str());
        op->close();
        return ESP_OK;
    }
    audio_rate_ = stream.general.sample_rate;
    audio_bits_ = stream.general.sample_bits;
    audio_ch_ = stream.general.channels;
    audio_op_holder_ = std::static_pointer_cast<void>(op);
    ESP_LOGI(TAG, "audio ready %lu Hz %lu bit %lu ch",
             static_cast<unsigned long>(audio_rate_),
             static_cast<unsigned long>(audio_bits_),
             static_cast<unsigned long>(audio_ch_));
    return ESP_OK;
}

void AviPlayerEngine::teardown_audio()
{
    if (auto op = as_audio(audio_op_holder_)) {
        (void)op->close_stream(audio_output_name_);
        (void)op->release_output(audio_output_name_);
        op->close();
    }
    audio_op_holder_.reset();
}

esp_err_t AviPlayerEngine::setup_jpeg()
{
    jpeg_decode_engine_cfg_t eng = {};
    eng.intr_priority = 0;
    eng.timeout_ms = 80;
    jpeg_decoder_handle_t handle = nullptr;
    ESP_RETURN_ON_ERROR(jpeg_new_decoder_engine(&eng, &handle), TAG, "jpeg engine");
    jpeg_dec_ = handle;

    jpeg_decode_memory_alloc_cfg_t tx_cfg = {};
    tx_cfg.buffer_direction = JPEG_DEC_ALLOC_INPUT_BUFFER;
    size_t alloc_size = 0;
    const size_t ask = static_cast<size_t>(display_w_) * display_h_;
    jpeg_input_ = static_cast<uint8_t *>(jpeg_alloc_decoder_mem(ask, &tx_cfg, &alloc_size));
    if (!jpeg_input_) {
        teardown_jpeg();
        return ESP_ERR_NO_MEM;
    }
    jpeg_input_size_ = alloc_size;

    // Single RGB565 OUTPUT buffer (jpeg_alloc for DMA/align).
    jpeg_decode_memory_alloc_cfg_t rx_cfg = {};
    rx_cfg.buffer_direction = JPEG_DEC_ALLOC_OUTPUT_BUFFER;
    const size_t frame_bytes = static_cast<size_t>(kMaxDecodeW) * kMaxDecodeH * kRgb565Bpp;
    size_t got = 0;
    frame_bufs_[0] = static_cast<uint8_t *>(jpeg_alloc_decoder_mem(frame_bytes, &rx_cfg, &got));
    if (!frame_bufs_[0]) {
        teardown_jpeg();
        return ESP_ERR_NO_MEM;
    }
    frame_buf_sizes_[0] = got;
    frame_bufs_[1] = nullptr;
    frame_buf_sizes_[1] = 0;
    ESP_LOGI(TAG, "JPEG out buf %u bytes (max %lux%lu RGB565)",
             static_cast<unsigned>(frame_buf_sizes_[0]),
             static_cast<unsigned long>(kMaxDecodeW),
             static_cast<unsigned long>(kMaxDecodeH));
    return ESP_OK;
}

void AviPlayerEngine::teardown_jpeg()
{
    for (int i = 0; i < 2; ++i) {
        if (frame_bufs_[i]) {
            free(frame_bufs_[i]);
            frame_bufs_[i] = nullptr;
            frame_buf_sizes_[i] = 0;
        }
    }
    if (jpeg_input_) {
        free(jpeg_input_);
        jpeg_input_ = nullptr;
        jpeg_input_size_ = 0;
    }
    if (jpeg_dec_) {
        jpeg_del_decoder_engine(static_cast<jpeg_decoder_handle_t>(jpeg_dec_));
        jpeg_dec_ = nullptr;
    }
}

esp_err_t AviPlayerEngine::setup_player()
{
    avi_player_config_t config = {};
    config.video_cb = [](frame_data_t *data, void *arg) {
        static_cast<AviPlayerEngine *>(arg)->on_video(data);
    };
    config.audio_cb = [](frame_data_t *data, void *arg) {
        static_cast<AviPlayerEngine *>(arg)->on_audio(data);
    };
    config.audio_set_clock_cb = [](uint32_t rate, uint32_t bits_cfg, uint32_t ch, void *arg) {
        static_cast<AviPlayerEngine *>(arg)->on_audio_clock(rate, bits_cfg, ch);
    };
    config.avi_play_end_cb = [](void *arg) {
        static_cast<AviPlayerEngine *>(arg)->on_play_end();
    };
    config.user_data = this;
    config.priority = 5;
    config.stack_size = 8192 * 3;
    config.buffer_size = 256 * 1024;
    config.coreID = 1;
#if ESP_IDF_VERSION >= ESP_IDF_VERSION_VAL(5, 1, 0)
    config.stack_in_psram = false;
#endif

    avi_player_handle_t handle = nullptr;
    ESP_RETURN_ON_ERROR(avi_player_init(config, &handle), TAG, "avi init");
    avi_handle_ = handle;
    return ESP_OK;
}

void AviPlayerEngine::teardown_player()
{
    if (avi_handle_) {
        auto handle = static_cast<avi_player_handle_t>(avi_handle_);
        (void)avi_player_play_stop(handle);
        (void)avi_player_deinit(handle);
        avi_handle_ = nullptr;
    }
}

esp_err_t AviPlayerEngine::start(std::string_view path)
{
    stop();
    if (path.empty()) {
        return ESP_ERR_INVALID_ARG;
    }

    {
        std::lock_guard lock(mutex_);
        path_ = std::string(path);
    }

    ESP_RETURN_ON_ERROR(setup_display(), TAG, "display");
    ESP_RETURN_ON_ERROR(setup_jpeg(), TAG, "jpeg");
    ESP_RETURN_ON_ERROR(setup_audio(audio_rate_, audio_bits_, audio_ch_), TAG, "audio");
    ESP_RETURN_ON_ERROR(setup_player(), TAG, "player");

    playing_ = true;
    esp_err_t err = avi_player_play_from_file(
        static_cast<avi_player_handle_t>(avi_handle_), path_.c_str()
    );
    if (err != ESP_OK) {
        ESP_LOGE(TAG, "play failed: %s", esp_err_to_name(err));
        stop();
        return err;
    }
    ESP_LOGI(TAG, "playing %s", path_.c_str());
    return ESP_OK;
}

void AviPlayerEngine::stop()
{
    playing_ = false;
    teardown_player();
    teardown_jpeg();
    teardown_audio();
    teardown_display();
}

bool AviPlayerEngine::is_playing() const
{
    return playing_.load();
}

void AviPlayerEngine::on_video(void *raw)
{
    auto *data = static_cast<frame_data_t *>(raw);
    if (!playing_ || !data || data->type != FRAME_TYPE_VIDEO || !jpeg_dec_ || !jpeg_input_) {
        return;
    }
    auto op = as_visual(visual_op_holder_);
    if (!op) {
        return;
    }
    if (data->data_bytes > jpeg_input_size_) {
        ESP_LOGE(TAG, "JPEG too large: %u > %u",
                 static_cast<unsigned>(data->data_bytes),
                 static_cast<unsigned>(jpeg_input_size_));
        return;
    }
    std::memcpy(jpeg_input_, data->data, data->data_bytes);

    uint8_t *fb = frame_bufs_[0];
    const size_t fb_size = frame_buf_sizes_[0];
    if (!fb || fb_size == 0) {
        return;
    }

    jpeg_decode_cfg_t decode_cfg = {};
    decode_cfg.output_format = JPEG_DECODE_OUT_FORMAT_RGB565;
    decode_cfg.rgb_order = JPEG_DEC_RGB_ELEMENT_ORDER_BGR;
    uint32_t out_size = 0;
    if (jpeg_decoder_process(
            static_cast<jpeg_decoder_handle_t>(jpeg_dec_), &decode_cfg, jpeg_input_, data->data_bytes,
            fb, fb_size, &out_size
        ) != ESP_OK) {
        ESP_LOGE(TAG, "JPEG decode failed");
        return;
    }

    uint32_t w = data->video_info.width ? data->video_info.width : display_w_;
    uint32_t h = data->video_info.height ? data->video_info.height : display_h_;
    // Prefer size implied by decoder output (handles MCU padding / AVI header mismatch).
    if (out_size >= kRgb565Bpp) {
        const uint32_t pixels = out_size / static_cast<uint32_t>(kRgb565Bpp);
        if (w > 0 && pixels % w == 0) {
            h = pixels / w;
        }
    }
    if (w > kMaxDecodeW || h > kMaxDecodeH) {
        ESP_LOGE(TAG, "frame %lux%lu exceeds decode canvas %lux%lu — re-encode to <=800x480",
                 static_cast<unsigned long>(w), static_cast<unsigned long>(h),
                 static_cast<unsigned long>(kMaxDecodeW), static_cast<unsigned long>(kMaxDecodeH));
        return;
    }
    static bool s_logged_video = false;
    if (!s_logged_video) {
        s_logged_video = true;
        ESP_LOGI(TAG, "video OK %lux%lu RGB565 (panel %lux%lu, out=%u)",
                 static_cast<unsigned long>(w), static_cast<unsigned long>(h),
                 static_cast<unsigned long>(display_w_), static_cast<unsigned long>(display_h_),
                 static_cast<unsigned>(out_size));
    }

    // Clip to panel if AVI is larger (e.g. 768x768 on 800x480).
    const uint32_t present_w = std::min(w, display_w_);
    const uint32_t present_h = std::min(h, display_h_);
    service::dataflow::VisualFrameInfo frame{
        .x = 0,
        .y = 0,
        .width = present_w,
        .height = present_h,
        .pixel_format = service::dataflow::VisualPixelFormat::RGB565,
    };

    if (present_w == w) {
        const size_t bytes = static_cast<size_t>(present_w) * present_h * kRgb565Bpp;
        (void)op->present_frame_sync(
            display_output_name_, frame, std::span<const uint8_t>(fb, bytes), kPresentTimeoutMs
        );
        return;
    }

    auto *rgb = reinterpret_cast<uint16_t *>(fb);
    for (uint32_t y = 0; y < present_h; ++y) {
        if (y > 0) {
            std::memmove(rgb + static_cast<size_t>(y) * present_w,
                         rgb + static_cast<size_t>(y) * w,
                         static_cast<size_t>(present_w) * sizeof(uint16_t));
        }
    }
    const size_t bytes = static_cast<size_t>(present_w) * present_h * kRgb565Bpp;
    (void)op->present_frame_sync(
        display_output_name_, frame, std::span<const uint8_t>(fb, bytes), kPresentTimeoutMs
    );
}

void AviPlayerEngine::on_audio(void *raw)
{
    auto *data = static_cast<frame_data_t *>(raw);
    if (!playing_ || !data || data->type != FRAME_TYPE_AUDIO) {
        return;
    }
    auto op = as_audio(audio_op_holder_);
    if (!op) {
        return;
    }
    auto *samples = reinterpret_cast<int16_t *>(data->data);
    const size_t count = data->data_bytes / sizeof(int16_t);
    for (size_t i = 0; i < count; ++i) {
        samples[i] = static_cast<int16_t>((static_cast<int32_t>(samples[i]) * kPcmGainNum) / kPcmGainDen);
    }
    (void)op->write_copy(
        audio_output_name_,
        std::span<const uint8_t>(data->data, data->data_bytes),
        40
    );
}

void AviPlayerEngine::on_audio_clock(uint32_t rate, uint32_t bits_cfg, uint32_t ch)
{
    ESP_LOGI(TAG, "AVI audio clock %lu Hz %lu bit %lu ch",
             static_cast<unsigned long>(rate),
             static_cast<unsigned long>(bits_cfg),
             static_cast<unsigned long>(ch));
    (void)setup_audio(rate, bits_cfg, ch);
}

void AviPlayerEngine::on_play_end()
{
    if (!playing_ || !loop_ || path_.empty() || !avi_handle_) {
        playing_ = false;
        return;
    }
    ESP_LOGI(TAG, "AVI ended, loop %s", path_.c_str());
    if (avi_player_play_from_file(static_cast<avi_player_handle_t>(avi_handle_), path_.c_str()) != ESP_OK) {
        ESP_LOGE(TAG, "loop play failed");
        playing_ = false;
    }
}

} // namespace esp_brookesia::app::avi_player
