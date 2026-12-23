# VIEWE-DesKnob Developer Hardware Notes

This document provides the on-board peripheral connections and development reference parameters for the V1 version corresponding to `hw_s31_knob_module_viewe.h`, for users who write their own firmware after purchasing the device.

All pin numbers are ESP32-S31 **GPIO numbers**, not chip package pin numbers or FPC pin numbers. Signal directions are relative to the MCU. This document applies only to hardware version **1 (V1)** and does not apply to earlier test versions (`0xFE`).

## 1. Hardware Overview

| Item | Parameter |
| --- | --- |
| MCU | ESP32-S31 |
| ESP-IDF target name | `esp32s31` |
| Display | Round LCD, GC9B72 controller, QSPI interface, independent backlight control |
| Visible resolution | 360 × 360 pixels (round) |
| Touch controller | CST826, I²C interface |
| Audio codec | ES8311 (integrated stereo/mono DAC playback and analog microphone ADC capture), full-duplex I²S, I²C control |
| Audio amplifier enable | Independent GPIO control (active high) |
| Bidirectional detector switch | Two GPIO inputs (A/B phases) |
| RGB ambient light | 12 WS2812-compatible single-wire serial addressable RGB LEDs |
| Memory card interface | SDMMC, 4-bit |
| Battery voltage sampling | Single-channel divider ADC sampling (no independent I²C PMU, no independent on-board button GPIO) |
| USB interface | 16-pin USB Type-C receptacle, reversible-plug split design (the D+/D- pairs on sides A and B are brought out separately, corresponding to USB serial/flashing debug and USB Device respectively) |

## 2. Display GPIO and Parameters

| Signal | GPIO | Direction | Description |
| --- | --- | --- | --- |
| RESET | 12 | Output | Display reset, active low |
| CS | 17 | Output | QSPI chip select |
| SCK | 18 | Output | QSPI clock |
| DATA0 | 16 | Data line | QSPI data line 0 |
| DATA1 | 15 | Data line | QSPI data line 1 |
| DATA2 | 14 | Data line | QSPI data line 2 |
| DATA3 | 13 | Data line | QSPI data line 3 |
| TE | 19 | Input | Display refresh synchronization signal |
| BLK | 7 | Output | Backlight control, active high (supports PWM dimming) |

| Development parameter | Value |
| --- | --- |
| Interface type | 4-data-line QSPI, independent CS and SCK |
| Reference SPI controller | SPI2 (`SPI2_HOST`) |
| SPI mode | Mode 0 |
| Reference QSPI clock | 60 MHz (the component default macro is 40 MHz; the board-level display driver overrides it to 60 MHz by default) |
| Pixel format | RGB565, 16 bit/pixel, RGB order (`COLMOD = 0x55`, sent in big-endian byte order) |
| Display window offset | X = 0, Y = 0 |
| Logical coordinates and display RAM window | X: 0–359; Y: 0–359 (inclusive) |
| Valid RGB565 pixel data per frame | 259,200 bytes (360 × 360 × 2) |
| Default factory display orientation | 180° |
| Reference backlight dimming configuration | LEDC PWM, 25 kHz, 10-bit resolution (duty 0–1023), active high |

Development notes:

- Use a driver that supports the GC9B72 QSPI protocol; this interface has no independent D/C GPIO (write-command opcode `0x02`, write-pixel opcode `0x32`, 32-bit instruction phase).
- Reference hardware reset timing: pull `RESET` low for 10 ms, then pull it high and wait 120 ms, then send the vendor initialization sequence and exit sleep (`0x11`) / turn on the display (`0x29`); the initialization sequence must send `0x35` (`0x00`) to enable TE output.
- This panel is an LCD with an independent backlight. Brightness is controlled through GPIO7 (active high; reference LEDC 25 kHz 10-bit PWM dimming).
- **TE synchronization and 180° display tearing prevention**: When implementing a visual 180° rotation with QSPI + TE synchronization, setting only the normal `MADCTL` bits `MX | MY` (`0xC0`) makes the GRAM write direction opposite to the display refresh scan direction, causing obvious tearing; directly adding `ML`/`MH` on this module affects the actual visual orientation or causes mirroring. The reference approach is to set `MADCTL` to `0x90` (`MY | ML`, keeping the vertical scan in the same direction and outputting a 0° mapping with no mirroring), and then, during a full-screen refresh, reverse the row-major pixels in place in software (this can be combined with the RGB565 byte swap in a single loop) to restore the visual 180° orientation.
- For the TE pin, the driver is recommended to enable the internal pull-up and to automatically select the trigger edge based on the idle level and the transfer duration.
- 60 MHz is a development reference configuration and is not a guaranteed value for arbitrary FPC cables or operating conditions; it must be re-verified if the external FPC cable is changed.

