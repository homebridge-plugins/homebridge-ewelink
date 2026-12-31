# Change Log

All notable changes to `@homebridge-plugins/homebridge-ewelink` will be documented in this file.

## v12.21.0 (Pending Release)

### Changed

- chore(github): let Dependabot check for updates once a month, with small updates together
- feat(zigbee): let the tp-wgzba wall thermostat be turned off in home
- fix: do not change the mode of a tp-wgzba wall thermostat when its temperature is changed
- fix: show the last mode of a tp-wgzba wall thermostat that starts in an unknown mode
- fix: send heat or auto again to a tp-wgzba wall thermostat that is in an unknown mode
- fix: let the tp-wgzba wall thermostat be set from 5 to 30 degrees, the range in its manual
- fix: show button presses of a mini r4m with newer firmware, which come without a time
- feat(zigbee): add the snzb-02ul temperature and humidity sensor
- feat(zigbee): add the zigbee plug of type 7020, with its power readings
- feat: read the air quality sensors over the home network too, and not only through the cloud
- feat(zigbee): show the wall buttons of a zbm5-3c switch when they are separated from its relays
- fix: close a gate motor of type 216 with the right command, and show if it is really closed
- feat(ui): use the shared settings page of the homebridge plugins
- fix(ui): add a zigbee siren to a list that the plugin reads, so that it can be hidden
- fix(ui): give the settings page the same look as in the other plugins
- chore(github): use the default code scanning of github, without a workflow file
- chore(lint): turn off three old rules for vue files
- fix(zigbee): keep the other settings of a siren when only one of them changes
- feat(ui): add the electric gate as its own model in the settings
- chore(deps): dependency updates

## v12.20.8 (2026-12-29)

### Changed

- chore(deps): update the antfu eslint config to v11
- fix: do not show a zigbee radiator valve as off after the command for that has failed
- fix: keep the mode of a th device shown as a thermostat when a command to change it fails
- fix: still stop a moving rf blind, door or window at its target when a new command for it fails
- fix: let a light be turned on after the command for its festive scene has failed
- fix: show a simulated valve or tap as in use again when the command to close it fails
- fix: do not show a motor used as a garage door as moving after a command to it has failed
- fix: log smoke as detected when a zigbee smoke sensor detects it, and not the other way round
- fix: set up ewelink virtual switches and buttons, which could not be initialised before
- fix: show rolling doors of type 91 and 258 as not responding, as they are not supported yet
- fix: show a garage door, gate or lock as open when the cloud gives no answer to an open command
- fix: let a moving rf blind, door or window go back to where its movement started
- fix: do not show a simulated valve as in use after the command to open it has failed
- fix: do not turn on a zigbee radiator valve that is off when its temperature is changed
- fix: let the api accept an ewelink password that has a colon in it
- chore(deps): dependency updates

## v12.20.7 (2026-12-29)

### Changed

- fix: show no response for sensors too when the connection to ewelink is gone for a while
- chore(deps): dependency updates

## v12.20.6 (2026-12-29)

### Changed

- fix: do not send a garage door, gate or lock command twice when the first may have arrived
- fix: do not show a garage door, gate or lock as closed when it may have opened without an answer
- fix: show no response for cloud devices when the connection to ewelink is gone for a while
- docs: say that the internal api sends the ewelink username and password without encryption

## v12.20.5 (2026-12-29)

### Changed

