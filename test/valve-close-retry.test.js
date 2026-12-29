import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { buildHandler } from './build-handlers.js'

/**
 * A simulated valve is closed by the plugin when its run time is over. If that
 * command failed it was never sent again, so the water kept running. A valve that
 * failed to open was shown as running.
 */

const SECOND = 1000
const DURATION = 120

let handlers = []

beforeEach(() => {
  vi.useFakeTimers()
  handlers = []
})

afterEach(() => {
  handlers.forEach(handler => handler.destroy())
  vi.useRealTimers()
})

const SIMULATIONS = [
  ['deviceValveOne', 'Valve', 1],
  ['deviceValveTwo', 'Valve 2', 126],
  ['deviceValveFour', 'Valve D', 4],
  ['deviceSwitchValve', 'Valve', 126],
]

function build(name, valveName, eweUIID, deviceConf = {}) {
  const connection = { fail: false, sent: [] }
  const { device, accessory, error } = buildHandler(
    `sim.${name}`,
    deviceTypes.sim[name],
    {
      deviceConf: { '10001abcde': deviceConf },
      sendDeviceUpdate: async (acc, params) => {
        if (params.uiActive) {
          return
        }
        connection.sent.push(params.switch ?? params.switches[0].switch)
        const { fail, mayHaveArrived } = connection
        await connection.answer
        if (fail) {
          throw Object.assign(new Error('device unreachable'), { mayHaveArrived })
        }
      },
    },
    { eweUIID },
  )
  expect(error).toBeUndefined()
  handlers.push(device)
  const valve = accessory.getService(valveName)

  // In Homebridge, setting a characteristic also runs its set handler. The value only
  // changes when that is done, and an error from it goes no further
  valve.setCharacteristic = (characteristic, value) => {
    const target = valve.getCharacteristic(characteristic)
    Promise.resolve(target.setHandler?.(value)).then(() => (target.value = value), () => {})
    return valve
  }
  return {
    connection,
    device,
    set: async (value) => {
      valve.setCharacteristic('Active', value)
      await vi.advanceTimersByTimeAsync(0)
    },
    value: characteristic => valve.getCharacteristic(characteristic).value,
  }
}

