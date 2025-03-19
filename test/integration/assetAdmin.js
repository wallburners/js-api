import path from 'path';
import fs from 'fs';
import assert from 'assert';
import { Blob } from 'buffer';

import sql from '../../utils/db.js';

import config from '../../config.js';

import createBurn from '../helpers/createBurn.js';
import hashfile from '../helpers/hashfile.js';

import testConf from '../config.js';

import data from '../helpers/data.js';

const { editionId, ranks: [rank] } = await createBurn(10);

describe('Admin assets', () => {
  it('set default image', async () => {
    const src = path.join(config.asset.folder, 'private', '1', 'balloon.jpg');
    const form = new FormData();
    form.append('main', true);
    form.append('asset', new Blob([fs.readFileSync(src)]), 'balloon.jpg');
    let res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/asset/main`,
      {
        method: 'PUT',
        headers: { Authorization: data.adminAuth },
        body: form,
      },
    );
    assert.strictEqual(res.status, 200);
    const sourceFileHash = await hashfile(src);
    const clearAsset = path.join(
      config.asset.folder,
      'private',
      editionId,
      'main.jpg',
    );
    const copiedFileHash = await hashfile(clearAsset);
    assert.strictEqual(sourceFileHash, copiedFileHash);
    const mainImageFile = path.join(
      config.asset.folder,
      'img',
      'edition',
      `${editionId}-main.webp`,
    );
    const mainImageHash = await hashfile(mainImageFile);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      mainImageHash,
      '17fbd71e8e693c2a88a5ebbbcc9515b103ac2b2ea6d7f9c5db49fd32bb5c0f77',
    );
    const [row] = await sql.query(
      'SELECT * FROM asset WHERE edition_id=? AND name="main.jpg"',
      [editionId],
    );
    assert.strictEqual(row.length, 1);
    assert.strictEqual(row[0].edition_id.toString(), editionId);
    assert.strictEqual(row[0].type, 'default-img');
    assert.strictEqual(row[0].name, 'main.jpg');
    assert.strictEqual(row[0].mime, 'image/jpeg');
    assert.strictEqual(row[0].size_bytes, 1112745);
    assert.strictEqual(row[0].rank, 0);
    assert.strictEqual(row[0].specific_preview, 0);
    res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/asset`,
      { headers: { Authorization: data.adminAuth } },
    );
    assert.strictEqual(res.status, 200);
    const assets = await res.json();
    assert.strictEqual(assets.length, 1);
    const [asset] = assets;
    assert.strictEqual(asset.mimetype, 'image/jpeg');
    assert.strictEqual(asset.type, 'default-img');
    assert.strictEqual(asset.name, 'main');
    assert.match(asset.thumburl, RegExp(`^https:.*${editionId}-main`));
    assert.strictEqual(asset.rank, undefined);
    assert.strictEqual(asset.trailerurl, undefined);
    assert.strictEqual(asset.size, 1112745);
  });

  it('adds image, video, certificate, model3d, epub', async () => {
    let src = path.join(
      'sample-metadata',
      'artworks',
      'marin-penseur',
      'prereveal_profile.gif',
    );
    let form = new FormData();
    form.append('main', false);
    form.append('asset', new Blob([fs.readFileSync(src)]));
    form.append('thumbnail', new Blob([fs.readFileSync(src)]));
    let res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/asset/01`,
      {
        method: 'PUT',
        headers: { Authorization: data.adminAuth },
        body: form,
      },
    );
    assert.strictEqual(res.status, 200);
    let asset = await res.json();
    assert.strictEqual(asset.mimetype, 'image/gif');
    assert.strictEqual(asset.type, 'img');
    assert.strictEqual(asset.name, '01');
    assert.match(asset.thumburl, RegExp(`^https:.*${editionId}-01.webp`));
    assert.strictEqual(asset.rank, undefined);
    assert.strictEqual(asset.trailerurl, undefined);
    assert.strictEqual(asset.size, 4657107);
    const previewFile = path.join(
      config.asset.folder,
      'img',
      'edition',
      `${editionId}-01.webp`,
    );
    const hash = await hashfile(previewFile);
    // Expected value was calculated after visualizing image once.
    assert.strictEqual(
      hash,
      '75c10c37f5938d907a0facbd7622e61d50512cb3b7d49834bcb4ce043aa53eaf',
    );
    // Video
    form = new FormData();
    form.append('main', false);
    src = path.join(
      'sample-metadata',
      'artworks',
      'ladyk-demo',
      '1',
      '02_letters.mp4',
    );
    form.append('asset', new Blob([fs.readFileSync(src)]));
    src = path.join(
      'sample-metadata',
      'artworks',
      'ladyk-demo',
      '1',
      '02_letters_thumbnail.png',
    );
    form.append('thumbnail', new Blob([fs.readFileSync(src)]));
    src = path.join(
      'sample-metadata',
      'artworks',
      'ladyk-demo',
      '1',
      '02_letters_trailer.mp4',
    );
    form.append('trailer', new Blob([fs.readFileSync(src)]));
    res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/asset/02`,
      {
        method: 'PUT',
        headers: { Authorization: data.adminAuth },
        body: form,
      },
    );
    assert.strictEqual(res.status, 200);
    asset = await res.json();
    assert.strictEqual(asset.mimetype, 'video/mp4');
    assert.strictEqual(asset.type, 'video');
    assert.strictEqual(asset.name, '02');
    assert.match(asset.thumburl, RegExp(`tion/${editionId}-02.webp`));
    assert.strictEqual(asset.rank, undefined);
    assert.match(asset.trailerurl, RegExp(`tion/${editionId}-02-trailer.mp4`));
    // Certificate
    form = new FormData();
    form.append('certificate', true);
    src = path.join(
      'sample-metadata',
      'artworks',
      'ladyk-demo',
      '1',
      '01_authent.pdf',
    );
    form.append('asset', new Blob([fs.readFileSync(src)]));
    res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/${rank}/asset/01`,
      {
        method: 'PUT',
        headers: { Authorization: data.adminAuth },
        body: form,
      },
    );
    assert.strictEqual(res.status, 200);
    asset = await res.json();
    assert.strictEqual(asset.mimetype, 'application/pdf');
    assert.strictEqual(asset.type, 'certificate');
    assert.strictEqual(asset.name, '01');
    assert.strictEqual(asset.thumburl, undefined);
    assert.strictEqual(asset.trailerurl, undefined);
    // 3D model
    form = new FormData();
    src = path.join(
      'sample-metadata',
      'artworks',
      'ladyk-demo',
      '1',
      '04_avocado.glb',
    );
    form.append('asset', new Blob([fs.readFileSync(src)]));
    src = path.join(
      'sample-metadata',
      'artworks',
      'ladyk-demo',
      '1',
      '04_avocado_thumbnail.jpg',
    );
    form.append('thumbnail', new Blob([fs.readFileSync(src)]));
    res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/asset/03`,
      {
        method: 'PUT',
        headers: { Authorization: data.adminAuth },
        body: form,
      },
    );
    assert.strictEqual(res.status, 200);
    asset = await res.json();
    assert.strictEqual(asset.mimetype, 'model/gltf-binary');
    assert.strictEqual(asset.type, 'model3d');
    assert.strictEqual(asset.name, '03');
    assert.match(asset.thumburl, RegExp(`tion/${editionId}-03.webp`));
    assert.strictEqual(asset.trailerurl, undefined);
    assert.strictEqual(asset.size, 8328156);
    //  EPUB
    form = new FormData();
    src = path.join(
      'sample-metadata',
      'moby-dick.epub',
    );
    form.append('asset', new Blob([fs.readFileSync(src)]));
    src = path.join(
      'sample-metadata',
      'artworks',
      'ladyk-demo',
      '1',
      '04_avocado_thumbnail.jpg',
    );
    form.append('thumbnail', new Blob([fs.readFileSync(src)]));
    res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/asset/04`,
      {
        method: 'PUT',
        headers: { Authorization: data.adminAuth },
        body: form,
      },
    );
    assert.strictEqual(res.status, 200);
    asset = await res.json();
    assert.strictEqual(asset.mimetype, 'application/epub+zip');
    assert.strictEqual(asset.type, 'epub');
    assert.strictEqual(asset.name, '04');
    assert.match(asset.thumburl, RegExp(`tion/${editionId}-04.webp`));
    assert.strictEqual(asset.trailerurl, undefined);
    assert.strictEqual(asset.size, 628084);
    res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/asset`,
      { headers: { Authorization: data.adminAuth } },
    );
    assert.strictEqual(res.status, 200);
    const assets = await res.json();
    assert.strictEqual(assets.length, 6);
    const perType = Object.fromEntries(assets.map((a) => [a.type, a]));
    assert.strictEqual(perType['default-img'].name, 'main');
    assert.strictEqual(perType['default-img'].rank, undefined);
    assert.strictEqual(perType.img.name, '01');
    assert.strictEqual(perType.img.rank, undefined);
    assert.strictEqual(perType.video.name, '02');
    assert.strictEqual(perType.video.rank, undefined);
    assert.strictEqual(perType.certificate.name, '01');
    assert.strictEqual(perType.certificate.rank, 1);
    assert.strictEqual(perType.model3d.name, '03');
    assert.strictEqual(perType.model3d.rank, undefined);
    assert.strictEqual(perType.epub.name, '04');
    assert.strictEqual(perType.epub.rank, undefined);
  }).timeout(3000);

  it('Cannot set main image twice', async () => {
    const src = path.join(config.asset.folder, 'private', '1', 'balloon.jpg');
    const form = new FormData();
    form.append('main', true);
    form.append('asset', new Blob([fs.readFileSync(src)]), 'balloon.jpg');
    const res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/asset/another-main`,
      {
        method: 'PUT',
        headers: { Authorization: data.adminAuth },
        body: form,
      },
    );
    assert.strictEqual(res.status, 409);
  });

  it('Can change main asset', async () => {
    const src = path.join(config.asset.folder, 'blue-tfm.jpg');
    const form = new FormData();
    form.append('main', true);
    form.append('asset', new Blob([fs.readFileSync(src)]));
    const res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/asset/main`,
      {
        method: 'PUT',
        headers: { Authorization: data.adminAuth },
        body: form,
      },
    );
    assert.strictEqual(res.status, 200);
    const asset = await res.json();
    assert.strictEqual(asset.mimetype, 'image/jpeg');
    assert.strictEqual(asset.type, 'default-img');
    assert.strictEqual(asset.name, 'main');
    assert.strictEqual(asset.rank, undefined);
    assert.strictEqual(asset.size, 58592);
    const sourceFileHash = await hashfile(src);
    const clearAsset = path.join(
      config.asset.folder,
      'private',
      editionId,
      'main.jpg',
    );
    const copiedFileHash = await hashfile(clearAsset);
    assert.strictEqual(sourceFileHash, copiedFileHash);
  });

  it('Must be authorized', async () => {
    const src = path.join(config.asset.folder, 'blue-tfm.jpg');
    const form = new FormData();
    form.append('main', true);
    form.append('asset', new Blob([fs.readFileSync(src)]));
    let res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/asset/main`,
      {
        method: 'PUT',
        body: form,
      },
    );
    assert.strictEqual(res.status, 403);
    res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/${rank}/asset/01`,
      {
        method: 'PUT',
        body: form,
      },
    );
    assert.strictEqual(res.status, 403);
    res = await fetch(`${testConf.server}/edition/admin/${editionId}/asset`);
    assert.strictEqual(res.status, 403);
    res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/asset/main`,
      {
        method: 'DELETE',
      },
    );
    assert.strictEqual(res.status, 403);
    res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/${rank}/asset/01`,
      {
        method: 'DELETE',
      },
    );
    assert.strictEqual(res.status, 403);
  });

  it('Cannot delete what you cannot find', async () => {
    let res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/asset/principal`,
      {
        method: 'DELETE',
        headers: { Authorization: data.adminAuth },
      },
    );
    assert.strictEqual(res.status, 404);
    res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/asset/${rank}/main`,
      {
        method: 'DELETE',
        headers: { Authorization: data.adminAuth },
      },
    );
    assert.strictEqual(res.status, 404);
  });

  it('Can delete asset', async () => {
    let res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/${rank}/asset/01`,
      {
        method: 'DELETE',
        headers: { Authorization: data.adminAuth },
      },
    );
    assert.strictEqual(res.status, 200);
    let assetFile = path.join(
      config.asset.folder,
      'private',
      editionId,
      '1-01.pdf',
    );
    assert.ok(!fs.existsSync(assetFile), `File ${assetFile} not deleted`);
    res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/asset/main`,
      {
        method: 'DELETE',
        headers: { Authorization: data.adminAuth },
      },
    );
    assert.strictEqual(res.status, 200);
    assetFile = path.join(
      config.asset.folder,
      'private',
      editionId,
      'main.jpg',
    );
    assert.ok(!fs.existsSync(assetFile), `File ${assetFile} not deleted`);
    res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/asset`,
      { headers: { Authorization: data.adminAuth } },
    );
    assert.strictEqual(res.status, 200);
    const assets = await res.json();
    assert.strictEqual(assets.length, 4);
    const perType = Object.fromEntries(assets.map((a) => [a.type, a]));
    assert.strictEqual(perType.img.name, '01');
    assert.strictEqual(perType.img.rank, undefined);
    assert.strictEqual(perType.video.name, '02');
    assert.strictEqual(perType.video.rank, undefined);
    assert.strictEqual(perType.model3d.name, '03');
    assert.strictEqual(perType.model3d.rank, undefined);
    assert.strictEqual(perType.epub.name, '04');
    assert.strictEqual(perType.epub.rank, undefined);
  });

  it('Cannot set GLB wihtout preview', async () => {
    const form = new FormData();
    const src = path.join(
      'sample-metadata',
      'artworks',
      'ladyk-demo',
      '1',
      '04_avocado.glb',
    );
    form.append('asset', new Blob([fs.readFileSync(src)]));
    const res = await fetch(
      `${testConf.server}/edition/admin/${editionId}/asset/04`,
      {
        method: 'PUT',
        headers: { Authorization: data.adminAuth },
        body: form,
      },
    );
    assert.strictEqual(res.status, 400);
  });
});
