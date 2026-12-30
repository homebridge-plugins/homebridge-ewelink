import { randomBytes } from 'node:crypto'
import events from 'node:events'

import axios from 'axios'
import wsp from 'websocket-as-promised'
import ws from 'ws'

import platformConsts from '../utils/constants.js'
import { hasProperty, parseError, sleep } from '../utils/functions.js'

const emitter = new events()

// The wait before reconnecting starts here and doubles each time, up to the cap
const FIRST_RECONNECT_MS = 5000
const MAX_RECONNECT_MS = 300000

// eWeLink can allow one login per account and app, so a new login may log out
// another Homebridge, which then logs in again and logs this one out. A login
// the cloud refuses is therefore allowed to wait much longer between attempts.
const MAX_LOGIN_RETRY_MS = 3600000

// How long a connection has to last before the wait goes back to the start
const STABLE_CONNECTION_MS = 600000

// How many pings in a row can go unanswered before the connection counts as dead
const MAX_MISSED_PINGS = 2

// How long the connection can be gone before the state of devices counts as unknown.
// Most drops are over well within this, as are the hourly refreshes.
const LONG_LOSS_MS = 180000

export default class {
  constructor(platform, httpClient) {
    // Set up variables from the platform
    this.appId = platform.config.appId || platformConsts.appId
    this.appSecret = platform.config.appSecret || platformConsts.appSecret
    this.lang = platform.lang
    this.log = platform.log

    // The HTTP client holds the host, token and api key. They are always read from
    // there, so both clients use the same ones after a new login.
    this.httpClient = httpClient

    // Flag used to determine ws connection status
    this.wsIsConnected = false

    // Reconnects since the connection was last stable
    this.reconnectAttempts = 0
  }

  async getHost(attempt = 0) {
    // Used to get the web socket host
    try {
      // Send the HTTP request to get the web socket host
      const res = await axios({
        method: 'post',
        url: `https://${this.httpClient.httpHost.replace('-api', '-disp')}/dispatch/app`,
        headers: {
          'Authorization': `Bearer ${this.httpClient.aToken}`,
          'Content-Type': 'application/json',
        },
        data: {
          appid: this.appId,
          nonce: randomBytes(4).toString('hex'),
          ts: Math.floor(Date.now() / 1000),
          version: 8,
        },
        timeout: 6000,
      })

      // Parse the response
      const body = res.data

      // Check for any reason a host wasn't received
      if (!body.domain) {
        throw new Error(this.lang.noWSHost)
      }

      // Log the received host if appropriate
      this.log.debug('%s [%s].', this.lang.wsHostRec, body.domain)

      // Return the received web socket host
      return body.domain
    } catch (err) {
      // Check to see if it's a eWeLink server problem, and we can retry
      if (err.code && platformConsts.wsHostRetryCodes.includes(err.code) && attempt < 3) {
        this.log.warn('%s [getHost() - %s].', this.lang.httpRetry, err.code)
        await sleep(30000)

        // Homebridge may have shut down during the wait
        if (!this.stopped) {
          return this.getHost(attempt + 1)
        }
      }

      // Fall back to static pconnect hosts
      const region = this.httpClient.httpHost.split('-')[0]
      const suffix = region === 'cn'
        ? 'coolkit.cn'
        : 'coolkit.cc'
      const fallback = `${region}-pconnect3.${suffix}`
      this.log.warn('%s [%s].', this.lang.errGetHost, fallback)
      return fallback
    }
  }

