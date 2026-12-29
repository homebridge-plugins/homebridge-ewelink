import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * A garage door with a door sensor. The sensor only says when the door has moved,
 * so a door that met something on its way down and went up again was shown as
 * closing for ever, and every new command to close it was dropped.
 */

const OPEN = 0
const CLOSED = 1
const OPENING = 2
const CLOSING = 3

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function build(sensorType) {
  const platform = makePlatform({
    deviceConf: {
      garage1: { showAs: 'garage', sensorId: 'sensor1', operationTime: 100 },
    },
  })
  platform.sendDeviceUpdate = vi.fn(async () => {})
  let canHearSensor = true
  const garage = makeAccessory('Garage', { eweDeviceId: 'garage1', eweUIID: 1 })
  const sensor = makeAccessory('Sensor', { eweDeviceId: 'sensor1', eweUIID: 102 })
  garage.control = new deviceTypes.sim.deviceGarageOne(platform, garage)
  sensor.control = new deviceTypes.sim[sensorType](platform, sensor, garage)
  platform.isSensorOpen = id => id === 'sensor1' && canHearSensor && sensor.control.cacheState === 1
  const service = garage.getService('GarageDoorOpener')
  return {
    loseSensor: () => {
      canHearSensor = false
    },
    platform,
    command: value => garage.control.internalUpdate(value),
    report: isOpen => sensor.control.externalUpdate({
      switch: isOpen ? 'on' : 'off',
      updateSource: 'WS',
    }),
    door: () => service.getCharacteristic('CurrentDoorState').value,
    target: () => service.getCharacteristic('TargetDoorState').value,
  }
}

async function buildOpen(sensorType) {
  const garage = build(sensorType)
  garage.report(false)
  garage.report(true)
  await vi.advanceTimersByTimeAsync(15000)
  expect(garage.door()).toBe(OPEN)
  return garage
}

describe.each(['deviceSensorHidden', 'deviceSensorVisible'])('a garage door with a %s', (sensorType) => {
  it('is open again when it did not close, and can be closed', async () => {
    const { platform, command, door, target } = await buildOpen(sensorType)
    command(CLOSED)
    await vi.advanceTimersByTimeAsync(1000)
    expect(door()).toBe(CLOSING)

    await vi.advanceTimersByTimeAsync(20000)
    expect(door()).toBe(OPEN)
    expect(target()).toBe(OPEN)

    command(CLOSED)
    await vi.advanceTimersByTimeAsync(1000)
    expect(platform.sendDeviceUpdate).toHaveBeenCalledTimes(2)
  })

  // The door did close, and with one relay a second command to close it opens it
  it('is not shown as open when the sensor cannot be heard', async () => {
    const { platform, command, loseSensor, door } = await buildOpen(sensorType)
    loseSensor()
    command(CLOSED)
    await vi.advanceTimersByTimeAsync(20000)
    expect(door()).toBe(CLOSING)

    command(CLOSED)
    await vi.advanceTimersByTimeAsync(1000)
    expect(platform.sendDeviceUpdate).toHaveBeenCalledTimes(1)
  })

  it('stays closed when the sensor says so', async () => {
    const { command, report, door } = await buildOpen(sensorType)
    command(CLOSED)
    await vi.advanceTimersByTimeAsync(8000)
    report(false)
    await vi.advanceTimersByTimeAsync(60000)
    expect(door()).toBe(CLOSED)
  })

  it('stays closed when it was only open for a moment', async () => {
    const { report, door, target } = build(sensorType)
    report(false)
    report(true)
    await vi.advanceTimersByTimeAsync(3000)
    report(false)
    await vi.advanceTimersByTimeAsync(60000)
    expect(door()).toBe(CLOSED)
    expect(target()).toBe(CLOSED)
  })

  it('is not shown as closed after a command to open it, and can be closed, when the sensor is silent', async () => {
    const { platform, command, report, door } = build(sensorType)
    report(false)
    command(OPEN)
    await vi.advanceTimersByTimeAsync(60000)
    expect(door()).toBe(OPENING)

    command(CLOSED)
    await vi.advanceTimersByTimeAsync(5000)
    expect(platform.sendDeviceUpdate).toHaveBeenCalledTimes(2)
  })

  it('is never shown as closed while it opens', async () => {
    const { command, report, door } = build(sensorType)
    report(false)
    command(OPEN)
    await vi.advanceTimersByTimeAsync(4000)
    report(true)
    const seen = []
    for (let i = 0; i < 40; i += 1) {
      await vi.advanceTimersByTimeAsync(1000)
      seen.push(door())
    }
    expect(seen).not.toContain(CLOSED)
    expect(seen.at(-1)).toBe(OPEN)
  })
})
