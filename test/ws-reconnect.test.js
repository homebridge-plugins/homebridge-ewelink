import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import Platform from '../lib/platform.js'
import platformLang from '../lib/utils/lang-en.js'

/**
 * What happens when the web socket drops, or the cloud refuses the login on it.
 *
 * The cloud can answer with error 406, meaning the token is no longer good. The
 * web socket used to send that same token again until it gave up. A new token
 * takes a new login, which may log out another Homebridge on the same account,
 * so the waits matter as much as the login does.
 */

// The connections made so far, and what the cloud answers to a login on them
const connections = []
let answerLogin
let answersPings

vi.mock('websocket-as-promised', () => ({
  default: class {
    constructor() {
      this.listeners = {}
      this.sent = []
      this.closed = 0
      ;[
        'onOpen',
        'onUnpackedMessage',
        'onClose',
        'onError',
      ].forEach((event) => {
        this[event] = {
          addListener: (f) => { this.listeners[event] = f },
        }
      })
      connections.push(this)
    }

    async open() {
      if (this.openError) {
        throw this.openError
      }
      this.listeners.onOpen()
    }

    async close() {
      this.closed += 1
    }

    async sendRequest(payload) {
      this.sent.push(payload)
      return answerLogin(payload)
    }

    send(message) {
      this.sent.push(message)
      if (message === 'ping' && answersPings) {
        this.listeners.onUnpackedMessage('pong')
      }
    }

    removeAllListeners() {
      this.listeners = {}
    }
  },
}))
vi.mock('axios', () => ({
  default: async () => ({
    data: { domain: 'eu-pconnect.test' },
  }),
}))

const { default: WSClient } = await import('../lib/connection/ws.js')

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE

function accepted() {
  return {
    error: 0,
    config: { hb: 1, hbInterval: 90 },
  }
}
const refused = () => ({ error: 406 })

let client
let httpClient
let warnings

beforeEach(() => {
  vi.useFakeTimers()
  connections.length = 0
  answerLogin = accepted
  answersPings = true
  warnings = []
  let logins = 0
  httpClient = {
    httpHost: 'eu-apia.test',
    aToken: 'token0',
    apiKey: 'key0',
    renewToken: vi.fn(async () => {
      logins += 1
      httpClient.aToken = `token${logins}`
      httpClient.apiKey = `key${logins}`
    }),
  }
  const log = Object.assign(() => {}, {
    debug: () => {},
    debugWarn: () => {},
    warn: (...args) => warnings.push(args),
  })
  client = new WSClient({ config: {}, lang: platformLang, log }, httpClient)
})

afterEach(() => {
  client.stop()
  vi.useRealTimers()
})

/** The gaps between the connections made over a stretch of time. */
async function gapsDuring(duration) {
  const times = []
  let seen = connections.length
  for (let elapsed = SECOND; elapsed <= duration; elapsed += SECOND) {
    await vi.advanceTimersByTimeAsync(SECOND)
    if (connections.length > seen) {
      seen = connections.length
      times.push(elapsed / SECOND)
    }
  }
  return times.map((time, index) => time - (times[index - 1] ?? 0))
}

