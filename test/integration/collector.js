import assert from 'assert';
import fetch from 'node-fetch';
import fs from 'fs';
import path from 'path';

import sql from '../../utils/db.js';
import mail from '../../utils/mail.js';

import config from '../../config.js';

import contractSvc from '../../services/ContractService.js';

import { login, halfLogin, newLoggedInPwdAccount } from '../helpers/login.js';
import rowCount from '../helpers/rowCount.js';
import hashfile from '../helpers/hashfile.js';

import testConf from '../config.js';

describe('Collector', () => {
  describe('Get public info', () => {
    it('gets info for collector 1 wihtout being logged', async () => {
      const res = await fetch(`${testConf.server}/collector/1`);
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.id, 1);
      assert.strictEqual(body.name, 'Antoine');
      assert.strictEqual(body.email, undefined);
    });
    it('gets french version for collector 1', async () => {
      const res = await fetch(`${testConf.server}/collector/1`, {
        headers: { 'Accept-Language': 'fr' },
      });
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.id, 1);
      assert.strictEqual(body.name, 'Antoine');
      assert.strictEqual(
        body.description,
        '<p>Geek repenti mais <em>pas totalement</em></p>\n',
      );
      assert.strictEqual(body.rawdescription, undefined);
    });
    it('gets not-available language description  - collector 1', async () => {
      const res = await fetch(`${testConf.server}/collector/1`, {
        headers: { 'Accept-Language': 'ru' },
      });
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.id, 1);
      assert.strictEqual(
        body.description,
        '<p>Highly-available, fault-tolerant low-latency technology exec</p>\n',
      );
    });
  });

  describe('Get personal info', () => {
    it('gets info for collector being logged as himself', async () => {
      const cInfo = await contractSvc.getContractByDns('wallburners.art');
      const contract = await cInfo.smartContract();
      const [account] = await contract.getAccounts();
      const { id, authHeader } = await login(account);
      const res = await fetch(`${testConf.server}/collector/${id}`, {
        headers: { Authorization: authHeader },
      });
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.id, id);
      assert.strictEqual(body.haspassword, false);
      assert.strictEqual(body.email, `${account}@wallburners.art`);
    });
    it('when logged as oneself, language is set automatically', async () => {
      const cInfo = await contractSvc.getContractByDns('wallburners.art');
      const contract = await cInfo.smartContract();
      const [account] = await contract.getAccounts();
      const { id, authHeader } = await login(account);
      const [rows] = await sql.query(
        'SELECT language FROM collector WHERE id=?',
        [id],
      );
      assert.strictEqual(rows.length, 1);
      assert.strictEqual(rows[0].language, 'en');
      const res = await fetch(`${testConf.server}/collector/${id}`, {
        headers: {
          Authorization: authHeader,
          'Accept-Language': 'fr-FR,fr;q=0.9',
        },
      });
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.id, id);
      assert.strictEqual(body.email, `${account}@wallburners.art`);
      assert.strictEqual(body.language, 'fr');
      await sql.query(
        'UPDATE collector SET language=? WHERE id=?',
        ['en', id],
      );
    });
  });

  describe('Create collector info', () => {
    it('attempts to login and use credential to create collector', async () => {
      const cInfo = await contractSvc.getContractByDns('wallburners.art');
      const contract = await cInfo.smartContract();
      let res = await fetch(`${testConf.server}/login`);
      assert.strictEqual(res.status, 401);
      const authenticateHdr = res.headers.get('www-authenticate');
      const bearerStart = 'Bearer realm="wbr", challenge="';
      const account = await contract.createAccount();
      const challenge = authenticateHdr.slice(bearerStart.length, -1);
      const signed = account.sign(challenge);
      const authHeader = `Bearer wbr.${challenge}.${signed.signature}`;
      const cntB = await rowCount('collector');
      const name = `I am ${account.address}`;
      const description = 'I am *new* to this.';
      const email = `${account.address}@wallburners.art`;
      res = await fetch(`${testConf.server}/collector`, {
        method: 'post',
        body: JSON.stringify({ name, rawdescription: description, email }),
        headers: {
          Authorization: authHeader,
          Host: 'int.wallburners.art',
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 200);
      const cntA = await rowCount('collector');
      assert.strictEqual(cntA, cntB + 1);
      const body = await res.json();
      assert.strictEqual(body.name, name);
      assert.strictEqual(body.email, email);
      assert.strictEqual(
        body.description,
        '<p>I am <em>new</em> to this.</p>\n',
      );
      assert.strictEqual(body.rawdescription, `${description}`);
      const [link] = /http[^ "]*checkmail[^ "]*/.exec(
        mail.forTesting.savedEmail(),
      );
      res = await fetch(
        link.replace('https://wallburners.art', config.rootURL),
        { redirect: 'manual' },
      );
      assert.strictEqual(res.status, 302);
      const [rows] = await sql.query(
        'SELECT email_valid FROM collector WHERE id=?',
        [body.id],
      );
      assert.strictEqual(rows.length, 1);
      assert.strictEqual(rows[0].email_valid, 1);
    });

    it('only email mandatory on creation', async () => {
      let res = await fetch(`${testConf.server}/login`);
      assert.strictEqual(res.status, 401);
      const authenticateHdr = res.headers.get('www-authenticate');
      const bearerStart = 'Bearer realm="wbr", challenge="';
      const cInfo = await contractSvc.getContractByDns('wallburners.art');
      const contract = await cInfo.smartContract();
      const account = await contract.createAccount();
      const challenge = authenticateHdr.slice(bearerStart.length, -1);
      const signed = account.sign(challenge);
      const authHeader = `Bearer wbr.${challenge}.${signed.signature}`;
      const email = `${account.address}@wallburners.art`;
      res = await fetch(`${testConf.server}/collector`, {
        method: 'post',
        body: `{"email": "${email}"}`,
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 200);
    });

    it('Cannot create collector with existing email', async () => {
      const now = Date.now();
      const dns = 'wallburners.art';
      const email = `auto${now}@${dns}`;
      let res = await fetch(`${testConf.server}/collector`, {
        method: 'POST',
        body: JSON.stringify({
          email,
          password: 'password',
          rawdescription: 'Auto description for tests',
        }),
        headers: {
          Host: dns,
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 200);
      res = await fetch(`${testConf.server}/collector`, {
        method: 'POST',
        body: JSON.stringify({
          email,
          password: 'another password',
          rawdescription: 'Auto description for tests',
        }),
        headers: {
          Host: dns,
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 409);
      const [{ message }] = await res.json();
      assert.match(message, /Email.*already in use/);
    });
  });

  describe('Update collector info', () => {
    it('logs in, gets collector info and updates it', async () => {
      const cInfo = await contractSvc.getContractByDns('wallburners.art');
      const contract = await cInfo.smartContract();
      const { id, authHeader } = await login(
        (await contract.getAccounts())[0],
      );
      let res = await fetch(`${testConf.server}/collector/${id}`, {
        headers: { Authorization: authHeader },
      });
      assert.strictEqual(res.status, 200);
      const original = await res.json();
      assert.strictEqual(original.id, id);
      res = await fetch(`${testConf.server}/collector/${id}`, {
        method: 'patch',
        body: JSON.stringify({
          email: 'admin@wallburners.art',
          name: 'Antoine Bonavita',
          rawdescription: 'Updated description',
          language: 'ru',
        }),
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 200);
      let body = await res.json();
      assert.strictEqual(body.email, 'admin@wallburners.art');
      assert.strictEqual(body.name, 'Antoine Bonavita');
      assert.strictEqual(body.rawdescription, 'Updated description');
      assert.strictEqual(body.language, original.language);
      res = await fetch(`${testConf.server}/collector/${id}`, {
        method: 'patch',
        body: JSON.stringify({
          email: original.email,
          name: original.name,
          rawdescription: original.rawdescription,
        }),
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 200);
      body = await res.json();
      assert.strictEqual(body.email, original.email);
    });

    it('logs in and updates avatar', async () => {
      const cInfo = await contractSvc.getContractByDns('wallburners.art');
      const contract = await cInfo.smartContract();
      const { id, authHeader } = await login(
        (await contract.getAccounts())[0],
      );
      let b64 = fs.readFileSync(
        path.join(config.asset.folder, 'red-tfm.png'),
        { encoding: 'base64' },
      );
      let res = await fetch(`${testConf.server}/collector/${id}`, {
        method: 'patch',
        body: JSON.stringify({ avatarb64: b64 }),
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.id, id);
      let newFileH = await hashfile(
        `${config.asset.folder}/img/collector/${id}.jpg`,
      );
      const redFileH = newFileH;
      b64 = fs.readFileSync(
        path.join(config.asset.folder, 'blue-tfm.jpg'),
        { encoding: 'base64' },
      );
      res = await fetch(`${testConf.server}/collector/${id}`, {
        method: 'patch',
        body: JSON.stringify({ avatarb64: b64 }),
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 200);
      const blueFileH = await hashfile(
        `${config.asset.folder}/img/collector/${id}.jpg`,
      );
      assert.strictEqual(
        blueFileH,
        '6d7c22be2a20238c4874bcb00f204cfcb417ffda72cf26298d8726ba27ef51db',
      );
      assert.notEqual(blueFileH, redFileH, 'Blue and red avatar - same hash');
      b64 = fs.readFileSync(
        path.join(config.asset.folder, 'red-tfm.png'),
        { encoding: 'base64' },
      );
      res = await fetch(`${testConf.server}/collector/${id}`, {
        method: 'patch',
        body: JSON.stringify({ avatarb64: b64 }),
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 200);
      newFileH = await hashfile(
        `${config.asset.folder}/img/collector/${id}.jpg`,
      );
      assert.strictEqual(newFileH, redFileH);
    });

    it('logs in, inserts and delete social media', async () => {
      const cInfo = await contractSvc.getContractByDns('wallburners.art');
      const contract = await cInfo.smartContract();
      const [account] = await contract.getAccounts();
      const { id, authHeader } = await login(account);
      let res = await fetch(
        `${testConf.server}/collector/${id}/social/instagram`,
        {
          method: 'put',
          body: JSON.stringify({ profile: account, proof: 'trustme' }),
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/json',
          },
        },
      );
      assert.strictEqual(res.status, 200);
      let body = await res.json();
      assert.strictEqual(body.id, id);
      assert.strictEqual(body.social.instagram, account);
      res = await fetch(
        `${testConf.server}/collector/${id}/social/instagram`,
        {
          method: 'delete',
          headers: { Authorization: authHeader },
        },
      );
      assert.strictEqual(res.status, 200);
      body = await res.json();
      assert.strictEqual(body.id, id);
      assert.strictEqual(body.social.instagram, undefined);
    });

    it('Cannot set Social media of someone else', async () => {
      const cInfo = await contractSvc.getContractByDns('wallburners.art');
      const contract = await cInfo.smartContract();
      const [account] = await contract.getAccounts();
      const { authHeader } = await login(account);
      const res = await fetch(
        `${testConf.server}/collector/1/social/instagram`,
        {
          method: 'put',
          body: JSON.stringify({ profile: account, proof: 'trustme' }),
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/json',
          },
        },
      );
      assert.strictEqual(res.status, 403);
    });

    it('Can update password', async () => {
      const { id, authHeader } = await newLoggedInPwdAccount();
      let res = await fetch(`${testConf.server}/collector/${id}`, {
        headers: { Authorization: authHeader },
      });
      assert.strictEqual(res.status, 200);
      const original = await res.json();
      assert.strictEqual(original.id, id);
      res = await fetch(`${testConf.server}/collector/${id}`, {
        method: 'patch',
        body: JSON.stringify({
          password: 'newpass',
        }),
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 200);
      res = await fetch(`${testConf.server}/login`, {
        method: 'post',
        body: JSON.stringify({ email: original.email, password: 'newpass' }),
        headers: {
          Host: 'wallburners.art',
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 200);
      const { collectorId } = await res.json();
      assert.strictEqual(collectorId, id);
      // For security reasons, login attempts last 1s minimum
    }).timeout(4000);

    it('Updating with same email should not trigger mail verif', async () => {
      const { id, authHeader } = await newLoggedInPwdAccount();
      let res = await fetch(`${testConf.server}/collector/${id}`, {
        headers: { Authorization: authHeader },
      });
      assert.strictEqual(res.status, 200);
      const original = await res.json();
      assert.strictEqual(original.id, id);
      mail.forTesting.cleanupEmail();
      res = await fetch(`${testConf.server}/collector/${id}`, {
        method: 'patch',
        body: JSON.stringify({
          rawdescription: 'newdescription',
          email: original.email,
        }),
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 200);
      const collector = await res.json();
      assert.strictEqual(collector.id, original.id);
      assert.strictEqual(collector.email, original.email);
      assert.strictEqual(collector.description, '<p>newdescription</p>\n');
      try {
        mail.forTesting.savedEmail();
        assert.fail('Updating description should not set email.');
      } catch (err) {
        assert.match(err.message, /ENOENT: no such file or directory/);
      }
    });

    it('Can attach wallet', async () => {
      const { id, authHeader } = await newLoggedInPwdAccount();
      let res = await fetch(`${testConf.server}/collector/${id}`, {
        headers: { Authorization: authHeader },
      });
      assert.strictEqual(res.status, 200);
      const original = await res.json();
      assert.strictEqual(original.id, id);
      res = await fetch(`${testConf.server}/collector/attachwallet`);
      assert.strictEqual(res.status, 401);
      res = await fetch(`${testConf.server}/collector/attachwallet`, {
        headers: { Authorization: authHeader },
      });
      assert.strictEqual(res.status, 200);
      const { challenge } = await res.json();
      const cInfo = await contractSvc.getContractByDns('wallburners.art');
      const contract = await cInfo.smartContract();
      const account = await contract.createAccount();
      const { signature } = await contract.sign(
        challenge,
        account.privateKey,
      );
      res = await fetch(`${testConf.server}/collector/attachwallet`, {
        method: 'patch',
        body: JSON.stringify({ challenge, signature }),
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 200);
      const { id: collectorId, ethAddr } = await res.json();
      assert.strictEqual(collectorId, id);
      assert.strictEqual(ethAddr, account.address.toLowerCase());
    }).timeout(3000);

    it('Cannot attach wallet already in use', async () => {
      const cInfo = await contractSvc.getContractByDns('wallburners.art');
      const contract = await cInfo.smartContract();
      const { authHeader } = await newLoggedInPwdAccount();
      let res = await fetch(`${testConf.server}/collector/attachwallet`, {
        headers: { Authorization: authHeader },
      });
      assert.strictEqual(res.status, 200);
      const { challenge } = await res.json();
      const account = await contract.createAccount();
      await login(account);
      const { signature } = await contract.sign(
        challenge,
        account.privateKey,
      );
      res = await fetch(`${testConf.server}/collector/attachwallet`, {
        method: 'patch',
        body: JSON.stringify({ challenge, signature }),
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 409);
      const [{ message }] = await res.json();
      assert.match(message, /already in use/);
    }).timeout(3000);

    it('Cannot attach wallet to account with wallet', async () => {
      const { authHeader } = await newLoggedInPwdAccount();
      let res = await fetch(`${testConf.server}/collector/attachwallet`, {
        headers: { Authorization: authHeader },
      });
      assert.strictEqual(res.status, 200);
      const { challenge } = await res.json();
      const cInfo = await contractSvc.getContractByDns('wallburners.art');
      const contract = await cInfo.smartContract();
      const account = await contract.createAccount();
      const { signature } = await contract.sign(
        challenge,
        account.privateKey,
      );
      res = await fetch(`${testConf.server}/collector/attachwallet`, {
        method: 'patch',
        body: JSON.stringify({ challenge, signature }),
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 200);
      res = await fetch(`${testConf.server}/collector/attachwallet`, {
        headers: { Authorization: authHeader },
      });
      assert.strictEqual(res.status, 409);
      const [{ message }] = await res.json();
      assert.match(message, /already set/);
    }).timeout(3000);

    it('Attach wallet with login/pwd', async () => {
      // Create an account
      const { id, email, password } = await newLoggedInPwdAccount();
      // Half log with a wallet
      const { authHeader, ethAddr } = await halfLogin();
      const before = (new Date()).getTime();
      const res = await fetch(
        `${testConf.server}/collector/attachwalletwithlogin`,
        {
          method: 'patch',
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ email, password }),
        },
      );
      assert.ok(
        (new Date()).getTime() - before > 700,
        'Attach wallet with login allows to check login => time attacks.',
      );
      assert.strictEqual(res.status, 200);
      const [[{ dbAddr }]] = await sql.query(
        'SELECT HEX(eth_addr) dbAddr FROM collector WHERE id = ?',
        [id],
      );
      assert.strictEqual(dbAddr, ethAddr.slice(2).toUpperCase());
    }).timeout(3000);

    it('One account - one wallet forever.', async () => {
      // Create an account
      const collA = await newLoggedInPwdAccount();
      // Half log with a wallet
      const walletA = await halfLogin();
      let res = await fetch(
        `${testConf.server}/collector/attachwalletwithlogin`,
        {
          method: 'patch',
          headers: {
            Authorization: walletA.authHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: collA.email,
            password: collA.password,
          }),
        },
      );
      assert.strictEqual(res.status, 200);
      // Same wallet, different collector
      const collB = await newLoggedInPwdAccount();
      res = await fetch(
        `${testConf.server}/collector/attachwalletwithlogin`,
        {
          method: 'patch',
          headers: {
            Authorization: walletA.authHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: collB.email,
            password: collB.password,
          }),
        },
      );
      assert.strictEqual(res.status, 409);
      let [{ message }] = await res.json();
      assert.match(message, /already in use/);
      // Cannot override wallet either
      const walletB = await halfLogin();
      res = await fetch(
        `${testConf.server}/collector/attachwalletwithlogin`,
        {
          method: 'patch',
          headers: {
            Authorization: walletB.authHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: collA.email,
            password: collA.password,
          }),
        },
      );
      assert.strictEqual(res.status, 409);
      [{ message }] = await res.json();
      assert.match(message, /already set/);
    }).timeout(7000);

    it('Cannot attach wallet with bad password', async () => {
      // Create an account
      const { email } = await newLoggedInPwdAccount();
      // Half log with a wallet
      const { authHeader } = await halfLogin();
      const res = await fetch(
        `${testConf.server}/collector/attachwalletwithlogin`,
        {
          method: 'patch',
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ email, password: 'Idontknowmypassword' }),
        },
      );
      assert.strictEqual(res.status, 403);
    }).timeout(3000);
  });

  describe('Email validation', () => {
    it('logs in, request validation email and click on link', async () => {
      const cInfo = await contractSvc.getContractByDns('wallburners.art');
      const contract = await cInfo.smartContract();
      const { id, authHeader } = await login(
        (await contract.getAccounts())[0],
      );
      await sql.query('UPDATE collector SET email_valid=0 WHERE id=?', [id]);
      let res = await fetch(
        `${testConf.server}/collector/sendvalidationemail`,
        { headers: { Authorization: authHeader } },
      );
      assert.strictEqual(res.status, 200);
      const [link] = /http[^ "]*checkmail[^ "]*/.exec(
        mail.forTesting.savedEmail(),
      );
      res = await fetch(
        link.replace('https://wallburners.art', config.rootURL),
        { redirect: 'manual' },
      );
      assert.strictEqual(res.status, 302);
      const [rows] = await sql.query(
        'SELECT email_valid FROM collector WHERE id=?',
        [id],
      );
      assert.strictEqual(rows.length, 1);
      assert.strictEqual(rows[0].email_valid, 1);
    });
  });

  describe('Lost password', () => {
    it('Request reset link and use its token to reset password', async () => {
      const { id } = await newLoggedInPwdAccount();
      await sql.query('UPDATE collector SET email_valid=1 WHERE id=?', [id]);
      const [[{ email }]] = await sql.query(
        'SELECT email FROM collector WHERE id=?',
        [id],
      );
      let res = await fetch(`${testConf.server}/collector/lostpassword`, {
        method: 'post',
        body: JSON.stringify({ email }),
        headers: {
          Host: 'wallburners.art',
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 200);
      const [, token] = /htt[^ "]*lostpassword\/([^ "\\]*)/.exec(
        mail.forTesting.savedEmail(),
      );
      const password = `Pass${Date.now()}`;
      res = await fetch(`${testConf.server}/collector/resetpassword`, {
        method: 'post',
        body: JSON.stringify({ token, password }),
        headers: {
          Host: 'wallburners.art',
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 200);
      const coll = await res.json();
      assert.strictEqual(coll.email, email);
      assert.strictEqual(coll.id, id);
      res = await fetch(`${testConf.server}/login`, {
        method: 'post',
        body: JSON.stringify({ email, password }),
        headers: {
          Host: 'wallburners.art',
          'Content-Type': 'application/json',
        },
      });
      assert.strictEqual(res.status, 200);
    }).timeout(4000); // Logins are intentionnaly slow and we do 2 of them

    it('Do not send email if email is not valid', async () => {
      const { id } = await newLoggedInPwdAccount();
      mail.forTesting.cleanupEmail();
      const [[{ email }]] = await sql.query(
        'SELECT email FROM collector WHERE id=?',
        [id],
      );
      const res = await fetch(`${testConf.server}/collector/lostpassword`, {
        method: 'post',
        body: JSON.stringify({ email }),
        headers: {
          Host: 'wallburners.art',
          'Content-Type': 'application/json',
        },
      });
      // On creation email is not valid
      assert.strictEqual(res.status, 404);
      try {
        mail.forTesting.savedEmail();
        assert.fail('Should not send email for lost password if email invalid');
      } catch (err) {
        assert.match(err.message, /^ENOENT/);
      }
    }).timeout(3000);
  });
});
