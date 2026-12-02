const CHINA_TIMEZONE_MINUTES = 8 * 60;
const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const DISPLAY_HOURLY_INDICES = [0, 3, 6, 9, 12, 15, 18, 21];
const DISPLAY_DAILY_COUNT = 7;

export const MAX_FAVORITES = 6;
export const MAX_SEARCH_RESULTS = 5;
export const DEFAULT_FAVORITE_CITY_IDS = ["beijing", "shanghai", "shenzhen"];

export const ACTIONS = [
    "weather.city.open_picker",
    "weather.city.cancel",
    "weather.city.search.open",
    ...Array.from({length: MAX_SEARCH_RESULTS}, (_, index) => `weather.city.search.select.${index}`),
    ...Array.from({length: MAX_FAVORITES}, (_, index) => `weather.city.favorite.select.${index}`),
    ...Array.from({length: MAX_FAVORITES}, (_, index) => `weather.city.favorite.delete.${index}`)
];

export const CITY_IDS = DEFAULT_FAVORITE_CITY_IDS;

export const CITY_DATA = {
    beijing: {
        id: "beijing",
        geonamesId: 1816670,
        name: "北京",
        latitude: 39.9042,
        longitude: 116.4074,
        timezone: "Asia/Shanghai",
        countryCode: "CN",
        country: "中国",
        admin1: "北京市",
        condition: "晴朗",
        weatherCode: 0,
        current: 31,
        high: 34,
        low: 24,
        feels: 33,
        humidity: 48,
        sunrise: 302,
        sunset: 1176,
        windSpeed: 10,
        windDirection: 135,
        visibility: 18000,
        pressure: 1004,
        uv: 7
    },
    shanghai: {
        id: "shanghai",
        geonamesId: 1796236,
        name: "上海",
        latitude: 31.2304,
        longitude: 121.4737,
        timezone: "Asia/Shanghai",
        countryCode: "CN",
        country: "中国",
        admin1: "上海市",
        condition: "雷阵雨",
        weatherCode: 95,
        current: 27,
        high: 30,
        low: 25,
        feels: 31,
        humidity: 82,
        sunrise: 308,
        sunset: 1135,
        windSpeed: 18,
        windDirection: 90,
        visibility: 8000,
        pressure: 998,
        uv: 3
    },
    shenzhen: {
        id: "shenzhen",
        geonamesId: 1795565,
        name: "深圳",
        latitude: 22.5431,
        longitude: 114.0579,
        timezone: "Asia/Shanghai",
        countryCode: "CN",
        country: "中国",
        admin1: "广东",
        condition: "多云",
        weatherCode: 2,
        current: 30,
        high: 33,
        low: 27,
        feels: 35,
        humidity: 70,
        sunrise: 352,
        sunset: 1148,
        windSpeed: 12,
        windDirection: 180,
        visibility: 14000,
        pressure: 1007,
        uv: 8
    }
};

const METRIC_META = [
    ["icon_clear", "紫外线"],
    ["icon_wind", "风"],
    ["icon_humidity", "湿度"],
    ["icon_partly_cloudy", "能见度"],
    ["icon_overcast", "气压"],
    ["icon_clear", "日出与日落"]
];

export const PATHS = {
    scene: "/weather_home/home_scroll/home_hero/home_scene_image",
    sun: "/weather_home/home_scroll/home_hero/home_sun_orb",
    city: "/weather_home/home_scroll/home_hero/home_city_button/home_city_text_stack/home_city_name",
    updated: "/weather_home/home_scroll/home_hero/home_city_button/home_city_text_stack/home_updated_at",
    temp: "/weather_home/home_scroll/home_hero/home_current_summary/home_current_temp",
    condition: "/weather_home/home_scroll/home_hero/home_current_summary/home_condition_text",
    highLow: "/weather_home/home_scroll/home_hero/home_current_summary/home_high_low_text",
    feels: "/weather_home/home_scroll/home_hero/home_current_summary/home_feels_like_text",
    aqiPill: "/weather_home/home_scroll/home_hero/home_aqi_pill/home_aqi_pill_value",
    alert: "/weather_home/home_scroll/home_alert_bar",
    alertText: "/weather_home/home_scroll/home_alert_bar/home_alert_text",
    hourly: "/weather_home/home_scroll/home_hourly_card/home_hourly_list/home_hour_",
    daily: "/weather_home/home_scroll/home_daily_card/home_daily_list/home_day_",
    aqiValue: "/weather_home/home_scroll/home_insights_row/home_air_quality_card/home_aqi_value",
    aqiDetail: "/weather_home/home_scroll/home_insights_row/home_air_quality_card/home_aqi_detail",
    aqiProgress: "/weather_home/home_scroll/home_insights_row/home_air_quality_card/home_aqi_progress",
    favoriteCount: "/city_picker/city_picker_scroll/city_picker_header/city_picker_count_badge/city_picker_count",
    searchLabel: "/city_picker/city_picker_scroll/city_search_button/city_search_label",
    searchStatus: "/city_picker/city_picker_scroll/city_search_status",
    searchStatusTitle: "/city_picker/city_picker_scroll/city_search_status/city_search_status_title",
    searchStatusDetail: "/city_picker/city_picker_scroll/city_search_status/city_search_status_detail",
    searchResultsHeader: "/city_picker/city_picker_scroll/city_search_results_header",
    searchResultsTitle: "/city_picker/city_picker_scroll/city_search_results_header/city_search_results_title",
    searchRows: Array.from(
        {length: MAX_SEARCH_RESULTS},
        (_, index) => `/city_picker/city_picker_scroll/city_search_result_${String(index).padStart(2, "0")}`
    ),
    favoriteRows: Array.from(
        {length: MAX_FAVORITES},
        (_, index) => `/city_picker/city_picker_scroll/city_favorite_${String(index).padStart(2, "0")}`
    ),
    metrics: [
        "/weather_home/home_scroll/home_metrics_section/home_metrics_row_01/home_metric_uv",
        "/weather_home/home_scroll/home_metrics_section/home_metrics_row_01/home_metric_wind",
        "/weather_home/home_scroll/home_metrics_section/home_metrics_row_02/home_metric_humidity",
        "/weather_home/home_scroll/home_metrics_section/home_metrics_row_02/home_metric_visibility",
        "/weather_home/home_scroll/home_metrics_section/home_metrics_row_03/home_metric_pressure",
        "/weather_home/home_scroll/home_metrics_section/home_metrics_row_03/home_metric_sunrise"
    ]
};

