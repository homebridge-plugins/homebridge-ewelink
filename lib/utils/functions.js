import { randomBytes } from 'node:crypto'

function generateRandomString(length) {
  return randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length)
}

const hasProperty = (obj, prop) => Object.hasOwn(obj, prop)

function parseDeviceId(deviceId) {
  return deviceId
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .replace('sw', 'SW')
}

function parseError(err, hideStack = []) {
  let toReturn = err.message
  if (err?.stack?.length > 0 && !hideStack.includes(err.message)) {
    const stack = err.stack.split('\n')
    if (stack[1]) {
      toReturn += stack[1].replace('   ', '')
    }
  }
  return toReturn
}

/**
 * The entry for one channel in a device's `switches` array.
 *
 * A full report lists every channel in order, so position used to be enough.
 * But some devices (SmartWise two-channel switches, for one) send a partial
 * update holding only the channel that changed - always at position 0, with
 * its real channel in `outlet`. Reading by position then applied channel 2's
 * change to channel 1 (#804). When the entries carry `outlet`, match on it;
 * only a list without `outlet` numbers falls back to position.
 *
 * @param {Array<{outlet?: number, switch: string}>} switches the reported array
 * @param {number} index the zero-based channel wanted
 * @returns {{outlet?: number, switch: string}|undefined} that channel's entry
 */
function switchForChannel(switches, index) {
  if (!Array.isArray(switches)) {
    return undefined
  }
  if (switches.some(entry => typeof entry?.outlet === 'number')) {
    return switches.find(entry => entry?.outlet === index)
  }
  return switches[index]
}

/**
 * The matter metering switches (uiid 289/290) report each channel's readings
 * inside `phase_00`, `phase_01` and so on, with power in thousandths of a watt
 * and voltage and current in hundredths. This copies them to the flat names the
 * other power switches use (`actPow_00` in hundredths of a watt, `voltage_00`,
 * `current_00`), so the same reading code works for both.
 */
function phaseToChannelPower(params) {
  for (let i = 0; i < 4; i += 1) {
    const phase = params[`phase_0${i}`]
    if (!phase || typeof phase !== 'object') {
      continue
    }
    if (hasProperty(phase, 'power')) {
      params[`actPow_0${i}`] = Math.round(Number(phase.power) / 10)
    }
    if (hasProperty(phase, 'voltage')) {
      params[`voltage_0${i}`] = phase.voltage
    }
    if (hasProperty(phase, 'current')) {
      params[`current_0${i}`] = phase.current
    }
  }
  return params
}

// Probes for the TH switches that only measure temperature, so there is no
// humidity to show (#819)
const temperatureOnlyProbes = ['DS18B20', 'WTS01']

function probeHasHumidity(sensorType) {
  return !temperatureOnlyProbes.includes(sensorType)
}

/**
 * Whether a TH switch has sent a real humidity. A reading of 0 means that the
 * probe does not work, the same as "unavailable".
 */
function isHumidity(value) {
  const humidity = Number.parseInt(value, 10)
  return humidity > 0 && humidity <= 100
}

/**
 * Whether a TH switch has sent a real temperature. Without a working probe it
 * sends "unavailable", or a value that no probe can measure.
 */
function isTemperature(value) {
  const temperature = Number(value)
  return temperature >= -270 && temperature <= 270
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

export {
  generateRandomString,
  hasProperty,
  isHumidity,
  isTemperature,
  parseDeviceId,
  parseError,
  phaseToChannelPower,
  probeHasHumidity,
  sleep,
  switchForChannel,
}
