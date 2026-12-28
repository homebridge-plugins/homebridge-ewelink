import axios from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import HttpClient from '../lib/connection/http.js'
import WSClient from '../lib/connection/ws.js'
import platformLang from '../lib/utils/lang-en.js'

/**
 * A request that fails at startup is final: the plugin shuts itself down. So a
 * fault that passes on its own - the router restarting, eWeLink's server having
 * a bad minute - has to be waited out, while wrong credentials still stop at once.
 */

const defaultAdapter = axios.defaults.adapter

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  axios.defaults.adapter = defaultAdapter
})

function makeLog() {
  return Object.assign(() => {}, {
    debug: () => {},
    debugWarn: () => {},
    warn: vi.fn(),
  })
}

function networkFault(code) {
  return Object.assign(new Error(`failed ${code}`), { code })
}

function serverFault(status) {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    code: status >= 500
      ? 'ERR_BAD_RESPONSE'
      : 'ERR_BAD_REQUEST',
    response: { status },
  })
}

/** A client whose requests fail once with the given error, if any, then succeed. */
function makeClient(err, data) {
  const log = makeLog()
  const client = new HttpClient({
    config: {
      countryCode: '+44',
      httpHost: 'eu-apia.coolkit.cc',
      ignoredHomes: '',
      mode: 'auto',
      password: 'password',
      username: 'user@example.com',
    },
    deviceConf: {},
    ignoredDevices: [],
    lang: platformLang,
    log,
    obstructSwitches: {},
  })
  client.homeList = ['home1']
  let requests = 0
  const adapter = async (config) => {
    requests += 1
    if (err && requests === 1) {
      throw err
    }
    return {
      config,
      data,
      headers: {},
      status: 200,
      statusText: 'OK',
    }
  }
  axios.defaults.adapter = adapter
  client.axiosClient.defaults.adapter = adapter
  return {
    client,
    log,
    sent: () => requests,
  }
}

const CALLS = [
  [
    'login',
    {
      error: 0,
      data: {
        at: 'token',
        user: { apikey: 'key' },
      },
    },
  ],
  [
    'getHomes',
    {
      error: 0,
      data: { familyList: [] },
    },
  ],
  [
    'getDevices',
    {
      error: 0,
      data: { thingList: [] },
    },
  ],
]

const FAULTS = [
  [
    'ECONNABORTED',
    networkFault('ECONNABORTED'),
  ],
  [
    'ETIMEDOUT',
    networkFault('ETIMEDOUT'),
  ],
  [
    'ECONNRESET',
    networkFault('ECONNRESET'),
  ],
  [
    'ECONNREFUSED',
    networkFault('ECONNREFUSED'),
  ],
  [
    'ENETUNREACH',
    networkFault('ENETUNREACH'),
  ],
  [
    'EHOSTUNREACH',
    networkFault('EHOSTUNREACH'),
  ],
  [
    'HTTP 503',
    serverFault(503),
  ],
]

describe.each(CALLS)('%s()', (method, reply) => {
  it.each(FAULTS)('tries again after 30 seconds on %s', async (reason, err) => {
    const { client, log, sent } = makeClient(err, reply)
    const result = client[method]()

    await vi.advanceTimersByTimeAsync(29000)
    expect(sent()).toBe(1)
    await vi.advanceTimersByTimeAsync(1000)

    await result
    expect(sent()).toBe(2)
    expect(log.warn).toHaveBeenCalledWith(expect.any(String), platformLang.httpRetry, reason)
  })

  it('gives up at once when the request itself is refused', async () => {
    const { client, sent } = makeClient(serverFault(403), reply)

    await expect(client[method]()).rejects.toThrow('403')
    expect(sent()).toBe(1)
  })
})

describe('a server error inside an ordinary reply', () => {
  it.each(CALLS)('is waited out by %s()', async (method, reply) => {
    const { client, sent } = makeClient(null, reply)
    const { adapter } = client.axiosClient.defaults
    let failed = false
    const failOnce = async (config) => {
      const res = await adapter(config)
      if (failed) {
        return res
      }
      failed = true
      return {
        ...res,
        data: { error: 500, msg: 'internal error' },
      }
    }
    axios.defaults.adapter = failOnce
    client.axiosClient.defaults.adapter = failOnce
    const result = client[method]()
    result.catch(() => {})

    await vi.advanceTimersByTimeAsync(30000)
    await result
    expect(sent()).toBe(2)
  })

  it.each(CALLS.slice(1))('is not confused with a refusal by %s()', async (method) => {
    const { client, sent } = makeClient(null, { error: 403, msg: 'no permission' })

    await expect(client[method]()).rejects.toThrow('no permission')
    expect(sent()).toBe(1)
  })
})

describe('getDevices() as a background refresh', () => {
  it('is not tried again and gives no warning when it fails', async () => {
    const { client, log, sent } = makeClient(networkFault('ECONNRESET'), CALLS[2][1])

    await expect(client.getDevices(true)).rejects.toThrow('ECONNRESET')
    expect(sent()).toBe(1)
    expect(vi.getTimerCount()).toBe(0)
    expect(log.warn).not.toHaveBeenCalled()
  })

  it('does not log in again, as that would drop the web socket', async () => {
    const { client } = makeClient(null, { error: 401, msg: 'token is expired' })
    client.aToken = 'old-token'
    client.login = vi.fn()

    await expect(client.getDevices(true)).rejects.toThrow('401')
    expect(client.login).not.toHaveBeenCalled()
  })
})

describe('login() when Homebridge shuts down during the wait', () => {
  it('does not send another request', async () => {
    const { client, sent } = makeClient(networkFault('ECONNRESET'), CALLS[0][1])
    const result = expect(client.login()).rejects.toThrow('ECONNRESET')
    await vi.advanceTimersByTimeAsync(1000)
    client.stop()

    await vi.advanceTimersByTimeAsync(60000)
    await result
    expect(sent()).toBe(1)
  })
})

describe('login() with wrong credentials', () => {
  it('stops without waiting to try again', async () => {
    const reply = { error: 10003, msg: 'user does not exists', data: {} }
    const { client, sent } = makeClient(null, reply)

    await expect(client.login()).rejects.toThrow('10003')
    expect(sent()).toBe(1)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('the web socket host lookup', () => {
  it.each(FAULTS.slice(2))('uses the fallback host straight away on %s', async (reason, err) => {
    axios.defaults.adapter = async () => {
      throw err
    }
    const client = new WSClient(
      {
        config: {},
        lang: platformLang,
        log: makeLog(),
      },
      { httpHost: 'eu-apia.coolkit.cc' },
    )

    await expect(client.getHost()).resolves.toBe('eu-pconnect3.coolkit.cc')
  })
})
