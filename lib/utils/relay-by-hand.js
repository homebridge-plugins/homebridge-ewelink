/**
 * A relay that is shown as a heater, cooler, thermostat, humidifier or dehumidifier
 * is turned on and off by the plugin. But somebody can also use its button or the
 * eWeLink app, and it can still be on after a power cut that Homebridge has missed.
 * With a tile that says off, nothing would turn such a relay off again.
 */

// A relay that says it is on just after the tile was turned off, can say so about
// the time before that
const LATE_UPDATE = 10000

export default class {
  constructor() {
    // Whether the relay, and not HomeKit, was the one that turned the tile on
    this.onByHand = false

    // The last state the plugin has sent, if nobody has changed it by hand since
    this.sent = undefined
    this.tileOffAt = 0
  }

  /** Note a command from the plugin. */
  sending(params) {
    this.sent = relayState(params)
  }

  /** Note that the tile was turned on or off in HomeKit. */
  tileSet(state) {
    this.onByHand = false
    if (state === 'off') {
      this.tileOffAt = Date.now()
    }
  }

  /**
   * What an update from the device means: 'on' or 'off' when the tile has to follow
   * it, 'running' when the tile is on already but the relay was not known to be.
   */
  read(params, tileState, isRunning) {
    const state = relayState(params)
    if (state === 'off') {
      // Otherwise left alone, as the plugin turns the relay off itself at the target,
      // and one that was turned off by hand must not come on again by itself
      if (!this.onByHand || this.sent === 'off') {
        return undefined
      }
      this.onByHand = false
      return tileState === 'on'
        ? 'off'
        : undefined
    }
    if (state !== 'on') {
      return undefined
    }
    if (tileState === 'on') {
      return isRunning
        ? undefined
        : 'running'
    }
    if (Date.now() - this.tileOffAt < LATE_UPDATE) {
      return undefined
    }
    this.onByHand = true
    this.sent = undefined
    return 'on'
  }
}

function relayState(params) {
  return params.switch ?? params.switches?.find(el => el.outlet === 0)?.switch
}
