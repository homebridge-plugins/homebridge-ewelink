import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * A simulated lock with a door sensor. After an unlock the lock goes back to
 * locked once its operation time is over, but only if the door is closed then.
 * A hidden sensor did not tell the lock about the door, so it showed locked with
 * the door open.
 */

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function build(sensorType) {
  const platform = makePlatform({
    deviceConf: {
      lock1: { showAs: 'lock', sensorId: 'sensor1', operationTime: 100 },
    },
  })
  const lock = makeAccessory('Lock', { eweDeviceId: 'lock1' })
  const sensor = makeAccessory('Sensor', { eweDeviceId: 'sensor1', eweUIID: 102 })
  lock.control = new deviceTypes.sim.deviceLockOne(platform, lock)
  sensor.control = new deviceTypes.sim[sensorType](platform, sensor, lock)
  const service = lock.getService('LockMechanism')
  return {
    unlock: () => service.getCharacteristic('LockTargetState').setHandler(0),
    report: isOpen => sensor.control.externalUpdate({
      switch: isOpen ? 'on' : 'off',
      updateSource: 'WS',
    }),
    lock: () => service.getCharacteristic('LockTargetState').setHandler(1),
    target: () => service.getCharacteristic('LockTargetState').value,
    state: () => service.getCharacteristic('LockCurrentState').value,
  }
}

describe.each(['deviceSensorHidden', 'deviceSensorVisible'])('a lock with a %s', (sensorType) => {
  it('stays unlocked for as long as the door is open', async () => {
    const { unlock, report, state } = build(sensorType)
    await report(false)
    await unlock()
    await report(true)

    await vi.advanceTimersByTimeAsync(60000)
    expect(state()).toBe(0)

    await report(false)
    expect(state()).toBe(1)
  })

  it('locks after the operation time if the door is closed', async () => {
    const { unlock, report, state } = build(sensorType)
    await report(true)
    await report(false)
    await unlock()
    await vi.advanceTimersByTimeAsync(5000)
    expect(state()).toBe(0)

    await vi.advanceTimersByTimeAsync(10000)
    expect(state()).toBe(1)
  })

  it('is not shown as locked while the door is open', async () => {
    const { lock, report, state, target } = build(sensorType)
    await report(true)
    await lock()
    await vi.advanceTimersByTimeAsync(3000)
    expect(state()).toBe(0)
    expect(target()).toBe(0)

    await report(false)
    expect(state()).toBe(1)
    expect(target()).toBe(1)

    await lock()
    expect(state()).toBe(1)
  })
})
