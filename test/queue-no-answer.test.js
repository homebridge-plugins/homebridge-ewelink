import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import WSClient from '../lib/connection/ws.js'
import deviceTypes from '../lib/device/index.js'
import Platform from '../lib/platform.js'
import platformLang from '../lib/utils/lang-en.js'
import { buildHandler } from './build-handlers.js'

/**
 * The command queue waits 10 seconds for an answer from the cloud, and the web socket 20.
 * So only the error of the queue was seen, and that did not say that the command may have
 * arrived. A garage door, gate or lock was then shown as closed while it may have opened.
 */

const OPEN = 0
const CLOSED = 1
const SECOND = 1000

// The queue is shared by all tests and remembers when it last sent something, so the clock
// never goes back between them
let clock = Date.now()
let cleanups
let platform
let requests
let answer

function noAnswer() {
  return new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error('WebSocket request was rejected by timeout')), 20 * SECOND)
  })
}

beforeEach(async () => {
  vi.useFakeTimers({ now: clock })
  cleanups = []
  requests = []
  answer = async () => ({ error: 0 })

  // The real queue and the real web socket client, with only the connection replaced
  const client = Object.create(WSClient.prototype)
  Object.assign(client, {
    lang: platformLang,
    log: () => {},
    wsIsConnected: true,
    wsClient: {
      sendRequest: (message) => {
        requests.push(message.params)
        return answer()
      },
    },
  })
  platform = Object.create(Platform.prototype)
  Object.assign(platform, { lang: platformLang, wsClient: client })
})

afterEach(async () => {
  // Leave nothing in the queue for the next test
  await vi.advanceTimersByTimeAsync(60 * SECOND)
  clock = Date.now()
  cleanups.forEach(cleanup => cleanup())
  vi.useRealTimers()
})

function send(params, reachableWAN = true) {
  return platform.sendDeviceUpdate({
    context: { eweDeviceId: 'door1', eweUIID: 1, reachableWAN },
    logDebug: () => {},
  }, params, true)
}

/** What became of a command: 'done', or its error. */
function outcome(command) {
  const result = { value: undefined }
  command.then(() => (result.value = 'done'), err => (result.value = err))
  return result
}

const DOORS = [
  ['deviceGarageOne', 'GarageDoorOpener', 1],
  ['deviceGarageTwo', 'Garage 1', 4],
  ['deviceGarageTwo', 'Garage 2', 4],
  ['deviceGarageFour', 'Garage C', 4],
  ['deviceGateOne', 'GarageDoorOpener', 1],
  ['deviceLockOne', 'LockMechanism', 1],
]

/** A closed door, gate or lock that is open for a minute after a command. */
function build(name, serviceName, eweUIID) {
  const built = buildHandler(`sim.${name}`, deviceTypes.sim[name], {
    deviceConf: {
      '10001abcde': { operationTime: 600 },
    },
    isSensorOpen: () => false,
    sendDeviceUpdate: (...args) => platform.sendDeviceUpdate(...args),
  }, {
    eweUIID,
    reachableWAN: true,
    cacheOneCurrentDoorState: CLOSED,
    cacheTwoCurrentDoorState: CLOSED,
  })
  expect(built.error).toBeUndefined()
  cleanups.push(built.cleanup)
  const service = built.accessory.getService(serviceName)
  const [current, target] = name === 'deviceLockOne'
    ? ['LockCurrentState', 'LockTargetState']
    : ['CurrentDoorState', 'TargetDoorState']
  service.updateCharacteristic(current, CLOSED)
  service.updateCharacteristic(target, CLOSED)
  return {
    accessory: built.accessory,
    open: () => service.getCharacteristic(target).setHandler(OPEN),
    state: () => [
      service.getCharacteristic(current).value,
      service.getCharacteristic(target).value,
    ],
  }
}

describe.each(DOORS)('%s, %s', (...door) => {
  it('is shown as open when the cloud gives no answer to an open command', async () => {
    const { open, state } = build(...door)
    answer = noAnswer
    open()
    await vi.advanceTimersByTimeAsync(13 * SECOND)

    expect(state()).toEqual([OPEN, OPEN])
    expect(requests).toHaveLength(1)
  })

  it('stays closed when the command could not be sent', async () => {
    const { accessory, open, state } = build(...door)
    accessory.context.reachableWAN = false
    open()
    await vi.advanceTimersByTimeAsync(13 * SECOND)

    expect(state()).toEqual([CLOSED, CLOSED])
    expect(requests).toHaveLength(0)
  })
})

describe('a command through the queue', () => {
  it('may have arrived when no answer came in time', async () => {
    answer = noAnswer
    const result = outcome(send({ switch: 'on' }))
    await vi.advanceTimersByTimeAsync(9 * SECOND)
    expect(result.value).toBeUndefined()

    await vi.advanceTimersByTimeAsync(2 * SECOND)
    expect(result.value).toMatchObject({ name: 'TimeoutError', mayHaveArrived: true })
  })

  it('did not arrive when the cloud refused it', async () => {
    answer = async () => ({ error: 503 })
    const result = outcome(send({ switch: 'on' }))
    await vi.advanceTimersByTimeAsync(SECOND)

    expect(result.value).toMatchObject({ mayHaveArrived: false })
  })

  it('did not arrive when it was still waiting and is never sent', async () => {
    answer = noAnswer
    const results = [1, 2, 3].map(id => outcome(send({ id })))
    await vi.advanceTimersByTimeAsync(0)
    const sent = requests.length
    expect(sent).toBeLessThan(3)

    // A shutdown clears the queue
    platform.wsClient.stop = () => {}
    platform.log = Object.assign(() => {}, {
      debug: () => {},
    })
    platform.pluginShutdown()
    await vi.advanceTimersByTimeAsync(15 * SECOND)

    expect(requests).toHaveLength(sent)
    results.slice(sent).forEach((result) => {
      expect(result.value).toBeInstanceOf(Error)
      expect(result.value.mayHaveArrived).toBeUndefined()
    })
  })

  it('is not given up while it waits for its turn for longer than that', async () => {
    const results = Array.from({ length: 60 }, (_, id) => outcome(send({ id })))
    await vi.advanceTimersByTimeAsync(12 * SECOND)
    expect(results.at(-1).value).toBeUndefined()
    expect(requests.length).toBeLessThan(60)

    await vi.advanceTimersByTimeAsync(8 * SECOND)
    expect(results.map(result => result.value)).toEqual(Array.from({ length: 60 }).fill('done'))
  })
})
