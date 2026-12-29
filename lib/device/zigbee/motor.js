import platformConsts from '../../utils/constants.js'
import { generateRandomString, hasProperty, sleep } from '../../utils/functions.js'

export default class {
  constructor(platform, accessory) {
    // Set up variables from the platform
    this.hapChar = platform.api.hap.Characteristic
    this.hapErr = platform.api.hap.HapStatusError
    this.hapServ = platform.api.hap.Service
    this.lang = platform.lang
    this.log = platform.log
    this.platform = platform

    // Set up variables from the accessory
    this.name = accessory.displayName
    this.accessory = accessory

    // Set up custom variables for this device type
    const deviceConf = platform.deviceConf[accessory.context.eweDeviceId] || {}
    this.lowBattThreshold = deviceConf.lowBattThreshold
      ? Math.min(deviceConf.lowBattThreshold, 100)
      : platformConsts.defaultValues.lowBattThreshold
    const showAsMotor = deviceConf.showAsMotor || platformConsts.defaultValues.showAsMotor

    // The ZBU-CURT-7006 counts the way Zigbee does, 0 = open and 100 = closed,
    // which is the reverse of HomeKit (#810)
    this.invertPosition = accessory.context.eweUIID === 7006

    // The cloud's stored copy of its position goes stale too. Two open curtains
    // came back from it as closed (curPercent 100) after every restart (#810),
    // so for this model only a live report from the motor sets the position
    this.ignoreStoredPosition = accessory.context.eweUIID === 7006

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

    // Add the battery service if it doesn't already exist
    this.battService = this.accessory.getService(this.hapServ.Battery)
      || this.accessory.addService(this.hapServ.Battery)
    this.cacheBatt = this.battService.getCharacteristic(this.hapChar.BatteryLevel).value

    // Add the window covering service if it doesn't already exist
    let service
    switch (showAsMotor) {
      case 'door':
        service = this.hapServ.Door
        if (this.accessory.getService(this.hapServ.GarageDoorOpener)) {
          this.accessory.removeService(this.accessory.getService(this.hapServ.GarageDoorOpener))
        }
        if (this.accessory.getService(this.hapServ.Window)) {
          this.accessory.removeService(this.accessory.getService(this.hapServ.Window))
        }
        if (this.accessory.getService(this.hapServ.WindowCovering)) {
          this.accessory.removeService(this.accessory.getService(this.hapServ.WindowCovering))
        }
        break
      case 'garage':
        service = this.hapServ.GarageDoorOpener
        this.isGarage = true
        if (this.accessory.getService(this.hapServ.Door)) {
          this.accessory.removeService(this.accessory.getService(this.hapServ.Door))
        }
        if (this.accessory.getService(this.hapServ.Window)) {
          this.accessory.removeService(this.accessory.getService(this.hapServ.Window))
        }
        if (this.accessory.getService(this.hapServ.WindowCovering)) {
          this.accessory.removeService(this.accessory.getService(this.hapServ.WindowCovering))
        }
        break
      case 'window':
        service = this.hapServ.Window
        if (this.accessory.getService(this.hapServ.Door)) {
          this.accessory.removeService(this.accessory.getService(this.hapServ.Door))
        }
        if (this.accessory.getService(this.hapServ.GarageDoorOpener)) {
          this.accessory.removeService(this.accessory.getService(this.hapServ.GarageDoorOpener))
        }
        if (this.accessory.getService(this.hapServ.WindowCovering)) {
          this.accessory.removeService(this.accessory.getService(this.hapServ.WindowCovering))
        }
        break
      default:
        service = this.hapServ.WindowCovering
        if (this.accessory.getService(this.hapServ.Door)) {
          this.accessory.removeService(this.accessory.getService(this.hapServ.Door))
        }
        if (this.accessory.getService(this.hapServ.GarageDoorOpener)) {
          this.accessory.removeService(this.accessory.getService(this.hapServ.GarageDoorOpener))
        }
        if (this.accessory.getService(this.hapServ.Window)) {
          this.accessory.removeService(this.accessory.getService(this.hapServ.Window))
        }
        break
    }
    this.service = this.accessory.getService(service) || this.accessory.addService(service)

    // Add the set handler to the target position characteristic
    if (this.isGarage) {
      this.service
        .getCharacteristic(this.hapChar.TargetDoorState)
        .onSet(async value => this.internalTargetUpdate(value))
    } else {
      this.service
        .getCharacteristic(this.hapChar.TargetPosition)
        .onSet(async value => this.internalPositionUpdate(value))
    }

    // Add the get handlers only if the user hasn't disabled the disableNoResponse setting
    if (!platform.config.disableNoResponse) {
      if (this.isGarage) {
        this.service.getCharacteristic(this.hapChar.CurrentDoorState).onGet(() => {
          if (!this.isOnline) {
            throw new this.hapErr(-70402)
          }
          return this.service.getCharacteristic(this.hapChar.CurrentDoorState).value
        })
        this.service.getCharacteristic(this.hapChar.TargetDoorState).onGet(() => {
          if (!this.isOnline) {
            throw new this.hapErr(-70402)
          }
          return this.service.getCharacteristic(this.hapChar.TargetDoorState).value
        })
      } else {
        this.service.getCharacteristic(this.hapChar.CurrentPosition).onGet(() => {
          if (!this.isOnline) {
            throw new this.hapErr(-70402)
          }
          return this.service.getCharacteristic(this.hapChar.CurrentPosition).value
        })
        this.service.getCharacteristic(this.hapChar.TargetPosition).onGet(() => {
          if (!this.isOnline) {
            throw new this.hapErr(-70402)
          }
          return this.service.getCharacteristic(this.hapChar.TargetPosition).value
        })
      }
    }

    // Output the customised options to the log
    const normalLogging = this.enableLogging ? 'standard' : 'disable'
    const opts = JSON.stringify({
      logging: this.enableDebugLogging ? 'debug' : normalLogging,
      lowBattThreshold: this.lowBattThreshold,
      showAsMotor,
    })
    this.log('[%s] %s %s.', this.name, this.lang.devInitOpts, opts)
  }

