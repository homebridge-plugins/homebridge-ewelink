import platformConsts from '../../utils/constants.js'
import { generateRandomString, hasProperty, sleep } from '../../utils/functions.js'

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
    this.updateKeys = {}

    // Set up variables from the accessory
    this.name = accessory.displayName
    this.accessory = accessory

    // Initially set the online flag as true (to be then updated as false if necessary)
    this.isOnline = true

    // Set up custom variables for this device type
    const deviceConf = platform.deviceConf[accessory.context.eweDeviceId] || {}
    this.operationTimeUp = deviceConf.operationTime || platformConsts.defaultValues.operationTime
    this.operationTimeDown = deviceConf.operationTimeDown || this.operationTimeUp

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

    // Certain devices give power readings
    if (platformConsts.devices.switchMultiPower.includes(this.accessory.context.eweUIID)) {
      this.powerReadings = true
    }

    // We want two garage door services for this accessory
    ['1', '2'].forEach((v) => {
      // Add the garage door service if it doesn't already exist
      let gdService = this.accessory.getService(`Garage ${v}`)
      if (!gdService) {
        gdService = this.accessory.addService(this.hapServ.GarageDoorOpener, `Garage ${v}`, `garage${v}`)
        gdService.updateCharacteristic(this.hapChar.CurrentDoorState, 1)
        gdService.updateCharacteristic(this.hapChar.TargetDoorState, 1)
        gdService.updateCharacteristic(this.hapChar.ObstructionDetected, false)
      }

      // Start from the state HomeKit has kept for the door. One that was moving
      // when Homebridge stopped has reached its position by now.
      const doorState = gdService.getCharacteristic(this.hapChar.CurrentDoorState).value % 2
      gdService.updateCharacteristic(this.hapChar.CurrentDoorState, doorState)
      gdService.updateCharacteristic(this.hapChar.TargetDoorState, doorState)
      const cacheName = v === '1'
        ? 'cacheOne'
        : 'cacheTwo'
      this.accessory.context[`${cacheName}CurrentDoorState`] = doorState
      this.accessory.context[`${cacheName}TargetDoorState`] = doorState

      // Add Eve power characteristics
      if (this.powerReadings) {
        if (!gdService.testCharacteristic(this.eveChar.CurrentConsumption)) {
          gdService.addCharacteristic(this.eveChar.CurrentConsumption)
        }
        if (!gdService.testCharacteristic(this.eveChar.ElectricCurrent)) {
          gdService.addCharacteristic(this.eveChar.ElectricCurrent)
        }
        if (!gdService.testCharacteristic(this.eveChar.Voltage)) {
          gdService.addCharacteristic(this.eveChar.Voltage)
        }
      }

      // Add the set handler to the target position characteristic
      gdService.getCharacteristic(this.hapChar.TargetDoorState).onSet((value) => {
        // We don't use await as we want the callback to be run straight away
        this.internalUpdate(`Garage ${v}`, value)
      })

      // Add the get handlers only if the user hasn't disabled the disableNoResponse setting
      if (!platform.config.disableNoResponse) {
        gdService.getCharacteristic(this.hapChar.CurrentDoorState).onGet(() => {
          if (!this.isOnline) {
            throw new this.hapErr(-70402)
          }
          return gdService.getCharacteristic(this.hapChar.CurrentDoorState).value
        })
        gdService.getCharacteristic(this.hapChar.TargetDoorState).onGet(() => {
          if (!this.isOnline) {
            throw new this.hapErr(-70402)
          }
          return gdService.getCharacteristic(this.hapChar.TargetDoorState).value
        })
      }
    })

    // Set up an interval to get eWeLink to send power updates
    if (this.powerReadings && platform.config.mode !== 'lan') {
      setTimeout(() => {
        this.internalUIUpdate()
        this.intervalPoll = setInterval(() => this.internalUIUpdate(), 120000)
      }, 5000)
    }

    // Output the customised options to the log
    const normalLogging = this.enableLogging ? 'standard' : 'disable'
    const opts = JSON.stringify({
      logging: this.enableDebugLogging ? 'debug' : normalLogging,
      operationTimeDown: this.operationTimeDown,
      operationTimeUp: this.operationTimeUp,
      showAs: 'garage_two',
    })
    this.log('[%s] %s %s.', this.name, this.lang.devInitOpts, opts)
  }

  async internalUpdate(garage, value) {
    const newPos = value
    const gdService = this.accessory.getService(garage)
    const cacheKey = garage === 'Garage 1'
      ? 'cacheOneCurrentDoorState'
      : 'cacheTwoCurrentDoorState'
    const prevState = this.accessory.context[cacheKey]
    try {
      const params = {
        switches: [],
      }
      if (newPos === prevState % 2) {
        return
      }
      this.inUse = true
      gdService.updateCharacteristic(this.hapChar.TargetDoorState, newPos)
      gdService.updateCharacteristic(this.hapChar.CurrentDoorState, newPos + 2)
      switch (garage) {
        case 'Garage 1': {
          this.accessory.context.cacheOneTargetDoorState = newPos
          this.accessory.context.cacheOneCurrentDoorState = newPos + 2
          params.switches.push({
            switch: newPos === 0
              ? 'on'
              : 'off',
            outlet: 0,
          })
          params.switches.push({
            switch: newPos === 1
              ? 'on'
              : 'off',
            outlet: 1,
          })
          break
        }
        case 'Garage 2': {
          this.accessory.context.cacheTwoTargetDoorState = newPos
          this.accessory.context.cacheTwoCurrentDoorState = newPos + 2
          params.switches.push({
            switch: newPos === 0
              ? 'on'
              : 'off',
            outlet: 2,
          })
          params.switches.push({
            switch: newPos === 1
              ? 'on'
              : 'off',
            outlet: 3,
          })
          break
        }
        default:
          return
      }
      await this.platform.sendDeviceUpdate(this.accessory, params, true)

      // Only now, as a command that fails leaves an earlier movement going
      const updateKey = generateRandomString(5)
      this.updateKeys[garage] = updateKey

      // Saved now, as after a power cut the door is shown the way it was saved
      this.platform.saveAccessoryUpdate(this.accessory)
      await sleep(2000)
      this.inUse = false
      const operationTime = newPos === 0
        ? this.operationTimeUp
        : this.operationTimeDown
      await sleep(Math.max((operationTime - 20) * 100, 0))
      if (this.updateKeys[garage] !== updateKey) {
        return
      }
      gdService.updateCharacteristic(this.hapChar.CurrentDoorState, newPos)
      switch (garage) {
        case 'Garage 1': {
          this.accessory.context.cacheOneCurrentDoorState = newPos
          if (this.enableLogging) {
            this.log(
              '[%s] [garage 1] %s [%s].',
              this.name,
              this.lang.curState,
              newPos === 0
                ? this.lang.doorOpen
                : this.lang.doorClosed,
            )
          }
          break
        }
        case 'Garage 2': {
          this.accessory.context.cacheTwoCurrentDoorState = newPos
          if (this.enableLogging) {
            this.log(
              '[%s] [garage 2] %s [%s].',
              this.name,
              this.lang.curState,
              newPos === 0
                ? this.lang.doorOpen
                : this.lang.doorClosed,
            )
          }
          break
        }
        default:
      }
    } catch (err) {
      if (err.mayHaveArrived) {
        // Nobody knows where the door is now. It is shown as open, as an open door shown
        // as closed is worse. This ends an earlier movement too, which would show the
        // door as closed later
        this.updateKeys[garage] = generateRandomString(5)
        this.accessory.context[cacheKey] = 0
        gdService.updateCharacteristic(this.hapChar.CurrentDoorState, 0)
        this.platform.saveAccessoryUpdate(this.accessory)
      } else {
        this.inUse = false

        // The door did not move, so stop showing it as moving, unless its state has
        // been updated since
        if (this.accessory.context[cacheKey] === newPos + 2) {
          this.accessory.context[cacheKey] = prevState
          gdService.updateCharacteristic(this.hapChar.CurrentDoorState, prevState)
        }
      }

      // The relay does not say where the door is, and would count as a new press
      this.platform.deviceUpdateError(this.accessory, err, !err.mayHaveArrived)
      setTimeout(() => {
        // Unless a new command is under way by now
        if (err.mayHaveArrived && this.accessory.context[cacheKey] === 0) {
          this.inUse = false
        }
        gdService.updateCharacteristic(
          this.hapChar.TargetDoorState,
          this.accessory.context[cacheKey] % 2,
        )
      }, 2000)
      gdService.updateCharacteristic(this.hapChar.TargetDoorState, new this.hapErr(-70402))
    }
  }

  async internalUIUpdate() {
    try {
      // Skip polling if device isn't online
      if (!this.isOnline) {
        return
      }

      // Send the params to request the updates
      await this.platform.sendDeviceUpdate(this.accessory, {
        uiActive: { outlet: 0, time: 120 },
      })
      await sleep(2000)
      await this.platform.sendDeviceUpdate(this.accessory, {
        uiActive: { outlet: 1, time: 120 },
      })
    } catch (err) {
      // Suppress errors here
    }
  }

  async externalUpdate(params) {
    try {
      if (params.switches?.length >= 4 && !this.inUse) {
        // One door at a time. This was a `forEach(async ...)`, so both doors ran
        // at once over a shared `this.inUse` flag - door one cleared it two
        // seconds in while door two was still moving, defeating the guard - and a
        // rejection from the awaits below escaped the try above rather than being
        // caught by it, because the callback's promise was thrown away.
        for (const v of ['1', '2']) {
          const gcService = this.accessory.getService(`Garage ${v}`)
          const prevState = v === '1'
            ? this.accessory.context.cacheOneCurrentDoorState
            : this.accessory.context.cacheTwoCurrentDoorState
          const newPos = [0, 2].includes(prevState)
            ? 3
            : 2
          switch (v) {
            case '1':
              if (
                params.switches[0].switch === params.switches[1].switch
                || params.switches[prevState % 2].switch === 'on'
              ) {
                continue
              }
              break
            case '2':
              if (
                params.switches[2].switch === params.switches[3].switch
                || params.switches[(prevState % 2) + 2].switch === 'on'
              ) {
                continue
              }
              break
            default:
              continue
          }
          this.inUse = true
          const updateKey = generateRandomString(5)
          this.updateKeys[`Garage ${v}`] = updateKey
          gcService.updateCharacteristic(this.hapChar.TargetDoorState, newPos - 2)
          gcService.updateCharacteristic(this.hapChar.CurrentDoorState, newPos)
          switch (v) {
            case '1':
              this.accessory.context.cacheOneCurrentDoorState = newPos
              this.accessory.context.cacheTwoTargetDoorState = newPos - 2
              break
            case '2':
              this.accessory.context.cacheTwoCurrentDoorState = newPos
              this.accessory.context.cacheTwoTargetDoorState = newPos - 2
              break
            default:
              continue
          }
          this.platform.saveAccessoryUpdate(this.accessory)
          await sleep(2000)
          this.inUse = false
          const operationTime = newPos === 2
            ? this.operationTimeUp
            : this.operationTimeDown
          await sleep(Math.max((operationTime - 20) * 100, 0))
          if (this.updateKeys[`Garage ${v}`] !== updateKey) {
            continue
          }
          gcService.updateCharacteristic(this.hapChar.CurrentDoorState, newPos - 2)
          switch (v) {
            case '1':
              this.accessory.context.cacheOneCurrentDoorState = newPos - 2
              if (params.updateSource && this.enableLogging) {
                this.log(
                  '[%s] [garage 1] %s [%s].',
                  this.name,
                  this.lang.curState,
                  newPos === 2
                    ? this.lang.doorOpen
                    : this.lang.doorClosed,
                )
              }
              break
            case '2':
              this.accessory.context.cacheTwoCurrentDoorState = newPos - 2
              if (params.updateSource && this.enableLogging) {
                this.log(
                  '[%s] [garage 2] %s [%s].',
                  this.name,
                  this.lang.curState,
                  newPos === 2
                    ? this.lang.doorOpen
                    : this.lang.doorClosed,
                )
              }
              break
            default:
          }
        }
      }

      // Get the power readings given by certain devices
      if (!this.powerReadings) {
        return
      }
      let logger0 = false
      let logger1 = false
      let power0
      let power1
      let voltage0
      let voltage1
      let current0
      let current1
      if (hasProperty(params, 'actPow_00')) {
        power0 = Number.parseInt(params.actPow_00, 10) / 100
        this.accessory
          .getService('Garage 1')
          .updateCharacteristic(this.eveChar.CurrentConsumption, power0)
        logger0 = true
      }
      if (hasProperty(params, 'actPow_01')) {
        power1 = Number.parseInt(params.actPow_01, 10) / 100
        this.accessory
          .getService('Garage 2')
          .updateCharacteristic(this.eveChar.CurrentConsumption, power1)
        logger1 = true
      }
      if (hasProperty(params, 'voltage_00')) {
        voltage0 = Number.parseInt(params.voltage_00, 10) / 100
        this.accessory.getService('Garage 1').updateCharacteristic(this.eveChar.Voltage, voltage0)
        logger0 = true
      }
      if (hasProperty(params, 'voltage_01')) {
        voltage1 = Number.parseInt(params.voltage_01, 10) / 100
        this.accessory.getService('Garage 2').updateCharacteristic(this.eveChar.Voltage, voltage1)
        logger1 = true
      }
      if (hasProperty(params, 'current_00')) {
        current0 = Number.parseInt(params.current_00, 10) / 100
        this.accessory
          .getService('Garage 1')
          .updateCharacteristic(this.eveChar.ElectricCurrent, current0)
        logger0 = true
      }
      if (hasProperty(params, 'current_01')) {
        current1 = Number.parseInt(params.current_01, 10) / 100
        this.accessory
          .getService('Garage 2')
          .updateCharacteristic(this.eveChar.ElectricCurrent, current1)
        logger1 = true
      }
      if (params.updateSource && this.enableLogging) {
        if (logger0) {
          this.log(
            '[%s] [garage 1] %s%s%s.',
            this.name,
            power0 !== undefined
              ? `${this.lang.curPower} [${power0}W]`
              : '',
            voltage0 !== undefined
              ? ` ${this.lang.curVolt} [${voltage0}V]`
              : '',
            current0 !== undefined
              ? ` ${this.lang.curCurr} [${current0}A]`
              : '',
          )
        }
        if (logger1) {
          this.log(
            '[%s] [garage 2] %s%s%s.',
            this.name,
            power1 !== undefined
              ? `${this.lang.curPower} [${power1}W]`
              : '',
            voltage1 !== undefined
              ? ` ${this.lang.curVolt} [${voltage1}V]`
              : '',
            current1 !== undefined
              ? ` ${this.lang.curCurr} [${current1}A]`
              : '',
          )
        }
      }
    } catch (err) {
      this.inUse = false
      this.platform.deviceUpdateError(this.accessory, err, false)
    }
  }

  destroy() {
    clearInterval(this.intervalPoll)
  }

  markStatus(isOnline) {
    this.isOnline = isOnline
  }
}
