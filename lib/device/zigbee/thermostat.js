import platformConsts from '../../utils/constants.js'
import { hasProperty, parseError } from '../../utils/functions.js'

export default class {
  constructor(platform, accessory) {
    // Set up variables from the platform
    this.hapChar = platform.api.hap.Characteristic
    this.hapServ = platform.api.hap.Service
    this.hapErr = platform.api.hap.HapStatusError
    this.lang = platform.lang
    this.log = platform.log
    this.platform = platform

    // Set up variables from the accessory
    this.name = accessory.displayName
    this.accessory = accessory

    // Initially set the online flag as true (to be then updated as false if necessary)
    this.isOnline = true

    // How many commands for a new mode have no answer yet
    this.modesInFlight = 0

    // Set up custom variables for this device type
    const deviceConf = platform.deviceConf[accessory.context.eweDeviceId] || {}
    this.tempOffset = deviceConf.offset || platformConsts.defaultValues.offset
    this.tempOffsetFactor = deviceConf.offsetFactor

    // The TP-WGZBA wall thermostat (7050) reports the same params as the radiator
    // valves. Its workMode 0 is heat, 1 is off and 2 is auto. It has more modes than
    // that, and any other one is logged rather than guessed
    this.knownModesOnly = accessory.context.eweUIID === 7050

    // The wall thermostat can be set from 5 to 30 degrees
    this.minTarg = 5
    this.maxTarg = accessory.context.eweUIID === 7050
      ? 30
      : 45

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

    /*
      **************
      *** PARAMS ***
      **************
      "subDevId": "",
      "parentid": "",
      "fwVersion": "1.1.1",
      "battery": 100,
      "supportPowConfig": 1,
      "ecoTargetTemp": 70,
      "step": "008d",
      "limitVoltage": "0507",
      "runVoltage": "0593",
      "temperature": 230,
      "trigTime": "1698510595000",
      "mon": "000000a001a400be025800a0025800a003fc00be056400a0",
      "tues": "000000a001a400be025800a0025800a003fc00be056400a0",
      "workMode": "0",
      "curTargetTemp": 230,
      "switch": "on",
      "manTargetTemp": 230,
      "wed": "000000a001a400be025800a0025800a003fc00be056400a0",
      "thur": "000000a001a400be025800a0025800a003fc00be056400a0",
      "fri": "000000a001a400be025800a0025800a003fc00be056400a0",
      "sat": "000000a001a400be025800be025800be025800be056400a0",
      "sun": "000000a001a400be025800be025800be025800be056400a0",
      "autoTargetTemp": 190,
      "workState": "0"
    */

    // Add the thermostat service if it doesn't already exist
    const savedService = this.accessory.getService(this.hapServ.Thermostat)
    this.service = savedService || this.accessory.addService(this.hapServ.Thermostat)

    // The TRVZB supports a child lock, exposed as the lock physical controls characteristic
    if (!this.service.testCharacteristic(this.hapChar.LockPhysicalControls)) {
      this.service.addCharacteristic(this.hapChar.LockPhysicalControls)
    }
    this.service
      .getCharacteristic(this.hapChar.LockPhysicalControls)
      .onSet(async value => this.internalLockUpdate(value))

    // Set custom properties of the current temperature characteristic
    this.service.getCharacteristic(this.hapChar.CurrentTemperature).setProps({
      minStep: 0.1,
    })
    this.cacheTemp = this.service.getCharacteristic(this.hapChar.CurrentTemperature).value
    this.updateCache()

    // Add the set handler to the target state characteristic
    const validModes = [0, 1, 3]
    const targetState = this.service.getCharacteristic(this.hapChar.TargetHeatingCoolingState)
    targetState
      .setProps({
        minValue: 0,
        maxValue: 3,
        validValues: validModes,
      })
      .onSet(async value => this.internalStateUpdate(value))
    if (!validModes.includes(targetState.value)) {
      targetState.updateValue(validModes[0])
    }
    if (this.knownModesOnly && !savedService) {
      // A new service starts as off, and that is not known before the device says so
      targetState.updateValue(1)
    }

    // Add the set handler to the target temperature characteristic
    this.service
      .getCharacteristic(this.hapChar.TargetTemperature)
      .setProps({
        minValue: this.minTarg,
        maxValue: this.maxTarg,
        minStep: 0.5,
      })
      .onSet(async value => this.internalTargetUpdate(value))

    // Add the get handlers only if the user hasn't disabled the disableNoResponse setting
    if (!platform.config.disableNoResponse) {
      this.service.getCharacteristic(this.hapChar.CurrentTemperature).onGet(() => {
        if (!this.isOnline) {
          throw new this.hapErr(-70402)
        }
        return this.service.getCharacteristic(this.hapChar.CurrentTemperature).value
      })
      this.service.getCharacteristic(this.hapChar.CurrentHeatingCoolingState).onGet(() => {
        if (!this.isOnline) {
          throw new this.hapErr(-70402)
        }
        return this.service.getCharacteristic(this.hapChar.CurrentHeatingCoolingState).value
      })
      this.service.getCharacteristic(this.hapChar.TargetHeatingCoolingState).onGet(() => {
        if (!this.isOnline) {
          throw new this.hapErr(-70402)
        }
        return this.service.getCharacteristic(this.hapChar.TargetHeatingCoolingState).value
      })
      this.service.getCharacteristic(this.hapChar.TargetTemperature).onGet(() => {
        if (!this.isOnline) {
          throw new this.hapErr(-70402)
        }
        return this.service.getCharacteristic(this.hapChar.TargetTemperature).value
      })
    }

    // Pass the accessory to Fakegato to set up with Eve
    this.accessory.eveService = new platform.eveService('custom', this.accessory, {
      log: () => {},
    })

    // Output the customised options to the log
    const normalLogging = this.enableLogging ? 'standard' : 'disable'
    const opts = JSON.stringify({
      logging: this.enableDebugLogging ? 'debug' : normalLogging,
      offset: this.tempOffset,
      offsetFactor: this.tempOffsetFactor,
    })
    this.log('[%s] %s %s.', this.name, this.lang.devInitOpts, opts)
  }

