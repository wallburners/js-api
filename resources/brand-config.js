import cleanPlatform from '../utils/cleanPlatform.js';

const values = {
  artistLabelForERC721meta: {
    '*': 'Artists',
    'perrotin.com': 'Artist',
    '99cameras.club': 'Brand',
  },
  mailfrom: {
    'wallburners.art': 'support@wallburners.art',
    '99cameras.club': 'support@99cameras.club',
    'moonspace.io': 'support@moonspace.io',
  },
  appID: {
    'wallburners.art': 'WD89548SXV.art.wallburners.view',
    '99cameras.club': 'WD89548SXV.club.ninetyninecameras.view',
    'moonspace.io': 'WD89548SXV.io.moonspace.view',
    //  Although not deployed, this is needed to have the appID recognized
    // by the app attest mechanism.
    'personalnft.io': 'WD89548SXV.io.personalnft.view',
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
        'C4:07:9C:D9:D0:FA:9B:0B:45:0A:EB:D8:91:AB:A7:55:43:9B:71:6F:02:02:BB:17:A3:B7:14:B0:46:26:C4:AC',
      ],
    },
    'moonspace.io': {
      package_name: 'io.moonspace.view',
      sha256_cert_fingerprints: [
        '4D:AD:80:C3:CA:E2:5B:E8:F4:BB:8C:97:3B:E9:CF:B7:AD:E7:10:82:8A:23:07:32:68:AF:53:2C:5D:01:E3:8D',
      ],
    },
  },
};

function getConfig(dns, key) {
  return values[key][cleanPlatform(dns)] ?? values[key]['*'];
}

const appIDs = Object.keys(values.appID).map((k) => values.appID[k]);

export { getConfig, appIDs };
