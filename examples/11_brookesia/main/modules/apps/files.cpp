/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: CC0-1.0
 */
#include <algorithm>
#include <cstdio>
#include <dirent.h>
#include <sys/stat.h>
#include <unistd.h>
#include "apps.hpp"

namespace watch::apps {

namespace {

constexpr size_t DIR_MAX_ENTRIES = 200;
constexpr uint32_t DELETE_CONFIRM_MS = 3000;

struct Entry {
    std::string name;
    std::string path;
    bool is_dir = false;
    uint64_t size = 0;
};

struct FileVisual {
    const char *symbol;
    uint32_t color;
};

bool is_audio(const std::string &ext)
{
    return ext == "mp3" || ext == "wav";
}

FileVisual visual_for(const Entry &entry)
{
    if (entry.is_dir) {
        return {LV_SYMBOL_DIRECTORY, 0xF59E0B};
    }
    const auto ext = lower_extension(entry.name);
    if (is_audio(ext) || ext == "flac" || ext == "aac" || ext == "m4a") {
        return {LV_SYMBOL_AUDIO, 0xEC4899};
    }
    if (ext == "jpg" || ext == "jpeg" || ext == "png" || ext == "bmp" || ext == "gif") {
        return {LV_SYMBOL_IMAGE, 0x10B981};
    }
    if (ext == "avi" || ext == "mp4" || ext == "mjpeg") {
        return {LV_SYMBOL_VIDEO, 0x8B5CF6};
    }
    if (ext == "nes") {
        return {LV_SYMBOL_PLAY, 0x16A34A};
    }
    return {LV_SYMBOL_FILE, 0x64748B};
}

std::vector<Entry> read_dir(const std::string &path)
{
    std::vector<Entry> entries;
    DIR *dir = opendir(path.c_str());
    if (dir == nullptr) {
        return entries;
    }
    while (auto *item = readdir(dir)) {
        const std::string name = item->d_name;
        if (name.empty() || name == "." || name == "..") {
            continue;
        }
        Entry entry;
        entry.name = name;
        entry.path = path + "/" + name;
        struct stat st = {};
        if (stat(entry.path.c_str(), &st) == 0) {
            entry.is_dir = S_ISDIR(st.st_mode);
            entry.size = static_cast<uint64_t>(st.st_size);
        } else {
            entry.is_dir = item->d_type == DT_DIR;
        }
        entries.push_back(std::move(entry));
        if (entries.size() >= DIR_MAX_ENTRIES) {
            break;
        }
    }
    closedir(dir);
    std::sort(entries.begin(), entries.end(), [](const Entry & a, const Entry & b) {
        if (a.is_dir != b.is_dir) {
            return a.is_dir;
        }
        return a.name < b.name;
    });
    return entries;
}

void open_dir(WatchHost &host, const std::string &path, const std::string &title);
void open_detail(WatchHost &host, const Entry &entry);

class DirPage: public ListController {
public:
    DirPage(WatchHost &host, std::unique_ptr<CurvedList> list, std::string path)
        : ListController(std::move(list))
        , host_(host)
        , path_(std::move(path))
    {
        reload();
    }

    void on_revealed() override
    {
        reload();
    }

private:
    void reload()
    {
        entries_ = read_dir(path_);
        list_->truncate(1);
        if (entries_.empty()) {
            list_->add_row(LV_SYMBOL_WARNING, "", COLOR_SURFACE, "空文件夹", "", nullptr);
        }
        for (size_t i = 0; i < entries_.size(); ++i) {
            const auto &entry = entries_[i];
            const auto visual = visual_for(entry);
            list_->add_row(visual.symbol, "", visual.color, entry.name, entry.is_dir ? "" : format_size(entry.size),
            guarded([this, i]() {
                if (i >= entries_.size()) {
                    return;
                }
                const auto entry = entries_[i];
                if (entry.is_dir) {
                    open_dir(host_, entry.path, entry.name);
                } else {
                    open_detail(host_, entry);
                }
            }));
        }
        list_->focus(list_->size() > 1 ? 1 : 0, false);
    }