## 3. I²C Buses and Device Addresses

### Bus connections

| Bus | SDA GPIO | SCL GPIO | Reference clock | On-board device |
| --- | --- | --- | --- | --- |
| I²C0 | 10 | 9 | 400 kHz | CST826 |
| I²C1 | 40 | 35 | 100 kHz | ES8311 |

### Device addresses

All addresses in the table below are **7-bit I²C addresses**. Use them directly when configuring the ESP-IDF `i2c_master` driver; do not shift them left by one bit.

| Device | Bus | Address | Purpose |
| --- | --- | --- | --- |
| CST826 | I²C0 | `0x15` | Touch data |
| ES8311 | I²C1 | `0x18` | Audio codec register configuration (note: `ES8311_CODEC_DEFAULT_ADDR = 0x30` in `esp_codec_dev` is the 8-bit write address, corresponding to the 7-bit address `0x18`) |

If multiple devices share the same bus, they should share one bus instance and use a mutex to coordinate concurrent access; do not initialize the same set of pins more than once. The internal pull-ups may be enabled during driver initialization.

## 4. Touch GPIO

| Signal | GPIO | Direction | Description |
| --- | --- | --- | --- |
| SDA | 10 | Bidirectional | Shared I²C0 |
| SCL | 9 | Output | Shared I²C0 |
| INT | 11 | Input | Touch interrupt, active low (falling-edge triggered) |
| RESET | 8 | Output | Touch reset, active low |

Development notes:

- The 7-bit I²C address of the CST826 is `0x15`. The reference reset timing is to pull it low for 200 ms, then pull it high and wait 200 ms.
- The touch logical coordinates correspond to the 360 × 360 display area.
- The raw touch coordinate system of this module has **X-axis mirroring** (`TOUCH_MIRROR_X = 1`). In the default 180° display orientation (180° rotation combined with the raw X mirroring), the final touch transform is equivalent to `swap_xy = false`, `mirror_x = false`, `mirror_y = true`. If you change the display orientation yourself, adjust the rotation and mirroring of the touch coordinates accordingly.

## 5. Audio Codec and Microphone: ES8311

| Signal | GPIO | Direction | Description |
| --- | --- | --- | --- |
| BCLK / BCK | 43 | Output | I²S bit clock |
| LRCLK / WS | 45 | Output | I²S left/right channel clock |
| DOUT | 46 | Output | MCU audio data output, connected to the ES8311 DAC input (DSDIN) |
| DIN | 44 | Input | ES8311 ADC data output (ASDOUT), connected to the MCU audio data input (microphone capture) |
| MCLK | 42 | Output | The hardware connection exists; the reference configuration does not enable MCLK and drives it low as an output during initialization |
| PA_CTRL | 47 | Output | Audio amplifier enable, high to turn on, low to turn off |
| Control SDA | 40 | Bidirectional | I²C1, 7-bit address `0x18` |
| Control SCL | 35 | Output | I²C1, reference clock 100 kHz |

| Development reference parameter | Value |
| --- | --- |
| Reference I²S controller | I²S0, full duplex (note: the board-level header retains the definition `AUDIO_I2S_PORT = I2S_NUM_1`, but the reference ES8311 driver actually always uses `I2S_NUM_0`; for your own development, choose a free I²S controller according to your peripheral plan) |
| Master/slave relationship | The MCU acts as the I²S Master and provides BCLK and WS |
| Data format | Standard I²S (Philips), 16-bit data width, stereo slots (2 output channels, 1 microphone input channel) |
| Reference sample rate | 44.1 kHz (in full-duplex mode, input and output share the same sample rate; it can also be reconfigured to 48 kHz for scenarios such as UAC) |
| MCLK configuration | `use_mclk = false` (the ES8311 internally generates its clock by dividing BCLK/SCLK; GPIO42 is set as an output driven low) |
| Reference volume and gain | Supports ES8311 hardware volume control; reference amplifier supply `PA_VOLTAGE = 5.0 V`, DAC reference voltage `3.3 V`; reference microphone gain 20–30 dB |

