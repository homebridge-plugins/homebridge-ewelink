import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * The run timer of a Zigbee valve. When its command to close failed it was not
 * sent again, and a timer that ran out while Homebridge was off was only cleared,
 * so in both cases the water kept running.
 */

const SECOND = 1000

let devices = []

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  devices.forEach(device => device.destroy())
  devices = []
  vi.useRealTimers()
})

function build() {
  const connection = { fail: false, sent: [] }
  const asked = []
  const accessory = makeAccessory('Valve', { eweUIID: 7027 })
  let onDisk
  const platform = makePlatform({
    deviceUpdateError: async (acc, err, requestRefresh) => asked.push(requestRefresh),
    saveAccessoryUpdate: () => {
      onDisk = structuredClone(accessory.context)
    },
    sendDeviceUpdate: async (acc, params) => {
      connection.sent.push(params.switch)
      if (connection.fail) {
        throw new Error('device unreachable')
      }
    },
  })
  const start = () => {
    const device = new deviceTypes.zb.deviceZigbeeWaterValve(platform, accessory)
    devices.push(device)
    return device
  }
  const first = start()
  const valve = accessory.getService('Valve')
  valve.updateCharacteristic('SetDuration', 100)
  const set = async (value) => {
    await valve.getCharacteristic('Active').setHandler(value)
    valve.updateCharacteristic('Active', value)
  }
  return {
    asked,
    connection,
    set,
    value: characteristic => valve.getCharacteristic(characteristic).value,
    // Homebridge is off for this many seconds
    restartAfter: async (seconds) => {
      first.destroy()
      await vi.advanceTimersByTimeAsync(seconds * SECOND)
      return start()
    },
    // The same, but Homebridge had no time to save anything
    powerCutFor: async (seconds) => {
      first.destroy()
      await vi.advanceTimersByTimeAsync(seconds * SECOND)
      accessory.context = onDisk ?? { eweUIID: 7027 }
      return start()
    },
  }
}

describe('the run timer of a zigbee valve', () => {
  it('keeps trying to close when the command fails', async () => {
    const { connection, set, value } = build()
    await set(1)
    connection.fail = true
    await vi.advanceTimersByTimeAsync(160 * SECOND)
    expect(connection.sent).toEqual([true, false, false])
    expect(value('Active')).toBe(1)

    connection.fail = false
    await vi.advanceTimersByTimeAsync(600 * SECOND)
    expect(connection.sent).toEqual([true, false, false, false])
    expect(value('Active')).toBe(0)
  })

  // The answer to a command can get lost after the valve has moved
  it('starts when the valve says it is open after a command that failed', async () => {
    const { connection, set, value } = build()
    connection.fail = true
    await expect(set(1)).rejects.toThrow()
    connection.fail = false
    await devices[0].externalUpdate({ switch: true })
    expect(value('Active')).toBe(1)

    await vi.advanceTimersByTimeAsync(110 * SECOND)
    expect(connection.sent).toEqual([true, false])
    expect(value('Active')).toBe(0)
  })

  it('asks for the state of the valve after a command that failed', async () => {
    const { connection, set, asked } = build()
    connection.fail = true
    await expect(set(1)).rejects.toThrow()
    expect(asked).toEqual([true])
  })

  it('stops trying once the valve is reported as closed', async () => {
    const { connection, set } = build()
    await set(1)
    connection.fail = true
    await vi.advanceTimersByTimeAsync(110 * SECOND)
    await devices[0].externalUpdate({ switch: false })

    await vi.advanceTimersByTimeAsync(600 * SECOND)
    expect(connection.sent).toEqual([true, false])
  })

  it('closes the valve when the time ran out while Homebridge was off', async () => {
    const { connection, set, value, restartAfter } = build()
    await set(1)
    const device = await restartAfter(500)
    await device.externalUpdate({ switch: true })

    await vi.advanceTimersByTimeAsync(SECOND)
    expect(connection.sent).toEqual([true, false])
    expect(value('Active')).toBe(0)
  })

  it('closes the valve after a power cut as well', async () => {
    const { connection, set, powerCutFor } = build()
    await set(1)
    await powerCutFor(40)

    await vi.advanceTimersByTimeAsync(59 * SECOND)
    expect(connection.sent).toEqual([true])
    await vi.advanceTimersByTimeAsync(SECOND)
    expect(connection.sent).toEqual([true, false])
  })

  it('leaves a valve alone after a power cut that was closed before it', async () => {
    const { connection, set, powerCutFor } = build()
    await set(1)
    await set(0)
    await powerCutFor(40)

    await vi.advanceTimersByTimeAsync(600 * SECOND)
    expect(connection.sent).toEqual([true, false])
  })

  it('closes the valve after the rest of the time if there is any left', async () => {
    const { connection, set, restartAfter } = build()
    await set(1)
    await restartAfter(40)

    await vi.advanceTimersByTimeAsync(59 * SECOND)
    expect(connection.sent).toEqual([true])
    await vi.advanceTimersByTimeAsync(SECOND)
    expect(connection.sent).toEqual([true, false])
  })
})