  async internalStateUpdate(value) {
    // value is 0 (off), 1 (heat), 3 (auto)
    // workMode for heat is 0, auto is 2
    try {
      const params = {}
      let newMode
      switch (value) {
        case 0:
          newMode = 'off'
          params.workMode = '1'
          break
        case 1:
        case 2:
          newMode = 'heat'
          params.workMode = '0'
          break
        case 3:
          newMode = 'auto'
          params.workMode = '2'
          break
        default:
          return
      }

      // Nothing to send when it is in this mode already, unless a command for another
      // mode is still on its way, or it has reported a mode that is not known since
      if (
        newMode === this.cacheMode
        && this.modesInFlight === 0
        && this.cacheUnknownMode === undefined
      ) {
        return
      }

      // A temperature that was set while it was off goes with the command to heat. The
      // schedule of the valve decides about the temperature in auto
      const savedTarg = newMode === 'heat'
        ? this.savedTarg
        : undefined
      if (savedTarg !== undefined) {
        params.manTargetTemp = savedTarg * 10
      }

      this.newestMode = newMode
      this.modesInFlight += 1
      try {
        await this.platform.sendDeviceUpdate(this.accessory, params)
      } finally {
        this.modesInFlight -= 1
      }
      this.cacheMode = newMode
      this.cacheUnknownMode = undefined
      if (this.enableLogging) {
        this.log('[%s] %s [%s].', this.name, this.lang.curMode, this.cacheMode)
      }
      if (savedTarg !== undefined && savedTarg === this.savedTarg) {
        this.cacheTarg = savedTarg
        if (this.enableLogging) {
          this.log('[%s] %s [%s°C].', this.name, this.lang.curTarg, this.cacheTarg)
        }
      }
      this.dropSavedTarget()
    } catch (err) {
      this.platform.deviceUpdateError(this.accessory, err, true)
      setTimeout(() => {
        // Homebridge still has the mode from before a command that failed
        this.service.updateCharacteristic(
          this.hapChar.TargetHeatingCoolingState,
          this.service.getCharacteristic(this.hapChar.TargetHeatingCoolingState).value,
        )
        this.dropSavedTarget()
      }, 2000)
      throw new this.hapErr(-70402)
    }
  }

