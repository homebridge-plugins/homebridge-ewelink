import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { buildHandler } from './build-handlers.js'

/**
 * A door, gate or lock with one relay does not say where it is. When no answer came
 * to a command, the old state was shown again, so a door that did open was shown
 * as closed.
 */

const OPEN = 0
const CLOSED = 1

let cleanups = []

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanups.forEach(cleanup => cleanup())
  cleanups = []
  vi.useRealTimers()
})

function noAnswer() {
  return Object.assign(new Error('no answer'), { mayHaveArrived: true })
}

/** A closed door, gate or lock, whose commands fail with what is in `failWith`. */
function build(name, serviceName, { conf = {}, context = {}, isSensorOpen = () => false } = {}) {
  const state = { failWith: undefined, sent: [], errors: [] }
  const { device, accessory, error, cleanup } = buildHandler(
    `sim.${name}`,
    deviceTypes.sim[name],
    {
      deviceConf: { '10001abcde': conf },
      deviceUpdateError: (...args) => state.errors.push(args),
      isSensorOpen,
      sendDeviceUpdate: async (acc, params) => {
        state.sent.push(params)
        if (state.failWith) {
          throw state.failWith
        }
      },
    },
    {
      eweUIID: ['deviceGarageTwo', 'deviceGarageFour'].includes(name)
        ? 4
        : 1,
      ...context,
    },
  )
  expect(error).toBeUndefined()
  cleanups.push(cleanup)
  const service = accessory.getService(serviceName)
  const [current, target] = name === 'deviceLockOne'
    ? ['LockCurrentState', 'LockTargetState']
    : ['CurrentDoorState', 'TargetDoorState']
  return Object.assign(state, {
    device,
    current: () => service.getCharacteristic(current).value,
    target: () => service.getCharacteristic(target).value,
    set: async (value) => {
      service.getCharacteristic(target).setHandler(value)
      service.updateCharacteristic(target, value)
      await vi.advanceTimersByTimeAsync(0)
    },
    show: (value) => {
      service.updateCharacteristic(current, value)
      service.updateCharacteristic(target, value)
    },
  })
}

const GARAGES = [
  ['deviceGarageOne', 'GarageDoorOpener', {}],
  [
    'deviceGarageOne',
    'GarageDoorOpener',
    {
      conf: { invertGarageState: true },
    },
  ],
  ['deviceGarageTwo', 'Garage 1', {}],
  ['deviceGarageTwo', 'Garage 2', {}],
  ['deviceGarageFour', 'Garage B', {}],
]

/** A garage door is open when it is made here, so it is closed first. */
async function buildClosed(...garage) {
  const door = build(...garage)
  await door.set(OPEN)
  await vi.advanceTimersByTimeAsync(60000)
  await door.set(CLOSED)
  await vi.advanceTimersByTimeAsync(60000)
  expect(door.current()).toBe(CLOSED)
  door.sent = []
  return door
}

describe.each(GARAGES)('%s, %s, %o', (...garage) => {
  it('is shown as open when there was no answer to an open command', async () => {
    const door = await buildClosed(...garage)
    door.failWith = noAnswer()
    await door.set(OPEN)
    expect(door.target()).toBeInstanceOf(Error)
    expect(door.errors).toHaveLength(1)

    await vi.advanceTimersByTimeAsync(60000)
    expect(door.current()).toBe(OPEN)
    expect(door.target()).toBe(OPEN)

    door.failWith = undefined
    await door.set(CLOSED)
    await vi.advanceTimersByTimeAsync(60000)
    expect(door.sent).toHaveLength(2)
    expect(door.current()).toBe(CLOSED)
  })

  it('is not shown as closed by an earlier close command', async () => {
    const door = await buildClosed(...garage)
    await door.set(OPEN)
    await vi.advanceTimersByTimeAsync(60000)
    await door.set(CLOSED)
    await vi.advanceTimersByTimeAsync(3000)
    door.failWith = noAnswer()
    await door.set(OPEN)

    await vi.advanceTimersByTimeAsync(60000)
    expect(door.current()).toBe(OPEN)
  })

  it('stays closed when the command surely did not arrive', async () => {
    const door = await buildClosed(...garage)
    door.failWith = new Error('it is unreachable')
    await door.set(OPEN)

    await vi.advanceTimersByTimeAsync(60000)
    expect(door.current()).toBe(CLOSED)
    expect(door.target()).toBe(CLOSED)
  })
})

describe('a garage door after a command without an answer', () => {
  it('does not take a late report of that command for a new press', async () => {
    const door = await buildClosed(...GARAGES[0])
    door.failWith = noAnswer()
    await door.set(OPEN)
    await vi.advanceTimersByTimeAsync(1000)
    door.device.externalUpdate({ switch: 'on', updateSource: 'LAN' })

    await vi.advanceTimersByTimeAsync(60000)
    expect(door.current()).toBe(OPEN)
  })

  it.each([
    [true, OPEN],
    [false, CLOSED],
  ])('goes by its sensor when it has one (open: %s)', async (isOpen, expected) => {
    const door = build('deviceGarageOne', 'GarageDoorOpener', {
      conf: { sensorId: 'sensor1' },
      isSensorOpen: id => id === 'sensor1' && isOpen,
    })
    door.show(CLOSED)
    door.failWith = noAnswer()
    await door.set(OPEN)

    await vi.advanceTimersByTimeAsync(5000)
    expect(door.current()).toBe(expected)
    expect(door.target()).toBe(expected)
  })
})

describe.each([
  ['deviceGateOne', 'GarageDoorOpener'],
  ['deviceLockOne', 'LockMechanism'],
])('%s', (...names) => {
  // Open for ten seconds
  const conf = { operationTime: 100 }

  it('is shown as open for as long as usual when there was no answer', async () => {
    const door = build(...names, { conf })
    door.show(CLOSED)
    door.failWith = noAnswer()
    await door.set(OPEN)
    expect(door.target()).toBeInstanceOf(Error)

    await vi.advanceTimersByTimeAsync(9000)
    expect(door.current()).toBe(OPEN)
    expect(door.target()).toBe(OPEN)

    await vi.advanceTimersByTimeAsync(2000)
    expect(door.current()).toBe(CLOSED)
    expect(door.target()).toBe(CLOSED)
  })

  it('stays closed when the command surely did not arrive', async () => {
    const door = build(...names, { conf })
    door.show(CLOSED)
    door.failWith = new Error('it is unreachable')
    await door.set(OPEN)
    expect(door.target()).toBeInstanceOf(Error)

    await vi.advanceTimersByTimeAsync(2000)
    expect(door.current()).toBe(CLOSED)
    expect(door.target()).toBe(CLOSED)
  })
})

describe('a lock', () => {
  it('stays unlocked after no answer while its sensor says the door is open', async () => {
    const lock = build('deviceLockOne', 'LockMechanism', {
      conf: { operationTime: 100, sensorId: 'sensor1' },
    })
    lock.failWith = noAnswer()
    await lock.set(OPEN)
    lock.device.accessory.context.contactDetected = false

    await vi.advanceTimersByTimeAsync(60000)
    expect(lock.current()).toBe(OPEN)
  })

  it('stays locked when only the command before the unlock had no answer', async () => {
    const lock = build('deviceLockOne', 'LockMechanism', {
      context: { eweModel: '0185' },
    })
    lock.failWith = noAnswer()
    await lock.set(OPEN)

    expect(lock.sent).toEqual([
      { switch: 'off' },
    ])
    expect(lock.current()).toBe(CLOSED)
  })
})