describe.each(SIMULATIONS)('%s', (...simulation) => {
  it('keeps trying to close when the command at the end of the run time fails', async () => {
    const { connection, set, value } = build(...simulation)
    await set(1)
    connection.fail = true
    await vi.advanceTimersByTimeAsync(DURATION * SECOND)
    expect(connection.sent).toEqual(['on', 'off'])

    await vi.advanceTimersByTimeAsync(2 * SECOND)
    expect(value('Active')).toBe(1)
    expect(value('InUse')).toBe(1)

    await vi.advanceTimersByTimeAsync(58 * SECOND)
    expect(connection.sent).toEqual(['on', 'off', 'off'])

    connection.fail = false
    await vi.advanceTimersByTimeAsync(60 * SECOND)
    expect(connection.sent).toEqual(['on', 'off', 'off', 'off'])

    // It is closed now, so nothing more is sent
    await vi.advanceTimersByTimeAsync(600 * SECOND)
    expect(connection.sent).toHaveLength(4)
    expect(value('Active')).toBe(0)
    expect(value('InUse')).toBe(0)
  })

  it('also tries again when closing it by hand fails', async () => {
    const { connection, set, value } = build(...simulation)
    await set(1)
    connection.fail = true
    await set(0)
    connection.fail = false

    await vi.advanceTimersByTimeAsync(60 * SECOND)
    expect(connection.sent).toEqual(['on', 'off', 'off'])
    expect(value('Active')).toBe(0)
  })

  // The valve of a switch and valve always has a timer
  it.skipIf(simulation[0] === 'deviceSwitchValve')('does not try again when the user has turned the timer off', async () => {
    const { connection, set, value } = build(...simulation, { disableTimer: true })
    await set(1)
    connection.fail = true
    await set(0)
    await vi.advanceTimersByTimeAsync(2 * SECOND)

    // The water still runs
    expect(value('Active')).toBe(1)
    expect(value('InUse')).toBe(1)

    await vi.advanceTimersByTimeAsync(600 * SECOND)
    expect(connection.sent).toEqual(['on', 'off'])
  })

  it('is not shown as running when it failed to open', async () => {
    const { connection, set, value } = build(...simulation)
    connection.fail = true
    await set(1)
    expect(value('InUse')).toBe(0)

    await vi.advanceTimersByTimeAsync(600 * SECOND)
    expect(value('Active')).toBe(0)
    expect(value('InUse')).toBe(0)
    expect(value('RemainingDuration')).toBe(0)
    expect(connection.sent).toEqual(['on'])
  })

  it('stays shown as running, with its time limit, when it is open and a second open command fails', async () => {
    const { connection, set, value } = build(...simulation)
    await set(1)
    connection.fail = true
    await set(1)
    await vi.advanceTimersByTimeAsync(2 * SECOND)
    expect(value('Active')).toBe(1)
    expect(value('InUse')).toBe(1)

    connection.fail = false
    await vi.advanceTimersByTimeAsync(DURATION * SECOND)
    expect(connection.sent).toEqual(['on', 'on', 'off'])
    expect(value('InUse')).toBe(0)
  })

  it('is closed at the end of the run time when it may have opened', async () => {
    const { connection, set, value } = build(...simulation)
    connection.fail = true
    connection.mayHaveArrived = true
    await set(1)
    connection.fail = false
    expect(value('InUse')).toBe(1)

    await vi.advanceTimersByTimeAsync(DURATION * SECOND)
    expect(connection.sent).toEqual(['on', 'off'])
    expect(value('InUse')).toBe(0)
  })

  it.skipIf(simulation[0] === 'deviceSwitchValve')('is not shown as running for ever when it may have opened and has no timer', async () => {
    const { connection, set, value } = build(...simulation, { disableTimer: true })
    connection.fail = true
    connection.mayHaveArrived = true
    await set(1)
    await vi.advanceTimersByTimeAsync(2 * SECOND)

    expect(value('Active')).toBe(0)
    expect(value('InUse')).toBe(0)
  })

  it('keeps its time limit when the device says it is open, but the command got no answer', async () => {
    const { connection, device, set, value } = build(...simulation)
    let answer
    connection.answer = new Promise((resolve) => {
      answer = resolve
    })
    connection.fail = true
    await set(1)
    device.externalUpdate({
      switch: 'on',
      switches: [0, 1, 2, 3].map(outlet => ({ switch: 'on', outlet })),
      updateSource: 'LAN',
    })
    answer()
    connection.fail = false
    await vi.advanceTimersByTimeAsync(2 * SECOND)
    expect(value('Active')).toBe(1)
    expect(value('InUse')).toBe(1)

    await vi.advanceTimersByTimeAsync(DURATION * SECOND)
    expect(connection.sent.at(-1)).toBe('off')
    expect(value('InUse')).toBe(0)
  })

  it('is not shown as running when it is closed before the answer to the open command', async () => {
    const { connection, set, value } = build(...simulation)
    let answer
    connection.answer = new Promise((resolve) => {
      answer = resolve
    })
    await set(1)
    await set(0)
    answer()
    await vi.advanceTimersByTimeAsync(2 * SECOND)

    expect(connection.sent).toEqual(['on', 'off'])
    expect(value('Active')).toBe(0)
    expect(value('InUse')).toBe(0)
  })
})

describe.each([
  ['deviceTapOne', 'Valve', 1],
  ['deviceTapTwo', 'Tap 2', 126],
])('%s', (...simulation) => {
  it.each([
    [1, 0],
    [0, 1],
  ])('keeps showing if the water runs when setting it from %i to %i fails', async (before, after) => {
    const { connection, set, value } = build(...simulation)
    await set(1)
    await set(before)
    connection.fail = true
    await set(after)
    await vi.advanceTimersByTimeAsync(2 * SECOND)

    expect(Number(value('Active'))).toBe(before)
    expect(value('InUse')).toBe(before)
  })
})
