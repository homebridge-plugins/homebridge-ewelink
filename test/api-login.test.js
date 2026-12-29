import { Buffer } from 'node:buffer'

import { describe, expect, it } from 'vitest'

import ApiServer from '../lib/connection/api.js'
import { makePlatform } from './harness.js'

/**
 * The login of the api was split at every colon, so only the part of a password before
 * its first colon was compared, and such a password was always refused.
 */

/** Asks for the device list, with `login` as the credentials that are sent. */
function request(login, password, username = 'me@example.com') {
  const platform = makePlatform({
    config: { username, password },
  })
  return new ApiServer(platform, new Map()).action({
    url: '/get/devicelist',
    headers: { authorization: `Basic ${Buffer.from(login).toString('base64')}` },
  })
}

describe('the login of the api', () => {
  it.each([
    'secret',
    'one:two',
    'one:two:three',
    ':start',
    'end:',
    '::',
  ])('accepts the password %s', async (password) => {
    await expect(request(`me@example.com:${password}`, password)).resolves.toEqual([])
  })

  it.each([
    ['a wrong password', 'me@example.com:wrong', 'secret'],
    ['a wrong username', 'you@example.com:secret', 'secret'],
    ['no password', 'me@example.com:', 'secret'],
    ['no username', ':secret', 'secret'],
    ['nothing', '', 'secret'],
    ['only a colon', ':', 'secret'],
    ['only the part before the colon', 'me@example.com:one', 'one:two'],
    ['only the part after the colon', 'me@example.com:two', 'one:two'],
    ['a wrong part after the colon', 'me@example.com:one:wrong', 'one:two'],
    ['more after the password', 'me@example.com:secret:more', 'secret'],
    ['a username without a colon', 'me@example.com', 'secret'],
    ['a password without a username or colon', 'me@example.com1', 'me@example.com1'],
  ])('refuses %s', async (name, login, password) => {
    await expect(request(login, password)).rejects.toThrow('Invalid authentication')
  })
})
