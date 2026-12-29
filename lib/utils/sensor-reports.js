import { hasProperty, isTemperature } from './functions.js'

/**
 * Works out whether a temperature sensor can still be trusted.
 *
 * A device shown as a heater or cooler reads the saved temperature of another
 * device. When the battery of that sensor runs out or its probe breaks, that value
 * stays as it was, and a heater went on for ever trying to warm the room.
 *
 * This mirrors the same file in homebridge-govee and homebridge-meross.
 */

// How long a sensor can go without any sign of life. Turning a heater off by
// mistake corrects itself, as the room then cools and the temperature changes
const SENSOR_MAX_AGE_MS = 2 * 60 * 60 * 1000

// What a message can hold without the device itself having sent anything
const STATUS_PARAMS = ['ip', 'online', 'updateSource']

/**
 * Remember what is known about a sensor from the device list, which repeats the
 * last reading of a sensor that is gone, so it is no sign of life.
 *
 * @param {Map} [reports] what is known so far, by device id
 * @param {string} id the device it is about
 * @param {object} params its status and values
 */
function noteSensorStatus(reports, id, params) {
  if (!reports) {
    return
  }
  const report = {
    ...reports.get(id),
  }
  if (typeof params.online === 'boolean') {
    report.online = params.online
  }
  if (hasProperty(params, 'currentTemperature')) {
    report.probeLost = !isTemperature(params.currentTemperature)
  }
  reports.set(id, report)
}

/**
 * Remember that a device sent an update.
 *
 * @param {Map} [reports] what is known so far, by device id
 * @param {string} id the device it came from
 * @param {object} params the update
 */
function noteSensorUpdate(reports, id, params) {
  noteSensorStatus(reports, id, params)
  const report = reports?.get(id)
  if (report && Object.keys(params).some(key => !STATUS_PARAMS.includes(key))) {
    report.heardAt = Date.now()

    // An update over the local network does not say so, but it is there
    report.online = params.online ?? true
  }
}

/**
 * @param {object} [report] what is remembered about the sensor
 * @param {number} changedAt when its temperature last changed
 * @returns {boolean} whether its last temperature can still be used
 */
function isSensorLive(report, changedAt) {
  return report?.online !== false
    && !report?.probeLost
    && Date.now() - Math.max(report?.heardAt || 0, changedAt) < SENSOR_MAX_AGE_MS
}

export { isSensorLive, noteSensorStatus, noteSensorUpdate }