Development notes:

- The ES8311 handles both playback (DAC) and on-board microphone capture (ADC). The control interface (I²C1) and the audio data interface (full-duplex I²S) must be initialized separately.
- When accessing the ES8311 with the native ESP-IDF `i2c_master`, use the 7-bit address `0x18`; if you use `esp_codec_dev`, its `ES8311_CODEC_DEFAULT_ADDR` macro is the 8-bit write address `0x30`, so be careful to distinguish them.
- Pull `PA_CTRL` (GPIO47) high to enable the amplifier when playback starts, and pull it low when playback is stopped or muted to reduce background noise or power-on/power-off pops.
- This document does not confirm the on-board amplifier chip model, the speaker impedance, or the microphone part number.

## 6. Bidirectional Detector Switch

| Signal | GPIO | Direction | Description |
| --- | --- | --- | --- |
| EC1_B | 2 | Input | Bidirectional detector switch phase B, configure internal pull-up |
| EC1_A | 3 | Input | Bidirectional detector switch phase A, configure internal pull-up |

- The reference firmware polls GPIO2 and GPIO3 every 3 ms (debounced by 2 consecutive low readings). A low-to-high transition on phase B (EC1_B, GPIO2) is interpreted as a clockwise turn, and a low-to-high transition on phase A (EC1_A, GPIO3) as a counter-clockwise turn (a standard quadrature encoder state machine is not used).
- This board does not assign an independent physical button GPIO.
- EC2 has no specific function.
- Software must handle contact bounce.

## 7. RGB Ambient Light

| Signal | GPIO | Direction | Description |
| --- | --- | --- | --- |
| DATA | 61 | Output | Single-wire serial RGB LED strip data line |

- Number of LEDs: 12.
- Reference protocol and color order: WS2812-compatible single-wire return-to-zero code, color component order **GRB**; reference driver is the ESP-IDF `led_strip` RMT driver (10 MHz resolution, 1 tick = 0.1 µs, DMA can be enabled).
- Physical index order: the reference firmware enables `REVERSE_RGB_LED_ORDER`; the hardware numbering of the LEDs is opposite to the clockwise visual animation direction, so index mapping must be reversed when writing ring light effects.
- This document does not confirm the specific LED part number or the maximum supply current limit; when developing your own firmware, it is recommended to limit the overall brightness to avoid full-brightness white light pulling down the power supply.

## 8. SDMMC Memory Card

| Signal | GPIO | Direction |
| --- | --- | --- |
| D0 | 20 | Bidirectional |
| D1 | 21 | Bidirectional |
| D2 | 22 | Bidirectional |
| D3 | 23 | Bidirectional |
| CLK | 24 | Output |
| CMD | 25 | Bidirectional |

- The interface is 4-bit SDMMC, with a reference operating clock of 40 MHz.
- The development reference configuration does not use UHS mode.
- During initialization, the SDMMC driver performs low-speed identification and then switches to the operating clock.
- This document does not provide an independent card-detect (CD) GPIO or power-control GPIO; the card insertion state can be determined from driver initialization and access results.

## 9. Battery Voltage ADC Sampling

| Signal | GPIO | Direction | Description |
| --- | --- | --- | --- |
| BAT_ADC | 51 | Input (analog) | Battery divider sampling, corresponding to ESP32-S31 `ADC2_CH1` (P side) |

Development notes:

- This board has no independent I²C power management IC (PMU); the MCU ADC directly monitors the battery voltage through a resistor divider network.
- Divider parameters: upper resistor `15 kΩ`, lower resistor `10 kΩ`. The battery voltage reconstruction formula is `V_bat = V_adc × (15 + 10) / 10 = V_adc × 2.5`.
- Attenuation configuration: the ESP32-S31 accepts only `0 dB` attenuation (`ADC_ATTEN_DB_0`); configuring `12 dB` returns a parameter error.
- Calibration requirement: in newer ESP-IDF versions, `adc_oneshot_read()` on the ESP32-S31 returns a **17-bit comparator vector** (not an ordinary monotonic linear 12-bit code), which cannot be converted directly as `raw / 4095`; you must use the official ESP-IDF `adc_cali_create_scheme_line_fitting()` together with the channel-aware interface `adc_cali_chan_raw_to_voltage()` to obtain the pin voltage `V_adc` (mV), and then multiply by 2.5 to reconstruct the battery voltage.
- Reference charging-detection threshold: `4150 mV` (the reference firmware estimates the charging state from `V_bat ≥ 4150 mV`; there is no independent charging-state detection GPIO).