describe('a web socket login refused with error 406', () => {
  it('is tried again with a new token and api key', async () => {
    answerLogin = payload => (payload.at === 'token0'
      ? refused()
      : accepted())
    await client.login()
    await vi.advanceTimersByTimeAsync(5 * SECOND)

    expect(httpClient.renewToken).toHaveBeenCalledTimes(1)
    expect(httpClient.renewToken).toHaveBeenCalledWith('token0')
    expect(connections).toHaveLength(2)
    expect(connections[1].sent[0]).toMatchObject({ at: 'token1', apikey: 'key1' })
    expect(client.wsIsConnected).toBe(true)
  })

  it('waits longer each time, up to an hour, and does not give up', async () => {
    answerLogin = refused
    await client.login()

    expect(await gapsDuring(4 * HOUR)).toEqual(
      [
        5,
        10,
        20,
        40,
        80,
        160,
        320,
        640,
        1280,
        2560,
        3600,
        3600,
      ],
    )
  })

  it('keeps the longer wait when a new token only works for a moment', async () => {
    // Another Homebridge on the account logs in and pushes this one out again
    answerLogin = payload => (payload.at === 'token0'
      ? refused()
      : accepted())
    await client.login()
    await vi.advanceTimersByTimeAsync(5 * SECOND)
    expect(client.wsIsConnected).toBe(true)

    await vi.advanceTimersByTimeAsync(MINUTE)
    connections.at(-1).listeners.onClose({ code: 1000 })
    expect(await gapsDuring(MINUTE)).toEqual([10])
  })

  it('goes back to a short wait once the connection has lasted', async () => {
    answerLogin = payload => (payload.at === 'token0'
      ? refused()
      : accepted())
    await client.login()
    await vi.advanceTimersByTimeAsync(5 * SECOND)

    await vi.advanceTimersByTimeAsync(10 * MINUTE)
    connections.at(-1).listeners.onClose({ code: 1000 })
    expect(await gapsDuring(MINUTE)).toEqual([5])
  })

  it('waits an hour when eWeLink refuses the new login, as for a changed password', async () => {
    answerLogin = refused
    httpClient.renewToken = vi.fn(async () => {
      throw new Error('password error! [10001]')
    })
    await client.login()
    await vi.advanceTimersByTimeAsync(5 * SECOND)
    expect(httpClient.renewToken).toHaveBeenCalledTimes(1)
    expect(warnings.at(-1)).toContain('password error! [10001]')

    await vi.advanceTimersByTimeAsync(HOUR - SECOND)
    expect(httpClient.renewToken).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(SECOND)
    expect(httpClient.renewToken).toHaveBeenCalledTimes(2)
    expect(connections).toHaveLength(1)
  })
})

describe('a web socket login that fails another way', () => {
  it.each([
    [
      'another error',
      async () => ({ error: 500 }),
    ],
    [
      'no answer',
      async () => {
        throw new Error('WebSocket request was rejected by timeout')
      },
    ],
  ])('closes the socket and tries again with the same token after %s', async (reason, answer) => {
    answerLogin = answer
    await client.login()
    await vi.advanceTimersByTimeAsync(0)
    expect(connections[0].closed).toBe(1)

    expect(await gapsDuring(20 * MINUTE)).toEqual([5, 10, 20, 40, 80, 160, 300, 300])
    expect(httpClient.renewToken).not.toHaveBeenCalled()
  })
})

describe('a dropped web socket', () => {
  it('reconnects once when the failure is reported as both an error and a close', async () => {
    await client.login()
    const { onClose, onError } = connections[0].listeners
    onError(new Error('read ECONNRESET'))
    onClose({ code: 1006 })
    expect(client.wsIsConnected).toBe(false)

    expect(await gapsDuring(MINUTE)).toEqual([5])
  })

  it('leaves a waiting reconnect to run when the hourly refresh comes round', async () => {
    answerLogin = refused
    await client.login()
    await vi.advanceTimersByTimeAsync(SECOND)

    await client.login()
    expect(connections).toHaveLength(1)
  })
})

describe('a web socket that goes quiet', () => {
  // The cloud asks for a ping every 90 seconds, and the plugin adds 7 to that
  const PING = 97 * SECOND

  it('is reopened, like a closed one, after two pings go unanswered', async () => {
    answersPings = false
    await client.login()
    await vi.advanceTimersByTimeAsync(2 * PING)
    expect(connections[0].sent.filter(message => message === 'ping')).toHaveLength(2)
    expect(connections[0].closed).toBe(0)

    await vi.advanceTimersByTimeAsync(PING)
    expect(connections[0].closed).toBe(1)
    expect(client.wsIsConnected).toBe(false)

    await vi.advanceTimersByTimeAsync(5 * SECOND)
    expect(connections).toHaveLength(2)
    expect(client.wsIsConnected).toBe(true)
  })

  it.each([
    ['a pong', 'pong'],
    [
      'a device update',
      {
        action: 'update',
        deviceid: 'abc',
        params: { switch: 'on' },
      },
    ],
  ])('is left open while it still sends %s', async (name, message) => {
    answersPings = false
    await client.login()
    for (let i = 0; i < 10; i += 1) {
      await vi.advanceTimersByTimeAsync(2 * PING)
      connections[0].listeners.onUnpackedMessage(message)
    }

    expect(connections).toHaveLength(1)
    expect(connections[0].closed).toBe(0)
  })
})