  // A temperature that was set while the valve was off is of no use once it is on
  dropSavedTarget() {
    if (this.savedTarg === undefined || this.cacheMode === 'off' || this.modesInFlight > 0) {
      return
    }
    this.savedTarg = undefined
    if (this.cacheTarg !== undefined) {
      this.showTarget(this.cacheTarg)
    }
  }

  // Homebridge warns about a temperature that is outside of the range
  limitTarget(value) {
    return Math.min(Math.max(value, this.minTarg), this.maxTarg)
  }

  showTarget(value) {
    this.service.updateCharacteristic(this.hapChar.TargetTemperature, this.limitTarget(value))
  }

  async internalTargetUpdate(newTarget) {
    // A scene from before the range was smaller can still ask for more than its maximum
    const value = this.limitTarget(newTarget)
    if (value !== newTarget) {
      // Homebridge keeps the value of the scene once this is done
      setTimeout(() => this.showTarget(this.savedTarg ?? this.cacheTarg ?? value), 2000)
    }

    // A scene can set the mode and the temperature at the same time
    const mode = this.modesInFlight > 0
      ? this.newestMode
      : this.cacheMode
    if (mode === 'off') {
      // A radiator valve gets a mode with each temperature, which would turn the heating
      // on. So it is kept for the next command to heat
      this.savedTarg = value
      return
    }
    try {
      const params = mode === 'auto'
        ? { autoTargetTemp: value * 10 }
        : { manTargetTemp: value * 10 }

      // The wall thermostat takes a temperature without a mode. With one, it could be
      // turned on, or taken out of its schedule, when its mode is not the one known here
      if (!this.knownModesOnly) {
        params.workMode = mode === 'auto'
          ? '2'
          : '0'
      }
      await this.platform.sendDeviceUpdate(this.accessory, params)
      this.cacheTarg = value
      this.savedTarg = undefined
      if (this.enableLogging) {
        this.log('[%s] %s [%s°C].', this.name, this.lang.curTarg, this.cacheTarg)
      }
    } catch (err) {
      this.platform.deviceUpdateError(this.accessory, err, true)
      setTimeout(() => {
        if (this.cacheTarg !== undefined) {
          this.showTarget(this.cacheTarg)
        }
      }, 2000)
      throw new this.hapErr(-70402)
    }
  }

  async internalLockUpdate(value) {
    try {
      const newLock = value === this.hapChar.LockPhysicalControls.CONTROL_LOCK_ENABLED
      if (newLock === this.cacheLock) {
        return
      }
      await this.platform.sendDeviceUpdate(this.accessory, { childLock: newLock })
      this.cacheLock = newLock
      if (this.enableLogging) {
        this.log('[%s] %s [%s].', this.name, this.lang.curChildLock, newLock ? 'on' : 'off')
      }
    } catch (err) {
      this.platform.deviceUpdateError(this.accessory, err, true)
      setTimeout(() => {
        this.service.updateCharacteristic(
          this.hapChar.LockPhysicalControls,
          this.cacheLock
            ? this.hapChar.LockPhysicalControls.CONTROL_LOCK_ENABLED
            : this.hapChar.LockPhysicalControls.CONTROL_LOCK_DISABLED,
        )
      }, 2000)
      throw new this.hapErr(-70402)
    }
  }

