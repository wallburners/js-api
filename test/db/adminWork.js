import assert from 'assert';

import artworkSvc from '../../services/ArtworkService.js';

import data from '../helpers/data.js';

const createParam = {
  name: 'admin work',
  rawdescription: { fr: 'description' },
  timestamp: (new Date('2022-01-01')).getTime() / 1000,
  contractid: data.wbCId,
};

describe('Admin work', () => {
  it('create/get/update adminwork', async () => {
    const workId = await artworkSvc.createArtwork(createParam);
    const adminWork = await artworkSvc.getAdminWork(workId);
    adminWork.droptimestamp = Math.floor((new Date().getTime() / 1000)) + 157;
    const updatedWork = await artworkSvc.updateAdminWork(workId, adminWork);
    assert.strictEqual(adminWork.name, 'admin work');
    assert.strictEqual(updatedWork.name, 'admin work');
    assert.strictEqual(updatedWork.droptimestamp, adminWork.droptimestamp);
    assert.strictEqual(adminWork.revealtimestamp, undefined);
    assert.strictEqual(updatedWork.revealtimestamp, undefined);
  });

  it('update adminwork reveal info', async () => {
    const workId = await artworkSvc.createArtwork(createParam);
    const adminWork = await artworkSvc.getAdminWork(workId);
    adminWork.revealtimestamp = Math.floor((new Date().getTime() / 1000)) + 157;
    adminWork.prerevealprice = '1000000000000';
    adminWork.prerevealrawdescription = '{"fr": "Description avant reveal"}';
    const updatedWork = await artworkSvc.updateAdminWork(workId, adminWork);
    assert.strictEqual(adminWork.name, 'admin work');
    assert.strictEqual(updatedWork.name, 'admin work');
    assert.strictEqual(updatedWork.revealtimestamp, adminWork.revealtimestamp);
    assert.strictEqual(updatedWork.prerevealprice, adminWork.prerevealprice);
    assert.deepStrictEqual(
      updatedWork.prerevealrawdescription,
      adminWork.prerevealrawdescription,
    );
    assert.strictEqual(updatedWork.droptimestamp, undefined);
  });
});
