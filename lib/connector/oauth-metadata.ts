/** Clerk publishable keys carry the Frontend API host in base64. */
export function clerkAuthorizationServer(publishableKey: string | undefined): string | null {
  if (!publishableKey) return null
  const encoded = publishableKey.replace(/^pk_(test|live)_/, '')
  try {
    const decoded = Buffer.from(encoded, 'base64').toString('utf8').replace(/\$$/, '')
    if (!decoded) return null
    return decoded.startsWith('http') ? decoded : `https://${decoded}`
  } catch {
    return null
  }
}

export function mcpResourceUrl(origin: string): string {
  return `${origin.replace(/\/$/, '')}/api/mcp`
}

export function protectedResourceMetadataUrl(origin: string): string {
  return `${origin.replace(/\/$/, '')}/.well-known/oauth-protected-resource/api/mcp`
}

export function protectedResourceMetadata(params: {
  origin: string
  publishableKey?: string
}): Record<string, unknown> {
  const issuer = clerkAuthorizationServer(params.publishableKey)
  return {
    resource: mcpResourceUrl(params.origin),
    authorization_servers: issuer ? [issuer] : [],
    bearer_methods_supported: ['header'],
    scopes_supported: ['profile'],
    resource_documentation: `${params.origin}/insights/connections/import`,
  }
}

export function wwwAuthenticate(origin: string): string {
  return `Bearer realm="kairos", resource_metadata="${protectedResourceMetadataUrl(origin)}", scope="profile"`
}
