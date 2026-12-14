/**
 * Digital Asset Links for the Android app (a Trusted Web Activity).
 *
 * Android checks https://<site>/.well-known/assetlinks.json to confirm that
 * the Play Store app and this site belong to the same owner. Only then does
 * the app open the site full screen, without Chrome's address bar.
 *
 * The package name and signing-key fingerprints come from the environment,
 * so a new or rotated key needs no code change:
 *   ANDROID_TWA_PACKAGE_NAME             e.g. xyz.kairosplanner.app
 *   ANDROID_TWA_SHA256_CERT_FINGERPRINTS  comma-separated SHA-256 fingerprints
 *     (from Play Console → Test and release → App integrity → App signing;
 *     list the upload key too if testers install builds you signed yourself).
 */

export type AssetLinkStatement = {
  relation: string[]
  target: {
    namespace: 'android_app'
    package_name: string
    sha256_cert_fingerprints: string[]
  }
}

export type AssetLinksConfig =
  | { success: true; data: AssetLinkStatement[] }
  | { success: false; error: string }

const PACKAGE_NAME = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/
const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/

/** Accepts `AB:CD:…` or bare hex, any case; returns `AB:CD:…` or null. */
export function normaliseFingerprint(raw: string): string | null {
  const hex = raw.trim().replace(/:/g, '').toUpperCase()
  if (!/^[0-9A-F]{64}$/.test(hex)) return null
  const value = hex.match(/.{2}/g)!.join(':')
  return FINGERPRINT.test(value) ? value : null
}

export function buildAssetLinks(
  packageName: string | undefined,
  fingerprints: string | undefined,
): AssetLinksConfig {
  const pkg = packageName?.trim() ?? ''
  if (!pkg) return { success: false, error: 'ANDROID_TWA_PACKAGE_NAME is not set' }
  if (!PACKAGE_NAME.test(pkg)) {
    return { success: false, error: `ANDROID_TWA_PACKAGE_NAME is not a valid package name: ${pkg}` }
  }

  const entries = (fingerprints ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  if (entries.length === 0) {
    return { success: false, error: 'ANDROID_TWA_SHA256_CERT_FINGERPRINTS is not set' }
  }

  const normalised: string[] = []
  for (const entry of entries) {
    const value = normaliseFingerprint(entry)
    if (!value) {
      return { success: false, error: `Not a SHA-256 certificate fingerprint: ${entry}` }
    }
    if (!normalised.includes(value)) normalised.push(value)
  }

  return {
    success: true,
    data: [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: pkg,
          sha256_cert_fingerprints: normalised,
        },
      },
    ],
  }
}