describe('a login after the first one', () => {
  it('is reported, so the online status of devices can be read again', async () => {
    const onRelogin = vi.fn()
    client.receiveRelogin(onRelogin)
    await client.login()
    await vi.advanceTimersByTimeAsync(0)
    expect(client.wsIsConnected).toBe(true)
    expect(onRelogin).not.toHaveBeenCalled()

    answerLogin = refused
    connections[0].listeners.onClose({ code: 1006 })
    await vi.advanceTimersByTimeAsync(5 * SECOND)
    expect(connections).toHaveLength(2)
    expect(onRelogin).not.toHaveBeenCalled()

    answerLogin = accepted
    await vi.advanceTimersByTimeAsync(10 * SECOND)
    expect(connections).toHaveLength(3)
    expect(onRelogin).toHaveBeenCalledTimes(1)
  })
})

describe('a connection that is gone for a while', () => {
  let onLoss

  beforeEach(async () => {
    onLoss = vi.fn()
    client.receiveLoss(onLoss)
    await client.login()
    await vi.advanceTimersByTimeAsync(0)
  })

  it('is reported once', async () => {
    answerLogin = async () => ({ error: 500 })
    connections[0].listeners.onClose({ code: 1006 })
    await vi.advanceTimersByTimeAsync(2 * MINUTE)
    expect(onLoss).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(2 * MINUTE)
    expect(onLoss).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(HOUR)
    expect(onLoss).toHaveBeenCalledTimes(1)
  })

  it('is reported again after it was back', async () => {
    for (let i = 1; i <= 2; i += 1) {
      answerLogin = async () => ({ error: 500 })
      connections.at(-1).listeners.onClose({ code: 1006 })
      await vi.advanceTimersByTimeAsync(4 * MINUTE)
      expect(onLoss).toHaveBeenCalledTimes(i)

      answerLogin = accepted
      await vi.advanceTimersByTimeAsync(5 * MINUTE)
      expect(client.wsIsConnected).toBe(true)
    }
  })

  it('is not reported for short drops', async () => {
    for (let i = 0; i < 4; i += 1) {
      connections.at(-1).listeners.onClose({ code: 1006 })
      await vi.advanceTimersByTimeAsync(MINUTE)
      expect(client.wsIsConnected).toBe(true)
    }
    await vi.advanceTimersByTimeAsync(HOUR)
    expect(onLoss).not.toHaveBeenCalled()
  })

  it('is not reported after a shutdown', async () => {
    answerLogin = async () => ({ error: 500 })
    connections[0].listeners.onClose({ code: 1006 })
    await client.stop()
    await vi.advanceTimersByTimeAsync(HOUR)
    expect(onLoss).not.toHaveBeenCalled()
  })
})

describe('a command that fails', () => {
  it.each([
    [
      'may have arrived when no answer came',
      true,
      async () => {
        throw new Error('WebSocket request was rejected by timeout')
      },
    ],
    [
      'may have arrived when the cloud got no answer from the device',
      true,
      async () => ({ error: 504 }),
    ],
    [
      'did not arrive when the cloud refused it',
      false,
      async () => ({ error: 503 }),
    ],
  ])('%s', async (name, mayHaveArrived, answer) => {
    await client.login()
    await vi.advanceTimersByTimeAsync(0)
    answerLogin = answer

    await expect(client.sendUpdate({
      params: { switch: 'on' },
    })).rejects.toMatchObject({
      mayHaveArrived,
    })
  })
})

describe('stopping the web socket client', () => {
  it('cancels a reconnect that is waiting', async () => {
    answerLogin = refused
    await client.login()
    await client.stop()

    await vi.advanceTimersByTimeAsync(2 * HOUR)
    expect(connections).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not reconnect when a new token arrives after the shutdown', async () => {
    let finishLogin
    answerLogin = refused
    httpClient.renewToken = () => new Promise((resolve) => {
      finishLogin = resolve
    })
    await client.login()
    await vi.advanceTimersByTimeAsync(5 * SECOND)
    await client.stop()
    finishLogin()

    await vi.advanceTimersByTimeAsync(2 * HOUR)
    expect(connections).toHaveLength(1)
  })

  it('is part of the plugin shutdown, for both clients', () => {
    const platform = new Platform()
    platform.httpClient = {
      stop: vi.fn(),
    }
    platform.wsClient = {
      stop: vi.fn(),
    }
    platform.pluginShutdown()

    expect(platform.httpClient.stop).toHaveBeenCalled()
    expect(platform.wsClient.stop).toHaveBeenCalled()
  })
})
