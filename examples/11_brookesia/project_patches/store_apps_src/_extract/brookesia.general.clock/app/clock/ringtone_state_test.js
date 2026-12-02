const RINGTONES = {
  ascending_dual_tone: "sounds/alarm_ascending_dual_tone.mp3",
  rhythmic_digital_beep: "sounds/alarm_rhythmic_digital_beep.mp3"
};
function normalizeRingtoneId(id) {
  return RINGTONES[id] ? id : "ascending_dual_tone";
}
console.assert(normalizeRingtoneId() === "ascending_dual_tone");
console.assert(normalizeRingtoneId("invalid") === "ascending_dual_tone");
console.assert(normalizeRingtoneId("rhythmic_digital_beep") === "rhythmic_digital_beep");
