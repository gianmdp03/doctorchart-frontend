export const CSP_HEADER = 'Content-Security-Policy';

export function contentSecurityPolicy({ apiGatewayOrigin, supabase }) {
  const apiOrigin = new URL(apiGatewayOrigin).origin;
  const connectOrigins = [...new Set([apiOrigin, new URL(supabase.url).origin])];
  return [
    "default-src 'self'",
    "script-src 'self' https://static.cloudflareinsights.com",
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${apiOrigin}`,
    "font-src 'self'",
    `connect-src 'self' ${connectOrigins.join(' ')} https://cloudflareinsights.com`,
    "frame-src 'self' blob:",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}
