export function parseMeetingLink(input: string) {
  const value = input.trim();
  if (!/^https:\/\/[^/]+\//i.test(value) || /[\s\\]/.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.username || url.password || url.port) return null;
  const { hostname, pathname, href } = url;
  if (hostname === 'meet.google.com' && /^\/(?:[a-z]{3}-[a-z]{4}-[a-z]{3}|lookup\/[\w-]+)\/?$/i.test(pathname))
    return { platform: 'Google Meet', href };
  if ((hostname === 'zoom.us' || hostname.endsWith('.zoom.us')) &&
      /^\/(?:(?:j|s|w)\/\d{9,11}|my\/[\w.-]+|wc\/\d{9,11}\/join)\/?$/.test(pathname))
    return { platform: 'Zoom', href };
  if ((hostname === 'teams.microsoft.com' || hostname === 'teams.live.com') &&
      /^\/(?:l\/meetup-join\/[^/]+(?:\/\d+)?|meet\/\d+)\/?$/i.test(pathname))
    return { platform: 'Microsoft Teams', href };
  return null;
}
