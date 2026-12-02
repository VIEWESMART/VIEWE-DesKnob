# ---------------------------------------------------------------------------
# VIEWE DeskNob —— ESP-Brookesia 变色龙桌面示例 (11_brookesia)
#
# 基于官方 System Super / brookesia_chameleon 精简工程，板级改为 DeskNob：
# GC9B72 QSPI 360x360 + CST826 + ES8311。
# ---------------------------------------------------------------------------

if("${CMAKE_GENERATOR}" MATCHES "Ninja")
    set(CMAKE_NINJA_FORCE_RESPONSE_FILE 1 CACHE INTERNAL "")
endif()

cmake_minimum_required(VERSION 3.16)

option(CCACHE_ENABLE "Use ccache to accelerate repeat ESP-IDF builds" ON)

include($ENV{IDF_PATH}/tools/cmake/project.cmake)

if(CMAKE_HOST_WIN32)
    set(CONFIGDEP_ENABLE 0 CACHE BOOL "Disable esp-idf-configdep for Windows AUX path compatibility" FORCE)
endif()

project(viewe_desknob_brookesia)

idf_build_set_property(COMPILE_OPTIONS -Wno-error=stringop-truncation APPEND)

brookesia_system_super_apply_compile_policy()

if(NOT CONFIG_IDF_TARGET STREQUAL "esp32s31")
    message(FATAL_ERROR
        "This project only supports IDF_TARGET=esp32s31 (got '${CONFIG_IDF_TARGET}'). "
        "Use: idf.py set-target esp32s31 && idf.py gen-bmgr-config -b viewe_desknob")
endif()

if(NOT CONFIG_SPIRAM)
    message(FATAL_ERROR
        "CONFIG_SPIRAM is disabled. DeskNob needs Octal PSRAM @ 200 MHz. "
        "Delete sdkconfig and regenerate via gen-bmgr-config / full_rebuild.bat")
endif()

if(NOT CONFIG_PARTITION_TABLE_CUSTOM
   OR NOT CONFIG_PARTITION_TABLE_CUSTOM_FILENAME STREQUAL "partitions_16m.csv")
    message(FATAL_ERROR
        "Partition table must be custom partitions_16m.csv (needs model + littlefs_data). "
        "Got CUSTOM='${CONFIG_PARTITION_TABLE_CUSTOM}' FILE='${CONFIG_PARTITION_TABLE_CUSTOM_FILENAME}'.")
endif()

if(CONFIG_BROOKESIA_SYSTEM_SUPER_ENABLE_RESOURCE_FONT_COPY)
    message(WARNING
        "CONFIG_BROOKESIA_SYSTEM_SUPER_ENABLE_RESOURCE_FONT_COPY=y will overwrite "
        "littlefs/system/fonts with official Telex index and Chinese glyphs may disappear. "
        "Disable it (see sdkconfig.defaults.esp32s31) and keep project_patches/fonts/index.json.")
endif()

set(_desknob_font_src "${CMAKE_SOURCE_DIR}/project_patches/fonts/index.json")
set(_desknob_font_dst "${CMAKE_SOURCE_DIR}/littlefs/system/fonts/index.json")
if(EXISTS "${_desknob_font_src}")
    add_custom_target(desknob_ensure_fonts ALL
        COMMAND ${CMAKE_COMMAND} -E copy_if_different
            "${_desknob_font_src}" "${_desknob_font_dst}"
        COMMENT "Ensure littlefs fonts use NotoSansSC (project_patches)"
        VERBATIM)
endif()