- docs: use the new certified by homebridge badge in the readme
- fix: only add the button service for mini r3/r4 models (#811) (@dnicolson)
- fix: keep trying to connect after a short network fault or an ewelink server error
- fix: get a new token when the web socket login is refused, and space out the retries
- fix: reopen the web socket when it stops answering pings
- fix: read which devices are online again after the web socket reconnects
- fix: show volts and amps to two decimal places in eve, as with watts
- fix: report a new ip address of a device once, and leave an address set by the user alone
- fix: do not close a simulated valve early, and count its remaining time down
- fix: keep a lock unlocked in homekit while its door is open, when the door sensor is hidden
- fix: let a garage door be closed again after a command to it has failed
- fix: let homekit close a door that was open when homebridge restarted, with two garage doors
- fix: keep trying to close a simulated valve when the command to close it fails
- fix: still close a simulated valve after its run time when homebridge has restarted
- fix: keep trying to close a zigbee valve when that fails, or its time ran out during a restart
- fix: turn a th heater or thermostat off while its probe gives no temperature
- fix: keep trying to start when ewelink answers with a server error in its reply
- fix: do not turn the plugin off when the local network is not ready at startup
- fix: stop a crash when a device sends an update and its accessory could not be set up
- fix: keep the accessories when the login is missing or no device list is received
- fix: leave the secret part of an rf sensor's web address out of the log
- fix: turn a th cooler, humidifier or dehumidifier off while its probe gives no reading
- fix: let each of four garage doors finish moving when another door is used
- fix: show a garage door that was moving when homebridge stopped as open or closed after a restart
- fix: refuse commands for a restored accessory until its device is set up
- fix: keep the accessories of a multi-channel device shown as outlets when homebridge restarts
- fix(heater): turn a device shown as a heater or cooler off when its temperature sensor is lost
- fix: show a door or sensor that changed while the web socket was down
- fix: let a garage door with a sensor be closed again when it did not get there
- fix: do not show a lock as locked while its sensor says that the door is open
- fix: keep showing a leak that started before homebridge did, or was reported late
- fix: do not use a change of one channel for another on a simulated valve or tap
- fix: close the valve of a switch and valve accessory when its run time is over
- fix: keep a garage door closed when its sensor only said open for a moment
- fix: show a press on an rf remote button that has no settings of its own
- fix: do not show a garage door as closed after opening it when its sensor is silent
- fix: close a zigbee valve in time also when homebridge stopped by a power cut
- fix: do not use the old cloud state of a device that only works on the home network
- fix: turn a heater or cooler off at its target when only the home network reaches it
- fix: do not show a garage door as open when its sensor cannot be heard
- fix: let each zigbee contact sensor be used for a garage door or lock
- fix: keep an open garage door shown as open after a power cut
- fix: show a relay used as a heater, cooler or humidifier as on when it is turned on by hand
- fix: put an eachen garage door or gate back to its old state after a failed command
- fix: keep the time limit of a zigbee water valve when the answer to its command is lost
- fix: do not show a garage door as closed when it was opened again while it closed
- fix: do not show a relay used as a heater, cooler or humidifier as running after it went off
- fix: do not repeat an old button press after the web socket reconnects
- chore(deps): dependency updates

## v12.20.4 (2026-12-27)

### Changed

- fix: correct elapsed position in timed covering simulations (#829) (@tomlesbrc)
- fix: correct the radio blind, door and window position, and stop them once on target (#827)
- fix: serialize relay commands in timed covering simulations (#830) (@tomlesbrc)
- fix: control a dualr3 and other power models shown as one garage door, lock, tap and more
- fix(light): switch the mini-dim on and off, and send and read its brightness over lan (#831) (@woeperbe)
- chore(deps): dependency updates

## v12.20.3 (2026-11-23)

### Changed

- fix(zigbee): show a curtain moved with its own remote as stopped, not opening or closing
- chore(deps): dependency updates

## v12.20.2 (2026-11-22)

### Changed

- fix(light): send the new colour, not the old one, when home sets hue and saturation together
- fix(light): send a colour again when home goes back to it from white
- fix(diffuser): send a change of the light's saturation alone
- chore(deps): dependency updates

## v12.20.1 (2026-11-21)

### Changed

- fix: hide the humidity sensor for the temperature-only wts01 probe (#819)
- fix: suggest keeping the leading 0 when a phone number login is refused with 10014 (#818)
- fix: let home save automations on the switchman r5 buttons (#820)
- fix: log the switchman r5 button name on a press, not the whole characteristic (#820)
- chore(deps): dependency updates

## v12.20.0 (2026-11-14)

### Changed

- feat(fan): add an option to show ifan speed as a percentage, so siri's levels work (#551)
- fix(api): send fan speeds on the fan's own scale, so medium no longer turns it off
- ci: update github actions to their latest versions (#809)
- fix: keep the decimals of a power reading, so 5.5w is no longer shown as 6w
- fix(zigbee): stop curtain motors showing no response while they are online (#810)
- fix(zigbee): read the curtain motor's position, so home stops showing it opening (#810)
- fix(zigbee): keep a curtain motor shown as a garage door in step with its door
- fix(zigbee): flip the zbu-curt-7006 position, which counts 0 as open (#810)
- fix: stop live updates dropping readings like light level, child lock and fan oscillation
- fix: show power readings on the 226 and 7032 when they are shown as an outlet
- fix: read inched power devices in hundredths, so a powr316 or s61 no longer shows 5500w for 55w
- fix: log in again when the cloud reports an expired token, so group commands keep working
- feat(zigbee): add the snzb-02b and snzb-02m temperature and humidity sensors
- feat(zigbee): add the snzb-06p24 presence sensor, with occupancy and light level
- feat(zigbee): add the mini-zb1gp switch, with power readings
- feat: add the mini-1gsp switch, with power readings
- feat: add the nspanel86pb relay, as a two-channel switch
- feat(zigbee): add the second generation trvzb radiator valve, on the existing thermostat
- feat(zigbee): add the swv-zf2e two-zone irrigation valve, with a valve for each zone
- feat: show pm2.5 and pm10 on the air quality sensors that measure them
- fix(zigbee): show a curtain motor at rest after a restart, not stuck opening (#810)
- fix: log the state each device starts from in debug mode, to trace a wrong start (#810)
- fix(zigbee): ignore the stale position the cloud keeps for a zbu-curt-7006 (#810)
- fix(rf): set up a curtain shown as a blind, door or window, which failed to start
- fix: accept the zigbee multi channel model the settings offer, without a false warning
- fix(lan): send the channels a scene changes on one switch as one request (#817) (@mzsoliman)
- chore: leave CLAUDE.md out of the published package
- feat(zigbee): add the tp-wgzba wall thermostat, with heat and auto modes
- feat(zigbee): warn when a curtain motor's end positions were never set (#810)
- fix: say which server and login type the http login uses, in debug mode (#818)
- fix: show the sonoff sc's light level the right way up, as 1 is its brightest
- fix: grade the sonoff sc's dust level with the bands its protocol gives
- fix: stop a plug's total energy in eve growing 10 times too fast
- fix: keep a pale colour pale when a uiid 104 bulb or the diffuser reports it
- fix: switch a circuit breaker set as inched with true, as its protocol asks
- feat: add the uiid 294 two-way metering socket, with power readings
- feat: add the uiid 163 four-channel remote switch, like its one to three channel siblings
- fix: control a uiid 52 light with the state and channel values its protocol uses
- feat: show the three-speed humidifier's humidity and temperature, and warn when its tank is empty
- feat: dim the sonoff b1 and set its white tone, as its protocol allows in white mode
- feat: show the mini-1gsp's wall switch presses as a button when its relay is separated
- fix: turn all four channels of a four-channel power switch from its main tile
- feat: add the uiid 289 and 290 matter metering switches, with power for each channel
- ci: publish releases with node.js v26, the current lts
- chore(deps): dependency updates

## v12.19.0 (2026-10-18)

### Changed

- feat(zigbee): add the snzb-03pr2 presence sensor, with occupancy and light level
- feat(zigbee): add the snzb-09p indoor siren, as a switch that sounds the alarm
- chore(deps): dependency updates
- fix: match multi-channel updates by outlet, so a partial update changes the right channel (#804)

## v12.18.3 (2026-08-11)

### Changed

- fix: keep saving eve history for a device with a slash in its name
- fix: write eve history atomically, so an interrupted write cannot corrupt it
- fix: recover from an unreadable eve history instead of retrying forever

## v12.18.2 (2026-08-09)

### Changed

- chore: exclude test files and the test config from the published package
- fix: restore debug logging when the plugin runs in a child bridge
- fix: only turn adaptive lighting off when a colour is genuinely chosen elsewhere
- fix: send a colour change when only the saturation moves, and mend the al cleanup
- fix: follow the saturation on the b1 bulb, in both directions
- fix: explain a port clash on the built-in api instead of crashing the bridge
- fix: survive a network change on the lan discovery socket instead of crashing the bridge
- fix: set a garage's sensor up after the garage, so it gets its open and closed feedback
- fix: make the per-device logging override settable, and drop the debug option that never was
- fix: move the two-door garage one door at a time, so the second is not cut short
- fix: stop the lan discovery printing straight to the console, whatever the log level
- fix: trigger rf sensor channels one at a time, so the reset delay is actually waited on
- fix: reject an operation or sensor time so large it would make the reset timer fire immediately
- fix(zigbee): stop forcing debug logs on zigbee motors, which ignored the logging setting
- test: record what every device handler builds, so a refactor can be shown to change nothing
- fix: honour the per-device logging setting on groups and the zigbee water valve
- fix(zigbee): read the snzb-02ld temperature as degrees, so 18.4c stops showing as 0.18c
- test: check the device handlers against payloads real devices sent
- chore(deps): dependency updates

## v12.18.1 (2026-08-02)

### Changed

- chore: add a test setup with tests for the shared helper functions
- chore(github): run the build and tests in ci, on node 22, 24 and 26
- chore: use the same lint setup across every plugin
- chore: add a changelog:sync script to populate the pending section from the commits
- chore: count a repeated commit subject once when syncing the changelog
- chore(github): check the changelog against the commits in ci
- chore(deps): dependency updates
- docs: add node 26 to the supported node versions

## v12.18.0 (2026-07-27)

### Changed

- feat(ui): add a remove all devices action to the my devices tab
- fix(schema): declare required fields the standard way so the homebridge ui stops reporting a config validation failure
- chore: declare the supports-hap transport keyword for the homebridge ui
- chore(deps): dependency updates

## v12.17.0 (2026-07-25)

### Changed

- fix: fire the button press for R5 and SwitchMan scene controllers when the action time arrives as a number, so HomeKit sees the press (#762)
- feat(ui): add, remove and hide devices from the config via the my devices tab
- style(ui): standardise the custom ui layout and sync the support tab with the readme
- chore(deps): dependency updates

## v12.16.2 (2026-07-18)

### Changed

- chore(deps): dependency updates

## v12.16.1 (2026-07-17)

### Changed

- fix: restore roller shutters on the dualr3 lite in motor mode (#778) (@Jerry-sch)
- fix: ignore repeat commands sent to the zigbee water valve (#778) (@Jerry-sch)
- fix: stop stale valve state echoes overriding a newer command (#778) (@Jerry-sch)

## v12.16.0 (2026-07-16)

### Changed

- chore: remove the looking-for-maintainers message
- feat: add support for the snzb-01m zigbee button (7039)
- feat: add support for the wireless temperature and humidity sensor (242)
- feat: add support for the three gear fan (17)
- feat: expose the light level on the snzb-03p and snzb-06p sensors (7002/7016)
- feat: add power readings for outlets reporting phase values (226)
- feat: add power readings for the mini dimmer (277)
- feat: expose the spm-4relay sub units as multi channel outlets with power readings (130)
- feat: expose the dust and light levels on the sonoff sc (18)
- feat: add a child lock control for the trvzb radiator valve (7017)
- feat: expose the wall button presses on the mini r3/r4 for detached relay setups (138)
- fix: correct the multi channel format and add power readings for the s60zbtpf zigbee outlet (7032)
- fix: stop treating the dualr3 lite as a power monitoring device (165)
- fix: time out stalled http requests so device fetching cannot hang forever (#788) (@glenmarks-hub)
- fix: apply the request timeout to the login request too (#788)
- fix: use the switch_00 param for the swv-zne irrigation valve (7047) (#778)
- chore(github): update the setup-node action to v7

## v12.15.2 (2026-07-14)

### Changed

- fix: never pass external accessories to the homebridge cache so saving no longer fails

## v12.15.1 (2026-07-13)

### Changed

- fix: do not drop the co2 param from incoming device updates (#784)
- feat: add support for the SONOFF Zigbee irrigation valve (7047) (#778)

## v12.15.0 (2026-07-12)

### Changed

- feat: add a per-device `invertGarageState` option to swap the reported open/closed state on garage doors without a contact sensor (#787)
- feat: add support for UIID 20006 dimmable LED controller (#780), the SONOFF AirGuard TH sensor (7038) (#767) and the SONOFF MINI DUO 2-gang switch (7040) (#768)
- chore: update `actions/checkout` workflow action to v7
- chore: remove stray `exit 1` from the deprecation workflow script
- chore: dependency updates
- docs: note homebridge v2 support in the prerequisites

## v12.14.1 (2026-06-03)

### Changed

- fix(garage-one): send single-outlet payload on switchSCM devices (#774) (@nico81)
- fix(ws): do not retry sendUpdate on timeout (#775) (@nico81)
- fix(platform): do not serialize hidden accessories to the cache
- chore: dependency updates

## v12.14.0 (2026-05-05)

### Changed

- dependency updates

## v12.13.0 (2026-04-12)

### Changed

- feat: implement `ZBM5-1C-80/86` and `ZBM5-3C-80/86`
- chore: dependency updates

## v12.12.0 (2026-04-09)

### Changed

- fix: replace `Math.random()` nonce generation with `crypto.randomBytes()`
- fix: filter glitched sensor readings
- fix: LAN packet parse errors
- fix: ws 406 auth re-login with backoff
- fix: ws dispatch fallback hosts
- fix: ws command timeout and retry
- fix: LAN retry on `ECONNRESET`
- perf: LAN commands bypass queue
- feat: add new device UIIDs
- fix: POWR3 `operSide` parameter
- fix: dimmer brightness requires switch on
- feat: curtain mid-movement stop
- feat: `offlineAsOff` for switches and outlets
- fix: RF button `ConfiguredName` display
- fix: LAN `operSide` passthrough
- fix: zigbee multi-channel send all channels
- fix: button event deduplication via `trigTime`
- fix: ws minimum interval between messages
- fix: MINI-DIM brightness params
- fix: ws unmatched response device updates
- fix: skip stale zigbee `subDevRssi` updates
- fix: zigbee motion reset on bridge offline
- fix: TRVZB firmware type coercion
- fix: UIID 104 `ltype` undefined in params
- fix: ws reconnection exponential backoff
- perf: in-memory temperature cache for simulations
- feat: LAN discovery summary logging
- fix: cover position boundary clamping
- fix: HTTP 401 automatic token refresh
- fix: clean stale services on category change
- feat: `sledonline` LAN power monitoring trick
- feat: T5 (UIID 211) cover motor mode
- fix: clear command queue on shutdown
- fix: switches array bounds checking
- fix: guard `accessory.control` access
- fix: async forEach to for...of loop
- fix: `getHost()` unbounded recursion limit
- fix: cap energy readings array size
- refactor: replace per-device shutdown listeners with `destroy()`
- feat: add UIID 52 CCT light support
- fix: simulation switches array bounds
- fix: audit fixes from code review
- chore: dependency updates
- feat: UIID 276 power monitoring support
- fix: suppress warnings for UIIDs 204, 223, 20000
- fix: SNZB-06P occupancy sensor `human` param
- fix: UIID 226 boolean switch format
- feat: add UIID 216 gate controller
- fix: TRVZB auto mode and target temp
- chore: remove official support for node 20

## v12.11.1 (2026-04-05)

### Changed

- fix: wrong parseInt radix in channel name lookup
- fix: undefined variable in apiPort config check
- fix: copy-paste errors in RGB color comparison
- fix: color temp diff always zero in adaptive lighting
- fix: hue cache overwritten to zero on CT update
- fix: panel channel 2 returning channel 1 state
- fix: wrong characteristic in outlet-multi cleanup
- fix: incorrect bit shifts in DNS header parsing
- fix: missing await in group update request
- fix: fakegato unsubscribe removing wrong service
- fix: fakegato immediate callback missing averaging
- fix: string radix in fakegato toString call
- fix: incorrect unit casing in eve characteristic
- dependency updates + code lint fixes

## v12.11.0 (2026-02-28)

### Added

- support more models
  - `7029`, `7033`, `20001`, `20004`

### Changed

- dependency updates + maintenance

## v12.10.0 (2026-02-16)

### Added

- support zigbee e27 bulb (18w), with UIID `7009`

### Changed

- updated dependencies + lint rules
- update workflow action versions
- fix deprecate past releases script

## v12.9.0 (2026-01-27)

### Changes

- determine debug mode from `-D` flag
- updated dependencies
- feat: adds support for SAWF-08P (#729) (@say4n)
- updated dependencies + lint rules

## v12.8.0 (2025-12-05)

### Changes

- feat: add support for Virtual Switch (UIID 264) and Virtual Button (UIID 265)
- support more devices
- update readme badges (use `shields.io`)
- update workflows and npm publish via oidc
- updated dependencies

## v12.7.0 (2025-09-19)

### Changes

- dependency updates
- added new devices

## v12.6.2 (2025-07-24)

### Changes

- dependency updates

## v12.6.1 (2025-07-18)

### Other Changes

- add maintainer message

## v12.6.0 (2025-07-13)

### Notable Changes

- fix custom plugin config modal styles in ui 5
- fix eve characteristics for hb 2
- fix custom characteristics for hb 2

### Other Changes

- fix plugin name in release workflow
- add permissions to workflows
- improvements to the deprecate workflow

## v12.5.0 (2025-07-12)

⚠️ This plugin no longer officially supports Node `v16` and `v18`, however there is no reason why it shouldn't work on these versions.

### Notable Changes

- set `strictValidation` to `true` in the config schema file

### Other Changes

- github repo maintenance

## v12.4.1 (2025-03-22)

### Changed

- updated dependencies

### Fixed

- fix hap-nodejs permissions for hb2

## v12.4.0 (2025-02-24)

### Added

- add support for Zigbee Smart Water Valve (SWV-BSP) (#646) (@etienne678)
- models with UIIDs `226` and `7010`

### Changed

- updated dependencies

## v12.3.3 (2024-10-12)

### Changed

- added `homepage` to `package.json`
- updated dependencies

## v12.3.2 (2024-10-12)

### Changed

- Support node 22
- Bump `node` recommended versions to v18.20.4 or v20.18.0 or v22.9.0

### Fixed

- fixed cases where the plugin would crash when a device update fails

## v12.3.1 (2024-07-15)

### Changed

- Updated `eslint` and use new code style

### Fixed

- fix `hap-nodejs` api refs

## v12.3.0 (2024-07-13)

### Added

- Support for ZigBee Bridge Ultra with UIID `243`
- Support for Sonoff TX-4 Ultimate with UIID `212`

## v12.2.1 (2024-07-13)

### Changed

- Fixed for `hap-nodejs` v1.0.0
- Updated dependencies
- Bump `node` recommended versions to v18.20.4 or v20.15.1

## v12.2.0 (2024-03-27)

### Added

- Support for ZigBee occupancy sensor with UIID `7016`
- Support for ZigBee thermostat with UIID `7017`

### Changed

- Changed Rotation Speed characteristic for Fans from percentage to levels (#534) (@vadimpronin)
- Bump `node` recommended versions to v18.20.0 or v20.12.0
- Updated dependencies

### Fixed

- Fix UIID 182/190 power readings

## v12.1.0 (2023-12-16)

### Added

- Support for ZigBee button with UIID `7000`
- Support for ZigBee switch with UIID `7005`

### Changed

- Added plugin display name
- Don't overwrite the IP of a LAN device if it reports a different IP
- Bump `node` recommended versions to v18.19.0 or v20.10.0
- Updated dependencies

## v12.0.0 (2023-10-24)

### Added

- Support for ZigBee motor device with UIID `7006`
- Brightness and colour support for light device with UIID `173`

### Changed

- Updated dependencies
- Bump `node` supported versions to v18.18.2 or v20.8.1

### Removed

- Support for node 16

## v11.0.2 (2023-08-28)

⚠️ Note this will be the last version of the plugin to support Node 16.
- Node 16 moves to 'end of life' on 2023-09-11 ([more info](https://nodejs.org/en/blog/announcements/nodejs16-eol))
- This is in-line with the Homebridge guidelines on supporting node versions ([more info](https://github.com/homebridge/homebridge/wiki/How-To-Update-Node.js/))
- If you are currently using Node 16, now is a good time to upgrade to Node 18 or 20 (see the link above for more info)

### Changed

- Update `axios` to `v1.5.0`

## v11.0.1 (2023-08-19)

### Changed

- Bump `node` recommended versions to v16.20.2 or v18.17.1 or v20.5.1
- Some code refactoring

## v11.0.0 (2023-07-24)

### Added

- Support for `B02-BL`
- Support for `SONOFF SNZB-02D`
- Support for devices with UIID `191` with LAN mode
- Support for devices with UIID `7014`

### Breaking

- Remove official support for Node 14
- Remove option to disable plugin - this is now available in the Homebridge UI
- Remove option for debug logging - this will be enabled when using a beta version of the plugin
- Remove individual accessory logging options to simplify the config

### Changed

- Bump `homebridge` recommended version to v1.6.0 or v2.0.0-beta
- Bump `node` recommended versions to v16.20.1 or v18.17.0 or v20.5.0
- Updated dependencies

## v10.4.0 (2023-01-07)

### Added

- Expose a Sonoff D1 or KING-M4 as a fan accessory type
- Improved support for SwitchMan devices (Sonoff R5)

### Changed

- Bump `axios` to v1.2.2
- Bump `homebridge` recommended version to v1.6.0 or v2.0.0-beta
- Bump `node` recommended versions to v14.21.2 or v16.19.0 or v18.13.0

### Fixed

- Power readings for POWR320 now show correctly

## v10.3.0 (2022-11-11)

### Added

- Support NSPanel Pro (as a temperature sensor) [UIID 195]

### Changed

- Bump `node` recommended versions to v14.21.1 or v16.18.1 or v18.12.1
- Bump `ws` to v8.11.0

## v10.2.0 (2022-10-09)

### Added

- Support devices with UIID 173 (Sonoff L3)
- Support devices with UIID 3258 (Zigbee RGBW light)
- Work-in-progress for devices with UUIDs:
  - 130 (SPM sub-unit)
  - 174 (SwitchMan devices)
  - 1514 (Zigbee motor controller)

### Changed

- Allow for node v18.10.0
- Update axios to `v1.1.2`

### Fixed

- Incorrectly exposing Sonoff M5 devices as programmable switches

## v10.1.0 (2022-09-25)

### Added

- Support devices with UUID 128 (SPM Main Unit)
- Support devices with UUID 154 (DW2-Wifi-L)
- Support devices with UUID 168 (Zigbee Bridge Pro)
- Support devices with UUID 190 (POWR316/POWR316D/POWR320D)
- Work-in-progress for devices with UUIDs:
  - 130 (SPM sub-unit)
  - 174 (SwitchMan devices)
  - 173 (Sonoff L3)
  - 1514 (Zigbee motor controller)
  - 3258 (Zigbee RGBW light)

### Changed

- Correct parameters for `updatePlatformAccessories()`
- Bump `node` recommended versions to v14.20.1 or v16.17.1
- Bump `ws` to v8.9.0
- Updated dev dependencies

## v10.0.0 (2022-07-08)

⚠️ After updating to this version:
  - Each time you start the plugin, you will be logged out the eWeLink app, and so I would recommend:
    - Creating a new eWeLink account, and sharing your devices to this new account
    - **Most importantly**, you should use your **main** account with the plugin, and login to the eWeLink app with your shared account

### Added

- Use a custom eWeLink APPID and APPSECRET if needed

### Changed

- Bump `node` recommended versions to v14.20.0 or v16.16.0

## v9.1.0 (2022-07-07)

⚠️ This update may remove some devices from your Homebridge instance. Unfortunately this is out my control. See [this link](https://github.com/homebridge-plugins/homebridge-ewelink/issues/385#issuecomment-1176457283).

### Added

- Support for Sonoff TH Elite

### Changed

- Bump `ws` to v8.8.0
- Updated dev dependencies

## v9.0.1 (2022-06-08)

### Changed

- Bump `node` recommended versions to v14.19.3 or v16.15.1

### Fixed

- A potential issue showing errors in the logs

## v9.0.0 (2022-05-29)

### Potentially Breaking Changes

⚠️ The minimum required version of Homebridge is now v1.4.0
⚠️ The minimum required version of Node is now v14

### Changed

- Changed to ESM package
- Bump `node` recommended versions to v14.19.3 or v16.15.0

## v8.15.0 (2022-05-02)

### Added

- **New Devices**
  - Sonoff S40
- **New Log Languages**
  - Thai (thanks [@tomzt](https://github.com/homebridge-plugins/homebridge-ewelink/pull/367))
- **Configuration**
  - `offlineAsOff` option for light devices - enable to show offline devices as 'off' in Homebridge/HomeKit

### Changed

- Bump `axios` to v0.27.2
- Bump `ws` to v8.6.0
- Bump `node` recommended versions to v14.19.1 or v16.15.0

## v8.14.0 (2022-04-17)

### Added

- **New Devices**
  - Sonoff B05-BL-A19 bulbs (UIID 136 devices) (also supports LAN mode)
  - Sonoff MINIR3 (UIID 138 devices) (also supports LAN mode)
  - Sonoff S-Mate (UIID 177 devices) as a Stateless Programmable Sensor

## v8.13.2 (2022-04-03)

### Changed

- Updated dependencies

## v8.13.1 (2022-03-20)

### Changed

- Bump `axios` to v0.26.1
- Bump `node` recommended versions to v14.19.1 or v16.14.2

## v8.13.0 (2022-02-23)

### Added

- Support DUALR3 Lite

### Changed

- Bump `axios` to v0.26.0

## v8.12.0 (2022-02-12)

### Added

- Option to disable the timer for irrigation valve simulations
- Power information to supported devices in internal API
- Target temperature threshold for TH-heater simulation, see #346

### Changed

- Bump `node` recommended versions to v14.19.0 or v16.14.0
- Bump `homebridge` recommended version to v1.4.0
- Bump `ws` to v8.5.0

## v8.11.2 (2022-01-23)

### Changed

- Bump `axios` to v0.25.0

### Fixed

- Fix LAN mode support for iFan04

## v8.11.1 (2022-01-15)

### Changed

- Bump `ws` to v8.4.2

### Fixed

- `undefined` log message on web socket error

## v8.11.0 (2022-01-13)

### Added

- Option to ignore eWeLink homes by ID (IDs will be displayed in the log when plugin starts)

### Changed

- Bump `node` recommended versions to v14.18.3 or v16.13.2
- Bump `ws` to v8.4.1

### Fixed

- Minor colour temperature issue for Mangotek RLD60C0E27 (UIID 33)

## v8.10.0 (2022-01-07)

### Added

- **New Devices**
  - Support for Mangotek RLD60C0E27 light (devices with UIID 33)
  - Support for Zigbee Smoke Sensors (devices with UIID 5026)

### Fixed

- Plugin crash for older versions of Homebridge

## v8.9.1 (2022-01-05)

### Changed

- Plugin will log HAPNodeJS version on startup
- Bump `homebridge` recommended version to v1.3.9

## v8.9.0 (2021-12-27)

### Added

- Option to show both 'Heat' and 'Cool' modes for the TH10/16 thermostat simulation

## v8.8.0 (2021-12-21)

### Added

- **New Devices**
  - Support for SwitchMan M5 (1/2/3 Gang)
  - Support for Sonoff NSPanel
- **Simulations**
  - Expose a single-channel device as a `Heater` or `Cooler` accessory type, using the current temperature value from another eWeLink, Govee or Meross sensor (Govee and Meross sensors will not work with HOOBS)
  - Current temperature values from sensors will be cached in the homebridge storage directory to allow my other plugins to create `Heater` and `Cooler` accessories with the temperature values
- **eWeLink Groups**
  - Expose eWeLink groups as HomeKit switches

### Changed

- Some config options rearranged for easier access
- Bump `ws` to v8.4.0

## v8.7.1 (2021-12-09)

### Fixed

- Show 'Hide Channels' and 'Inched Channels' in config schema form even when no 'Show As' is selected

## v8.7.0 (2021-12-08)

### Added

- Support Sonoff L2
- Expose a single or multi-channel generic switch as a `Audio Receiver`, `Set Top Box` or `Streaming Stick` HomeKit category types
  - The accessory will need to be published as an external accessory meaning it will need to be added separately to HomeKit
- Expose an Eachen GD-DC5 as a lock simulation

### Changed

- Bump `homebridge` recommended version to v1.3.8
- Bump `node` recommended versions to v14.18.2 or v16.13.1
- Bump `ws` to v8.3.0

### Fixed

- Potential uncaught errors updating subdevices of an RF bridge

## v8.6.0 (2021-11-18)

### Added

- The plugin will now retrieve devices from **all** your homes in your eWeLink account
- Expose an RF Bridge `curtain` device type as a HomeKit `WindowCovering`, `Door` or `Window` accessory simulation
- Expose a TH10/16 as a `Thermostat` device type

### Fixed

- An issue initialising a 2-Garage-Door simulation

## v8.5.0 (2021-11-03)

### Added

- Ability to use a contact sensor simulation to show the correct state of a garage door/lock simulation

## v8.4.2 (2021-10-31)

### Changed

- Bump `node` recommended versions to v14.18.1 or v16.13.0
- Bump `axios` to v0.24.0

## v8.4.1 (2021-10-20)

### Changed

- Some small changes to Fakegato debug logging

### Fixed

- An Eve app 'no data' gap for garage and contact sensor devices when restarting the plugin

## v8.4.0 (2021-10-16)

### Added

- Expose a single or multi-channel device as a gate type (shown as garage door)
  - If you use the Home app to open the door, it will then automatically close after a configured number of seconds

### Changed

- `disableNoResponse` will be set to `true` by the plugin when using in LAN mode
- Recommended node versions bumped to v14.18.1 or v16.11.1
- Recommended Homebridge bumped to v1.3.5
- Bump `axios` to v0.23.0

### Fixed

- An error when trying to unregister a hidden accessory from Homebridge

## v8.3.6 (2021-10-01)

### Changed

- Bump `ws` to v8.2.3

## v8.3.5 (2021-10-01)

### Changed

- Bump `axios` to v0.22.0

## v8.3.4 (2021-09-30)

### Changed

- Recommended node versions bumped to v14.18.0 or v16.10.0

## v8.3.3 (2021-09-14)

## Fixed

- Fixed an issue where an irrigation valve simulation would not turn off after the set time

## v8.3.2 (2021-09-09)

### Changed

- `configureAccessory` function simplified to reduce chance of accessory cache retrieval failing
- Bump `axios` to v0.21.4
- Bump `ws` to v8.2.2

## v8.3.1 (2021-09-05)

### Changed

- Recommended node version bumped to v14.17.6
- Bump `axios` to v0.21.3
- Bump `ws` to v8.2.1

## v8.3.0 (2021-08-26)

### Added

- Support for KingArt KING-Q1 garage door device
- Expose KingArt KING-Q4 device as a `Window` or `Door` HomeKit accessory type
- Custom Eve characteristic to invert status of inched switch without sending a command to device

### Changed

- 'Status By Inching' switches will no longer revert to 'off' when Homebridge is restarted

## v8.2.1 (2021-08-22)

### Changed

- Bump `ws` to v8.2.0

### Fixed

- An issue preventing DUALR3 from initialising
- Fix for uiid `112`

## v8.2.0 (2021-08-22)

### Added

- Support for UIIDs `138` `139` `140` `141`

## v8.1.0 (2021-08-17)

### Added

- `inchChannels` option for multi-channel switches and outlets (where the plugin will set on/off status based on inching)
- `language` option to have the plugin log in French, thanks to @jp-lno

## v8.0.2 (2021-08-12)

### Changed

- **Platform Versions**
  - Recommended node version bumped to v14.17.5

## v8.0.1 (2021-08-04)

### Changed

- Improved battery calculations for DW2 sensors

## v8.0.0 (2021-07-29)

### Important Note

- Your Accessory Simulations will stop working with this update if you have not re-set them up in the appropriate device configuration sections.
- **There is no longer a separate Accessory Simulations section**
- It is recommended to re-setup your simulations **before** updating to this version

### Added

- **Single Channel Devices**
  - Option to configure a single channel device to set its status based on device inching
- **DUALR3 Motor Mode**
  - Expose a DUALR3 in motor mode as a `GarageDoorOpener` accessory type
- **Temperature/Humidity Sensor Devices**
  - Option to offset recorded temperature or humidity by a scale factor
- **Configuration**
  - `disableNoResponse` setting to disable marking cloud-offline devices as 'No Response' in HomeKit
  - Plugin will now check for duplicate device ID entries in the config and ignore them

### Changed

- ⚠️ **Platform Versions**
  - Recommended node version bumped to v14.17.4
  - Recommended homebridge version bumped to v1.3.4
- ⚠️ **Accessories**
  - Plugin will now mark cloud-offline devices with 'No Response' by default
  - Plugin will now use HomeKit `Battery` service type instead of `BatteryService`
- **Backend**
  - Plugin will now reattempt initial HTTP connection on `ECONNABORTED` error

### Fixed

- Plugin will correctly update `StatusLowBattery` characteristic with `INT` instead of type `BOOL`

### Removed

- ⚠️ `offlineAsNoResponse` configuration setting - is now default - can be disabled with new `disableNoResponse` setting
- ⚠️ `ignoredDevices` configuration setting - now use the `ignoreDevice` option in the device type sections
- ⚠️ `groups` configuration setting - now use the `showAs` option in the device type sections

## v7.1.0 (2021-07-10)

### Added

- **New Devices**
  - Support for Zigbee multi-channel devices

### Changed

- **Homebridge UI**
  - `label` field now appears first in the device configuration sections
  - A device can now be ignored/removed from Homebridge by the `ignoreDevice` setting in the device configuration sections
- Bump `ws` dependency to v7.5.3

## v7.0.2 (2021-07-08)

### Changes

- Revert node version bump to v14.17.3 (back to v14.17.2)

### v7.0.1 (2021-07-08)

### Changes

- Device model in configuration will be validated

### Fixed

- An issue preventing garage doors and locks with a defined sensor from initialising

## v7.0.0 (2021-07-08)

### Important Notes

- This release includes breaking changes (denoted below with a ⚠️), so take note especially if:
  - You use the plugin in LAN-only mode,
  - You have Sonoff devices exposed as Outlet accessories, or
  - You use Accessory Simulations

### Added

- **LAN Mode (without eWeLink credentials)**
  - The plugin now supports removing eWeLink credentials from the config when in LAN mode. It is important to read about this feature before enabling it - [read more](https://github.com/homebridge-plugins/homebridge-ewelink/wiki/Connection-Methods#lan-mode-without-ewelink-credentials)
- **Homebridge UI**
  - Device-specific settings will show and hide depending on the new 'Device Model' (`deviceModel`) option
  - This showing/hiding of options will hopefully be available in the HOOBS UI soon
- **Accessory Logging**
  - `overrideLogging` setting per device type (to replace the removed `overrideDisabledLogging`), which can be set to (and will override the global device logging and debug logging settings):
    - `"default"` to follow the global device update and debug logging setting for this accessory (default if setting not set)
    - `"standard"` to enable device update logging but disable debug logging for this accessory
    - `"debug"` to enable device update and debug logging for this accessory
    - `"disable"` to disable device update and debug logging for this accessory
- **Startup Logging**
  - An accessory warning if a manually configured IP is different from the discovered IP
  - An accessory warning if a shared device is used over the cloud
  - An accessory warning if a cloud-device is reported offline
- **No Response Status**
  - Added a global setting `offlineAsNoResponse` to mark cloud-offline accessories as 'No Response' in HomeKit
- **Power Readings**
  - Power readings (via Eve app) now visible for accessories when exposed as `Switch`
- **DUALR3 Devices**
  - Support for LAN mode control for DUALR3 in motor mode
  - Power readings (via Eve app) available when in motor mode
  - Option to expose as a `WindowCovering`, `Window` or `Door` accessory type when in motor mode
- **iFan Devices**
  - Support for LAN mode and ability to specify a manual IP
- **TH10/16 Devices**
  - Support for LAN mode for all Accessory Simulations and ability to specify a manual IP
- **RF Bridge Devices**
  - Ability to change sensor type and other configurable options without the need to re-add the accessory
  - Configuration option `resetOnStartup` to reset the subdevices, useful when adding/removing subdevices to the bridge
  - Added option to specify a manual IP for an RF Bridge
  - Added option to expose an RF sensor device as a `Doorbell` accessory type
  - Added option to expose an RF sensor device as a `StatelessProgrammableSwitch` accessory type
- **Light Devices**
  - Remove Adaptive Lighting feature from a device by setting the `adaptiveLightingShift` to `-1`
- **Zigbee Button Devices**
  - Comparison of trigger time against notification time to reduce duplicate accessory updates
  - Will no longer request current state when coming back online to reduce duplicate accessory updates
- **Zigbee Switch Devices**
  - Option to expose as an `Outlet`
- **Humidity Sensor Devices**
  - Config option to offset the recorded humidity (%RH) for devices that report this
- **Accessory Simulations**
  - Expose a generic single/multi-channel device as a `Doorbell` accessory
  - Expose a generic single/multi-channel device as a `StatelessProgrammableSwitch` accessory
  - Added the option of using a DW2 or Zigbee contact sensor to determine _Locked_ and _Unlocked_ state for lock simulation
  - Power readings (via Eve app) visible for simulations when using a DUALR3 device
- **New Devices**
  - Support for Zigbee leak sensors
  - Support for device with eWeLink UIID 67 _RollingDoor_

### Changed

- **LAN Mode**
  - ⚠️ If you have the plugin in `lan`-only mode then the plugin will remove any accessories that do not support LAN mode
- **Configuration**
  - ⚠️ The 'Outlet Devices' (`outletDevices[]`) section has been removed from the configuration - you will need to reconfigured these devices within the 'Single Devices' (`singleDevices[]`) section
- **Accessory Simulations**
  - ⚠️ The 'Accessory Simulations' (`groups[]`) section will be removed in a future plugin version - you should now setup your simulations from within the appropriate device type section using the 'Show As' setting
    - Simulations for TH10/16, DW2 and `doorbell`, `p_button` & `sensor` will need to be recreated immediately
    - Garage door, window blind, door, window, valve, tap, lock and switch-valve simulations will continue to work for now but will need to be recreated at some point in the future
  - ⚠️ Eachen GD-DC5 devices no longer need to be setup as a simulation if this deviceModel is chosen in the configuration
- **Outlet Devices**
  - ⚠️ Will now be exposed by default as `Switch`, use the 'Show As' setting to change back to `Outlet` if needed
- **Homebridge UI**
  - More interactive - device configuration will expand once device ID and model entered
  - Device configuration options will now hide/show based on the `deviceModel` field
- **Startup Logging**
  - Accessory configuration options will be logged regardless of logging level
- **iFan Devices**
  - Previous fan speed will be used again after turning off and on
- **Polling**
  - Polling for power/temperature/humidity readings increased to two minutes
  - Polling for power/temperature/humidity readings will be skipped if device is marked as offline
- **Configuration**
  - `sensorTimeDifference` minimum reduced to 5 seconds and default reduced to 60 seconds
- **Dependencies**
  - Recommended node version bump to v14.17.3
  - Bump `ws` dependency to v7.5.2

### Fixed

- An issue preventing controlling a garage door simulation when using a sensor
- An issue with the DUALR3 in motor mode hanging on 'Closing...' or 'Opening...'
- Fixed the multiple notifications when closing an Eachen device garage door
- A `RangeError` error which caused HOOBS bridge to restart

### Removed

- `overrideDisabledLogging` setting for each accessory type
- `outletDevices[]` configuration section
- `switchDevices[].showAsOutlet` removed - use `switchDevices[].showAs` instead
- `ContactSensorState` and other unneeded characteristics from garage (simulation) services

## v6.8.0 (2021-06-14)

### Added

- **Accessory Simulations**
  - Expose a single/multi channel device as any type of sensor
  - Expose a single/multi channel device an _Air Purifier_
  - Expose a TH10/16 device as a _Cooler_
  - Expose a TH10/16 device as a _Humidifier_
  - Expose a TH10/16 device as a _Dehumidfier_
- **LAN Mode**
  - Enabled for TH10/16 (requires firmware 3.5.0)
- **Plugin UI**
  - Show MAC address of accessory in plugin-ui

### Changed

- TH10/16 simulation accessory type change from _Thermostat_ to _Heater_

### Removed

- Remove `setup` config option for simulations as device type is now automatically determined

### Fixed

- Fix a logging issue for the zigbee contact sensor

## v6.7.1 (2021-05-27)

### Fixed

- Fixes an issue with sensors with a garage simulation
- Fixes an issue with TH10/16 devices with web socket timeouts

## v6.7.0 (2021-05-26)

### Added

- Hide a contact sensor from HomeKit when used with a garage door simulation
- Support devices with eWeLink UIID 112, 113, 114

### Changed

- Avoid repeated battery logging for the Sonoff DW2
- iFan logging modifications
- Throw an error when controlling a device when the web socket is closed (avoid queuing updates)
- Recommended node version bump to v14.17.0
- Bump `ws` dependency to v7.4.6
- Use `standard-prettier` code formatting

### Fixed

- Fix internal API auth issue when using a base64 encoded password

## v6.6.0 (2021-05-10)

### Added

- Log internal API requests when in debug mode
- Support querying temperature and humidity values via the internal API

### Changed

- Display temperature and humidity units for the zigbee temperature/humidity sensor in the logs
- Reduce the 'No Response' timeout to 2 seconds
- Update the correct corresponding characteristic after the 'No Response' timeout
- Ensure user is using at least Homebridge v1.3.0
- Update homebridge-ui wiki links to match github readme file

### Removed

- Removed `encodedPassword` and `language` config options
  - The plugin will now initially try the supplied password and if incorrect will attempt another login with a base64 decoded version
- Language option unnecessary until if and when other languages are available

### Fixed

- Fixes an issue where the web socket would not close on plugin shutdown

## v6.5.1 (2021-05-07)

### Changed

- Amendments to internal API endpoints
- Device IP changes will now reflect correctly

### Fixed

- Fixes an initialisation issue with the 'garage' and 'obstruction detection' switch simulations

## v6.5.0 (2021-05-06)

### Added

- Internal HTTP API to query/control the state of certain homebridge-ewelink accessories
  - Options for new configuration setting `apiPort` are:
    - `0` to disable the API (default setting)
    - `1` to enable the API with a random available port (port will be shown in the log)
    - Any higher integer to enable the API on this fixed port
  - Documentation for the API can be seen at the base url (Homebridge IP + API port)

## v6.4.0 (2021-05-04)

### Added

- Power, voltage and current readings for DUALR3 when exposed as outlets
- RF Bridge remote buttons will turn on for 3 seconds in HomeKit when pressed
- Link a Zigbee contact sensor to a single garage door to report the garage door state
- Set a temperature offset for the Zigbee temperature/humidity sensor
- Configuration options to manually set account http host and country code [#249](https://github.com/homebridge-plugins/homebridge-ewelink/pull/249)

### Changed

- Change Sonoff POWR2/S31 polling interval to a fixed 60 seconds
- iFan speed will now log as {low, medium, high}
- Remove 'Outlet In Use' characteristics for outlets that don't support power readings
- Remove Eve power characteristics for outlets that don't support power readings
- More language strings added to separate language file
- Accessory 'identify' function will now add an entry to the log
- Backend refactoring, function and variable name changes

## v6.3.0 (2021-04-28)

### Added

- Support DUALR3 motor mode (as a _WindowCovering_ service)

### Changed

- Remove old _Switch_ services from DUALR3 when in motor mode
- iFan devices now use caching to avoid unnecessary duplicate updates
- Increase ws timeout from 5 to 6 seconds
- Decrease lan-only timeout from 10 to 9 seconds

## v6.2.2 (2021-04-27)

### Changed

- Adjust iFan speed thresholds (now 0% is off, 1-33% is low, 34-66% is medium and 67-100% is high)
- Changed commands for multi-channel devices to only update desired channel (not all channels)
- Pause Adaptive Lighting if device is offline
- Automatically retry eWeLink login on startup in case of certain error codes
- Update package description (remove 'with original firmware' as this is redundant for eWeLink devices)

## v6.2.1 (2021-04-18)

### Changed

- Trim new lines and spaces from password when decoded from base64
- Updated dependencies (`ws`)

## v6.2.0 (2021-04-16)

### Added

- LAN mode for Sonoff RF Bridge

### Changed

- More compact logging for eWeLink 504 error
- Recover accessories from the cache using the UUID
- Reduce WS timeout to 5 seconds to reduce cases of `was slow to respond` HB warning
- Update wiki links in the Homebridge plugin-ui

### Removed

- Remove online/offline status for Zigbee sensor devices

### Fixed

- Fix characteristic NaN warning for `LastActivation`

## v6.1.2 (2021-04-14)

### Fixed

- Remove any existing humidity sensor for TH10/16 if DS18B20 sensor is used

## v6.1.1 (2021-04-13)

### Fixed

- Fixed an unhandled rejection error when controlling certain CCT bulbs

## v6.1.0 (2021-04-12)

### Added

- Support for doorbell model SA-026 (can be exposed as any sensor type as per other RF sensors)
- Updated plugin-ui 'Support' page links to match GitHub readme file

### Changed

- Improvements to RF Bridge:
  - No more characteristic warnings for `LastActivation` for motion and contact sensors
  - Removed logs for 'not triggered' if device has since been triggered again

## v6.0.3 (2021-04-08)

### Fixed

- Revert 'No Response' messages for **DW2** devices as they go on and offline
- Fixed the interval time length for calculating total energy consumption for relevant devices

## v6.0.2 (2021-04-07)

### Changed

- Revert 'No Response' messages for **DW2** devices as they go on and offline

## v6.0.1 (2021-04-07)

### Requirements

- **Homebridge Users**

  - This plugin has a minimum requirement of Homebridge v1.3.3

- **HOOBS Users**
  - This plugin has a minimum requirement of HOOBS v3.3.4

### Changed

- 'No Response' messages for **Zigbee and DW2** devices as they go on and offline
- 'No Response' messages for **all devices** if controlled and unsuccessful (and this status will be reverted after 5 seconds)
- Use the new `.onGet`/`.onSet` methods available in Homebridge v1.3
- Updated README to reflect minimum supported Homebridge/HOOBS and Node versions
- Updated recommended Node to v14.16.1

### Fixed

- Fixes a caching issue with the iFan accessory

## v5.6.0 (2021-03-25)

### Added

- Enter your eWeLink password as a base64 encoded string and use the option `encodedPassword` to let the plugin know ([#223](https://github.com/homebridge-plugins/homebridge-ewelink/issues/223))
- Support for zigbee colour temperature lights (ewelink uiid 1258) ([#222](https://github.com/homebridge-plugins/homebridge-ewelink/issues/222)), including:
  - Ikea Tradfri E14 600 lumen

### Changed

- Improvements to web socket connection: ([#224](https://github.com/homebridge-plugins/homebridge-ewelink/issues/224))
  - On startup, the plugin will wait to connect to the web socket before initialising devices
  - A new web socket address will be requested if the provided address causes errors
  - In particular this should fix the `ENOTFOUND as-pconnect4.coolkit.cc` error that some users in the Asia continent were receiving

## v5.5.1 (2021-03-21)

### Changed

- Remove the custom `minValue` for `CurrentTemperature` characteristic
- More welcome messages
- Updated `plugin-ui-utils` dependency

## v5.5.0 (2021-03-17)

### Added

- Enable LAN control for the Sonoff SV
- Log entries will show for 'uncontrollable' devices if `mode:lan` on plugin startup
- Log entries to highlight unnecessary top-level configuration options you may have set
- Added a note in the plugin settings about changing RF bridge sensors and its consequences

### Changed

- Remove country code configuration option as the plugin can determine your region automatically
- Modified config schema to show titles/descriptions for non Homebridge UI users
- Automatically show useful info in logs for 'yet to implement' devices
- Updated links on plugin-ui to match GitHub wiki
- [backend] Eve characteristics abstracted into separate file for better efficiency

## v5.4.0 (2021-03-14)

### Added

- The plugin now differentiates between LAN support for **incoming** and **outgoing** updates, allowing incoming updates for:
  - TH10/16
  - B02 and B05 bulbs

### Fixed

- Attempt to fix outlet polling updates so the device reports updated info rather than the previous info.

## v5.3.0 (2021-03-10)

### Added

- Set up a polling interval for outlet devices to obtain power information on a regular basis (useful when the device doesn't automatically send frequent updates)

### Changed

- Adaptive Lighting now requires Homebridge 1.3 release
- Garages no longer need 'dummy' contact sensor to view Eve history
  - For this reason, the `exposeContactSensor` setting is now redundant and so has been removed
- Outlet intervals for energy calculation and updates will stop on Homebridge shutdown

## v5.2.0 (2021-03-08)

### Added

- **Accessory Simulations**
  - Expose an optional contact sensor for Eachen garage devices for historical data in the Eve app
  - Set custom minimum/maximum target temperatures for the TH10/16 thermostat simulation

### Changed

- Specify a custom IP for the Sonoff D1
- Show full error stack on plugin disable in debug mode
- Updated dependencies

### Fixed

- Fixes a `multiple callback` error with CCT bulb accessories

## v5.1.1 (2021-03-02)

### Fixed

- Fixes an issue sending LAN updates to multi-channel devices

## v5.1.0 (2021-03-02)

### Added

- **Accessory Simulations**
  - Added `Door` service type simulation
  - Added `Window` service type simulation
  - [experimental] Specify different operation time for UP and DOWN for garages, blinds, doors and windows
- **Accessories**
  - Support for Sonoff DUALR3
  - Support for Konesky Mosquito Killer
  - Support for Sonoff SC (Sensor Centre)
  - [experimental] Support for Sonoff D1 LAN control

### Changed

- Less strict threshold for determining a 'significant' colour change for disabling Adaptive Lighting

## v5.0.6 (2021-02-26)

### Fixed

- Removes the extra _Switch_ service that was accidentally added to certain bulbs

## v5.0.5 (2021-02-25)

### Changed

- Reverse the polarity of the leak sensor simulation
  - You can expose a DW2 sensor as a leak sensor using [this guide](https://www.youtube.com/watch?v=YFu2LZfrrqs) as an Accessory Simulation

## v5.0.4 (2021-02-24)

### Changed

- Plugin will check that certain Accessory Simulations have been setup with the device type
- Hide IP address field in plugin settings if plugin `mode` is set to `wan`

## v5.0.3 (2021-02-24)

### Changed

- Remove old _Switch_ services when setting up Accessory Simulations
- Add the type of Accessory Simulation to the logged options on restart

## v5.0.2 (2021-02-24)

### Fixed

- Fixes an issue initialising Accessory Simulation Lock devices

## v5.0.1 (2021-02-24)

### Fixed

- Fixes an issue initialising Contact Sensor devices

## v5.0.0 (2021-02-24)

- ⚠️ This release includes an overhaul of the settings in particular to specific device configuration
- The following options have been replaced:
  - `hideChanFromHB`, `switchAsOutlet`, `outletAsSwitch`, `inUsePowerThreshold`, `hideLightFromFan`, `hideSwitchFromTH`, `thAsThermostat`, `resetRFBridge`, `lowBattThreshold`, `sensorTimeDifference`, `bulbB02BA60`, `bulbB02FST64`, `thTempOffset`, `hideZBLDPress`, `ZBDWBatt`, `ipOverride`
- If you use any of the above options then please take some time to review the changes after updating the plugin
- Detailed information about the changes can be seen [here](https://gist.github.com/bwp91/e87d9d3eb0e5dbc08e9ae7b31e33366e)

### Added

- **Configuration**
  - The ability to explicitly enable device logging per device if you have `disableDeviceLogging` set to true
  - A `label` setting per device group which has no effect except to help identify the device when editing the configuration
  - New `brightnessStep` option to specify a minimum brightness step in the Home app per dimmer/bulb/LED strip
  - New `adaptiveLightingShift` option to offset the Adaptive Lighting values per bulb
  - `showAsOutlet` option extended multi-channel switch and light switch devices to expose them as outlets
- **Accessories**
  - Enhanced Eve information available for contact sensors:
    - DW2
    - Zigbee Contact Sensor
- **Accessory Simulations**
  - Expose a DW2 contact sensor as a leak sensor
  - Sub-accessories will be removed automatically when setting up a new Accessory Simulation
- **Homebridge Plugin UI**
  - 'My Devices' shows a red/green icon on the to show device WAN/LAN reachability
  - 'My Devices' shows the firmware version for your device
- **New Devices**
  - Support for eWeLink switch uiid 81, 82, 83, 84 and 107 device types
  - Support for the 'Sonoff Hum' humidifier device (on/off and mode)

### Changed

- New plugin configuration format - [more info](https://gist.github.com/bwp91/e87d9d3eb0e5dbc08e9ae7b31e33366e)
- Device firmware version will now show correctly in HomeKit apps
- Information about error 406 added to the logs in the form of a link (shown when error is received)
- Updated minimum Node to v14.16.0

### Fixed

- Fixes a characteristic warning for _MotionDetected_ for Zigbee Motion Sensors

## v4.7.6 (2021-02-17)

### Fixed

- Fixes an issue with the DW2 detecting garage door states

## v4.7.5 (2021-02-15)

### Changed

- Fixes an issue with the DW2 detecting garage door states

## v4.7.4 (2021-02-15)

### Fixed

- Fixes an issue when using custom RF sensors

## v4.7.3 (2021-02-13)

### Changed

- Hide WS messages that have no useful information about a device
- Thermostat accessory simulation will now setup after a small delay to let the accessory initialise first
- Thermostat device will now suggest changing temperature scale from F to C in the eWeLink app
- Changes to colour conversion:
  - Lighter colours appear brighter
  - Solid red is now easier to obtain via the Home app

## v4.7.2 (2021-02-12)

### Fixed

- Fixes a bug where config items separated by a comma weren't adhered to properly
- Stop subsequent warning messages if a device fails to initialise

## v4.7.1 (2021-02-11)

### Changed

- The 'auto' and 'cool' modes will now be hidden for thermostat devices in the Eve app
- Added a 10 second timeout when sending web socket messages
- Updated dependencies:
  - `websocket-as-promised` to v2.0.1
- Fakegato library formatting and simplification

### Fixed

- Fixed a bug when initialising lock accessory simulations

## v4.7.0 (2021-02-10)

### Added

- Support for the [eWeLink thermostat](https://ewelinkcommunity.net/device-lists/heating/kkmoon-hc-t010-ewf/) device type
- A queue for device updates to improve reliability, this also results in:
  - Faster device updates for colour bulbs and diffusers
- Configuration checks to highlight in the logs any unnecessary or incorrectly formatted settings you have
- Added a note in the plugin UI when adding an Accessory Simulation that the accessory will need to be removed from the cache
- Links to 'Configuration' and 'Uninstall' wiki pages in the plugin-ui

### Changed

- ⚠️ `ignoredDevices` configuration option is now an array not a string - [see details](https://gist.github.com/bwp91/90db67d578a8206c5a98a3447839f9e5)
- Reinstated `ipOverride` into the Homebridge plugin UI screen
- Improved colour temperature conversion for L1 and L1 Lite devices
- HTTP error codes will be displayed in the logs if and when the plugin re-attempts the connection
- Error messages refactored to show the most useful information
- [Backend] Major code refactoring
- [Backend] Code comments
- Updated minimum Node to v14.15.5
- Updated minimum Homebridge to v1.1.7
- Updated dependencies

### Removed

- Removed `nameOverride` configuration option - the plugin can now obtain channel names from eWeLink
- Removed `resetRFBridge` option - the same usage can be achieved with `ignoredDevices`

### Fixed

- Fixed a bug where Adaptive Lighting would not be disabled if the colour was changed from the eWeLink app
- Fixed an issue with the 'Lock' Accessory Simulation where the status would never update as 'Unlocked'

## v4.6.1 (2021-02-02)

### Changed

- Extra debug logging for WS reconnection status
- Updated `ws` dependency to v7.4.3

## v4.6.0 (2021-01-30)

### Added

- **[Experimental]** Use a TH10/16 device as a thermostat using an Accessory Simulation [more info](https://github.com/homebridge-plugins/homebridge-ewelink/issues/161#issuecomment-770230157)
- Support for the Zigbee type white bulb

### Changed

- Updated plugin-ui-utils dep and use new method to get cached accessories
- Increase the timeout for LAN control to 10 seconds for LAN only settings
- Show LAN update errors in the log

## v4.5.1 (2021-01-28)

### Changed

- Set the switch as the primary service of a TH10/16 device
- Only show the line in error logs if it exists (no more `[line undefined]`)

### Fixed

- Fixes an issue where RF sensors would not use a custom defined type (again!)

## v4.5.0 (2021-01-28)

### Added

- Use a switch to control the `Obstruction Detected` feature of a garage door

### Changed

- More consistent and clearer error logging

### Fixed

- Fix for TH10/16 devices when the HomeKit switch would show the state of 'auto' mode
- Fix for TH10/16 devices (shown as thermostat) where the plugin would not show the current state of the device
- Fix for the display of watts/amps/volts for outlets that support this

## v4.4.5 (2021-01-24)

### Fixed

- Fix where the battery for DW2 device would not update

## v4.4.4 (2021-01-24)

### Changed

- Backend - better handling of errors

## v4.4.3 (2021-01-20)

### Fixed

- Fixes an issue where RF sensors would not use a custom defined type

## v4.4.2 (2021-01-20)

### Changed

- Minimum Homebridge beta needed for Adaptive Lighting bumped to beta-46

### Fixed

- Fixes an issue when adding new RF bridge devices

## v4.4.1 (2021-01-20)

### Changed

- Fakegato logging disabled in Homebridge `debug` mode, can be explicitly enabled with `debugFakegato`

## v4.4.0 (2021-01-14)

### Added

- Single Accessory Simulations for multi-channel devices (e.g. 1 valve using a Sonoff 4CH)
- `operationTime` for Accessory Simulations will now be validated and increased to 20 if less than 20 or an invalid number

### Changed

- ⚠️ **Accessory Simulations** - if use '1 Lock', '1 Tap/Faucet' or '1 Valve' you will need to update your configuration with the Device Setup field (via Homebridge UI) or adding the line `"setup": "oneSwitch"` directly to your configuration file in the groups section
- Changes to plugin now in CHANGELOG.md

### Removed

- Removed `Obstruction Detected` tests

## v4.3.0 (2021-01-12)

### Added

- New Accessory Simulations:
  - 2 Taps/Faucets using a multi-channel device
  - 4 Irrigation Valves using a multi-channel device #182
- New `disableDeviceLogging` config option to hide device state logging #183

### Changed

- `hideDevFromHB` config option renamed to `ignoredDevices`
- Minimum `operationTime` for associated Accessory Simulations increased to 20 (2 seconds)
- Removal of maximum values on plugin settings screen for all `number` types
- Changes to startup log messages
- Adaptive lighting minimum Homebridge beta version is now beta-42
- Backend code changes
- Updated dependencies
