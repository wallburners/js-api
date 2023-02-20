//  Because the prefix identifying the platform should not be used
// to lookup custom strings/labels.
export default function cleanPlatform(hostname) {
  const arr = hostname.split('.');
  return arr.slice(-2).join('.');
}
