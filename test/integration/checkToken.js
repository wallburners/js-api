import assert from 'assert';
import fs from 'fs';
import path from 'path';

import config from '../../config.js';
import { Contract } from '../../utils/web3.js';

const abi = [
  {
    inputs: [
      {
        internalType: 'uint256',
        name: 'tokenId',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'price',
        type: 'uint256',
      },
      {
        internalType: 'address',
        name: 'owner',
        type: 'address',
      },
    ],
    name: 'getKeccak',
    outputs: [
      {
        internalType: 'bytes32',
        name: '',
        type: 'bytes32',
      },
    ],
    stateMutability: 'pure',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'uint256',
        name: 'tokenId',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'price',
        type: 'uint256',
      },
      {
        internalType: 'address',
        name: 'owner',
        type: 'address',
      },
      {
        internalType: 'address',
        name: 'buyer',
        type: 'address',
      },
      {
        internalType: 'uint256',
        name: 'deadline',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'cutAmount',
        type: 'uint256',
      },
      {
        internalType: 'address',
        name: 'cutAccount',
        type: 'address',
      },
      {
        internalType: 'bytes',
        name: 'signature',
        type: 'bytes',
      },
      {
        internalType: 'bytes32',
        name: 'domainSeparator',
        type: 'bytes32',
      },
    ],
    name: 'getSigner',
    outputs: [
      {
        internalType: 'address',
        name: '',
        type: 'address',
      },
    ],
    stateMutability: 'pure',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'uint256',
        name: 'tokenId',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'price',
        type: 'uint256',
      },
      {
        internalType: 'address',
        name: 'owner',
        type: 'address',
      },
      {
        internalType: 'address',
        name: 'buyer',
        type: 'address',
      },
      {
        internalType: 'uint256',
        name: 'deadline',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'cutAmount',
        type: 'uint256',
      },
      {
        internalType: 'address',
        name: 'cutAccount',
        type: 'address',
      },
    ],
    name: 'getStructHash',
    outputs: [
      {
        internalType: 'bytes32',
        name: '',
        type: 'bytes32',
      },
    ],
    stateMutability: 'pure',
    type: 'function',
  },
];
const vs = path.join('/var', 'share');
const address = fs.readFileSync(
  path.join(vs, 'checkTokenTest.addr'),
  { encoding: 'utf-8' },
);
const contract = new Contract('http://localhost:8545', abi, address);

describe('Recovering burn_op', () => {
  it('Same simple hash', async () => {
    const tokenId = '0x0000000000000000000000000000000000000000000000000000000600000001';
    const price = 0;
    const owner = '0xE6E340D132b5f46d1e472DebcD681B2aBc16e57E';
    const hash = contract.soliditySha3(
      { t: 'uint256', v: tokenId },
      { t: 'uint256', v: price },
      { t: 'bytes32', v: contract.padLeft(owner, 64) },
    );
    const contractHash = await contract.methods.getKeccak(
      tokenId,
      price,
      owner,
    ).call();
    assert.strictEqual(hash, contractHash);
  });

  it('Same structHash', async () => {
    const tokenId = '0x0000000000000000000000000000000000000000000000000000000600000001';
    const price = 0;
    const owner = '0xE6E340D132b5f46d1e472DebcD681B2aBc16e57E';
    const buyer = '0x45b5fa3aea9cee0f594607fcd7d36a5c9ab2b9c5';
    const deadline = '1743912604415';
    const cutAmount = 0;
    const cutAccount = '0xfe3424c7150ced6800735641eaad2c36ddcf148d';
    const typeHash = contract.soliditySha3('SP(uint256 tokenId,uint256 price,address owner,address buyer,uint256 deadline,uint256 cutAmount,address cutAccount)');
    const structHash = contract.soliditySha3(
      { t: 'bytes32', v: typeHash },
      { t: 'uint256', v: tokenId },
      { t: 'uint256', v: price },
      { t: 'bytes32', v: contract.padLeft(owner, 64) },
      { t: 'bytes32', v: contract.padLeft(buyer, 64) },
      { t: 'uint256', v: deadline },
      { t: 'uint256', v: cutAmount },
      { t: 'bytes32', v: contract.padLeft(cutAccount, 64) },
    );
    const contractStructHash = await contract.methods.getStructHash(
      tokenId,
      price,
      owner,
      buyer,
      deadline,
      cutAmount,
      cutAccount,
    ).call();
    assert.strictEqual(structHash, contractStructHash);
  });

  it('Recover signer', async () => {
    const domainName = 'Wallburners';
    const contractAddr = 'e6e340d132b5f46d1e472debcd681b2abc16e57e';
    const tokenId = '0x0000000000000000000000000000000000000000000000000000000600000001';
    const price = 0;
    const owner = '0xE6E340D132b5f46d1e472DebcD681B2aBc16e57E';
    const buyer = '0x45b5fa3aea9cee0f594607fcd7d36a5c9ab2b9c5';
    const deadline = '1743912604415';
    const cutAmount = 0;
    const cutAccount = '0xfe3424c7150ced6800735641eaad2c36ddcf148d';
    const chainId = await contract.getChainId();
    const hashedName = contract.soliditySha3(domainName);
    const hashedVersion = contract.soliditySha3({ t: 'string', v: '1' });
    let typeHash = contract.soliditySha3(
      'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)',
    );
    const domainHash = contract.soliditySha3(
      { t: 'bytes32', v: typeHash },
      { t: 'bytes32', v: hashedName },
      { t: 'bytes32', v: hashedVersion },
      { t: 'uint256', v: chainId },
      { t: 'bytes32', v: contract.padLeft(contractAddr, 64) },
    );
    typeHash = contract.soliditySha3('SP(uint256 tokenId,uint256 price,address owner,address buyer,uint256 deadline,uint256 cutAmount,address cutAccount)');
    const structHash = contract.soliditySha3(
      { t: 'bytes32', v: typeHash },
      { t: 'uint256', v: tokenId },
      { t: 'uint256', v: price },
      { t: 'bytes32', v: contract.padLeft(owner, 64) },
      { t: 'bytes32', v: contract.padLeft(buyer, 64) },
      { t: 'uint256', v: deadline },
      { t: 'uint256', v: cutAmount },
      { t: 'bytes32', v: contract.padLeft(cutAccount, 64) },
    );
    const hashTypedDataV4 = contract.soliditySha3(
      { t: 'bytes', v: '0x1901' },
      { t: 'bytes32', v: domainHash },
      { t: 'bytes32', v: structHash },
    );
    const { signature } = await contract.sign(
      hashTypedDataV4,
      `0x${config.eth.burn_op_private_key_hex}`,
    );
    const v = signature.slice(128 + 2, 130 + 2);
    let openZeppelinSig = signature;
    if (v === '00') {
      openZeppelinSig = `${signature.slice(0, 128 + 2)}1b`;
    } else if (v === '01') {
      openZeppelinSig = `${signature.slice(0, 128 + 2)}1c`;
    }
    const signer = await contract.methods.getSigner(
      tokenId,
      '0',
      owner,
      buyer,
      deadline,
      cutAmount,
      cutAccount,
      openZeppelinSig,
      domainHash,
    ).call();
    assert.strictEqual(signer, '0xC539A22A53743A2083cc8673730522cf765E7c66');
  });
});