const BUILTIN_ID_BY_GEONAMES = Object.fromEntries(
    Object.values(CITY_DATA).map((city) => [String(city.geonamesId), city.id])
);

function pad2(value) {
    return String(value).padStart(2, "0");
}

function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
}

function finiteNumber(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
}

function nullableNumber(value) {
    if (value === null || value === undefined || value === "") {
        return null;
    }
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

function rounded(value, fallback = 0) {
    return Math.round(finiteNumber(value, fallback));
}

function arrayValue(array, index, fallback) {
    return Array.isArray(array) && index < array.length ? array[index] : fallback;
}

export function localParts(date, timezoneMinutes = CHINA_TIMEZONE_MINUTES) {
    const shifted = new Date(date.getTime() + timezoneMinutes * 60000);
    return {
        month: shifted.getUTCMonth() + 1,
        date: shifted.getUTCDate(),
        weekday: shifted.getUTCDay(),
        hour: shifted.getUTCHours(),
        minute: shifted.getUTCMinutes()
    };
}

function isoParts(isoText) {
    const match = String(isoText || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
    if (!match) {
        return null;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    return {
        year,
        month,
        day,
        hour: Number(match[4] || 0),
        minute: Number(match[5] || 0),
        weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay()
    };
}

function minuteFromIso(isoText, fallback) {
    const parts = isoParts(isoText);
    return parts ? parts.hour * 60 + parts.minute : fallback;
}

function timeFromIso(isoText, fallback = "--:--") {
    const parts = isoParts(isoText);
    return parts ? `${pad2(parts.hour)}:${pad2(parts.minute)}` : fallback;
}

function weatherVisual(code, isDay) {
    const value = rounded(code, 3);
    if (value === 0) {
        return {
            condition: "晴朗",
            icon: "icon_clear",
            scene: isDay ? "hero_clear_day" : "hero_clear_night",
            showsSun: Boolean(isDay)
        };
    }
    if (value === 1 || value === 2) {
        return {
            condition: value === 1 ? "晴间多云" : "多云",
            icon: "icon_partly_cloudy",
            scene: "hero_partly_cloudy",
            showsSun: value === 1 && Boolean(isDay)
        };
    }
    if (value === 3) {
        return {condition: "阴天", icon: "icon_overcast", scene: "hero_overcast", showsSun: false};
    }
    if (value === 45 || value === 48) {
        return {condition: "有雾", icon: "icon_overcast", scene: "hero_overcast", showsSun: false};
    }
    if ((value >= 71 && value <= 77) || value === 85 || value === 86) {
        return {condition: "降雪", icon: "icon_snow", scene: "hero_snow", showsSun: false};
    }
    if (value >= 95) {
        return {condition: "雷阵雨", icon: "icon_thunder", scene: "hero_thunder", showsSun: false};
    }
    if ((value >= 51 && value <= 67) || (value >= 80 && value <= 82)) {
        return {condition: value >= 80 ? "阵雨" : "降雨", icon: "icon_rain", scene: "hero_rain", showsSun: false};
    }
    return {condition: "多云", icon: "icon_partly_cloudy", scene: "hero_partly_cloudy", showsSun: false};
}

function windDirectionText(degrees) {
    const directions = ["北", "东北", "东", "东南", "南", "西南", "西", "西北"];
    const normalized = ((finiteNumber(degrees, 0) % 360) + 360) % 360;
    return directions[Math.round(normalized / 45) % directions.length] + "风";
}

function uvDetail(value) {
    if (value >= 8) {
        return "很强，减少午后暴露";
    }
    if (value >= 6) {
        return "较强，午后注意防晒";
    }
    if (value >= 3) {
        return "中等，建议适当防晒";
    }
    return "较弱，日常防护即可";
}

function aqiInfo(value, dataState = "loading", pm25 = null) {
    if (!Number.isFinite(value)) {
        if (dataState === "unavailable") {
            return {value: "-- · 暂不可用", category: "暂不可用", detail: "实时空气质量暂不可用", progress: 0, color: "#b9cad8"};
        }
        return {value: "-- · 获取中", category: "获取中", detail: "正在获取实时空气质量", progress: 0, color: "#b9cad8"};
    }
    const roundedValue = Math.max(0, Math.round(value));
    const pm25Text = Number.isFinite(pm25) ? `PM2.5 ${Math.round(pm25 * 10) / 10} µg/m³ · ` : "";
    if (roundedValue <= 50) {
        return {value: `${roundedValue} · 优`, category: "优", detail: `${pm25Text}空气质量优`, progress: roundedValue, color: "#7ce3b5"};
    }
    if (roundedValue <= 100) {
        return {value: `${roundedValue} · 中等`, category: "中等", detail: `${pm25Text}空气质量可接受`, progress: roundedValue, color: "#ffc857"};
    }
    if (roundedValue <= 150) {
        return {value: `${roundedValue} · 敏感人群`, category: "敏感人群", detail: `${pm25Text}敏感人群宜减少户外活动`, progress: roundedValue, color: "#ff9f43"};
    }
    if (roundedValue <= 200) {
        return {value: `${roundedValue} · 不健康`, category: "不健康", detail: `${pm25Text}建议减少长时间户外活动`, progress: roundedValue, color: "#ff6b6b"};
    }
    if (roundedValue <= 300) {
        return {value: `${roundedValue} · 很不健康`, category: "很不健康", detail: `${pm25Text}尽量避免户外活动`, progress: roundedValue, color: "#b48eec"};
    }
    return {
        value: `${roundedValue} · 危险`,
        category: "危险",
        detail: `${pm25Text}请留在室内并做好防护`,
        progress: Math.min(roundedValue, 500),
        color: "#c76c87"
    };
}

const DEFAULT_SUN_ORBIT = {minX: 40, maxX: 648, baseY: 154, amplitude: 104};

let sunOrbit = {...DEFAULT_SUN_ORBIT};

export function setSunOrbit(orbit) {
    if (!orbit || typeof orbit !== "object") {
        return {...sunOrbit};
    }
    const next = {...sunOrbit};
    for (const key of Object.keys(DEFAULT_SUN_ORBIT)) {
        const raw = orbit[key];
        const value = typeof raw === "string" ? Number(raw) : raw;
        if (typeof value === "number" && Number.isFinite(value)) {
            next[key] = value;
        }
    }
    sunOrbit = next;
    return {...sunOrbit};
}

export function getSunOrbit() {
    return {...sunOrbit};
}

export function computeSunPosition(localMinute, sunrise, sunset, showsSun = true) {
    const {minX, maxX, baseY, amplitude} = sunOrbit;
    if (!showsSun || localMinute < sunrise || localMinute > sunset || sunset <= sunrise) {
        return {x: minX, y: baseY, hidden: true, opacity: 0};
    }
    const progress = clamp((localMinute - sunrise) / (sunset - sunrise), 0, 1);
    return {
        x: Math.round(minX + progress * (maxX - minX)),
        y: Math.round(baseY - amplitude * Math.sin(Math.PI * progress)),
        hidden: false,
        opacity: 255
    };
}

function cityLocation(cityOrId, cityCatalog = CITY_DATA) {
    if (cityOrId && typeof cityOrId === "object") {
        return cityOrId;
    }
    return cityCatalog?.[cityOrId] || CITY_DATA[cityOrId] || CITY_DATA.beijing;
}

export function buildGeocodingUrl(query) {
    const normalized = String(query || "").trim();
    return "https://geocoding-api.open-meteo.com/v1/search" +
        `?name=${encodeURIComponent(normalized)}` +
        `&count=${MAX_SEARCH_RESULTS}&language=zh&countryCode=CN&format=json`;
}

export function parseOpenMeteoGeocoding(payload) {
    if (!payload || payload.error) {
        throw new Error(payload?.reason || "geocoding payload is invalid");
    }
    const results = Array.isArray(payload.results) ? payload.results : [];
    const locations = [];
    const seen = new Set();
    for (const result of results) {
        const geonamesId = Number(result?.id);
        const latitude = Number(result?.latitude);
        const longitude = Number(result?.longitude);
        const name = String(result?.name || "").trim();
        const timezone = String(result?.timezone || "Asia/Shanghai").trim();
        const country = String(result?.country || "中国").trim();
        const admin1 = String(result?.admin1 || "").trim();
        if (
            !Number.isSafeInteger(geonamesId) ||
            geonamesId <= 0 ||
            name.length === 0 ||
            name.length > 64 ||
            timezone.length === 0 ||
            timezone.length > 64 ||
            country.length > 64 ||
            admin1.length > 64 ||
            result?.country_code !== "CN" ||
            !Number.isFinite(latitude) ||
            latitude < -90 ||
            latitude > 90 ||
            !Number.isFinite(longitude) ||
            longitude < -180 ||
            longitude > 180
        ) {
            continue;
        }
        const builtinId = BUILTIN_ID_BY_GEONAMES[String(geonamesId)];
        const location = builtinId ? CITY_DATA[builtinId] : {
            id: `geo_${geonamesId}`,
            geonamesId,
            name,
            latitude,
            longitude,
            timezone,
            countryCode: "CN",
            country: country || "中国",
            admin1
        };
        if (seen.has(location.id)) {
            continue;
        }
        seen.add(location.id);
        locations.push(location);
        if (locations.length >= MAX_SEARCH_RESULTS) {
            break;
        }
    }
    return locations;
}

export function buildForecastUrl(cityOrId, cityCatalog = CITY_DATA) {
    const city = cityLocation(cityOrId, cityCatalog);
    const timezone = encodeURIComponent(String(city.timezone || "Asia/Shanghai"));
    return "https://api.open-meteo.com/v1/forecast" +
        `?latitude=${city.latitude}&longitude=${city.longitude}` +
        "&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,visibility" +
        "&hourly=temperature_2m,precipitation_probability,weather_code" +
        "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max" +
        `&timezone=${timezone}&forecast_days=10&forecast_hours=24`;
}

export function buildAirQualityUrl(cityOrId, cityCatalog = CITY_DATA) {
    const city = cityLocation(cityOrId, cityCatalog);
    const timezone = encodeURIComponent(String(city.timezone || "Asia/Shanghai"));
    return "https://air-quality-api.open-meteo.com/v1/air-quality" +
        `?latitude=${city.latitude}&longitude=${city.longitude}` +
        `&current=us_aqi,pm2_5&timezone=${timezone}&forecast_days=1`;
}

function pendingHourly(parts) {
    const result = [];
    for (let index = 0; index < 24; ++index) {
        const hour = (parts.hour + index) % 24;
        result.push({
            time: index === 0 ? "现在" : `${pad2(hour)}时`,
            icon: "",
            iconHidden: true,
            precip: "--",
            temp: "--"
        });
    }
    return result;
}

function pendingDaily(parts) {
    const result = [];
    for (let index = 0; index < 10; ++index) {
        result.push({
            day: index === 0 ? "今日" : WEEKDAYS[(parts.weekday + index) % WEEKDAYS.length],
            icon: "",
            iconHidden: true,
            precip: "--",
            low: "--",
            high: "--",
            tempRange: "-- / --",
            range: "0"
        });
    }
    return result;
}

function pendingMetrics() {
    return METRIC_META.map((meta) => ({
        icon: meta[0],
        title: meta[1],
        value: "--",
        detail: "等待实时数据"
    }));
}

function metricsFor(city) {
    const uv = finiteNumber(city.uv, 0);
    const visibilityKm = finiteNumber(city.visibility, 0) / 1000;
    const sunriseText = city.sunriseText || `${pad2(Math.floor(city.sunrise / 60))}:${pad2(city.sunrise % 60)}`;
    const sunsetText = city.sunsetText || `${pad2(Math.floor(city.sunset / 60))}:${pad2(city.sunset % 60)}`;
    const values = [
        [`${Math.round(uv * 10) / 10}`, uvDetail(uv)],
        [`${windDirectionText(city.windDirection)} ${rounded(city.windSpeed)} km/h`, "近地面 10 米风速"],
        [`${rounded(city.humidity)}%`, "当前相对湿度"],
        [`${Math.round(visibilityKm * 10) / 10} 公里`, visibilityKm >= 10 ? "视野良好" : "能见度偏低"],
        [`${rounded(city.pressure)} hPa`, "当前地面气压"],
        [`${sunriseText} · ${sunsetText}`, "当地日出与日落"]
    ];
    return METRIC_META.map((meta, index) => ({
        icon: meta[0],
        title: meta[1],
        value: values[index][0],
        detail: values[index][1]
    }));
}

function remainingDayPrecipitation(currentTime, hourly, fallback) {
    const currentDate = String(currentTime || "").slice(0, 10);
    const times = Array.isArray(hourly?.time) ? hourly.time : [];
    const probabilities = Array.isArray(hourly?.precipitation_probability) ?
        hourly.precipitation_probability : [];
    let maximum = null;
    for (let index = 0; index < times.length; ++index) {
        const timeText = String(times[index] || "");
        if (timeText.slice(0, 10) !== currentDate || timeText < String(currentTime || "")) {
            continue;
        }
        const rawProbability = arrayValue(probabilities, index, null);
        if (rawProbability === null || rawProbability === undefined || rawProbability === "") {
            continue;
        }
        const probability = finiteNumber(rawProbability, null);
        if (probability !== null) {
            maximum = maximum === null ? probability : Math.max(maximum, probability);
        }
    }
    return maximum === null ? fallback : rounded(maximum);
}

function buildDailyFromPayload(current, hourly, daily) {
    const highs = Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max.slice(0, 10) : [];
    const lows = Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min.slice(0, 10) : [];
    const validTemperatures = highs.concat(lows).filter(Number.isFinite);
    const minimum = validTemperatures.length > 0 ? Math.min(...validTemperatures) : 0;
    const maximum = validTemperatures.length > 0 ? Math.max(...validTemperatures) : 1;
    const span = Math.max(1, maximum - minimum);
    const currentVisual = weatherVisual(
        current.weather_code,
        rounded(current.is_day, 1) === 1
    );
    const result = [];
    for (let index = 0; index < 10; ++index) {
        const dateText = arrayValue(daily.time, index, "");
        const dateParts = isoParts(dateText);
        const high = rounded(arrayValue(highs, index, 0));
        const low = rounded(arrayValue(lows, index, 0));
        const dailyCode = arrayValue(daily.weather_code, index, 3);
        const dailyPrecipitation = rounded(arrayValue(daily.precipitation_probability_max, index, 0));
        const isRemainingDay = index === 0;
        const precipitation = isRemainingDay ?
            remainingDayPrecipitation(current.time, hourly, dailyPrecipitation) :
            dailyPrecipitation;
        const icon = isRemainingDay ? currentVisual.icon : weatherVisual(dailyCode, true).icon;
        result.push({
            day: isRemainingDay ? "今日" : dateParts ? WEEKDAYS[dateParts.weekday] : `第${index + 1}天`,
            icon,
            iconHidden: false,
            precip: `${clamp(precipitation, 0, 100)}%`,
            low: `${low}°`,
            high: `${high}°`,
            tempRange: `${low}° / ${high}°`,
            range: String(Math.round(clamp((high - minimum) / span, 0, 1) * 100))
        });
    }
    return result;
}

export function parseOpenMeteoForecast(cityOrId, payload, fetchedAtMs = Date.now(), cityCatalog = CITY_DATA) {
    const fallback = cityLocation(cityOrId, cityCatalog);
    if (!payload || payload.error || !payload.current || !payload.hourly || !payload.daily) {
        throw new Error(payload?.reason || "forecast payload is incomplete");
    }
    const current = payload.current;
    const isDay = rounded(current.is_day, 1) === 1;
    const visual = weatherVisual(current.weather_code, isDay);
    const sunriseText = arrayValue(payload.daily.sunrise, 0, "");
    const sunsetText = arrayValue(payload.daily.sunset, 0, "");
    const city = {
        ...fallback,
        source: "live",
        fetchedAtMs,
        updatedIso: current.time,
        condition: visual.condition,
        weatherCode: rounded(current.weather_code, finiteNumber(fallback.weatherCode, 3)),
        current: rounded(current.temperature_2m, finiteNumber(fallback.current, 0)),
        high: rounded(arrayValue(payload.daily.temperature_2m_max, 0, finiteNumber(fallback.high, 0))),
        low: rounded(arrayValue(payload.daily.temperature_2m_min, 0, finiteNumber(fallback.low, 0))),
        feels: rounded(current.apparent_temperature, finiteNumber(fallback.feels, 0)),
        humidity: rounded(current.relative_humidity_2m, finiteNumber(fallback.humidity, 0)),
        sunrise: minuteFromIso(sunriseText, finiteNumber(fallback.sunrise, 360)),
        sunset: minuteFromIso(sunsetText, finiteNumber(fallback.sunset, 1080)),
        sunriseText: timeFromIso(sunriseText),
        sunsetText: timeFromIso(sunsetText),
        windSpeed: finiteNumber(current.wind_speed_10m, finiteNumber(fallback.windSpeed, 0)),
        windDirection: finiteNumber(current.wind_direction_10m, finiteNumber(fallback.windDirection, 0)),
        visibility: finiteNumber(current.visibility, finiteNumber(fallback.visibility, 0)),
        pressure: finiteNumber(current.surface_pressure, finiteNumber(fallback.pressure, 0)),
        uv: finiteNumber(arrayValue(payload.daily.uv_index_max, 0, finiteNumber(fallback.uv, 0)), 0),
        aqi: null,
        alert: ""
    };
    const hourlyTimes = Array.isArray(payload.hourly.time) ? payload.hourly.time : [];
    const firstFutureHourlyIndex = hourlyTimes.findIndex((timeText) =>
        String(timeText) > String(current.time || "")
    );
    const hourlyForecastIndex = firstFutureHourlyIndex >= 0 ? firstFutureHourlyIndex : 0;
    const lastHourlyIndex = Math.max(0, hourlyTimes.length - 1);
    city.hourly = [{
        time: "现在",
        icon: visual.icon,
        iconHidden: false,
        precip: `${clamp(rounded(arrayValue(payload.hourly.precipitation_probability, 0, 0)), 0, 100)}%`,
        temp: `${city.current}°`
    }];
    for (let index = 1; index < 24; ++index) {
        const sourceIndex = Math.min(hourlyForecastIndex + index - 1, lastHourlyIndex);
        const timeText = arrayValue(hourlyTimes, sourceIndex, "");
        const parts = isoParts(timeText);
        const hour = parts ? parts.hour : index;
        const hourVisual = weatherVisual(
            arrayValue(payload.hourly.weather_code, sourceIndex, city.weatherCode),
            hour >= 6 && hour < 20
        );
        city.hourly.push({
            time: `${pad2(hour)}时`,
            icon: hourVisual.icon,
            iconHidden: false,
            precip: `${clamp(rounded(arrayValue(payload.hourly.precipitation_probability, sourceIndex, 0)), 0, 100)}%`,
            temp: `${rounded(arrayValue(payload.hourly.temperature_2m, sourceIndex, city.current))}°`
        });
    }
    city.daily = buildDailyFromPayload(current, payload.hourly, payload.daily);
    return city;
}

export function mergeOpenMeteoAirQuality(city, payload) {
    if (!city || !payload || payload.error || !payload.current) {
        throw new Error(payload?.reason || "air-quality payload is incomplete");
    }
    return {
        ...city,
        aqi: nullableNumber(payload.current.us_aqi),
        pm25: nullableNumber(payload.current.pm2_5)
    };
}

function displayCity(cityId, snapshots, cityCatalog) {
    return snapshots?.[cityId] || cityCatalog?.[cityId] || CITY_DATA[cityId];
}

function favoriteRows(parts, snapshots, cityCatalog, favoriteCityIds, currentCityId) {
    const time = `${pad2(parts.hour)}:${pad2(parts.minute)}`;
    return Array.from({length: MAX_FAVORITES}, (_, index) => {
        const cityId = favoriteCityIds[index];
        const city = cityId ? displayCity(cityId, snapshots, cityCatalog) : null;
        if (!city) {
            return {
                hidden: true,
                currentHidden: true,
                deleteHidden: true,
                city: "",
                time: "",
                condition: "",
                icon: "",
                iconHidden: true,
                temp: "",
                highLow: ""
            };
        }
        const dataState = city.source === "live" ? "live" :
            city.source === "unavailable" ? "unavailable" : "loading";
        const hasLiveForecast = dataState === "live";
        const visual = weatherVisual(city.weatherCode, parts.hour >= 6 && parts.hour < 20);
        const aqi = aqiInfo(city.aqi, dataState);
        const region = [city.admin1, city.country].filter(Boolean).join(" · ") || "中国";
        return {
            hidden: false,
            currentHidden: cityId !== currentCityId,
            deleteHidden: cityId === currentCityId,
            city: city.name,
            time: hasLiveForecast ? `${time} · ${city.condition}` :
                dataState === "unavailable" ? `${time} · 暂不可用` : `${time} · 获取中`,
            condition: hasLiveForecast ?
                (Number.isFinite(city.aqi) ? `空气 ${aqi.category} · 湿度 ${city.humidity}%` :
                    `实时天气 · 湿度 ${city.humidity}%`) :
                `${region} · ${dataState === "unavailable" ? "天气暂不可用" : "天气加载中"}`,
            icon: hasLiveForecast ? visual.icon : "",
            iconHidden: !hasLiveForecast,
            temp: hasLiveForecast ? `${city.current}°` : "--",
            highLow: hasLiveForecast ? `${city.high}° / ${city.low}°` : "-- / --"
        };
    });
}

function pickerModel(favoriteCityIds, searchState) {
    const state = searchState || {};
    const query = String(state.query || "");
    const status = String(state.status || "idle");
    const messages = {
        loading: ["正在搜索", `正在查询“${query}”，请稍候。`],
        empty: ["未找到结果", "请换一个英文城市名或拼音后重试。"],
        error: ["搜索失败", "请检查网络连接后重试，收藏城市仍可使用。"],
        invalid: ["输入内容过短", "请输入至少 2 个英文字母或拼音。"],
        full: ["收藏已满", `最多收藏 ${MAX_FAVORITES} 个城市，请先删除一个非当前城市。`]
    };
    const results = Array.isArray(state.results) ? state.results.slice(0, MAX_SEARCH_RESULTS) : [];
    const statusMessage = messages[status] || ["", ""];
    return {
        favoriteCount: `${favoriteCityIds.length}/${MAX_FAVORITES} 个收藏`,
        searchLabel: query || "输入英文名或拼音",
        statusHidden: messages[status] === undefined,
        statusTitle: statusMessage[0],
        statusDetail: statusMessage[1],
        resultsHeaderHidden: results.length === 0,
        resultsTitle: `搜索结果 · ${results.length} 个`,
        searchRows: Array.from({length: MAX_SEARCH_RESULTS}, (_, index) => {
            const city = results[index];
            return {
                hidden: !city,
                city: city?.name || "",
                detail: city ? [city.admin1, city.country].filter(Boolean).join(" · ") || "中国" : ""
            };
        })
    };
}

function updatedText(city, parts, dataState) {
    if (dataState === "live") {
        const update = isoParts(city.updatedIso);
        if (update) {
            return `${update.month}月${update.day}日 ${WEEKDAYS[update.weekday]} · ${pad2(update.hour)}:${pad2(update.minute)} 模型更新`;
        }
    }
    const status = dataState === "unavailable" ? "模型数据暂不可用" : "正在获取模型数据";
    return `${parts.month}月${parts.date}日 ${WEEKDAYS[parts.weekday]} · ${status}`;
}

export function buildHomeViewModel(
    cityId = "beijing",
    date = new Date(),
    snapshots = null,
    cityCatalog = CITY_DATA
) {
    const city = displayCity(cityId, snapshots, cityCatalog) || CITY_DATA.beijing;
    const parts = localParts(date);
    const dataState = city.source === "live" ? "live" : city.source === "unavailable" ? "unavailable" : "loading";
    const hasLiveForecast = dataState === "live";
    const minuteOfDay = parts.hour * 60 + parts.minute;
    const visual = weatherVisual(city.weatherCode, minuteOfDay >= city.sunrise && minuteOfDay <= city.sunset);
    const sun = computeSunPosition(minuteOfDay, city.sunrise, city.sunset, hasLiveForecast && visual.showsSun);
    const aqi = aqiInfo(city.aqi, dataState, city.pm25);
    const hourly = hasLiveForecast && city.hourly ? city.hourly : pendingHourly(parts);
    const daily = hasLiveForecast && city.daily ? city.daily : pendingDaily(parts);
    return {
        cityId,
        cityName: city.name,
        dataState,
        updatedAt: updatedText(city, parts, dataState),
        currentTemp: hasLiveForecast ? `${city.current}°` : "--",
        conditionText: hasLiveForecast ? city.condition : dataState === "unavailable" ? "暂不可用" : "获取中",
        highLowText: hasLiveForecast ? `最高 ${city.high}° · 最低 ${city.low}°` : "最高 -- · 最低 --",
        feelsLikeText: hasLiveForecast ? `体感温度 ${city.feels}°` : "体感温度 --",
        sceneImage: visual.scene,
        sun,
        alertHidden: !hasLiveForecast || !city.alert,
        alertText: hasLiveForecast ? city.alert || "当前没有生效中的天气预警" : "",
        aqi,
        hourly,
        displayHourly: DISPLAY_HOURLY_INDICES.map((index) => hourly[index]),
        daily,
        displayDaily: daily.slice(0, DISPLAY_DAILY_COUNT),
        metrics: hasLiveForecast ? metricsFor(city) : pendingMetrics()
    };
}

export function buildPickerViewModel(
    cityId = "beijing",
    date = new Date(),
    snapshots = null,
    cityCatalog = CITY_DATA,
    favoriteCityIds = DEFAULT_FAVORITE_CITY_IDS,
    searchState = null
) {
    const parts = localParts(date);
    return {
        cityId,
        favoriteRows: favoriteRows(parts, snapshots, cityCatalog, favoriteCityIds, cityId),
        picker: pickerModel(favoriteCityIds, searchState)
    };
}

export function buildViewModel(
    cityId = "beijing",
    date = new Date(),
    snapshots = null,
    cityCatalog = CITY_DATA,
    favoriteCityIds = DEFAULT_FAVORITE_CITY_IDS,
    searchState = null
) {
    return {
        ...buildHomeViewModel(cityId, date, snapshots, cityCatalog),
        ...buildPickerViewModel(cityId, date, snapshots, cityCatalog, favoriteCityIds, searchState)
    };
}

function update(path, key, value) {
    return {Path: path, Key: key, Value: String(value)};
}

function indexedPath(prefix, index) {
    return prefix + String(index).padStart(2, "0");
}

export function makeHomeInitialBindingUpdates(viewModel) {
    const updates = [
        update(PATHS.scene, "sceneImage", viewModel.sceneImage),
        update(PATHS.sun, "sunX", viewModel.sun.x),
        update(PATHS.sun, "sunY", viewModel.sun.y),
        update(PATHS.sun, "sunHidden", viewModel.sun.hidden),
        update(PATHS.sun, "sunOpacity", viewModel.sun.opacity),
        update(PATHS.city, "cityName", viewModel.cityName),
        update(PATHS.updated, "updatedAt", viewModel.updatedAt),
        update(PATHS.temp, "currentTemp", viewModel.currentTemp),
        update(PATHS.condition, "conditionText", viewModel.conditionText),
        update(PATHS.highLow, "highLowText", viewModel.highLowText),
        update(PATHS.feels, "feelsLikeText", viewModel.feelsLikeText),
        update(PATHS.aqiPill, "aqiValue", viewModel.aqi.value),
        update(PATHS.aqiPill, "aqiColor", viewModel.aqi.color),
        update(PATHS.alert, "alertHidden", viewModel.alertHidden),
        update(PATHS.alertText, "alertText", viewModel.alertText),
        update(PATHS.aqiValue, "aqiValue", viewModel.aqi.value),
        update(PATHS.aqiValue, "aqiColor", viewModel.aqi.color),
        update(PATHS.aqiDetail, "aqiDetail", viewModel.aqi.detail),
        update(PATHS.aqiProgress, "aqiProgress", viewModel.aqi.progress),
        update(PATHS.aqiProgress, "aqiColor", viewModel.aqi.color)
    ];

    for (let index = 0; index < viewModel.displayHourly.length; ++index) {
        const item = viewModel.displayHourly[index];
        const path = indexedPath(PATHS.hourly, index);
        updates.push(update(path + "/hourly_item_time", "time", item.time));
        updates.push(update(path + "/hourly_item_icon", "icon", item.icon));
        updates.push(update(path + "/hourly_item_icon", "iconHidden", item.iconHidden));
        updates.push(update(path + "/hourly_item_precip", "precip", item.precip));
        updates.push(update(path + "/hourly_item_temp", "temp", item.temp));
    }
    return updates;
}

export function makeHomeDetailBindingUpdates(viewModel) {
    const updates = [];
    for (let index = 0; index < viewModel.displayDaily.length; ++index) {
        const item = viewModel.displayDaily[index];
        const path = indexedPath(PATHS.daily, index);
        updates.push(update(path + "/daily_row_day", "day", item.day));
        updates.push(update(path + "/daily_row_icon", "icon", item.icon));
        updates.push(update(path + "/daily_row_icon", "iconHidden", item.iconHidden));
        updates.push(update(path + "/daily_row_precip", "precip", item.precip));
        updates.push(update(path + "/daily_row_temp_range", "tempRange", item.tempRange));
    }
    for (let index = 0; index < viewModel.metrics.length; ++index) {
        const item = viewModel.metrics[index];
        const path = PATHS.metrics[index];
        updates.push(update(path + "/metric_tile_title", "title", item.title));
        updates.push(update(path + "/metric_tile_value", "value", item.value));
        updates.push(update(path + "/metric_tile_detail", "detail", item.detail));
    }
    return updates;
}

export function makeHomeBindingUpdates(viewModel) {
    return [
        ...makeHomeInitialBindingUpdates(viewModel),
        ...makeHomeDetailBindingUpdates(viewModel)
    ];
}

export function makePickerBindingUpdates(viewModel) {
    const updates = [
        update(PATHS.favoriteCount, "favoriteCount", viewModel.picker.favoriteCount),
        update(PATHS.searchLabel, "searchLabel", viewModel.picker.searchLabel),
        update(PATHS.searchStatus, "statusHidden", viewModel.picker.statusHidden),
        update(PATHS.searchStatusTitle, "statusTitle", viewModel.picker.statusTitle),
        update(PATHS.searchStatusDetail, "statusDetail", viewModel.picker.statusDetail),
        update(PATHS.searchResultsHeader, "resultsHeaderHidden", viewModel.picker.resultsHeaderHidden),
        update(PATHS.searchResultsTitle, "resultsTitle", viewModel.picker.resultsTitle)
    ];

    for (let index = 0; index < viewModel.picker.searchRows.length; ++index) {
        const item = viewModel.picker.searchRows[index];
        const path = PATHS.searchRows[index];
        updates.push(update(path, "hidden", item.hidden));
        updates.push(update(path + "/search_result_copy/search_result_name", "city", item.city));
        updates.push(update(path + "/search_result_copy/search_result_detail", "detail", item.detail));
    }
    for (let index = 0; index < viewModel.favoriteRows.length; ++index) {
        const item = viewModel.favoriteRows[index];
        const path = PATHS.favoriteRows[index];
        updates.push(update(path, "hidden", item.hidden));
        updates.push(update(path + "/favorite_main/favorite_copy/favorite_name", "city", item.city));
        updates.push(update(path + "/favorite_main/favorite_copy/favorite_time", "time", item.time));
        updates.push(update(path + "/favorite_main/favorite_copy/favorite_condition", "condition", item.condition));
        updates.push(update(path + "/favorite_main/favorite_icon", "icon", item.icon));
        updates.push(update(path + "/favorite_main/favorite_icon", "iconHidden", item.iconHidden));
        updates.push(update(path + "/favorite_main/favorite_weather/favorite_temp", "temp", item.temp));
        updates.push(update(path + "/favorite_main/favorite_weather/favorite_high_low", "highLow", item.highLow));
        updates.push(update(path + "/favorite_current", "currentHidden", item.currentHidden));
        updates.push(update(path + "/favorite_delete", "deleteHidden", item.deleteHidden));
    }
    return updates;
}

export function makeBindingUpdates(viewModel) {
    return [
        ...makeHomeBindingUpdates(viewModel),
        ...makePickerBindingUpdates(viewModel)
    ];
}
