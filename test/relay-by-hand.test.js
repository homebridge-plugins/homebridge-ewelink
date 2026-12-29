import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * A relay shown as a heater, cooler, thermostat, humidifier or dehumidifier that is
 * turned on with its button or in the eWeLink app. The tile stayed off, nothing ended
 * it at the target, and a command to turn it off was not sent.
 */

const ACTIVE = 'Active'
const MODE = 'TargetHeatingCoolingState'
const TYPES = [
  ['deviceHeater', 1, ACTIVE, 1],
  ['deviceCooler', 1, ACTIVE, 1],
  ['deviceThHeater', 15, ACTIVE, 1],
  ['deviceThCooler', 15, ACTIVE, 1],
  ['deviceThHumidifier', 15, ACTIVE, 1],
  ['deviceThDehumidifier', 15, ACTIVE, 1],
  ['deviceThThermostat', 15, MODE, 3],
]

let device

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  clearInterval(device.intervalPoll)
  vi.useRealTimers()
})

function build(type, eweUIID, tileName, deviceConf = {}) {
  const platform = makePlatform({
    deviceConf: {
      relay1: { temperatureSource: 'sensor1', ...deviceConf },
    },
  })
  platform.sendDeviceUpdate = vi.fn(async () => {})
  const accessory = makeAccessory('Relay', { eweDeviceId: 'relay1', eweUIID, sensorType: 'th' })
  device = new deviceTypes.sim[type](platform, accessory)
  const service = accessory.services.find(el => el.testCharacteristic(tileName))
  return {
    platform,
    accessory,
    tile: () => service.getCharacteristic(tileName).value,
    says: state => device.externalUpdate({ switch: state, updateSource: 'WS' }),
    sent: () => platform.sendDeviceUpdate.mock.calls.map(call => call[1].switch),
  }
}

describe.each(TYPES)('a relay shown as a %s', (type, eweUIID, tileName, on) => {
  it('is shown as on when it is turned on by hand, and can be turned off', async () => {
    const { tile, says, sent } = build(type, eweUIID, tileName)
    says('on')
    expect(tile()).toBe(on)

    await device.internalStateUpdate(0)
    expect(sent()).toEqual(['off'])
  })

  it('goes off again with the relay when both were by hand', () => {
    const { tile, says } = build(type, eweUIID, tileName)
    says('on')
    says('off')
    expect(tile()).toBe(0)
  })

  it('does not come on for a late update after it was turned off', async () => {
    const { tile, says } = build(type, eweUIID, tileName)
    says('on')
    await device.internalStateUpdate(0)
    says('off')
    expect(tile()).toBe(on)
    says('on')
    expect(device.cacheState).toBe('off')

    await vi.advanceTimersByTimeAsync(11000)
    says('on')
    expect(device.cacheState).toBe('on')
  })

  it('keeps the tile on when the plugin turned the relay off at the target', () => {
    const { tile, says } = build(type, eweUIID, tileName)
    says('on')
    device.relay.sending({ switch: 'off' })
    says('off')
    expect(tile()).toBe(on)
  })
})

// A relay that goes off by itself, such as in a short power cut. The tile went on
// saying that it was running, and nothing turned it on again
describe.each(TYPES)('a relay shown as a %s that goes off', (type, eweUIID, tileName, on) => {
  const running = () => device.cacheHeat === 'on' || device.cacheCool === 'on' || device.cacheHumid === 'on'

  it('turns the tile off when the plugin had turned it on', async () => {
    const { tile, says } = build(type, eweUIID, tileName)
    device.getTemperature = async () => {}
    says('on')
    device.relay.sending({ switch: 'on' })
    says('off')
    expect(tile()).toBe(on)
    expect(running()).toBe(true)

    await vi.advanceTimersByTimeAsync(11000)
    says('off')
    expect(tile()).toBe(0)
    expect(running()).toBe(false)
  })

  it('is no longer taken as running after a restart, but can go on again', () => {
    const { tile, says } = build(type, eweUIID, tileName)
    says('on')
    device.relay.onByHand = false
    says('off')
    expect(tile()).toBe(on)
    expect(running()).toBe(false)
  })
})

describe('a thermostat that is turned on by hand', () => {
  it('goes on with the mode it had last', async () => {
    const { tile, says } = build('deviceThThermostat', 15, MODE, { showHeatCool: true })
    await device.internalStateUpdate(2)
    await device.internalStateUpdate(0)
    await vi.advanceTimersByTimeAsync(11000)
    says('on')
    expect(tile()).toBe(2)
    expect(device.cacheCool).toBe('on')
  })
})

describe('the relay of a device with a list of switches', () => {
  it('is read from the first one', () => {
    const { tile } = build('deviceHeater', 126, ACTIVE)
    device.externalUpdate({
      switches: [
        { switch: 'off', outlet: 1 },
        { switch: 'on', outlet: 0 },
      ],
    })
    expect(tile()).toBe(1)
  })
})
