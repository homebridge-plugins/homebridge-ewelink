import { Buffer } from 'node:buffer'
import { createHmac, randomBytes } from 'node:crypto'

import axios from 'axios'

import platformConsts from '../utils/constants.js'
import { sleep } from '../utils/functions.js'

// Keep enough of a login to spot a typo (length, country code, leading digits)
// while hiding the rest, so a debug log can be shared publicly
export function maskUsername(username = '') {
  if (username.includes('@')) {
    const [name, domain] = username.split('@')
    return `${name.slice(0, 1)}***@${domain}`
  }
  if (username.length <= 7) {
    return '*'.repeat(Math.max(username.length - 2, 0)) + username.slice(-2)
  }
  return username.slice(0, 5) + '*'.repeat(username.length - 7) + username.slice(-2)
}

// The reason a request failed, if it is one that another attempt could get past:
// a network fault, or eWeLink's server failing. Anything else, such as wrong
// credentials, gives false so it is reported at once.
function retryReason(err) {
  if (platformConsts.httpRetryCodes.includes(err.code)) {
    return err.code
  }
  if (err.eweError >= 500 && err.eweError < 600) {
    return `error ${err.eweError}`
  }
  return err.response?.status >= 500 && `HTTP ${err.response.status}`
}

// eWeLink reports most errors inside an ordinary response, with its own error code
function replyError(body) {
  return Object.assign(new Error(JSON.stringify(body, null, 2)), { eweError: body.error })
}

export default class {
  constructor(platform) {
    // Set up variables from the platform
    this.appId = platform.config.appId || platformConsts.appId
    this.appSecret = platform.config.appSecret || platformConsts.appSecret
    this.countryCode = platform.config.countryCode
    this.homeList = []
    this.httpHost = platform.config.httpHost
    this.ignoredDevices = platform.ignoredDevices
    this.ignoredHomes = platform.config.ignoredHomes.split(',')
    this.lang = platform.lang
    this.log = platform.log
    this.mode = platform.config.mode
    this.obstructSwitches = platform.obstructSwitches
    this.password = platform.config.password
    this.sensorSwitches = Object
      .values(platform.deviceConf)
      .filter(el => el.sensorId && ['garage', 'lock'].includes(el.showAs))
      .map(el => el.sensorId)
    this.triedBase64 = false
    this.username = platform.config.username

    // Set up axios interceptor for automatic 401 token refresh
    // A stalled connection would otherwise hang requests forever with no error,
    // leaving the plugin stuck on 'fetching devices' at startup (#788).
    // A timeout surfaces as ECONNABORTED/ETIMEDOUT, which the retry logic handles.
    this.axiosClient = axios.create({ timeout: 30000 })
    this.axiosClient.interceptors.response.use(
      async (res) => {
        // eWeLink normally reports an expired token inside an ordinary response,
        // as error 401 or 402, rather than as an http 401
        if ([401, 402].includes(res.data?.error) && !res.config._retried) {
          try {
            return await this.retryWithNewToken(res.config)
          } catch (loginErr) {
            return res
          }
        }
        return res
      },
      async (err) => {
        if (err.response?.status === 401 && !err.config._retried) {
          try {
            return await this.retryWithNewToken(err.config)
          } catch (loginErr) {
            throw err
          }
        }
        throw err
      },
    )
  }

  async retryWithNewToken(config) {
    // Log in again for a fresh token, then send the request once more
    config._retried = true
    await this.renewToken(config.headers.Authorization.replace('Bearer ', ''))
    config.headers.Authorization = `Bearer ${this.aToken}`
    return this.axiosClient(config)
  }

  async renewToken(rejectedToken) {
    // The web socket uses this same token. A login makes the previous token
    // useless, so if both clients are refused at once they share one login, and
    // a token that has already been replaced is not replaced again.
    if (rejectedToken !== this.aToken) {
      return
    }
    if (!this.pendingRenewal) {
      this.pendingRenewal = this.login().finally(() => {
        this.pendingRenewal = null
      })
    }
    const authData = await this.pendingRenewal
    this.aToken = authData.aToken
  }

  stop() {
    // This is called when Homebridge shuts down
    this.stopped = true
  }

  async waitToRetry(err) {
    await sleep(30000)

    // Homebridge may have shut down during the wait
    if (this.stopped) {
      throw err
    }
  }

