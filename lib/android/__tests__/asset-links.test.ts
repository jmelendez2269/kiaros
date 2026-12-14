/**
 * Tests for the Android Digital Asset Links statement
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { buildAssetLinks, normaliseFingerprint } from '@/lib/android/asset-links'

// Run: npx tsx --test lib/android/__tests__/asset-links.test.ts

const HEX = '14:6D:E9:83:C5:73:06:50:D8:EE:B9:95:2F:34:FC:64:16:A0:83:42:E6:1D:BE:A8:8A:04:96:B2:3F:CF:44:E5'

describe('normaliseFingerprint', () => {
  it('keeps a well-formed fingerprint', () => {
    assert.equal(normaliseFingerprint(HEX), HEX)
  })
  it('accepts lowercase and bare hex', () => {
    assert.equal(normaliseFingerprint(HEX.toLowerCase().replace(/:/g, '')), HEX)
  })
  it('rejects SHA-1 length and junk', () => {
    assert.equal(normaliseFingerprint(HEX.slice(0, 59)), null)
    assert.equal(normaliseFingerprint('not-a-fingerprint'), null)
  })
})

describe('buildAssetLinks', () => {
  it('builds the statement Android expects', () => {
    const result = buildAssetLinks('xyz.kairosplanner.app', ` ${HEX.toLowerCase()} `)
    assert.deepEqual(result, {
      success: true,
      data: [
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: 'xyz.kairosplanner.app',
            sha256_cert_fingerprints: [HEX],
          },
        },
      ],
    })
  })
  it('lists several keys once each', () => {
    const other = HEX.replace(/^14/, 'AA')
    const result = buildAssetLinks('xyz.kairosplanner.app', `${HEX},${other},${HEX}`)
    assert.ok(result.success)
    assert.deepEqual(result.data[0].target.sha256_cert_fingerprints, [HEX, other])
  })
  it('refuses when unset or malformed', () => {
    assert.equal(buildAssetLinks(undefined, HEX).success, false)
    assert.equal(buildAssetLinks('kairos', HEX).success, false)
    assert.equal(buildAssetLinks('xyz.kairosplanner.app', '').success, false)
    assert.equal(buildAssetLinks('xyz.kairosplanner.app', `${HEX},nope`).success, false)
  })
})
