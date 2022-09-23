import assert from 'assert';

import { EditionImg, WorkImg } from '../../models/ImgInfo.js';

describe('edition img decoding', () => {
  it('historical', () => {
    const ei = new EditionImg(0);
    assert.strictEqual(ei.editionExt(), 'jpg');
    assert.strictEqual(ei.hasProfile(), false);
    assert.strictEqual(ei.profileExt(), 'jpg');
  });

  it('first with reveal', () => {
    const ei = new EditionImg(2);
    assert.strictEqual(ei.editionExt(), 'jpg');
    assert.strictEqual(ei.hasProfile(), true);
    assert.strictEqual(ei.profileExt(), 'jpg');
  });
});

describe('Changing edition img', () => {
  it('add/remove profile', () => {
    const ei = new EditionImg(0);
    ei.addProfile('jpg');
    assert.strictEqual(ei.editionExt(), 'jpg');
    assert.strictEqual(ei.hasProfile(), true);
    assert.strictEqual(ei.profileExt(), 'jpg');
    assert.strictEqual(ei.imgInfo, 2);
    ei.removeProfile();
    assert.strictEqual(ei.hasProfile(), false);
    assert.strictEqual(ei.imgInfo, 0);
  });

  it('animate images', () => {
    const ei = new EditionImg(0);
    ei.setEditionExt('gif');
    assert.strictEqual(ei.editionExt(), 'gif');
    ei.addProfile('gif');
    assert.strictEqual(ei.hasProfile(), true);
    assert.strictEqual(ei.profileExt(), 'gif');
    assert.strictEqual(ei.imgInfo, 7);
    ei.removeProfile();
    assert.strictEqual(ei.hasProfile(), false);
    assert.strictEqual(ei.imgInfo, 5);
  });
});

describe('Work img decoding', () => {
  it('historical', () => {
    const wi = new WorkImg(0);
    assert.strictEqual(wi.workListExt(), 'jpg');
    assert.strictEqual(wi.unrevealedWorkListExt(), 'jpg');
    assert.strictEqual(wi.workExt(), 'jpg');
    assert.strictEqual(wi.hasUnrevealedProfile(), false);
    assert.strictEqual(wi.unrevealedProfileExt(), 'jpg');
  });

  it('first with reveal', () => {
    const wi = new WorkImg(26);
    assert.strictEqual(wi.workListExt(), 'jpg');
    assert.strictEqual(wi.unrevealedWorkListExt(), 'gif');
    assert.strictEqual(wi.workExt(), 'jpg');
    assert.strictEqual(wi.hasUnrevealedProfile(), true);
    assert.strictEqual(wi.unrevealedProfileExt(), 'gif');
  });
});

describe('Changing work img', () => {
  it('add/remove unrevealed profile', () => {
    const wi = new WorkImg(0);
    wi.addUnrevealedProfile('gif');
    assert.strictEqual(wi.workListExt(), 'jpg');
    assert.strictEqual(wi.unrevealedWorkListExt(), 'jpg');
    assert.strictEqual(wi.workExt(), 'jpg');
    assert.strictEqual(wi.hasUnrevealedProfile(), true);
    assert.strictEqual(wi.unrevealedProfileExt(), 'gif');
    wi.removeUnrevealedProfile();
    assert.strictEqual(wi.hasUnrevealedProfile(), false);
    assert.strictEqual(wi.imgInfo, 16);
  });

  it('animate unrevealed work', () => {
    const wi = new WorkImg(0);
    wi.setUnrevealedWorkListExt('gif');
    assert.strictEqual(wi.workListExt(), 'jpg');
    assert.strictEqual(wi.unrevealedWorkListExt(), 'gif');
    assert.strictEqual(wi.workExt(), 'jpg');
    assert.strictEqual(wi.hasUnrevealedProfile(), false);
    assert.strictEqual(wi.unrevealedProfileExt(), 'jpg');
  });
});
