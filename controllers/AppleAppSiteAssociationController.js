import { getConfig } from '../resources/brand-config.js';

const reply = {
  applinks: {
    apps: [],
    details: [{
      appIDs: [],
      paths: ['/transfer/*'],
      components: [{ '/': '/transfer/*', comment: 'Starting with transfer.' }],
    }],
  },
};

async function appleAppSiteAssociation(req, res) {
  const appID = getConfig(req.partnerDNS, 'appID');
  reply.applinks.details[0].appIDs = [appID];
  res.send(reply);
}

export default appleAppSiteAssociation;
