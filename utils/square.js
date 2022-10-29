import { ApiError, Client, Environment } from 'square';

import config from '../config.js';

const client = new Client({
  environment: config.payment.square.applicationId.startsWith('sandbox')
    ? Environment.Sandbox : Environment.Production,
  accessToken: config.payment.square.accessToken,
});

export default {
  ApiError,
  ...client,
};
