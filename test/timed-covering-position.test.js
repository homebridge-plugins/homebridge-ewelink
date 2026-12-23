import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'

import { afterEach, describe, it, vi } from 'vitest'

import Blind from '../lib/device/simulation/blind.js'
import Door from '../lib/device/simulation/door.js'
import Window from '../lib/device/simulation/window.js'

const characteristic = {
  CurrentPosition: 'current',
  TargetPosition: 'target',
  PositionState: 'state',
}

function makeCovering(Type, position = 0, sendUpdate = () => {}, operationTime = 1500) {
  const writes = []
  const errors = []
  const characteristicUpdates = []
  const service = {
    getCharacteristic: () => ({
      onSet: () => {},
    }),
    updateCharacteristic(key, value) {
      characteristicUpdates.push([key, value])
    },
  }
  const context = {
    eweDeviceId: 'covering',
    eweUIID: 2,
    cacheCurrentPosition: position,
    cacheTargetPosition: position,
    cachePositionState: 2,
  }
  const covering = new Type({
    api: {
      hap: { Characteristic: characteristic, Service: {}, HapStatusError: Error },
    },
    config: { disableDeviceLogging: true, disableNoResponse: true },
    deviceConf: {
      covering: { operationTime, operationTimeDown: 1200 },
    },
    lang: {},
    log: () => {},
    sendDeviceUpdate(_accessory, params) {
      writes.push(params.switches.map(({ outlet, switch: state }) => [outlet, state]))
      return sendUpdate(params)
    },
    deviceUpdateError(_accessory, error) { errors.push(error) },
  }, {
    context,
    getService: () => service,
  })
  return {
    characteristicUpdates,
    context,
    covering,
    errors,
    writes,
  }
}

const bothOff = [
  [0, 'off'],
  [1, 'off'],
]

afterEach(() => vi.useRealTimers())

for (const [name, Type] of [
  ['blind', Blind],
  ['door', Door],
  ['window', Window],
]) {
  describe(`timed ${name} position`, () => {
    it('continues opening when the new target exceeds the elapsed estimate', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const { context, covering, errors, writes } = makeCovering(Type)

      void covering.internalPositionUpdate(100)
      await setImmediate()
      await vi.advanceTimersByTimeAsync(1000)
      void covering.internalPositionUpdate(25)
      await setImmediate()

      assert.equal(context.cacheCurrentPosition, 0) // 0.67%, rounded down
      assert.deepEqual(writes, [
        [
          [0, 'on'],
        ],
        bothOff,
        [
          [0, 'on'],
        ],
      ])
      assert.deepEqual(errors, [])
    })

    it('uses the closing travel time when estimating an interrupted close', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const { context, covering, errors, writes } = makeCovering(Type, 100)

      void covering.internalPositionUpdate(0)
      await setImmediate()
      await vi.advanceTimersByTimeAsync(1200)
      void covering.internalPositionUpdate(60)
      await setImmediate()

      assert.equal(context.cacheCurrentPosition, 99)
      assert.deepEqual(writes, [
        [
          [1, 'on'],
        ],
        bothOff,
        [
          [1, 'on'],
        ],
      ])
      assert.deepEqual(errors, [])
    })

    it('settles an exact target without floating-point undercount', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const { context, covering, errors, writes } = makeCovering(Type, 0, undefined, 28)

      void covering.internalPositionUpdate(100)
      await setImmediate()
      await vi.advanceTimersByTimeAsync(700)
      void covering.internalPositionUpdate(25)
      await setImmediate()

      assert.deepEqual(writes, [
        [
          [0, 'on'],
        ],
        bothOff,
      ])
      assert.equal(context.cacheCurrentPosition, 25)
      assert.equal(context.cacheTargetPosition, 25)
      assert.deepEqual(errors, [])
    })

    it('does not start a relay when the interrupted estimate equals the new target', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const { context, covering, errors, writes } = makeCovering(Type)

      void covering.internalPositionUpdate(100)
      await setImmediate()
      await vi.advanceTimersByTimeAsync(15000)
      void covering.internalPositionUpdate(10)
      await setImmediate()

      assert.deepEqual(writes, [
        [
          [0, 'on'],
        ],
        bothOff,
      ])
      assert.equal(context.cacheCurrentPosition, 10)
      assert.equal(context.cacheTargetPosition, 10)
      assert.equal(context.cachePositionState, 2)
      assert.deepEqual(errors, [])
    })
  })
}

