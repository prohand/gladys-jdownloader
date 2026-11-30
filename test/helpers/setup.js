// The integration registered on the SDK's fake Gladys, talking to the
// in-memory My.JDownloader server: an end-to-end setup without network.

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { EMAIL, PASSWORD, createFakeMyJDownloader } from './fakeMyJDownloader.js';

export async function setup({ config, server = createFakeMyJDownloader(), connect = true } = {}) {
  const gladys = createFakeGladys({
    config: config ?? { email: EMAIL, password: PASSWORD, poll_frequency: 60 },
  });
  const app = registerHandlers(gladys, {
    createClient: (cfg) => server.client({ email: cfg.email, password: cfg.password }),
  });
  if (connect) {
    await gladys.connect();
  }
  const ids = (jdId = 'jd-home') => gladys.externalIds('jdownloader', jdId);
  // Polls a JDownloader as Gladys does (the poller skips a poll that is not
  // due yet: tests reset it by polling through the service directly).
  const poll = (jdId = 'jd-home') => app.service.poll(jdId);
  return { gladys, app, server, ids, poll };
}