  async login() {
    try {
      // Used to log the user in and obtain the user api key and token
      const data = {
        countryCode: this.countryCode,
        password: this.password,
      }

      // See if the user has provided an email or phone as username
      if (this.username.includes('@')) {
        data.email = this.username
      } else {
        data.phoneNumber = this.username
      }

      // Say which server is used and what the login is sent as, without the details themselves (#818)
      this.log.debug(
        '%s to [%s] with %s [%s] and country code [%s].',
        this.lang.sendLogin,
        this.httpHost,
        data.email ? 'email' : 'phone number',
        maskUsername(this.username),
        this.countryCode,
      )

      // Set up the request signature
      const dataToSign = createHmac('sha256', this.appSecret)
        .update(JSON.stringify(data))
        .digest('base64')

      // Send the request
      const res = await axios.post(`https://${this.httpHost}/v2/user/login`, data, {
        headers: {
          'Authorization': `Sign ${dataToSign}`,
          'Content-Type': 'application/json',
          'X-CK-Appid': this.appId,
          'X-CK-Nonce': randomBytes(4).toString('hex'),
        },
        timeout: 30000,
      })

      // Parse the response
      const body = res.data
      if (body.error === 10004 && body?.data?.region) {
        // In this case the user has been given a different region so retry login
        const givenRegion = body.data.region

        // Check the new received region is valid
        switch (givenRegion) {
          case 'eu':
          case 'us':
          case 'as':
            this.httpHost = `${givenRegion}-apia.coolkit.cc`
            break
          case 'cn':
            this.httpHost = 'cn-apia.coolkit.cn'
            break
          default:
            throw new Error(`${this.lang.noRegionRec} - [${givenRegion}].`)
        }

        // Log the new http host if appropriate
        this.log.debug('%s [%s].', this.lang.newRegionRec, this.httpHost)

        // Retry the login with the new http host
        return await this.login()
      }

      if ([10001, 10014].includes(body.error) && !this.triedBase64) {
        // In this case the password is incorrect so try base64 decoding just once
        this.log.debug('%s.', this.lang.loginBase64)
        this.triedBase64 = true
        this.password = Buffer.from(this.password, 'base64')
          .toString('utf8')
          .replace(/\r\n|\n|\r/g, '')
          .trim()
        return await this.login()
      }

      if (body.data?.at) {
        // User api key and token received successfully
        this.aToken = body.data.at
        this.apiKey = body.data.user.apikey

        // The password is now known to be in the right form, so if a later login
        // refuses it then it has changed, and decoding it would only spoil it
        this.triedBase64 = true
        return {
          aToken: this.aToken,
          apiKey: this.apiKey,
          httpHost: this.httpHost,
          password: this.password,
        }
      }
      if (body.error === 500) {
        // Retry if another attempt could be successful
        this.log.warn('%s.', this.lang.eweError)
        await this.waitToRetry(new Error(this.lang.eweError))
        return await this.login()
      }
      if (body.msg) {
        throw new Error(body.msg + (body.error
          ? ` [${body.error}]`
          : ''))
      } else {
        throw new Error(`${this.lang.noAuthRec}.\n${JSON.stringify(body, null, 2)}`)
      }
    } catch (err) {
      // Check to see if it's a eWeLink server problem, and we can retry
      const reason = retryReason(err)
      if (reason) {
        // Retry if another attempt could be successful
        this.log.warn('%s [login() - %s].', this.lang.httpRetry, reason)
        await this.waitToRetry(err)
        return this.login()
      }
      // It's not a eWeLink problem so report the error back
      this.log.warn('%s.', this.lang.errLogin)
      if (err.message.includes('10003')) {
        this.log.warn('%s', this.lang.httpLogin10003)
      }
      // A phone number refused as a wrong password is often one entered without
      // the 0 the account was made with, after the country code (#818)
      if (err.message.includes('10014') && !this.username.includes('@')) {
        this.log.warn('%s', this.lang.httpLogin10014Phone)
      }
      throw err
    }
  }

  async getHomes() {
    // Used to get a user's home list
    try {
      // Send the request
      const res = await this.axiosClient.get(`https://${this.httpHost}/v2/family`, {
        headers: {
          'Authorization': `Bearer ${this.aToken}`,
          'Content-Type': 'application/json',
          'X-CK-Appid': this.appId,
          'X-CK-Nonce': randomBytes(4).toString('hex'),
        },
      })

      // Parse the response
      const body = res.data
      if (
        !body.data
        || body.error !== 0
        || !body.data.familyList
        || !Array.isArray(body.data.familyList)
      ) {
        throw replyError(body)
      }

      // Keep in mind if the user has chosen to ignore every home there is
      this.allHomesIgnored = body.data.familyList.length > 0
        && body.data.familyList.every(home => this.ignoredHomes.includes(home.id))

      // Add the home id to the global array of ids
      body.data.familyList.forEach((home) => {
        if (this.ignoredHomes.includes(home.id)) {
          return
        }
        this.log('%s [%s] [%s].', this.lang.fetchHome, home.name, home.id)
        this.homeList.push(home.id)
      })
    } catch (err) {
      // Check to see if it's a eWeLink server problem, and we can retry
      const reason = retryReason(err)
      if (reason) {
        // Retry if another attempt could be successful
        this.log.warn('%s [getHomes() - %s].', this.lang.httpRetry, reason)
        await sleep(30000)
        await this.getHomes()
      } else {
        // It's not a eWeLink problem so report the error back
        this.log.warn('%s.', this.lang.errGetHomes)
        throw err
      }
    }
  }

