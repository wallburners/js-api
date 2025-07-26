import { ApiError, Client, Environment } from 'square';

const clientPerDns = {};
function get(dns, { applicationId, accessToken }) {
  if (clientPerDns[dns] === undefined) {
    const environment = applicationId.startsWith('sandbox')
      ? Environment.Sandbox
      : Environment.Production;
    clientPerDns[dns] = new Client({ environment, accessToken });
  }
  return clientPerDns[dns];
}

export default { ApiError, get };