  async externalUpdate(params) {
    try {
      if (hasProperty(params, 'childLock') && params.childLock !== this.cacheLock) {
        this.cacheLock = params.childLock
        this.service.updateCharacteristic(
          this.hapChar.LockPhysicalControls,
          this.cacheLock
            ? this.hapChar.LockPhysicalControls.CONTROL_LOCK_ENABLED
            : this.hapChar.LockPhysicalControls.CONTROL_LOCK_DISABLED,
        )
        if (params.updateSource && this.enableLogging) {
          this.log('[%s] %s [%s].', this.name, this.lang.curChildLock, this.cacheLock ? 'on' : 'off')
        }
      }
      const unknownMode = this.knownModesOnly && hasProperty(params, 'workMode')
        && !['0', '1', '2'].includes(String(params.workMode))
      if (unknownMode) {
        // Left as it is in Home, and logged once, so the mode can be matched
        // to what the device shows. Only off cannot stay, as this mode is not off. Then,
        // and after a restart, the device may say which mode it had before this one
        if (this.cacheMode === undefined || this.cacheMode === 'off') {
          const lastModes = { 0: 'heat', 2: 'auto' }
          this.cacheMode = lastModes[params.lastWorkMode]
          const targetState = this.service.getCharacteristic(this.hapChar.TargetHeatingCoolingState)
          if (this.cacheMode || targetState.value === 0) {
            this.service.updateCharacteristic(
              this.hapChar.TargetHeatingCoolingState,
              this.cacheMode === 'auto'
                ? 3
                : 1,
            )
          }
        }
        this.dropSavedTarget()
        if (this.cacheUnknownMode !== String(params.workMode)) {
          this.cacheUnknownMode = String(params.workMode)
          if (this.enableLogging) {
            this.log('[%s] unknown work mode [%s], left as it is.', this.name, params.workMode)
          }
        }
      } else if (hasProperty(params, 'workMode')) {
        this.cacheUnknownMode = undefined
        let workMode
        let hkWorkMode
        switch (String(params.workMode)) {
          case '0':
            workMode = 'heat'
            hkWorkMode = 1
            break
          case '1':
            workMode = 'off'
            hkWorkMode = 0
            break
          // case '2':
          default:
            workMode = 'auto'
            hkWorkMode = 3
            break
        }
        if (this.cacheMode !== workMode) {
          this.cacheMode = workMode
          this.service.updateCharacteristic(this.hapChar.TargetHeatingCoolingState, hkWorkMode)
          if (params.updateSource && this.enableLogging) {
            this.log('[%s] %s [%s].', this.name, this.lang.curMode, this.cacheMode)
          }
        }
        this.dropSavedTarget()
      }

      if (hasProperty(params, 'workState')) {
        const workState = String(params.workState) === '1'
          ? 'on'
          : 'off'
        if (this.cacheHeat !== workState) {
          this.cacheHeat = workState
          this.service.updateCharacteristic(
            this.hapChar.CurrentHeatingCoolingState,
            this.cacheHeat === 'on'
              ? 1
              : 0,
          )
          if (params.updateSource && this.enableLogging) {
            this.log('[%s] %s [%s].', this.name, this.lang.curHeat, this.cacheHeat)
          }
        }
      }

      // Handle target temp from curTargetTemp, manTargetTemp, or autoTargetTemp
      const rawTarget = params.curTargetTemp ?? params.manTargetTemp ?? params.autoTargetTemp
      if (rawTarget !== undefined) {
        const targetTemp = Number(rawTarget) / 10
        if (this.cacheTarg !== targetTemp) {
          this.cacheTarg = targetTemp

          // Home keeps showing a temperature that waits for the next command to heat
          if (this.savedTarg === undefined) {
            this.showTarget(this.cacheTarg)
          }
          if (params.updateSource && this.enableLogging) {
            this.log('[%s] %s [%s°C].', this.name, this.lang.curTarg, this.cacheTarg)
          }
        }
      }

      if (hasProperty(params, 'temperature')) {
        let currentTemp = Number(params.temperature) / 10
        if (this.tempOffsetFactor) {
          currentTemp *= this.tempOffset
        } else {
          currentTemp += this.tempOffset
        }

        if (this.cacheTemp !== currentTemp) {
          this.cacheTemp = currentTemp
          this.service.updateCharacteristic(this.hapChar.CurrentTemperature, this.cacheTemp)
          this.accessory.eveService.addEntry({ temp: this.cacheTemp })
          if (params.updateSource && this.enableLogging) {
            this.log('[%s] %s [%s°C].', this.name, this.lang.curTemp, this.cacheTemp)
          }

          // Update the cache file with the new temperature
          this.updateCache()
        }
      }
    } catch (err) {
      this.platform.deviceUpdateError(this.accessory, err, false)
    }
  }

  async updateCache() {
    // Don't continue if the storage client hasn't initialised properly
    if (!this.platform.storageClientData) {
      return
    }

    // Attempt to save the new temperature to the cache
    try {
      await this.platform.storageData.setItem(
        `${this.accessory.context.eweDeviceId}_temp`,
        this.cacheTemp,
      )
    } catch (err) {
      if (this.enableLogging) {
        this.log.warn('[%s] %s %s.', this.name, this.lang.storageWriteErr, parseError(err))
      }
    }
  }

  markStatus(isOnline) {
    this.isOnline = isOnline
  }
}