const openOn = [
  [0, 'on'],
]
const closeOn = [
  [1, 'on'],
]
const openOff = [
  [0, 'off'],
]

for (const [name, Type] of [
  ['blind', Blind],
  ['door', Door],
  ['window', Window],
]) {
  describe(`timed ${name} relay transitions`, () => {
    it('orders an interrupted start and OFF before the opposite ON', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const start = Promise.withResolvers()
      const stop = Promise.withResolvers()
      let writeCount = 0
      const { covering, errors, writes } = makeCovering(Type, 50, () => {
        writeCount += 1
        if (writeCount === 1) {
          return start.promise
        }
        if (writeCount === 2) {
          return stop.promise
        }
      })

      void covering.internalPositionUpdate(100)
      void covering.internalPositionUpdate(0)
      await setImmediate()
      assert.deepEqual(writes, [openOn])

      start.resolve()
      await setImmediate()
      assert.deepEqual(writes, [openOn, bothOff])

      stop.resolve()
      await setImmediate()
      assert.deepEqual(writes, [openOn, bothOff, closeOn])
      assert.deepEqual(errors, [])
    })

    it('honours a target matching the cached origin during movement', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const { context, covering, errors, writes } = makeCovering(Type)
      void covering.internalPositionUpdate(100)
      await setImmediate()
      await vi.advanceTimersByTimeAsync(15000)

      void covering.internalPositionUpdate(0)
      await setImmediate()

      assert.equal(context.cacheTargetPosition, 0)
      assert.equal(context.cacheCurrentPosition, 10)
      assert.deepEqual(writes, [openOn, bothOff, closeOn])
      assert.deepEqual(errors, [])
    })

    it('does not let a stale timer stop the replacement move', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const stop = Promise.withResolvers()
      let writesSeen = 0
      const { context, covering, writes } = makeCovering(Type, 0, () => {
        writesSeen += 1
        if (writesSeen === 2) {
          return stop.promise
        }
      })
      void covering.internalPositionUpdate(20)
      await setImmediate()
      await vi.advanceTimersByTimeAsync(15000)
      void covering.internalPositionUpdate(40)
      await setImmediate()
      await vi.advanceTimersByTimeAsync(15000)

      stop.resolve()
      await setImmediate()

      assert.deepEqual(writes, [openOn, bothOff, openOn])
      assert.equal(context.cacheTargetPosition, 40)
      assert.equal(context.cachePositionState, 1)
    })

    it('leaves the original stop timer eligible when the interruption OFF fails', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const failure = new Error('Mocked OFF rejection')
      let writesSeen = 0
      const { context, covering, errors, writes } = makeCovering(Type, 0, () => {
        writesSeen += 1
        if (writesSeen === 2) {
          return Promise.reject(failure)
        }
      })
      const initialMove = covering.internalPositionUpdate(20)
      await setImmediate()
      await vi.advanceTimersByTimeAsync(15000)

      await covering.internalPositionUpdate(0)
      assert.deepEqual(errors, [failure])
      assert.deepEqual(writes, [openOn, bothOff])
      await vi.advanceTimersByTimeAsync(15000)
      await initialMove

      assert.deepEqual(writes, [openOn, bothOff, openOff])
      assert.equal(context.cachePositionState, 2)
      assert.equal(context.cacheCurrentPosition, 20)
    })

    it('orders a both-off write before a queued move after a rejected start', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const missingAck = new Error('Mocked missing start response')
      const cleanup = Promise.withResolvers()
      let writesSeen = 0
      const { covering, errors, writes } = makeCovering(Type, 50, () => {
        writesSeen += 1
        if (writesSeen === 1) {
          return Promise.reject(missingAck)
        }
        if (writesSeen === 2) {
          return cleanup.promise
        }
      })

      const rejected = covering.internalPositionUpdate(100)
      void covering.internalPositionUpdate(0)
      await setImmediate()
      assert.deepEqual(writes, [openOn, bothOff])

      cleanup.resolve()
      await rejected
      await setImmediate()

      assert.deepEqual(writes, [openOn, bothOff, closeOn])
      assert.deepEqual(errors, [missingAck])
    })

    it('continues to block ON while both-off writes keep failing', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const failure = new Error('Mocked transport failure')
      const { covering, errors, writes } = makeCovering(Type, 50, () => Promise.reject(failure))

      await Promise.all([
        covering.internalPositionUpdate(100),
        covering.internalPositionUpdate(0),
      ])

      assert.deepEqual(writes, [openOn, bothOff, bothOff])
      assert.deepEqual(errors[0].errors, [failure, failure])
      assert.equal(errors[1], failure)
    })

    it('retries a rejected timed stop with both relays off', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const recovery = Promise.withResolvers()
      const failure = new Error('Mocked timed OFF rejection')
      let writesSeen = 0
      const { context, covering, errors, writes } = makeCovering(Type, 0, () => {
        writesSeen += 1
        if (writesSeen === 2) {
          return Promise.reject(failure)
        }
        if (writesSeen === 3) {
          return recovery.promise
        }
      })
      const initialMove = covering.internalPositionUpdate(20)
      await setImmediate()
      await vi.advanceTimersByTimeAsync(30000)

      assert.deepEqual(writes, [openOn, openOff, bothOff])
      assert.equal(context.cachePositionState, 1)
      assert.equal(context.cacheCurrentPosition, 0)

      recovery.resolve()
      await initialMove
      assert.equal(context.cachePositionState, 2)
      assert.equal(context.cacheCurrentPosition, 20)
      assert.deepEqual(errors, [failure])
    })

    it('requires a successful OFF before starting again after both timed stops fail', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const recovery = Promise.withResolvers()
      const failure = new Error('Mocked timed OFF rejection')
      let writesSeen = 0
      const { context, covering, errors, writes } = makeCovering(Type, 0, () => {
        writesSeen += 1
        if (writesSeen === 2 || writesSeen === 3) {
          return Promise.reject(failure)
        }
        if (writesSeen === 4) {
          return recovery.promise
        }
      })
      const initialMove = covering.internalPositionUpdate(20)
      await setImmediate()
      await vi.advanceTimersByTimeAsync(30000)
      await initialMove

      assert.deepEqual(writes, [openOn, openOff, bothOff])
      assert.equal(context.cachePositionState, 1)
      assert.equal(context.cacheCurrentPosition, 0)
      assert.deepEqual(errors[0].errors, [failure, failure])

      void covering.internalPositionUpdate(0)
      await setImmediate()
      assert.deepEqual(writes, [openOn, openOff, bothOff, bothOff])

      recovery.resolve()
      await setImmediate()
      assert.deepEqual(writes, [
        openOn,
        openOff,
        bothOff,
        bothOff,
        closeOn,
      ])
      assert.equal(context.cacheTargetPosition, 0)
    })

    it('can stop an unconfirmed start with a request for the cached position', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const failure = new Error('Mocked transport failure')
      let writesSeen = 0
      const { context, covering, errors, writes } = makeCovering(Type, 50, () => {
        writesSeen += 1
        if (writesSeen < 3) {
          return Promise.reject(failure)
        }
      })

      await Promise.all([
        covering.internalPositionUpdate(100),
        covering.internalPositionUpdate(50),
      ])

      assert.deepEqual(writes, [openOn, bothOff, bothOff])
      assert.deepEqual(errors[0].errors, [failure, failure])
      assert.equal(context.cachePositionState, 2)
      assert.equal(context.cacheTargetPosition, 50)
    })

    it('does not restore an old HomeKit target over a newer pending request', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const secondStart = Promise.withResolvers()
      const failure = new Error('Mocked first ON rejection')
      let writesSeen = 0
      const { characteristicUpdates, context, covering, writes } = makeCovering(Type, 50, () => {
        writesSeen += 1
        if (writesSeen === 1) {
          return Promise.reject(failure)
        }
        if (writesSeen === 3) {
          return secondStart.promise
        }
      })
      await covering.internalPositionUpdate(100)
      assert.equal(characteristicUpdates.length, 1)
      assert.equal(characteristicUpdates[0][0], characteristic.TargetPosition)
      assert.ok(characteristicUpdates[0][1] instanceof Error)

      void covering.internalPositionUpdate(0)
      await setImmediate()
      assert.deepEqual(writes, [openOn, bothOff, closeOn])
      await vi.advanceTimersByTimeAsync(2000)
      assert.equal(characteristicUpdates.length, 1)

      secondStart.resolve()
      await setImmediate()
      assert.equal(context.cacheTargetPosition, 0)
    })
  })
}
