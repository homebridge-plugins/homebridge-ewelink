import platformConsts from '../../utils/constants.js'
import { hasProperty, sleep, switchForChannel } from '../../utils/functions.js'
import { clearValveTimer, CLOSE_RETRY_TIME, remainingTime, startValveTimer, stopValveTimer } from '../../utils/valve-timer.js'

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

    // Initially set the online flag as true (to be then updated as false if necessary)
    this.isOnline = true

    // Set up custom variables for this device type
    const deviceConf = platform.deviceConf[accessory.context.eweDeviceId] || {}
    this.disableTimer = deviceConf.disableTimer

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

    // We want two valve services for this accessory
    ['1', '2'].forEach((v) => {
      // Add the valve service if it doesn't already exist
      let valveService = this.accessory.getService(`Valve ${v}`)
      if (!valveService) {
        valveService = this.accessory.addService(this.hapServ.Valve, `Valve ${v}`, `valve${v}`)
        valveService.updateCharacteristic(this.hapChar.Active, 0)
        valveService.updateCharacteristic(this.hapChar.InUse, 0)
        valveService.updateCharacteristic(this.hapChar.ValveType, 1)
        if (!this.disableTimer) {
          valveService.updateCharacteristic(this.hapChar.SetDuration, 120)
          valveService.addCharacteristic(this.hapChar.RemainingDuration)
        }
      }

      // Add Eve power characteristics
      if (this.powerReadings) {
        if (!valveService.testCharacteristic(this.eveChar.CurrentConsumption)) {
          valveService.addCharacteristic(this.eveChar.CurrentConsumption)
        }
        if (!valveService.testCharacteristic(this.eveChar.ElectricCurrent)) {
          valveService.addCharacteristic(this.eveChar.ElectricCurrent)
        }
        if (!valveService.testCharacteristic(this.eveChar.Voltage)) {
          valveService.addCharacteristic(this.eveChar.Voltage)
        }
      }

      // Add the set handler to the valve active characteristic
      valveService
        .getCharacteristic(this.hapChar.Active)
        .onSet(async value => this.internalUpdate(`Valve ${v}`, value))

      // Add the get handlers only if the user hasn't disabled the disableNoResponse setting
      if (!platform.config.disableNoResponse) {
        valveService.getCharacteristic(this.hapChar.Active).onGet(() => {
          if (!this.isOnline) {
            throw new this.hapErr(-70402)
          }
          return valveService.getCharacteristic(this.hapChar.Active).value
        })
      }

      // Add the set handler to the valve set duration characteristic
      if (this.disableTimer) {
        if (valveService.testCharacteristic(this.hapChar.SetDuration)) {
          valveService.removeCharacteristic(
            valveService.getCharacteristic(this.hapChar.SetDuration),
          )
        }
        if (valveService.testCharacteristic(this.hapChar.RemainingDuration)) {
          valveService.removeCharacteristic(
            valveService.getCharacteristic(this.hapChar.RemainingDuration),
          )
        }
      } else {
        valveService.getCharacteristic(this.hapChar.SetDuration).onSet((value) => {
          // Check if the valve is currently active
          if (valveService.getCharacteristic(this.hapChar.InUse).value === 1) {
            // Start the timer again with the new time amount
            this.startTimer(valveService, value)
          }
        })

        // The timer of a valve that was open when Homebridge stopped is gone, so
        // set it again for the time that was left
        if (valveService.getCharacteristic(this.hapChar.Active).value === 1) {
          this.startTimer(valveService, remainingTime(valveService, this.hapChar))
        }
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
      disableTimer: this.disableTimer,
      logging: this.enableDebugLogging ? 'debug' : normalLogging,
      showAs: 'valve_two',
    })
    this.log('[%s] %s %s.', this.name, this.lang.devInitOpts, opts)
  }

  startTimer(valveService, duration) {
    startValveTimer(valveService, this.hapChar, duration, () => {
      valveService.setCharacteristic(this.hapChar.Active, 0)
    })
  }

  showRunning(valveService) {
    valveService.updateCharacteristic(this.hapChar.InUse, 1)
    if (!this.disableTimer) {
      this.startTimer(valveService, valveService.getCharacteristic(this.hapChar.SetDuration).value)
    }
  }

  async internalUpdate(valve, value) {
    const valveService = this.accessory.getService(valve)
    const { closeCount } = valveService
    try {
      const params = {
        switches: [],
      }
      switch (valve) {
        case 'Valve 1':
          params.switches.push({
            switch: value ? 'on' : 'off',
            outlet: 0,
          })
          break
        case 'Valve 2':
          params.switches.push({
            switch: value ? 'on' : 'off',
            outlet: 1,
          })
          break
        default:
          return
      }
      switch (value) {
        case 0:
          valveService.closeCount = (closeCount || 0) + 1
          valveService.updateCharacteristic(this.hapChar.InUse, 0)
          if (!this.disableTimer) {
            clearValveTimer(valveService, this.hapChar)
          }
          if (this.enableLogging) {
            this.log('[%s] [%s] %s [%s].', this.name, valve, this.lang.curState, this.lang.valveNo)
          }
          break
        case 1:
          break
        default:
          return
      }
      await this.platform.sendDeviceUpdate(this.accessory, params)

      // Only now, as a valve that failed to open is not running. A newer command to
      // close it comes after this one
      if (value === 1 && valveService.closeCount === closeCount) {
        this.showRunning(valveService)
        if (this.enableLogging) {
          this.log('[%s] [%s] %s [%s].', this.name, valve, this.lang.curState, this.lang.valveYes)
        }
      }
    } catch (err) {
      // The valve is still open, so try again later rather than leave it open without
      // a time limit. A newer command to open it has set a time limit already.
      const isInUse = valveService.getCharacteristic(this.hapChar.InUse).value === 1
      if (value === 0 && !isInUse) {
        valveService.updateCharacteristic(this.hapChar.InUse, 1)
        if (!this.disableTimer) {
          this.startTimer(valveService, CLOSE_RETRY_TIME)
        }
      }

      // A valve that may have opened keeps its time limit, so that it is closed again
      if (value === 1 && err.mayHaveArrived && !this.disableTimer && valveService.closeCount === closeCount) {
        this.showRunning(valveService)
      }
      this.platform.deviceUpdateError(this.accessory, err, true)
      setTimeout(() => {
        // Homebridge still has the state from before a command that failed, unless the
        // device has said since that it is open
        valveService.updateCharacteristic(this.hapChar.Active, value === 1
          ? valveService.getCharacteristic(this.hapChar.Active).value
          : 1)
      }, 2000)
      throw new this.hapErr(-70402)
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
      if (params.switches) {
        ['1', '2'].forEach((v, k) => {
          // A partial update holds only the channel that changed (#804)
          const entry = switchForChannel(params.switches, k)
          if (!entry) {
            return
          }
          const valveService = this.accessory.getService(`Valve ${v}`)
          if (entry.switch === 'on') {
            if (valveService.getCharacteristic(this.hapChar.Active).value === 0) {
              valveService.updateCharacteristic(this.hapChar.Active, 1)
              valveService.updateCharacteristic(this.hapChar.InUse, 1)
              if (!this.disableTimer) {
                this.startTimer(
                  valveService,
                  valveService.getCharacteristic(this.hapChar.SetDuration).value,
                )
              }
              if (params.updateSource && this.enableLogging) {
                this.log(
                  '[%s] [Valve %s] %s [%s].',
                  this.name,
                  v,
                  this.lang.curState,
                  this.lang.valveYes,
                )
              }
            }
          } else if (valveService.getCharacteristic(this.hapChar.Active).value === 1) {
            valveService.updateCharacteristic(this.hapChar.Active, 0)
            valveService.updateCharacteristic(this.hapChar.InUse, 0)
            if (!this.disableTimer) {
              clearValveTimer(valveService, this.hapChar)
            } else if (params.updateSource && this.enableLogging) {
              this.log(
                '[%s] [Valve %s] %s [%s].',
                this.name,
                v,
                this.lang.curState,
                this.lang.valveNo,
              )
            }
          }
        })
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
          .getService('Valve 1')
          .updateCharacteristic(this.eveChar.CurrentConsumption, power0)
        logger0 = true
      }
      if (hasProperty(params, 'actPow_01')) {
        power1 = Number.parseInt(params.actPow_01, 10) / 100
        this.accessory
          .getService('Valve 2')
          .updateCharacteristic(this.eveChar.CurrentConsumption, power1)
        logger1 = true
      }
      if (hasProperty(params, 'voltage_00')) {
        voltage0 = Number.parseInt(params.voltage_00, 10) / 100
        this.accessory.getService('Valve 1').updateCharacteristic(this.eveChar.Voltage, voltage0)
        logger0 = true
      }
      if (hasProperty(params, 'voltage_01')) {
        voltage1 = Number.parseInt(params.voltage_01, 10) / 100
        this.accessory.getService('Valve 2').updateCharacteristic(this.eveChar.Voltage, voltage1)
        logger1 = true
      }
      if (hasProperty(params, 'current_00')) {
        current0 = Number.parseInt(params.current_00, 10) / 100
        this.accessory
          .getService('Valve 1')
          .updateCharacteristic(this.eveChar.ElectricCurrent, current0)
        logger0 = true
      }
      if (hasProperty(params, 'current_01')) {
        current1 = Number.parseInt(params.current_01, 10) / 100
        this.accessory
          .getService('Valve 2')
          .updateCharacteristic(this.eveChar.ElectricCurrent, current1)
        logger1 = true
      }
      if (params.updateSource && this.enableLogging) {
        if (logger0) {
          this.log(
            '[%s] [Valve 1] %s%s%s.',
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
            '[%s] [Valve 2] %s%s%s.',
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
      this.platform.deviceUpdateError(this.accessory, err, false)
    }
  }

  destroy() {
    clearInterval(this.intervalPoll)
    for (const v of ['1', '2']) {
      stopValveTimer(this.accessory.getService(`Valve ${v}`))
    }
  }

  markStatus(isOnline) {
    this.isOnline = isOnline
  }
}
