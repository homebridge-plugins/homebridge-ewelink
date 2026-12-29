import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'

import { afterEach, describe, it, vi } from 'vitest'

import Blind from '../lib/device/simulation/rf-blind.js'
import Door from '../lib/device/simulation/rf-door.js'
import Window from '../lib/device/simulation/rf-window.js'

/**
 * Radio-controlled blinds, doors and windows had the same sum the wrong way round
 * as the wired ones (#827): a second into a two and a half minute move, they were
 * taken to be fully open. They are also different in one way. Nothing stops the
 * motor before a new move, so a blind already at its new target must be told to.
 */

const OPEN = 1
const STOP = 2
const CLOSE = 3

const characteristic = {
  CurrentPosition: 'current',
  TargetPosition: 'target',
  PositionState: 'state',
}

function makeCovering(Type, position = 0) {
  const sent = []
  const errors = []
  const connection = { fail: false }
  const service = {
    getCharacteristic: () => ({
      onSet: () => {},
    }),
    updateCharacteristic: () => {},
  }
  const context = {
    hbDeviceId: 'covering',
    buttons: {
      [OPEN]: 'Open',
      [STOP]: 'Stop',
      [CLOSE]: 'Close',
    },
    cacheCurrentPosition: position,
    cacheTargetPosition: position,
    cachePositionState: 2,
  }
  const covering = new Type({
    api: {
      hap: {
        Characteristic: characteristic,
        Service: {},
        HapStatusError: Error,
      },
    },
    config: {
      disableDeviceLogging: true,
      disableNoResponse: true,
    },
    rfSubdevices: {
      covering: {
        operationTime: 1500,
        operationTimeDown: 1200,
      },
    },
    lang: {},
    log: () => {},
    sendDeviceUpdate: async (_accessory, params) => {
      if (connection.fail) {
        throw new Error('device unreachable')
      }
      sent.push(params.rfChl)
    },
    deviceUpdateError: (_accessory, error) => errors.push(error),
  }, {
    context,
    services: [],
    getService: name => name ? undefined : service,
    addService: () => service,
    removeService: () => {},
  })
  return {
    connection,
    context,
    covering,
    errors,
    sent,
  }
}

async function move(covering, value, thenWait) {
  void covering.internalPositionUpdate(value)
  await setImmediate()
  await vi.advanceTimersByTimeAsync(thenWait)
}

afterEach(() => vi.useRealTimers())

for (const [name, Type] of Object.entries({ Blind, Door, Window })) {
  describe(`radio ${name.toLowerCase()} position`, () => {
    function setup(position) {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      return makeCovering(Type, position)
    }

    it('keeps opening when the new target is further than it has travelled', async () => {
      const x = setup(0)
      await move(x.covering, 100, 1000)
      await move(x.covering, 25, 0)

      assert.equal(x.context.cacheCurrentPosition, 0)
      assert.deepEqual(x.sent, [OPEN, OPEN])
      assert.deepEqual(x.errors, [])
    })

    it('uses the closing time when a close is interrupted', async () => {
      const x = setup(100)
      await move(x.covering, 0, 1200)
      await move(x.covering, 60, 0)

      assert.equal(x.context.cacheCurrentPosition, 99)
      assert.deepEqual(x.sent, [CLOSE, CLOSE])
      assert.deepEqual(x.errors, [])
    })

    it('stops the motor when it is already at the new target', async () => {
      const x = setup(0)
      await move(x.covering, 100, 15000)
      await move(x.covering, 10, 300000)

      assert.deepEqual(x.sent, [OPEN, STOP])
      assert.equal(x.context.cacheCurrentPosition, 10)
      assert.equal(x.context.cacheTargetPosition, 10)
      assert.equal(x.context.cachePositionState, 2)
      assert.deepEqual(x.errors, [])
    })

    for (const [from, to, there, back] of [
      [0, 100, OPEN, CLOSE],
      [100, 0, CLOSE, OPEN],
    ]) {
      it(`goes back to ${from} when that is set while it moves to ${to}`, async () => {
        const x = setup(from)
        await move(x.covering, to, 60000)
        await move(x.covering, from, 300000)

        assert.deepEqual(x.sent, [there, back, STOP])
        assert.equal(x.context.cacheCurrentPosition, from)
        assert.equal(x.context.cacheTargetPosition, from)
        assert.equal(x.context.cachePositionState, 2)
        assert.deepEqual(x.errors, [])

        // It is there now, so there is nothing more to send
        await move(x.covering, from, 300000)
        assert.equal(x.sent.length, 3)
      })
    }

    for (const [reason, newTarget] of [
      ['a new move', 100],
      ['a stop', 10],
    ]) {
      it(`still stops at the first target when the command for ${reason} fails`, async () => {
        const x = setup(0)
        await move(x.covering, 50, 15000)
        x.connection.fail = true
        await move(x.covering, newTarget, 0)
        x.connection.fail = false
        assert.equal(x.errors.length, 1)

        // The saved position goes with the time that the movement started
        assert.equal(x.context.cacheCurrentPosition, 0)
        assert.equal(x.context.cacheTargetPosition, 50)

        await vi.advanceTimersByTimeAsync(300000)
        assert.deepEqual(x.sent, [OPEN, STOP])
        assert.equal(x.context.cacheCurrentPosition, 50)
        assert.equal(x.context.cachePositionState, 2)
      })
    }
  })
}