  async getDevices(isRefresh = false) {
    // Used to get a user's device list. A refresh happens in the background, so it
    // is tried only once, and without a new login that would drop the web socket.
    try {
      // Send the request to get a device list for each of the homes
      const fullDeviceList = []

      for (const homeId of this.homeList) {
        const res = await this.axiosClient.get(`https://${this.httpHost}/v2/device/thing`, {
          headers: {
            'Authorization': `Bearer ${this.aToken}`,
            'Content-Type': 'application/json',
            'X-CK-Appid': this.appId,
            'X-CK-Nonce': Math.random()
              .toString(36)
              .substring(2, 10),
          },
          params: {
            num: 0,
            familyid: homeId,
          },
          _retried: isRefresh,
        })

        // Parse the response
        const body = res.data
        if (!body.data || body.error !== 0) {
          throw replyError(body)
        }

        // The list also includes scenes, so we need to remove them
        if (body.data?.thingList.length > 0) {
          body.data.thingList.forEach(device => fullDeviceList.push(device))
        }
      }

      // Now we have a device list from all the eWeLink user homes
      const deviceList = []
      const sensorList = []
      const groupList = []
      fullDeviceList.forEach((d) => {
        // Check each item is a device and also remove any devices the user has ignored
        if (d?.itemData?.extra?.uiid && !this.ignoredDevices.includes(d.itemData.deviceid)) {
          // If in LAN mode then don't add to device list
          if (this.mode === 'lan' && !platformConsts.devices.lan.includes(d.itemData.extra.uiid)) {
            return
          }
          // Separate the sensors as these need to be set up last
          const isObstructSwitch = this.obstructSwitches[d.itemData.deviceid]
          // sensorSwitches is a list of device ids, so it has to be searched, not
          // indexed. Indexing it always gave undefined, so a non-DW2 sensor was
          // never moved to the end of the list and could be set up before the
          // garage that needs it - which fell back to a plain contact sensor until
          // the next restart.
          const isSensorSwitch = this.sensorSwitches.includes(d.itemData.deviceid)
          if (
            platformConsts.devices.garageSensors.includes(d.itemData.extra.uiid)
            || isObstructSwitch
            || isSensorSwitch
          ) {
            sensorList.push(d.itemData)
          } else {
            deviceList.push(d.itemData)
          }
        } else if (d.itemType === 3) {
          // Is a group
          groupList.push(d.itemData)
        }
      })

      // Sensors need to go last as they update garages that need to exist already
      return {
        httpDeviceList: deviceList.concat(sensorList),
        httpGroupList: groupList,

        // Whether eWeLink itself gave nothing, and not the user's own settings
        nothingReceived: fullDeviceList.length === 0 && !this.allHomesIgnored,
      }
    } catch (err) {
      if (isRefresh) {
        throw err
      }

      // Check to see if it's a eWeLink server problem, and we can retry
      const reason = retryReason(err)
      if (reason) {
        // Retry if another attempt could be successful
        this.log.warn('%s [getDevices() - %s].', this.lang.httpRetry, reason)
        await sleep(30000)
        return this.getDevices()
      }
      // It's not a eWeLink problem so report the error back
      this.log.warn('%s.', this.lang.errGetDevices)
      throw err
    }
  }

  async updateGroup(groupId, params) {
    // Used to get info about a specific device
    const res = await this.axiosClient.post(
      `https://${this.httpHost}/v2/device/thing/status`,
      {
        type: 2,
        id: groupId,
        params,
      },
      {
        headers: {
          'Authorization': `Bearer ${this.aToken}`,
          'Content-Type': 'application/json',
          'X-CK-Appid': this.appId,
          'X-CK-Nonce': randomBytes(4).toString('hex'),
        },
      },
    )

    // Parse the response
    const body = res.data
    if (!body.data || body.error !== 0) {
      throw new Error(JSON.stringify(body, null, 2))
    }
  }
}
