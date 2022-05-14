//  Because the prefix identifying the platform should not be used
// to lookup custom strings/labels.
export default function cleanPlatform(hostname) {
  return hostname.replace(/^(dev[0-9]*|int|pp)\./, '');
}
