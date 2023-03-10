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
};

function getConfig(dns, key) {
  return values[key][cleanPlatform(dns)] ?? values[key];
}

export default getConfig;
