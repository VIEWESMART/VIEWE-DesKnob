set(SPEAKER_MAIN "${CMAKE_CURRENT_LIST_DIR}/../../../../../main")

idf_component_register(
    SRCS
        "main.c"
        "${SPEAKER_MAIN}/app_bt.c"
        "${SPEAKER_MAIN}/audio_sink_codec.c"
        "${SPEAKER_MAIN}/ui_speaker.c"
        "${SPEAKER_MAIN}/cover_art.c"
        "${SPEAKER_MAIN}/spectrum_vis.c"
        "${SPEAKER_MAIN}/fonts/ui_font_PB20.c"
    INCLUDE_DIRS "." "${SPEAKER_MAIN}" "${SPEAKER_MAIN}/fonts"
    REQUIRES
        viewe_desknob
        esp_new_jpeg
        bt
        nvs_flash
        esp_timer
        esp_ringbuf
        bt_app_core_utils
        bredr_app_common_utils
        a2dp_sink_common_utils
        avrcp_common_utils
        avrcp_metadata_utils
)