  async login() {
    // Used to create the web socket connection and authenticate
    // A login that is under way, or waiting for its turn, does not need another
    if (this.stopped || this.loginInProgress || this.reconnectTimer) {
      return
    }
    this.loginInProgress = true

    // Device messages can be missed between the first login and any later one
    const isRelogin = this.loginStarted
    this.loginStarted = true
    try {
      // Close any existing web socket connection
      await this.closeConnection()

      // Get a new token if the web socket refused the one we have
      if (this.rejectedToken && !(await this.renewToken())) {
        return
      }

      // Refresh the web socket host
      const wsHost = await this.getHost()

      // Homebridge may have shut down in the meantime
      if (this.stopped) {
        return
      }

      // Create the web socket client
      const client = new wsp(`wss://${wsHost}:8080/api/ws`, {
        createWebSocket: (url) => {
          this.wsSocket = new ws(url)

          // The library stops listening to a socket it has given up on, and an
          // error nobody listens for would crash Homebridge
          this.wsSocket.on('error', () => {})
          return this.wsSocket
        },
        extractMessageData: event => event,
        attachRequestId: (data, requestId) => ({ sequence: requestId, ...data }),
        extractRequestId: data => data && data.sequence,
        packMessage: data => JSON.stringify(data),
        unpackMessage: (data) => {
          data = data.toString()
          return data === 'pong'
            ? data
            : JSON.parse(data)
        },
        timeout: 20000,
      })
      this.wsClient = client

      // Add a listener to authenticate when a web socket connection is opened
      client.onOpen.addListener(async () => {
        const token = this.httpClient.aToken
        const sequence = Math.floor(new Date()).toString()

        // Generate the login payload for the web socket
        const payload = {
          action: 'userOnline',
          apikey: this.httpClient.apiKey,
          appid: this.appId,
          at: token,
          nonce: randomBytes(4).toString('hex'),
          sequence,
          ts: Math.floor(new Date() / 1000),
          userAgent: 'app',
          version: 8,
        }

        // Log the web socket login if appropriate
        this.log.debug('%s.', this.lang.wsLogin)

        // Attempt to authenticate the web socket connection
        try {
          // Send the request
          const res = await client.sendRequest(payload, {
            requestId: sequence,
          })

          // Ignore the answer if this connection has been closed since
          if (client !== this.wsClient) {
            return
          }

          // Parse the response
          if (res.config && res.config.hb && res.config.hbInterval) {
            // Update the flags
            this.wsIsConnected = true
            clearTimeout(this.lossTimer)
            this.lossTimer = null

            // Create a new ping interval
            this.missedPings = 0
            this.hbInterval = setInterval(() => {
              // A dead connection is not always reported as closed, it just goes quiet
              if (this.missedPings >= MAX_MISSED_PINGS) {
                this.log.debugWarn('%s.', this.lang.wsNoPong)
                this.reconnect()
                return
              }
              this.missedPings += 1
              try {
                // Send the ping
                client.send('ping')
              } catch (err) {
                // Catch errors sending ping and show in debug mode
                this.log.debugWarn('%s %s.', this.lang.wsPingError, parseError(err))
              }
            }, (res.config.hbInterval + 7) * 1000)

            // Go back to short waits once the connection has proved to last
            this.stableTimer = setTimeout(() => {
              this.reconnectAttempts = 0
            }, STABLE_CONNECTION_MS)

            // Login was successful and log if appropriate
            this.log.debug('%s.', this.lang.wsLoginSuccess)
            if (isRelogin) {
              emitter.emit('relogin')
            }
          } else if (res.error === 406) {
            // Token invalidated (e.g. concurrent session), so get a new one next time
            this.log.warn(this.lang.wsLogin406)
            this.rejectedToken = token
            this.reconnect(MAX_LOGIN_RETRY_MS)
          } else {
            // There was a problem with the authentication response
            const str = JSON.stringify(res, null, 2)
            throw new Error(`${this.lang.wsLoginErr}\n${str}`)
          }
        } catch (err) {
          // Ignore the error if this connection has been closed since
          if (client !== this.wsClient) {
            return
          }

          // Catch any errors authenticating the WS connection
          this.log.warn('%s %s.', this.lang.wsLoginError, parseError(err))
          this.reconnect()
        }
      })

      // Add a listener for when we receive a WS message
      client.onUnpackedMessage.addListener((msg) => {
        // Any message shows that the connection is alive
        this.missedPings = 0

        // Don't continue if it's a simple pong
        if (msg === 'pong') {
          return
        }

        // Set a device online flag now which we can change later
        let onlineStatus = true

        // A reply to a request (such as a status query) carries an error code,
        // which an update the device pushes does not
        let isReply = false

        // Set up a params object if one didn't already come within the message
        if (!msg.params) {
          msg.params = {}
        }

        // We received a device on/offline or error notification
        if (msg.deviceid && hasProperty(msg, 'error')) {
          msg.action = 'update'
          // Set the online status of the device
          onlineStatus = msg.error === 0
          isReply = true
        }

        // Normally the WS messages comes with an action
        if (msg.action) {
          // Check which action the WS message includes
          switch (msg.action) {
            case 'update':
            case 'sysmsg': {
              if (msg.action === 'sysmsg' && hasProperty(msg.params, 'online')) {
                // Update the online/offline status provided in the message
                onlineStatus = msg.params.online
              }

              // Skip updates that only contain subDevRssi (stale Zigbee data)
              const paramKeys = Object.keys(msg.params).filter(k => k !== 'online')
              if (paramKeys.length === 1 && paramKeys[0] === 'subDevRssi') {
                break
              }

              // A press of a button comes alone. With other params next to it, or in a
              // reply, it is only the last press again
              const isPress = !isReply
                && paramKeys.length === 1
                && ['key', 'localKeyPass'].includes(paramKeys[0])

              // Loop through the device parameters received
              Object.keys(msg.params).forEach((param) => {
                // Remove any params that the plugin doesn't need
                // Check the raw name first as some params contain digits (e.g. co2),
                // then the digit-stripped name for numbered params (e.g. channel0)
                if (
                  !platformConsts.paramsToKeep.includes(param)
                  && !platformConsts.paramsToKeep.includes(param.replace(/\d/g, ''))
                ) {
                  delete msg.params[param]
                }
              })

              if (Object.keys(msg.params).length > 0) {
                // Add more params to report back to the plugin
                msg.params.online = onlineStatus
                msg.params.updateSource = 'WS'

                // A reply comes from the cloud's stored copy of the device, which
                // can be stale, rather than from the device itself (#810)
                if (isReply) {
                  msg.params.storedState = true
                }
                if (isPress) {
                  msg.params.isPress = true
                }

                // Generate the object to return to the plugin
                const returnTemplate = {
                  deviceid: msg.deviceid,
                  params: msg.params,
                }

                // Report the new device params object back to the plugin to deal with
                emitter.emit('update', returnTemplate)
              }
              break
            }
            case 'reportSubDevice':
            case 'subDevice':
              // We don't need to do anything with this action
              return
            default: {
              this.log.warn(
                '[%s] %s.\n%s',
                msg.deviceid,
                this.lang.wsUnkAct,
                JSON.stringify(msg, null, 2),
              )
            }
          }
        } else if (hasProperty(msg, 'error') && msg.error === 0) {
          // Process device params from unmatched responses (e.g. query results)
          if (msg.deviceid && msg.params) {
            msg.params.online = true
            msg.params.updateSource = 'WS'
            emitter.emit('update', { deviceid: msg.deviceid, params: msg.params })
          }
        } else {
          // WS message received has an unknown action
          this.log.warn('%s.\n%s', this.lang.wsUnkCmd, JSON.stringify(msg, null, 2))
        }
      })

      // Add a listener for when the web socket closes for any reason
      client.onClose.addListener((e) => {
        // Don't continue further with logging/reconnection if it's a wanted closure
        if (client !== this.wsClient) {
          return
        }

        this.log.debugWarn('%s [%s].', this.lang.wsReconnectError, e)
        this.reconnect()
      })

      // Add a listener for when the web socket throws an error
      client.onError.addListener((e) => {
        // A failed connection can be reported here and as closed, so only act once
        if (client !== this.wsClient) {
          return
        }

        this.log.debugWarn('%s [%s].', this.lang.wsReconnectClose, e)
        this.reconnect()
      })

      // Open the web socket connection
      await client.open()
    } catch (err) {
      const errToShow = parseError(err)

      this.log.debug('%s: %s.', this.lang.wsLoginErrRecon, errToShow)
      this.reconnect()
    } finally {
      this.loginInProgress = false
    }
  }