    WatchHost &host_;
    std::string path_;
    std::vector<Entry> entries_;
};

class DetailPage: public PageController {
public:
    DetailPage(WatchHost &host, lv_obj_t *page, Entry entry)
        : host_(host)
        , entry_(std::move(entry))
    {
        const auto &fonts = host.fonts();
        const auto visual = visual_for(entry_);
        const auto ext = lower_extension(entry_.name);

        auto *icon = create_circle(page, 64, visual.color);
        lv_obj_align(icon, LV_ALIGN_TOP_MID, 0, 40);
        auto *icon_label = create_label(icon, fonts.symbol_large, COLOR_TEXT, visual.symbol);
        lv_obj_center(icon_label);

        auto *name = create_label(page, fonts.body, COLOR_TEXT, entry_.name);
        lv_obj_set_width(name, 250);
        lv_obj_set_style_text_align(name, LV_TEXT_ALIGN_CENTER, 0);
        lv_label_set_long_mode(name, LV_LABEL_LONG_MODE_WRAP);
        lv_obj_set_style_max_height(name, 56, 0);
        lv_obj_align(name, LV_ALIGN_TOP_MID, 0, 116);

        auto *size = create_label(page, fonts.small, COLOR_MUTED, format_size(entry_.size));
        lv_obj_align(size, LV_ALIGN_TOP_MID, 0, 178);

        const bool playable = is_audio(ext);
        const bool runnable = ext == "nes";
        if (playable || runnable) {
            auto *action = create_round_button(page, 64, playable ? 0xEC4899 : 0x16A34A, fonts.symbol_large,
                                               LV_SYMBOL_PLAY);
            lv_obj_align(action, LV_ALIGN_TOP_MID, -46, 214);
            on_click(action, guarded([this, playable]() {
                const auto path = entry_.path;
                auto &host = host_;
                host.pop();
                if (playable) {
                    open_music_file(host, path);
                } else {
                    open_nes_rom(host, path);
                }
            }));
        }

        delete_ = create_round_button(page, 64, COLOR_SURFACE, fonts.symbol_large, LV_SYMBOL_TRASH, COLOR_BAD);
        lv_obj_align(delete_, LV_ALIGN_TOP_MID, (playable || runnable) ? 46 : 0, 214);
        on_click(delete_, guarded([this]() {
            on_delete();
        }));

        hint_ = create_label(page, fonts.small, COLOR_BAD, "");
        lv_obj_align(hint_, LV_ALIGN_TOP_MID, 0, 292);

        host.add_back_button(page);
    }

    void on_tick(uint32_t now_ms) override
    {
        now_ms_ = now_ms;
        if (confirm_until_ms_ != 0 && static_cast<int32_t>(now_ms - confirm_until_ms_) >= 0) {
            confirm_until_ms_ = 0;
            lv_label_set_text(hint_, "");
            lv_obj_set_style_bg_color(delete_, lv_color_hex(COLOR_SURFACE), 0);
        }
    }

private:
    void on_delete()
    {
        if (confirm_until_ms_ == 0) {
            confirm_until_ms_ = lv_tick_get() + DELETE_CONFIRM_MS;
            lv_label_set_text(hint_, "再次点击确认删除");
            lv_obj_set_style_bg_color(delete_, lv_color_hex(0x7F1D1D), 0);
            return;
        }
        if (unlink(entry_.path.c_str()) == 0) {
            host_.toast("已删除");
        } else {
            host_.toast("删除失败");
        }
        host_.pop();
    }

    WatchHost &host_;
    Entry entry_;
    lv_obj_t *delete_ = nullptr;
    lv_obj_t *hint_ = nullptr;
    uint32_t confirm_until_ms_ = 0;
    uint32_t now_ms_ = 0;
};

void open_dir(WatchHost &host, const std::string &path, const std::string &title)
{
    auto *page = host.create_page();
    auto list = std::make_unique<CurvedList>(page, host.fonts(), title);
    list->add_row(LV_SYMBOL_LEFT, "", COLOR_SURFACE, "返回", "", [&host]() {
        host.pop();
    });
    host.push(page, std::make_unique<DirPage>(host, std::move(list), path));
}

void open_detail(WatchHost &host, const Entry &entry)
{
    auto *page = host.create_page();
    host.push(page, std::make_unique<DetailPage>(host, page, entry));
}

} // namespace

void open_files(WatchHost &host)
{
    auto *page = host.create_page();
    auto list = std::make_unique<CurvedList>(page, host.fonts(), "文件");
    list->add_row(LV_SYMBOL_LEFT, "", COLOR_SURFACE, "返回", "", [&host]() {
        host.pop();
    });
    struct stat st = {};
    const bool has_sd = stat("/sdcard", &st) == 0;
    list->add_row(LV_SYMBOL_SD_CARD, "", 0x0EA5E9, "SD 卡", has_sd ? "" : "未插入", [&host, has_sd]() {
        if (!has_sd) {
            host.toast("未检测到 SD 卡");
            return;
        }
        open_dir(host, "/sdcard", "SD 卡");
    });
    list->add_row(LV_SYMBOL_DRIVE, "", 0x64748B, "内部存储", "", [&host]() {
        open_dir(host, "/littlefs", "内部存储");
    });
    list->focus(1, false);
    host.push(page, std::make_unique<ListController>(std::move(list)));
}

} // namespace watch::apps
