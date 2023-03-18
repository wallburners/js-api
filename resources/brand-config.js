import cleanPlatform from '../utils/cleanPlatform.js';

const values = {
  mailfrom: {
    'wallburners.art': 'support@wallburners.art',
    '99cameras.club': 'support@99cameras.club',
  },
  appID: {
    'wallburners.art': 'WD89548SXV.art.wallburners.view',
    '99cameras.club': 'WD89548SXV.club.ninetyninecameras.view',
  },
  androidTarget: {
    'wallburners.art': {
      package_name: 'art.wallburners.view',
      sha256_cert_fingerprints: [
        '07:9B:F5:38:EA:FF:CB:BB:AF:97:CC:8C:FF:9F:4D:DC:53:73:BC:54:23:62:09:E3:25:C0:EE:35:1C:53:28:61',
      ],
    },
    '99cameras.club': {
      package_name: 'club.ninetyninecameras.view',
      sha256_cert_fingerprints: [
        '07:9B:F5:38:EA:FF:CB:BB:AF:97:CC:8C:FF:9F:4D:DC:53:73:BC:54:23:62:09:E3:25:C0:EE:35:1C:53:28:61',
      ],
    },
  },
};

function getConfig(dns, key) {
  return values[key][cleanPlatform(dns)] ?? values[key];
}

export default getConfig;