  async internalPositionUpdate(value) {
    try {
      if (this.cachePos === value) {
        return
      }
      const updateKey = generateRandomString(5)
      this.updateKey = updateKey
      await sleep(500)
      if (updateKey !== this.updateKey) {
        return
      }
      const params = {
        openPercent: this.convertPosition(value),
      }
      await this.platform.sendDeviceUpdate(this.accessory, params)
      this.cacheTarg = value
      if (this.enableLogging) {
        this.log('[%s] %s [%s%].', this.name, this.lang.curTarg, this.cacheTarg)
      }
    } catch (err) {
      // Catch any errors and let the platform display them
      this.platform.deviceUpdateError(this.accessory, err, true)
      setTimeout(() => {
        this.service.updateCharacteristic(this.hapChar.TargetPosition, this.cacheTarg)
      }, 2000)
      throw new this.hapErr(-70402)
    }
  }

  async internalTargetUpdate(value) {
    try {
      // 0 for open, 1 for closed
      // this.cachePos is 0 for closed and >0 for open

      const params = {
        openPercent: this.convertPosition(value === 1
          ? 0
          : 100),
      }
      await this.platform.sendDeviceUpdate(this.accessory, params)
      this.cacheTarg = value === 1
        ? 0
        : 100
      if (this.enableLogging) {
        this.log('[%s] %s [%s%].', this.name, this.lang.curTarg, this.cacheTarg)
      }
    } catch (err) {
      // Catch any errors and let the platform display them
      this.platform.deviceUpdateError(this.accessory, err, true)
      setTimeout(() => {
        // Homebridge still has the target from before a command that failed. It is a door
        // state, and not a position like the cached target
        this.service.updateCharacteristic(
          this.hapChar.TargetDoorState,
          this.service.getCharacteristic(this.hapChar.TargetDoorState).value,
        )
      }, 2000)
      throw new this.hapErr(-70402)
    }
  }

  convertPosition(value) {
    // The same flip works both ways, to the device and back from it
    return this.invertPosition
      ? 100 - value
      : value
  }

  markStatus(isOnline) {
    this.isOnline = isOnline
  }

