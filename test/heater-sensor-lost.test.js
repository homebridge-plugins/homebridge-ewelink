import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import platformLang from '../lib/utils/lang-en.js'
import { noteSensorStatus, noteSensorUpdate } from '../lib/utils/sensor-reports.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * A relay shown as a heater or cooler uses the saved temperature of another
 * device. When that sensor stopped, the relay stayed on without an end.
 */

const HOUR = 60 * 60 * 1000

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

async function build(type, temperature) {
  const platform = makePlatform({
    deviceConf: {
      relay1: { temperatureSource: 'sensor1' },
    },
  })
  platform.storageClientData = true
  platform.temperatureCache = new Map([
    ['sensor1', temperature],
  ])
  platform.sensorReports = new Map()
  platform.sendDeviceUpdate = vi.fn(async () => {})
  platform.log.warn = vi.fn()
  const relay = makeAccessory('Relay', { eweDeviceId: 'relay1', eweUIID: 1 })
  relay.control = new deviceTypes.sim[type](platform, relay)
  await vi.advanceTimersByTimeAsync(6000)
  await relay.control.internalStateUpdate(1)
  return {
    platform,
    control: relay.control,
    last: () => platform.sendDeviceUpdate.mock.calls.at(-1)?.[1].switch,
  }
}

describe.each([
  ['deviceHeater', 10, 12],
  ['deviceCooler', 30, 28],
])('a relay shown as a %s', (type, temperature, newTemperature) => {
  it('goes off when its sensor is silent for hours, and on once it is back', async () => {
    const { platform, last } = await build(type, temperature)
    expect(last()).toBe('on')

    await vi.advanceTimersByTimeAsync(HOUR)
    expect(last()).toBe('on')

    await vi.advanceTimersByTimeAsync(1.5 * HOUR)
    expect(last()).toBe('off')
    expect(platform.log.warn).toHaveBeenCalledWith('[%s] %s.', 'Relay', platformLang.tempSourceLost)

    platform.temperatureCache.set('sensor1', newTemperature)
    await vi.advanceTimersByTimeAsync(3 * 60 * 1000)
    expect(last()).toBe('on')
  })

  it('goes off at its target when it is offline in the cloud, but works over the home network', async () => {
    const { platform, control, last } = await build(type, temperature)
    control.accessory.context.reachableLAN = true
    control.markStatus(false)
    platform.temperatureCache.set('sensor1', type === 'deviceHeater'
      ? 30
      : 10)
    await vi.advanceTimersByTimeAsync(3 * 60 * 1000)
    expect(last()).toBe('off')
  })

  it('stays on while the sensor sends the same temperature', async () => {
    const { platform, last } = await build(type, temperature)
    for (let i = 0; i < 5; i += 1) {
      await vi.advanceTimersByTimeAsync(HOUR)
      noteSensorUpdate(platform.sensorReports, 'sensor1', { battery: 90, updateSource: 'WS' })
    }
    expect(last()).toBe('on')
  })

  it.each([
    [
      'is offline',
      { online: false },
    ],
    [
      'has a broken probe',
      { online: true, currentTemperature: 'unavailable' },
    ],
  ])('goes off when its sensor %s', async (_name, params) => {
    const { platform, last } = await build(type, temperature)
    noteSensorStatus(platform.sensorReports, 'sensor1', params)
    await vi.advanceTimersByTimeAsync(3 * 60 * 1000)
    expect(last()).toBe('off')
  })

  it('is turned off when it is set to on again while the sensor is lost', async () => {
    const { control, last } = await build(type, temperature)
    control.sensorLost = true
    await control.internalStateUpdate(1)
    expect(last()).toBe('off')
  })
})

describe('a heater after the device list was read', () => {
  it('does not take the list as a sign of life', () => {
    const reports = new Map()
    noteSensorStatus(reports, 'sensor1', { online: true, temperature: 2000 })
    expect(reports.get('sensor1').heardAt).toBeUndefined()
    noteSensorUpdate(reports, 'sensor1', { online: true, updateSource: 'WS' })
    expect(reports.get('sensor1').heardAt).toBeUndefined()
  })
})
