import platformConsts from '../../utils/constants.js'
import { hasProperty } from '../../utils/functions.js'

export default class {
  constructor(platform, accessory) {
    // Set up variables from the platform
    this.eveChar = platform.eveChar
    this.hapChar = platform.api.hap.Characteristic
    this.hapErr = platform.api.hap.HapStatusError
    this.hapServ = platform.api.hap.Service
    this.lang = platform.lang
    this.log = platform.log
    this.platform = platform

    // Set up variables from the accessory
    this.name = accessory.displayName
    this.accessory = accessory

    // Initially set the cloud flag as true (to be then updated as false if necessary)
    this.cloudConnected = true

    // Set up custom variables for this device type
    const deviceConf = platform.deviceConf[accessory.context.eweDeviceId] || {}
    this.lowBattThreshold = deviceConf.lowBattThreshold
      ? Math.min(deviceConf.lowBattThreshold, 100)
      : platformConsts.defaultValues.lowBattThreshold
    this.sensorTimeDifference = deviceConf.sensorTimeDifference || platformConsts.defaultValues.sensorTimeDifference

    // Set the correct logging variables for this accessory
    switch (deviceConf.overrideLogging) {
      case 'standard':
        this.enableLogging = true
        this.enableDebugLogging = false
        break
      case 'debug':
        this.enableLogging = true
        this.enableDebugLogging = true
        break
      case 'disable':
        this.enableLogging = false
        this.enableDebugLogging = false
        break
      default:
        this.enableLogging = !platform.config.disableDeviceLogging
        this.enableDebugLogging = false
        break
    }

    // Add the occupancy sensor service if it doesn't already exist
    this.service = this.accessory.getService(this.hapServ.OccupancySensor)
    if (!this.service) {
      this.service = this.accessory.addService(this.hapServ.OccupancySensor)
      this.service.addCharacteristic(this.eveChar.LastActivation)
    }

    // Add the battery service if it doesn't already exist
    this.battService = this.accessory.getService(this.hapServ.Battery)
      || this.accessory.addService(this.hapServ.Battery)

    // SNZB-06P (uiid 7016) also reports a binary bright/dark light level, and
    // SNZB-06P24 (uiid 7051) and SNZB-03PR2 (uiid 7055) a numeric illumination reading
    if ([7016, 7051, 7055].includes(accessory.context.eweUIID)) {
      this.lightService = this.accessory.getService(this.hapServ.LightSensor)
        || this.accessory.addService(this.hapServ.LightSensor)
    } else if (this.accessory.getService(this.hapServ.LightSensor)) {
      this.accessory.removeService(this.accessory.getService(this.hapServ.LightSensor))
    }

    // Pass the accessory to Fakegato to set up with Eve
    this.accessory.eveService = new platform.eveService('motion', this.accessory, {
      log: () => {},
    })

    // Add the get handlers only if the user hasn't disabled the disableNoResponse setting
    if (!platform.config.disableNoResponse) {
      this.service.getCharacteristic(this.hapChar.OccupancyDetected).onGet(() => {
        if (!this.cloudConnected) {
          throw new this.hapErr(-70402)
        }
        return this.service.getCharacteristic(this.hapChar.OccupancyDetected).value
      })
    }

    // Output the customised options to the log
    const normalLogging = this.enableLogging ? 'standard' : 'disable'
    const opts = JSON.stringify({
      logging: this.enableDebugLogging ? 'debug' : normalLogging,
      lowBattThreshold: this.lowBattThreshold,
      sensorTimeDifference: this.sensorTimeDifference,
    })
    this.log('[%s] %s %s.', this.name, this.lang.devInitOpts, opts)
  }

  async externalUpdate(params) {
    try {
      if (this.lightService && hasProperty(params, 'brState')) {
        // The device reports a binary state, so map brighter/darker to a
        // nominal high/low lux value for HomeKit
        const newLux = params.brState === 'brighter'
          ? 100
          : 0.0001
        if (newLux !== this.cacheLux) {
          this.cacheLux = newLux
          this.lightService.updateCharacteristic(this.hapChar.CurrentAmbientLightLevel, this.cacheLux)
          if (params.updateSource && this.enableLogging) {
            this.log('[%s] %s [%s].', this.name, this.lang.curLightLevel, params.brState)
          }
        }
      }
      if (this.lightService && hasProperty(params, 'illumination')) {
        // Some models report a numeric light reading instead of a binary one.
        // HomeKit accepts 0.0001 to 100000 lux, so keep it inside that
        const newLux = Math.max(Math.min(Number(params.illumination), 100000), 0.0001)
        if (Number.isFinite(newLux) && newLux !== this.cacheLux) {
          this.cacheLux = newLux
          this.lightService.updateCharacteristic(this.hapChar.CurrentAmbientLightLevel, this.cacheLux)
          if (params.updateSource && this.enableLogging) {
            this.log('[%s] %s [%s].', this.name, this.lang.curLightLevel, this.cacheLux)
          }
        }
      }
      if (hasProperty(params, 'battery') && params.battery !== this.cacheBatt) {
        this.cacheBatt = params.battery
        this.cacheBattScaled = Math.max(Math.min(this.cacheBatt, 100), 0)
        this.battService.updateCharacteristic(this.hapChar.BatteryLevel, this.cacheBattScaled)
        this.battService.updateCharacteristic(
          this.hapChar.StatusLowBattery,
          this.cacheBattScaled < this.lowBattThreshold
            ? 1
            : 0,
        )
        if (params.updateSource && this.enableLogging) {
          this.log('[%s] %s [%s%].', this.name, this.lang.curBatt, this.cacheBattScaled)
        }
      }
      if (hasProperty(params, 'human') && params.human !== this.cacheState) {
        this.cacheState = params.human
        // A report that carries a timestamp can be checked for staleness; the
        // models that report live state without one are taken at face value
        const isFresh = hasProperty(params, 'trigTime')
          ? (Date.now() - params.trigTime) / 1000 < this.sensorTimeDifference
          : true
        const occupancyDetected = !!(
          params.updateSource
          && params.human === 1
          && isFresh
        )
        this.service.updateCharacteristic(this.hapChar.OccupancyDetected, occupancyDetected)
        if (occupancyDetected) {
          const initialTime = this.accessory.eveService.getInitialTime()
          this.service.updateCharacteristic(
            this.eveChar.LastActivation,
            Math.round(new Date().valueOf() / 1000) - initialTime,
          )
        }
        this.accessory.eveService.addEntry({
          status: occupancyDetected ? 1 : 0,
        })
        if (params.updateSource && this.enableLogging) {
          this.log(
            '[%s] %s [%s].',
            this.name,
            this.lang.curState,
            occupancyDetected ? this.lang.occupancyYes : this.lang.occupancyNo,
          )
        }
      }
    } catch (err) {
      this.platform.deviceUpdateError(this.accessory, err, false)
    }
  }

  // A sensor on a battery sleeps, and eWeLink often calls it offline then, so there is
  // no markStatus here. Only without the cloud is its last state really out of date
  markCloud(isConnected) {
    this.cloudConnected = isConnected
  }
}