  async externalUpdate(params) {
    try {
      // A motor whose open and closed end points were never set reports
      // motorClb 'calibration', and its position reports are wrong until they
      // are set with its remote - two curtains read as closed every hour (#810)
      if (params.motorClb === 'calibration' && !this.warnedNoLimits) {
        this.warnedNoLimits = true
        this.log.warn('[%s] %s.', this.name, this.lang.motorNoLimits)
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

      // The state handed over at startup, and the cloud's reply to a status
      // request, come from its stored copy rather than from the motor itself
      const fromStore = !params.updateSource || params.storedState

      // curPercent is the current position of the motor
      let movedAway = false
      if (hasProperty(params, 'curPercent') && !(fromStore && this.ignoreStoredPosition)) {
        const newPos = this.convertPosition(params.curPercent)
        if (newPos !== this.cachePos) {
          // A move that Home asked for always heads towards its target. One that
          // starts from rest, where the target is the position, or heads the
          // other way, was started by the motor's own remote or the eWeLink app
          movedAway = !fromStore
            && Math.abs(this.cacheTarg - newPos) > Math.abs(this.cacheTarg - this.cachePos)
          this.cachePos = newPos
          if (!this.isGarage) {
            this.service.updateCharacteristic(this.hapChar.CurrentPosition, this.cachePos)
          }
          if (params.updateSource && this.enableLogging) {
            this.log('[%s] %s [%s%].', this.name, this.lang.curPos, this.cachePos)
          }
        }
      }

      // location is the target position of the motor
      if (hasProperty(params, 'openPercent')) {
        const newTarg = this.convertPosition(params.openPercent)
        if (newTarg !== this.cacheTarg) {
          this.cacheTarg = newTarg
          if (!this.isGarage) {
            this.service.updateCharacteristic(this.hapChar.TargetPosition, this.cacheTarg)
          }
          if (params.updateSource && this.enableLogging) {
            this.log('[%s] %s [%s%].', this.name, this.lang.curTarg, this.cacheTarg)
          }
        }
      }

      // A stored state with no position the plugin can use - none at all, or a
      // stale one it ignores - left a curtain that had finished moving at its
      // cached position, shown opening or closing until it next moved (#810).
      // A motor at rest sits at its target; a live position report corrects
      // this straight away if it is still moving
      const hasUsablePosition = hasProperty(params, 'curPercent') && !this.ignoreStoredPosition
      if (fromStore && hasProperty(params, 'openPercent') && !hasUsablePosition) {
        this.cachePos = this.cacheTarg
        if (!this.isGarage) {
          this.service.updateCharacteristic(this.hapChar.CurrentPosition, this.cachePos)
        }
      }

      // That kind of move reports the position as it goes, but never a new
      // target, so Home kept the old one and showed the curtain opening or
      // closing for hours after it had stopped (#810). Its target is wherever
      // it is now, unless a target comes with this same update
      if (movedAway && !hasProperty(params, 'openPercent')) {
        this.cacheTarg = this.cachePos
        if (!this.isGarage) {
          this.service.updateCharacteristic(this.hapChar.TargetPosition, this.cacheTarg)
        }
        if (this.enableLogging) {
          this.log('[%s] %s [%s%].', this.name, this.lang.curTarg, this.cacheTarg)
        }
      }

      // Get the target door state characteristic for use later
      let targetChar
      if (this.isGarage) {
        targetChar = this.service.getCharacteristic(this.hapChar.TargetDoorState)
      }

      // If the two are equal then the motor must have stopped at this position
      if (this.cacheTarg === this.cachePos) {
        if (this.isGarage) {
          if (this.cachePos === 0) {
            // CLOSED
            this.service.updateCharacteristic(this.hapChar.CurrentDoorState, 1)
            if (targetChar.value !== 1) {
              targetChar.updateValue(1)
            }
          } else {
            // OPEN
            this.service.updateCharacteristic(this.hapChar.CurrentDoorState, 0)
            if (targetChar.value !== 0) {
              targetChar.updateValue(0)
            }
          }
        } else {
          // PositionState 2 === STOPPED
          this.service.updateCharacteristic(this.hapChar.PositionState, 2)
        }
      } else if (this.cacheTarg > this.cachePos) {
        if (this.isGarage) {
          // OPENING
          this.service.updateCharacteristic(this.hapChar.CurrentDoorState, 2)
          if (targetChar.value !== 0) {
            targetChar.updateValue(0)
          }
        } else {
          // PositionState 1 === INCREASING
          this.service.updateCharacteristic(this.hapChar.PositionState, 1)
        }
      } else if (this.isGarage) {
        // CLOSING
        this.service.updateCharacteristic(this.hapChar.CurrentDoorState, 3)
        if (targetChar.value !== 1) {
          targetChar.updateValue(1)
        }
      } else {
        // PositionState 0 === DECREASING
        this.service.updateCharacteristic(this.hapChar.PositionState, 0)
      }
    } catch (err) {
      this.platform.deviceUpdateError(this.accessory, err, false)
    }
  }
}
