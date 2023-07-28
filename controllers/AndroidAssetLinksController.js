import { getConfig } from '../resources/brand-config.js';

const reply = {
  relation: ['delegate_permission/common.handle_all_urls'],
  target: {
    namespace: 'android_app',
    package_name: '',
    sha256_cert_fingerprints: [],
  },
};

async function assetLinks(req, res) {
  const target = getConfig(req.partnerDNS, 'androidTarget');
  reply.target.package_name = target.package_name;
  reply.target.sha256_cert_fingerprints = target.sha256_cert_fingerprints;
  res.send([reply]);
}

export default assetLinks;