## 10. USB Type-C Interface and Reversible-Plug Design

This board uses a single 16-pin USB Type-C receptacle (`HC-TYPE-C-16P-CB1.6`). Unlike common single-function devices, which short the D+/D- pairs on sides A and B together, this board brings out the **D+/D- pairs of side A and side B separately**, so that the two USB interfaces of the ESP32-S31 can be multiplexed on the same Type-C connector.

| Type-C pin (`USB1`) | Connected net / component | Description |
| --- | --- | --- |
| `A4/B9`, `A9/B4` (`VBUS`) | `VBUS` | Power input (power is supplied normally in either plug orientation) |
| `A1/B12`, `B1/A12`, shell (`GND`) | `GND` | Common ground |
| `A5` (`CC1`) | Pulled down to `GND` through `5.1 kΩ` (`R7`) | Type-C Device identification and power configuration (supports C-to-C cables) |
| `B5` (`CC2`) | Pulled down to `GND` through `5.1 kΩ` (`R6`) | Type-C Device identification and power configuration (supports C-to-C cables) |
| `A6` (`DP1`) / `A7` (`DN1`) | `USB1P1_P` / `USB1P1_N` | Independent USB differential data lines on side A |
| `B6` (`DP2`) / `B7` (`DN2`) | `ESP_USB_P` / `ESP_USB_N` | Independent USB differential data lines on side B |
| `A8` (`SBU1`) / `B8` (`SBU2`) | Not connected (NC) | Floating |

Development and usage notes:

- **Reversible-plug split**: The D+/D- pairs on the two sides are connected respectively to the MCU's **USB serial/flashing debug interface (USB Serial/JTAG)** and **USB Device interface (for high-speed USB OTG functions such as UAC audio, MSC mass storage, and HID)**. Note: the USB port schematic alone cannot confirm which MCU-side interface `USB1P1_P/N` and `ESP_USB_P/N` each correspond to; on the actual device, the identification result when plugged in prevails.
- **Troubleshooting when the serial port is not found**: The plug of an ordinary USB 2.0 Type-C data cable connects only one side's D+/D- pair internally, so each insertion connects only one side. **If the device powers on normally after being plugged into a computer, but the system cannot find the serial port, cannot view logs, or cannot flash firmware, unplug the Type-C plug at the device end, flip it 180°, and plug it in again.**
- **The same applies when using USB Device (UAC / MSC / HID)**: if the host does not recognize the device after switching to the corresponding mode, likewise flip the Type-C plug at the device end 180° and plug it in again.
- **Debugging suggestions**:
  - The orientation correspondence of a given data cable is fixed, so it is recommended to mark the orientation on one side of the plug of the cable you normally use.
  - A single ordinary Type-C cable cannot use the serial port and the other USB Device interface at the same time. If you need to capture serial logs and debug USB Device at the same time during development, use a dedicated breakout adapter that brings out `DP1/DN1` and `DP2/DN2` separately, or use an external UART serial port instead.

## 11. Parameter Confirmation Before Your Own Development

The development environment must support the `esp32s31` target; if battery ADC sampling is used, an ESP-IDF version that already includes the ESP32-S31 line-fitting calibration and channel calibration APIs is required. The GPIO and peripheral parameters above are intended for building your own board-level configuration and do not depend on a pre-installed application.

The actual capacity and model of Flash/PSRAM, the method of entering download mode (such as a BOOT button/shorting point), the MCU-side correspondence of the two USB nets, the display module part number and FPC pin order, the electrical waveform of the bidirectional detector switch, the audio amplifier and microphone part numbers, the RGB LED part number and supply limit, the battery specification/charging management circuit and power rail topology, and the antenna form and RF parameters are not determined in this document. For these items, refer to the markings on the physical device, the schematic, or supplementary specifications.

The GPIOs listed in the tables are connected to on-board peripherals; GPIOs not listed cannot be assumed to be available expansion pins on that basis.