  async renewToken() {
    // Used to replace a token that the web socket has refused
    try {
      await this.httpClient.renewToken(this.rejectedToken)
      this.rejectedToken = null
      return true
    } catch (err) {
      // The HTTP client waits out network faults by itself, so this is a login that
      // eWeLink has refused, such as for a changed password. Trying that again soon
      // could lock the account, so go straight to the longest wait.
      this.log.warn('%s %s.', this.lang.wsLoginError, parseError(err, [err.message]))
      this.reconnect(MAX_LOGIN_RETRY_MS, MAX_LOGIN_RETRY_MS)
      return false
    }
  }

  reconnect(maxDelay = MAX_RECONNECT_MS, firstDelay = FIRST_RECONNECT_MS) {
    // Every kind of failure comes through here, so only one login is ever waiting
    this.closeConnection()
    if (this.stopped || this.reconnectTimer) {
      return
    }
    const delay = Math.min(firstDelay * 2 ** this.reconnectAttempts, maxDelay)
    this.reconnectAttempts += 1
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      this.login()
    }, delay)
  }

  async sendUpdate(json) {
    // Generate the payload to send
    const toSend = {
      ...json,

      action: 'update',
      ts: 0,
      userAgent: 'app',
    }

    // Enforce minimum 100ms between cloud messages
    const now = Date.now()
    if (this.lastSendTime && now - this.lastSendTime < 100) {
      await sleep(100 - (now - this.lastSendTime))
    }
    this.lastSendTime = Date.now()

    // Check the web socket is open
    if (this.wsClient && this.wsIsConnected) {
      let refused = false
      try {
        // Generate the sequence that will be attached to the message
        const sequence = Math.floor(new Date()).toString()

        // Send the request to eWeLink
        const res = await this.wsClient.sendRequest(toSend, {
          requestId: sequence,
        })

        // Parse the response and see if any error has been reported back
        res.error = hasProperty(res, 'error')
          ? res.error
          : -1

        // Check if and which error has been reported back
        switch (res.error) {
          case 0:
            // No error is always what is wanted
            if (res.config && res.config.hundredDaysKwhData) {
              return res.config.hundredDaysKwhData
            }
            return true
          case 504:
            throw new Error(`${this.lang.wsReqTimeout} [504]`)
          default:
            // An error has occurred
            refused = true
            throw new Error(`${this.lang.wsUnkRes} [${res.error}]`)
        }
      } catch (err) {
        // Do not retry on timeout: the original command may have already been
        // applied by the device but the cloud failed to deliver a formal ACK.
        // Retrying non-idempotent writes (e.g. inching/momentary actuators)
        // produces additional physical pulses, causing actuators to bounce.
        const error = new Error(parseError(err))
        error.mayHaveArrived = !refused
        throw error
      }
    } else {
      // The web socket isn't currently open so log this
      throw new Error(this.lang.wsResend)
    }
  }

  receiveUpdate(f) {
    emitter.addListener('update', f)
  }

  receiveRelogin(f) {
    emitter.addListener('relogin', f)
  }

  receiveLoss(f) {
    emitter.addListener('loss', f)
  }

  async requestUpdate(accessory) {
    // Don't continue if disabled for any eWeLink UIID
    if (platformConsts.devices.skipUpdateRequest.includes(accessory.context.eweUIID)) {
      return
    }

    // Log the action if appropriate
    if (accessory.control.enableDebugLogging) {
      this.log('[%s] %s.', accessory.displayName, this.lang.updReq)
    }

    // Generate the payload to send
    const json = {
      action: 'query',
      apikey: accessory.context.eweApiKey,
      deviceid: accessory.context.eweDeviceId,
      params: [],
      sequence: Math.floor(new Date()).toString(),
      ts: 0,
      userAgent: 'app',
    }

    // Check the web socket is open
    if (this.wsClient && this.wsIsConnected) {
      // Send the request
      this.wsClient.send(JSON.stringify(json))
    } else {
      // The web socket isn't currently open so log this
      throw new Error(this.lang.wsResend)
    }
  }

  async stop() {
    // This is called when Homebridge shuts down
    this.stopped = true
    clearTimeout(this.reconnectTimer)
    clearTimeout(this.lossTimer)
    await this.closeConnection()
  }

  async closeConnection() {
    // This is called when refreshing or losing the connection, or if Homebridge shuts down

    // Clear any existing timers
    clearInterval(this.hbInterval)
    clearTimeout(this.stableTimer)

    // Check the ws client is set up
    const client = this.wsClient
    if (!client) {
      return
    }

    // Forget the client first, so nothing uses it or reacts to it closing
    const socket = this.wsSocket
    this.wsClient = null
    this.wsSocket = null
    this.wsIsConnected = false

    // Report it once if there is no new connection for a while. The timer is kept
    // while the attempts to reconnect fail, as those also come through here.
    if (!this.stopped && !this.lossTimer) {
      this.lossTimer = setTimeout(() => emitter.emit('loss'), LONG_LOSS_MS)
    }

    // Remove any existing listeners
    client.removeAllListeners()

    // Close the web socket connection, whether or not the login on it worked
    try {
      await client.close()

      // Log if appropriate
      this.log.debug('%s.', this.lang.stoppedWS)
    } catch (err) {
      // A dead connection never confirms that it has closed
    }

    // Make sure the socket is gone, in case it was never opened or did not close
    socket?.terminate()
  }
}
